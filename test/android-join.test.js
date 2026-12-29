import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { checkPlaySession, cleanEmail, limitKey, renewPlaySession, serveJoin } from "../src/android-join.js";
import { ADD_TIME_MS, MAX_FAILED_CHECKS, MAX_TESTERS, TesterList } from "../src/play-list.js";

const NOW = Date.parse("2026-12-28T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const TOKEN = "session-token";
const KEY = Buffer.alloc(32, 7).toString("base64");
const APP_KEY = `AIza${"k".repeat(35)}`;
const OTHER_KEY = `AIza${"x".repeat(35)}`;
const PAGE = "https://play.google.com/console/u/0/developers/11/app/22/app-dashboard";
const LISTS = "https://playconsoleapps-pa.clients6.google.com/v1/developers/11/emaillists";
const RENEW = "https://accounts.google.com/RotateCookies";
const SESSION = {
  page: { SAPISID: "page-secret", SIDTS: "old-page" },
  api: { SAPISID: "page-secret", SIDTS: "old-page", API: "api-secret" },
  agent: "Test Browser",
};

/** A Durable Object's storage, which copies what it's given like the real one. */
function localStorage() {
  const values = new Map();
  return {
    values,
    get: async (key) => structuredClone(values.get(key)),
    put: async (key, value) => void values.set(key, structuredClone(value)),
    delete: async (key) => values.delete(key),
  };
}

/** Play Console as the Worker sees it. Tests change its fields to make things go wrong. */
class FakeGoogle {
  members = ["one@example.com", "two@example.com", "three@example.com", "four@example.com"];
  refuses = new Set();
  refusesAll = false;
  redirect = null;
  cookies = [];
  pageStatus = 200;
  listStatus = 200;
  renewStatus = 200;
  extraCount = 0;
  onSave = null;
  calls = [];
  saves = [];
  busy = 0;
  mostBusy = 0;

  fetch = async (url, init = {}) => {
    const { host } = new URL(url);
    this.calls.push({ url, host, headers: init.headers, method: init.method ?? "GET" });
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal);
    this.busy += 1;
    this.mostBusy = Math.max(this.mostBusy, this.busy);
    await new Promise((resolve) => setImmediate(resolve));
    this.busy -= 1;
    return this.answer(url, init);
  };

  async answer(url, init) {
    const headers = new Headers(this.cookies.map((line) => ["set-cookie", line]));
    if (url === RENEW) {
      assert.equal(init.method, "POST");
      return new Response("[]", { status: this.renewStatus, headers });
    }
    if (url === PAGE) {
      if (this.redirect) {
        headers.set("location", this.redirect);
        return new Response(null, { status: 302, headers });
      }
      return new Response(`<script>"${OTHER_KEY}","${APP_KEY}"</script>`, {
        status: this.pageStatus,
        headers,
      });
    }
    if (init.headers["x-goog-api-key"] !== APP_KEY) return new Response("no", { status: 403 });
    assert.match(init.headers.authorization, /^SAPISIDHASH \d+_[0-9a-f]{40}$/);
    if (url === LISTS) {
      if (this.listStatus !== 200) return new Response("three@example.com", { status: this.listStatus });
      return Response.json({
        emailLists: [
          { reference: { listId: { value: "99" } }, members: [], memberCount: 0 },
          {
            reference: { developerId: { value: "11" }, listId: { value: "33" } },
            name: "Testers",
            members: this.members.map((emailAddress) => ({ emailAddress })),
            memberCount: this.members.length + this.extraCount,
          },
        ],
      });
    }
    assert.equal(url, `${LISTS}/33:update?updateMask=members`);
    const { reference, name, members } = JSON.parse(init.body);
    assert.equal(reference.listId.value, "33");
    assert.equal(name, "Testers");
    const emails = members.map((member) => member.emailAddress);
    this.saves.push(emails);
    if (this.refusesAll || emails.some((email) => this.refuses.has(email))) {
      return new Response(`bad: ${emails.at(-1)}`, { status: 400 });
    }
    if (this.onSave) return this.onSave(emails);
    this.members = emails;
    return Response.json({});
  }
}

let env;
let sessions;
let checks;
let logged;
let google;
let storage;
let sent;
let now;
let waiting;

/** A fresh object on the same storage, as after a restart. */
function restart() {
  const list = new TesterList(storage, env, {
    fetcher: google.fetch,
    clock: () => now,
    waitUntil: (promise) => waiting.push(promise),
  });
  sessions = { getByName: () => list };
}

beforeEach(() => {
  checks = [];
  logged = [];
  sent = [];
  waiting = [];
  now = NOW;
  google = new FakeGoogle();
  storage = localStorage();
  for (const level of ["error", "warn", "log", "info", "debug"]) {
    mock.method(console, level, (...parts) => logged.push(parts.join(" ")));
  }
  env = {
    ANDROID_JOIN_LIMIT: { limit: async () => ({ success: true }) },
    ANDROID_SESSION_TOKEN: TOKEN,
    ANDROID_SESSION_KEY: KEY,
    ANDROID_PLAY_LIST: "11/22/33",
    ANDROID_ALERT_TO: "owner@example.org",
    ANDROID_ALERT: { send: async (message) => void sent.push(message) },
    TURNSTILE_SECRET: "secret",
  };
  restart();
});

/** Every test ends with this: nothing logged or stored may hold an email or a cookie. */
afterEach(async () => {
  mock.restoreAll();
  await Promise.all(waiting);
  const kept = `${logged.join("\n")}${JSON.stringify([...storage.values])}`;
  assert.doesNotMatch(kept, /@example\.com|secret|old-page|new-page/);
  assert.doesNotMatch(JSON.stringify(sent), /@example\.com/);
});

const turnstile = async (url, init) => {
  const body = JSON.parse(init.body);
  checks.push({ url, ...body });
  return Response.json({ success: body.response === "good" });
};

async function call(method, path, { body, headers = {}, token } = {}) {
  const init = {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "CF-Connecting-IP": "203.0.113.7",
    },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers["Content-Type"] = "application/json";
  }
  Object.assign(init.headers, headers);
  const request = new Request(`https://niduslabs.dev/api/android-join${path}`, init);
  const response = await serveJoin(request, env, { sessions, fetcher: turnstile });
  await Promise.all(waiting);
  return { status: response.status, headers: response.headers, body: await response.json() };
}

const join = (email, options = {}) =>
  call("POST", "", { ...options, body: { email, turnstileToken: "good", ...options.extra } });
const load = (session = SESSION) => call("PUT", "/session", { token: TOKEN, body: session });
const status = async () => (await call("GET", "/session", { token: TOKEN })).body;
async function check() {
  await checkPlaySession(sessions);
  await Promise.all(waiting);
}

const ADDED = { state: "added" };
const LATER = { error: "later" };

describe("cleanEmail", () => {
  it("trims and lowercases", () =>
    assert.equal(cleanEmail("  Asha.R+x@Example.COM \n"), "asha.r+x@example.com"));
  it("refuses what isn't one address", () => {
    for (const value of [
      "",
      "asha",
      "asha@example",
      "a b@example.com",
      "a@b.com,c@d.com",
      "a@b..com",
      "<a@b.com>",
      "a\u0000@b.com",
      null,
      4,
      ["a@b.com"],
      `${"a".repeat(65)}@b.com`,
      `a@${"b".repeat(255)}.com`,
    ]) {
      assert.equal(cleanEmail(value), null, String(value));
    }
  });
});

describe("limitKey", () => {
  it("keeps IPv4 and groups IPv6 by its first half", () => {
    assert.equal(limitKey("203.0.113.7"), "203.0.113.7");
    assert.equal(limitKey("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
    assert.equal(limitKey("2001:db8::1"), "2001:db8:0:0");
    assert.equal(limitKey("::1"), "0:0:0:0");
    assert.equal(limitKey(null), "unknown");
  });
});

describe("the request", () => {
  it("refuses a bad email, a failed bot check, too many tries and an odd body", async () => {
    await load();
    const before = google.calls.length;
    assert.deepEqual((await join("asha@example")).body, { error: "email" });
    const bot = await join("asha@example.com", { extra: { turnstileToken: "bad" } });
    assert.equal(bot.status, 403);
    assert.deepEqual(bot.body, { error: "check" });
    assert.equal((await join("asha@example.com", { extra: { turnstileToken: undefined } })).status, 403);
    assert.equal((await call("POST", "", { body: [] })).status, 400);
    assert.equal((await join("asha@example.com", { headers: { "Content-Type": "text/plain" } })).status, 400);
    assert.equal((await join("asha@example.com", { extra: { more: "x".repeat(9000) } })).status, 400);
    env.ANDROID_JOIN_LIMIT.limit = async ({ key }) => ({ success: key !== "203.0.113.7" });
    const many = await join("asha@example.com");
    assert.equal(many.status, 429);
    assert.deepEqual(many.body, { error: "tries" });
    assert.equal(google.calls.length, before);
  });

  it("lets nobody in when the bot check has no secret", async () => {
    delete env.TURNSTILE_SECRET;
    assert.equal((await join("asha@example.com")).status, 403);
  });

  it("answers other methods and paths", async () => {
    assert.equal((await call("GET", "")).status, 405);
    assert.equal((await call("GET", "/pending", { token: TOKEN })).status, 404);
  });

  it("says later when the object can't be reached", async () => {
    sessions.getByName = () => {
      throw new Error("asha@example.com");
    };
    const { status: code, body } = await join("asha@example.com");
    assert.equal(code, 500);
    assert.deepEqual(body, LATER);
    await check();
    assert.equal(logged.length, 2);
  });
});

describe("the session", () => {
  it("looks like nothing to unknown callers", async () => {
    for (const method of ["GET", "PUT", "POST"]) {
      for (const token of [undefined, "wrong"]) {
        const { status: code, body } = await call(method, "/session", {
          token,
          body: method === "GET" ? undefined : SESSION,
        });
        assert.equal(code, 404);
        assert.deepEqual(body, { error: "missing" });
      }
    }
    delete env.ANDROID_SESSION_TOKEN;
    assert.equal((await call("GET", "/session", { token: "undefined" })).status, 404);
    assert.equal(storage.values.size, 0);
  });

  it("loads, reads once and answers the outcome and the count", async () => {
    assert.deepEqual(await status(), { state: "none", checkedAt: null, people: 0 });
    const { body } = await load();
    assert.deepEqual(body, { outcome: "ok", people: 4 });
    assert.equal(google.saves.length, 0);
    assert.equal(google.calls.filter(({ url }) => url === PAGE).length, 1);
    assert.deepEqual(await status(), { state: "ok", checkedAt: "2026-12-28T10:00:00.000Z", people: 4 });
  });

  it("refuses a session of the wrong shape", async () => {
    for (const session of [
      { ...SESSION, page: undefined },
      { ...SESSION, api: ["x"] },
      { ...SESSION, page: { SID: 4 } },
      { ...SESSION, page: { SID: "a; other=b" } },
      { ...SESSION, page: { "SID=1; b": "a" } },
      { ...SESSION, agent: "a\r\nX-Other: b" },
    ]) {
      assert.equal((await load(session)).status, 400);
    }
    assert.equal(storage.values.size, 0);
  });

  it("can't be read without the key", async () => {
    await load();
    env.ANDROID_SESSION_KEY = Buffer.alloc(32, 8).toString("base64");
    restart();
    const before = google.calls.length;
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    assert.equal((await status()).state, "stopped");
    assert.equal(google.calls.length, before);
    assert.equal(sent.length, 1);
  });

  it("isn't saved without a good key", async () => {
    for (const key of [undefined, "short", "not base64 !"]) {
      env.ANDROID_SESSION_KEY = key;
      assert.deepEqual((await load()).body, { outcome: "failed" });
      assert.equal(storage.values.size, 0);
    }
  });

  it("keeps the cookies Google renews, and only those it already has", async () => {
    google.cookies = ["SIDTS=new-page; Path=/; Secure", "OTHER=other; Path=/", "SAPISID=; Max-Age=0"];
    await load();
    google.cookies = [];
    restart();
    await check();
    const [page, , list] = google.calls.slice(-3);
    assert.equal(page.headers.cookie, "SAPISID=page-secret; SIDTS=new-page");
    assert.equal(list.headers.cookie, "SAPISID=page-secret; SIDTS=new-page; API=api-secret");
  });

  it("keeps renewed cookies when the visit fails too", async () => {
    await load();
    google.cookies = ["SIDTS=new-page"];
    google.pageStatus = 500;
    await check();
    await check();
    assert.match(google.calls.at(-1).headers.cookie, /SIDTS=new-page/);
  });
});

describe("adding", () => {
  beforeEach(() => load());

  it("adds a clean email and keeps everyone else", async () => {
    const { status: code, body, headers } = await join(" Asha@Example.com ");
    assert.equal(code, 200);
    assert.deepEqual(body, ADDED);
    assert.equal(headers.get("Cache-Control"), "no-store");
    assert.equal(checks[0].remoteip, "203.0.113.7");
    assert.deepEqual(google.members, [
      "one@example.com",
      "two@example.com",
      "three@example.com",
      "four@example.com",
      "asha@example.com",
    ]);
    assert.equal((await status()).people, 5);
  });

  it("counts someone already on the list as added, and saves nothing", async () => {
    google.members[1] = "Two@Example.com";
    assert.deepEqual((await join("two@example.com")).body, ADDED);
    assert.equal(google.saves.length, 0);
  });

  it("adds two people who join together", async () => {
    const answers = await Promise.all([join("a@example.com"), join("b@example.com")]);
    assert.deepEqual(
      answers.map(({ body }) => body),
      [ADDED, ADDED],
    );
    assert.equal(google.members.length, 6);
    assert.equal(google.mostBusy, 1);
  });

  it("refuses only the email Google won't take", async () => {
    google.refuses.add("bad@example.com");
    const { status: code, body } = await join("bad@example.com");
    assert.equal(code, 422);
    assert.deepEqual(body, { error: "refused" });
    assert.equal(google.saves.length, 2);
    assert.equal(google.saves[1].length, 4);
    assert.deepEqual((await join("asha@example.com")).body, ADDED);
    assert.equal(sent.length, 0);
  });

  it("doesn't blame the email when Google refuses everything", async () => {
    google.refusesAll = true;
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    assert.equal((await status()).state, "stopped");
    assert.equal(sent.length, 1);
    google.refusesAll = false;
    assert.deepEqual((await join("asha@example.com")).body, ADDED);
    assert.equal((await status()).state, "ok");
  });

  it("stops until a new session when someone goes missing", async () => {
    google.onSave = (emails) => {
      google.members = emails.slice(1);
      return Response.json({});
    };
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    google.onSave = null;
    google.members = ["one@example.com", ...google.members];
    await check();
    restart();
    assert.equal((await status()).state, "stopped");
    const saves = google.saves.length;
    assert.deepEqual((await join("b@example.com")).body, LATER);
    assert.equal(google.saves.length, saves);
    assert.equal(sent.length, 1);
    assert.deepEqual((await load()).body, { outcome: "ok", people: 5 });
    assert.deepEqual((await join("b@example.com")).body, ADDED);
  });

  it("stops when the new person isn't there after the save", async () => {
    google.onSave = () => Response.json({});
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    assert.equal((await status()).state, "stopped");
    google.onSave = null;
    assert.deepEqual((await join("asha@example.com")).body, LATER);
  });

  it("notices people lost by a save it couldn't read back", async () => {
    google.onSave = (emails) => {
      google.members = emails.slice(2);
      google.listStatus = 500;
      return Response.json({});
    };
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    google.listStatus = 200;
    google.onSave = null;
    restart();
    await check();
    assert.equal((await status()).state, "stopped");
    assert.match(sent[0].text, /missing/);
  });

  it("checks the list when a save has no clear answer", async () => {
    google.onSave = (emails) => {
      google.members = emails;
      return new Response("", { status: 502 });
    };
    assert.deepEqual((await join("asha@example.com")).body, ADDED);
    google.onSave = () => Promise.reject(new DOMException("asha@example.com", "TimeoutError"));
    assert.deepEqual((await join("b@example.com")).body, LATER);
    assert.equal((await status()).state, "ok");
  });

  it("stops on an empty, shrunk, full or miscounted list", async () => {
    const all = google.members;
    const odd = {
      empty: () => (google.members = []),
      shrunk: () => (google.members = all.slice(0, 1)),
      full: () => (google.members = Array.from({ length: MAX_TESTERS }, (_, i) => `p${i}@example.com`)),
      miscounted: () => (google.extraCount = 1),
    };
    for (const [name, make] of Object.entries(odd)) {
      make();
      assert.deepEqual((await join("asha@example.com")).body, LATER, name);
      assert.equal((await status()).state, "stopped", name);
      google.members = all;
      google.extraCount = 0;
      await load();
    }
    assert.equal(google.saves.length, 0);
    assert.deepEqual((await join("asha@example.com")).body, ADDED);
  });

  it("still lets people in who are on a full list", async () => {
    google.members = Array.from({ length: MAX_TESTERS }, (_, i) => `p${i}@example.com`);
    assert.deepEqual((await join("p7@example.com")).body, ADDED);
  });

  it("has no daily limit on new people", async () => {
    const many = 30;
    for (let i = 0; i < many; i += 1) assert.deepEqual((await join(`p${i}@example.com`)).body, ADDED);
    assert.equal(google.saves.length, many);
  });

  it("starts no save when its time is nearly up", async () => {
    google.answer = async function answer(url, init) {
      if (init.headers["x-goog-api-key"] === APP_KEY && url === LISTS) now += ADD_TIME_MS / 2;
      return FakeGoogle.prototype.answer.call(this, url, init);
    };
    const [first, second] = await Promise.all([join("a@example.com"), join("b@example.com")]);
    assert.deepEqual([first.body, second.body], [ADDED, LATER]);
    assert.equal(google.saves.length, 1);
  });
});

describe("a sign-out", () => {
  const signOuts = {
    "a redirect to sign in": () => (google.redirect = "https://accounts.google.com/ServiceLogin"),
    "a 401 from the list": () => (google.listStatus = 401),
  };
  for (const [name, signOut] of Object.entries(signOuts)) {
    it(`is noticed by ${name}, and no cookie leaves Google Play`, async () => {
      await load();
      signOut();
      await check();
      assert.equal((await status()).state, "signed-out");
      const calls = google.calls.length;
      assert.deepEqual((await join("asha@example.com")).body, LATER);
      assert.equal(google.calls.length, calls);
      const hosts = new Set(google.calls.map(({ host }) => host));
      assert.deepEqual([...hosts], ["play.google.com", "playconsoleapps-pa.clients6.google.com"]);
      google.redirect = null;
      google.listStatus = 200;
      assert.deepEqual((await load()).body, { outcome: "ok", people: 4 });
      assert.deepEqual((await join("asha@example.com")).body, ADDED);
    });
  }

  it("is the outcome of loading a session that's already out", async () => {
    const { SAPISID, ...page } = SESSION.page;
    assert.ok(SAPISID);
    assert.deepEqual((await load({ ...SESSION, page })).body, { outcome: "signed-out", people: 0 });
  });

  it("is over when a later check gets in", async () => {
    await load();
    google.redirect = "https://accounts.google.com/";
    await check();
    google.redirect = null;
    await check();
    assert.equal((await status()).state, "ok");
  });
});

describe("renewing the sign-in", () => {
  const renew = () => renewPlaySession(sessions);
  const renewals = () => google.calls.filter(({ url }) => url === RENEW);

  it("keeps the fresh cookie and uses it from then on", async () => {
    await load();
    google.cookies = ["SIDTS=new-page; Path=/; Secure"];
    await renew();
    google.cookies = [];
    await renew();
    assert.deepEqual(logged, ["play-list renewal fresh", "play-list renewal nothing new"]);
    assert.equal(renewals().length, 2);
    restart();
    await check();
    assert.match(google.calls.at(-1).headers.cookie, /SIDTS=new-page/);
  });

  it("sends only the cookies Google's sites share", async () => {
    await load({ ...SESSION, page: { ...SESSION.page, PLAY: "play-secret" } });
    await renew();
    assert.equal(renewals()[0].headers.cookie, "SAPISID=page-secret; SIDTS=old-page");
  });

  it("only logs a failure, and leaves the rest to the hourly check", async () => {
    await load();
    google.renewStatus = 401;
    for (let i = 0; i <= MAX_FAILED_CHECKS; i += 1) await renew();
    assert.ok(logged.some((line) => line.includes("renew 401")));
    assert.equal((await status()).state, "ok");
    assert.equal(sent.length, 0);
  });

  it("does nothing without a session or after a sign-out", async () => {
    await renew();
    await load();
    google.redirect = "https://accounts.google.com/";
    await check();
    await renew();
    assert.equal(renewals().length, 0);
  });

  it("runs on its own schedule", () => {
    const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
    const [, hourly] = /HOURLY_CHECK = "([^"]+)"/.exec(read("../src/worker.js"));
    const schedules = [...read("../cloudflare.config.ts").matchAll(/schedule: "([^"]+)"/g)].map(([, cron]) => cron);
    assert.deepEqual(schedules, [hourly, "*/10 * * * *"]);
  });
});

describe("the hourly check and the alert", () => {
  it("does nothing before a session is loaded", async () => {
    await check();
    assert.equal(google.calls.length, 0);
    assert.deepEqual((await join("asha@example.com")).body, LATER);
    assert.equal((await status()).state, "none");
    assert.equal(sent.length, 0);
  });

  it("alerts at most once a day, with what happened and what to run", async () => {
    await load();
    google.redirect = "https://accounts.google.com/";
    for (let hour = 0; hour < 24; hour += 1) {
      await check();
      now += HOUR;
    }
    assert.equal(sent.length, 1);
    await check();
    assert.equal(sent.length, 2);
    assert.equal(sent[0].to, "owner@example.org");
    assert.match(sent[0].from.email, /@niduslabs\.dev$/);
    assert.match(sent[0].text, /signed the tester account out/);
    assert.match(sent[0].text, /play-session -- open\n[^]*Quit that Firefox[^]*play-session -- copy\n/);
  });

  it("alerts again the same day once a new session has worked", async () => {
    const signedOut = "https://accounts.google.com/";
    const working = google.redirect;
    await load();
    google.redirect = signedOut;
    await check();
    assert.equal(sent.length, 1);
    await load();
    await check();
    assert.equal(sent.length, 1, "a session that doesn't work changes nothing");
    google.redirect = working;
    await load();
    google.redirect = signedOut;
    await check();
    assert.equal(sent.length, 2);
  });

  it("tries the alert again when sending failed", async () => {
    await load();
    google.redirect = "https://accounts.google.com/";
    const { send } = env.ANDROID_ALERT;
    env.ANDROID_ALERT.send = async () => {
      throw Object.assign(new Error("owner@example.org"), { code: "E_RECIPIENT_NOT_ALLOWED" });
    };
    await check();
    assert.ok(logged.some((line) => line.includes("E_RECIPIENT_NOT_ALLOWED")));
    assert.ok(!logged.join().includes("owner@"));
    env.ANDROID_ALERT.send = send;
    await check();
    assert.equal(sent.length, 1);
  });

  it("stops after a few failed checks in a row, and starts again by itself", async () => {
    await load();
    google.pageStatus = 500;
    for (let i = 1; i < MAX_FAILED_CHECKS; i += 1) await check();
    assert.equal((await status()).state, "ok");
    assert.equal(sent.length, 0);
    await check();
    assert.equal((await status()).state, "stopped");
    assert.equal(sent.length, 1);
    google.pageStatus = 200;
    await check();
    assert.equal((await status()).state, "ok");
  });
});

describe("the page", () => {
  const html = readFileSync(new URL("../dist/public/splito/android.html", import.meta.url), "utf8");
  const headers = readFileSync(new URL("../dist/public/_headers", import.meta.url), "utf8");
  const block = headers.split("\n\n").find((part) => part.includes("\n/splito/android\n")) ?? "";

  it("has no inline styles or scripts, and stays out of search", () => {
    assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=/);
    assert.ok([...html.matchAll(/<script\b[^>]*>/g)].every(([tag]) => tag.includes(" src=")));
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(block, /X-Robots-Tag: noindex/);
  });

  it("has the site's policy plus the bot check", () => {
    const policies = [...headers.matchAll(/^ {2}Content-Security-Policy: (.+)$/gm)].map(
      ([, policy]) => policy,
    );
    assert.equal(policies.length, 2);
    const check = "https://challenges.cloudflare.com";
    assert.match(block, /! Content-Security-Policy/);
    assert.equal(policies[1].replace(` ${check};`, ";").replace(` frame-src ${check};`, ""), policies[0]);
  });

  it("is linked under both Google Play badges on Splito's page", () => {
    const splito = readFileSync(new URL("../dist/public/splito/index.html", import.meta.url), "utf8");
    assert.equal(splito.split('href="/splito/android"').length - 1, 2);
  });

  it("links the test itself", () =>
    assert.ok(html.includes('href="https://play.google.com/apps/testing/dev.niduslabs.splito"')));
});

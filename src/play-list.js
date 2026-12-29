/**
 * Adds people to Splito's tester list on Google Play, with the session of a
 * separate Google account that manages the list. Google has no public API for
 * this, so these are the calls Play Console's own page makes.
 *
 * Saving replaces the whole list, so one add runs at a time and each save is
 * read back. Emails, cookies and Google's error texts are never logged or
 * stored, except the cookies, encrypted.
 */

/** Google's limit for one tester list. */
export const MAX_TESTERS = 2000;
/** The time one add gets, waiting for its turn included. */
export const ADD_TIME_MS = 25_000;
/** Failed hourly checks in a row before it counts as stopped. */
export const MAX_FAILED_CHECKS = 3;

/** A list that lost more than this share of its people since the last read was probably misread. */
const MAX_LOSS = 0.5;
const DAY_MS = 24 * 60 * 60 * 1000;
const CALL_TIME_MS = 10_000;
/** A call gets at least this long, so the read after a save still runs when time is short. */
const MIN_CALL_TIME_MS = 3_000;
/** No save starts with less time than this left. */
const SAVE_NEEDS_MS = 8_000;
const MAX_REDIRECTS = 5;
const ORIGIN = "https://play.google.com";
const API = "https://playconsoleapps-pa.clients6.google.com/v1/developers";
/** Where a browser renews the short-lived cookies that go with a Google sign-in. */
const RENEW = "https://accounts.google.com/RotateCookies";
/** What Google expects there from a page without its own renewal token. */
const RENEW_BODY = '[000,"-0000000000000000000"]';
const ALERT_FROM = { email: "splito-alerts@niduslabs.dev", name: "Splito Android test" };

/** What an alert says for each problem. */
const PROBLEMS = {
  "signed-out": "Google signed the tester account out.",
  "session-unreadable": "The saved Google session can’t be read. Its key may have changed.",
  "people-missing":
    "Someone was missing from the tester list after a save. Check the list in Play Console before loading a new session.",
  "list-missing": "The tester list wasn’t found.",
  "list-odd": "Google’s answer about the tester list didn’t add up.",
  "list-empty": "The tester list came back empty.",
  "list-shrank": "The tester list lost over half its people.",
  "list-full": "The tester list is full.",
  "saves-refused": "Google refuses every save, even an unchanged list.",
  unreachable: `The tester list couldn’t be read ${MAX_FAILED_CHECKS} hours in a row.`,
};

/** A failure whose message is ours, so it can be logged. */
class Known extends Error {}

/** A problem Jatin has to look at. The message is a key of `PROBLEMS`. */
class Stop extends Known {}

/** What a log may say about an error. Any other message could hold an email. */
const reasonFor = (error) => (error instanceof Known ? error.message : (error?.name ?? "unknown"));

const same = (email) => email.trim().toLowerCase();
const cookieHeader = (jar) =>
  Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** The key from `ANDROID_SESSION_KEY`: 32 random bytes in base64. */
function sessionKey(secret) {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(secret ?? "")) {
    throw new Known("ANDROID_SESSION_KEY isn't 32 bytes in base64");
  }
  const bytes = fromBase64(secret);
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encrypt(value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const text = new TextEncoder().encode(JSON.stringify(value));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sessionKey(secret), text);
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

async function decrypt({ iv, data }, secret) {
  const text = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv) },
    await sessionKey(secret),
    fromBase64(data),
  );
  return JSON.parse(new TextDecoder().decode(text));
}

/** One visit to Google with a session. Cookies Google renews are changed in `session`. */
class Visit {
  renewed = false;
  #session;
  #ids;
  #fetcher;
  #clock;
  #deadline;
  #key;

  constructor(session, { ids, fetcher, clock, deadline }) {
    const [, developer, app, list] = /^(\d+)\/(\d+)\/(\d+)$/.exec(ids ?? "") ?? [];
    if (!list) throw new Known("ANDROID_PLAY_LIST isn't developer/app/list");
    this.#session = session;
    this.#ids = { developer, app, list };
    this.#fetcher = fetcher;
    this.#clock = clock;
    this.#deadline = deadline;
  }

  timeLeft() {
    return this.#deadline - this.#clock();
  }

  async #fetch(url, jar, options = {}) {
    const reply = await this.#fetcher(url, {
      ...options,
      headers: { cookie: cookieHeader(jar), "user-agent": this.#session.agent, ...options.headers },
      // Followed by hand, so the cookies never go to another site.
      redirect: "manual",
      signal: AbortSignal.timeout(Math.max(MIN_CALL_TIME_MS, Math.min(CALL_TIME_MS, this.timeLeft()))),
    });
    this.#renew(reply);
    return reply;
  }

  /** Keeps the cookies Google renewed. Only names already held change, and a deleted cookie keeps its old value. */
  #renew(reply) {
    for (const line of reply.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      const deleted = attributes.some((attribute) => /^\s*max-age=(0|-\d+)\s*$/i.test(attribute));
      if (!value || value === "EXPIRED" || deleted) continue;
      for (const jar of [this.#session.page, this.#session.api]) {
        if (!Object.hasOwn(jar, name) || jar[name] === value) continue;
        jar[name] = value;
        this.renewed = true;
      }
    }
  }

  /** Asks Google for fresh short-lived cookies and tells whether they came. Without this a session ends in about 2 hours. */
  async renew() {
    const { page, api } = this.#session;
    // Both sites get Google's shared cookies, so these are the ones another Google site may see.
    const shared = Object.fromEntries(Object.entries(page).filter(([name]) => Object.hasOwn(api, name)));
    const reply = await this.#fetch(RENEW, shared, {
      method: "POST",
      headers: { "content-type": "application/json", origin: new URL(RENEW).origin },
      body: RENEW_BODY,
    });
    await reply.body?.cancel();
    if (!reply.ok) throw new Known(`renew ${reply.status}`);
    return Object.keys(shared).some((name) => name.endsWith("SIDTS") && page[name] !== shared[name]);
  }

  /** Play Console's page, which holds the app keys its own calls use. */
  async #page() {
    let url = `${ORIGIN}/console/u/0/developers/${this.#ids.developer}/app/${this.#ids.app}/app-dashboard`;
    for (let step = 0; step <= MAX_REDIRECTS; step += 1) {
      const reply = await this.#fetch(url, this.#session.page);
      const next = reply.headers.get("location");
      if (!next) {
        if (!reply.ok) throw new Known(`console ${reply.status}`);
        return reply.text();
      }
      await reply.body?.cancel();
      url = new URL(next, url).href;
      if (new URL(url).origin !== ORIGIN) throw new Stop("signed-out");
    }
    throw new Known("console redirects");
  }

  async #call(key, path = "", options = {}) {
    const seconds = Math.floor(this.#clock() / 1000);
    const digest = await crypto.subtle.digest(
      "SHA-1",
      new TextEncoder().encode(`${seconds} ${this.#session.page.SAPISID} ${ORIGIN}`),
    );
    const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return this.#fetch(`${API}/${this.#ids.developer}/emaillists${path}`, this.#session.api, {
      ...options,
      headers: {
        origin: ORIGIN,
        authorization: `SAPISIDHASH ${seconds}_${hash}`,
        "x-goog-api-key": key,
        "x-goog-authuser": "0",
        ...options.headers,
      },
    });
  }

  /** Google's record of the list. */
  async read() {
    if (!this.#session.page.SAPISID) throw new Stop("signed-out");
    const keys = this.#key ? [this.#key] : new Set((await this.#page()).match(/AIza[\w-]{35}/g));
    let status = "no app key";
    let signedOut = false;
    // The page holds several of Google's app keys. Only Play Console's own can read the list.
    for (const key of keys) {
      const reply = await this.#call(key);
      if (reply.ok) {
        this.#key = key;
        const { emailLists } = await reply.json();
        const list = emailLists?.find((each) => each.reference?.listId?.value === this.#ids.list);
        if (!list) throw new Stop("list-missing");
        return list;
      }
      await reply.body?.cancel();
      status = reply.status;
      signedOut ||= status === 401;
    }
    if (signedOut) throw new Stop("signed-out");
    throw new Known(`read ${status}`);
  }

  /** Saves `members` as the whole list. False when Google won't take them (a 400). */
  async save(list, members) {
    const reply = await this.#call(this.#key, `/${this.#ids.list}:update?updateMask=members`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reference: list.reference, name: list.name, members }),
    });
    await reply.body?.cancel();
    if (reply.ok) return true;
    if (reply.status === 400) return false;
    if (reply.status === 401) throw new Stop("signed-out");
    throw new Known(`save ${reply.status}`);
  }
}

/**
 * The Google session and the tester list. `storage` is a Durable Object's:
 * - `cookies`: the session, encrypted
 * - `state`: how the last read went, and the list's size then
 * - `alertedAt`: when the last alert was sent
 */
export class TesterList {
  #storage;
  #env;
  #fetcher;
  #clock;
  #waitUntil;
  #last = Promise.resolve();

  constructor(
    storage,
    env,
    { fetcher = (url, init) => fetch(url, init), clock = Date.now, waitUntil = () => {} } = {},
  ) {
    this.#storage = storage;
    this.#env = env;
    this.#fetcher = fetcher;
    this.#clock = clock;
    this.#waitUntil = waitUntil;
  }

  /** Adds one person. Gives "added" (also when they were on the list already), "refused" or "later". */
  add(email) {
    const deadline = this.#clock() + ADD_TIME_MS;
    return this.#inTurn("later", async () => {
      const { status, needsSession } = await this.#state();
      if (status === "signed-out" || needsSession || deadline - this.#clock() < SAVE_NEEDS_MS) return "later";
      const { answer } = await this.#visit(deadline, (visit) => this.#addWith(visit, email));
      this.#alertIfStopped();
      return answer ?? "later";
    });
  }

  /** Reads the list once. Keeps the session fresh and notices a sign-out. */
  check() {
    return this.#inTurn(undefined, async () => {
      const { problem } = await this.#visit(this.#clock() + ADD_TIME_MS, (visit) => this.#read(visit));
      if (problem === "failed") {
        const failures = (await this.#state()).failures + 1;
        await this.#setState({ failures });
        if (failures >= MAX_FAILED_CHECKS) await this.#stop("unreachable");
      }
      this.#alertIfStopped();
    });
  }

  /** Renews the session's short-lived cookies. A failure is only logged: the hourly check decides what's wrong. */
  renew() {
    return this.#inTurn(undefined, async () => {
      const { status } = await this.#state();
      if (status === "none" || status === "signed-out") return;
      const { answer } = await this.#visit(this.#clock() + ADD_TIME_MS, (visit) => visit.renew());
      if (answer !== undefined) console.log("play-list renewal", answer ? "fresh" : "nothing new");
    });
  }

  /** Replaces the session, which clears a stop, and reads the list once with it. */
  load(session) {
    return this.#inTurn({ outcome: "failed" }, async () => {
      await this.#storage.put("cookies", await encrypt(session, this.#env.ANDROID_SESSION_KEY));
      await this.#storage.delete("state");
      const { problem } = await this.#visit(this.#clock() + ADD_TIME_MS, (visit) => this.#read(visit));
      const { status, people } = await this.#state();
      // The next problem is a new one, so it may send an email at once.
      if (!problem && status === "ok") await this.#storage.delete("alertedAt");
      return { outcome: problem === "failed" ? "failed" : status, people };
    });
  }

  /** What the owner can see: ok, signed-out, stopped or none, the last answer's time and the list's size. */
  async status() {
    const { status, checkedAt, people } = await this.#state();
    return { state: status, checkedAt: checkedAt && new Date(checkedAt).toISOString(), people };
  }

  /** Runs jobs one after another. A job that fails gives `fallback`. */
  #inTurn(fallback, job) {
    const run = this.#last.then(job).catch((error) => {
      console.error("play-list failed", reasonFor(error));
      return fallback;
    });
    this.#last = run;
    return run;
  }

  async #state() {
    return {
      status: "none",
      reason: null,
      checkedAt: null,
      people: 0,
      // The list can't be shorter than this at the next read: a save ran and wasn't read back yet.
      atLeast: 0,
      failures: 0,
      needsSession: false,
      ...(await this.#storage.get("state")),
    };
  }

  async #setState(changes) {
    await this.#storage.put("state", { ...(await this.#state()), ...changes });
  }

  async #stop(reason) {
    console.error("play-list stopped", reason);
    const { needsSession } = await this.#state();
    // After lost people, no other problem or good read may turn adding back on.
    if (needsSession) return;
    await this.#setState({
      status: reason === "signed-out" ? "signed-out" : "stopped",
      reason,
      ...(reason === "unreachable" ? {} : { checkedAt: this.#clock() }),
      needsSession: reason === "people-missing",
    });
  }

  /** Runs `job` with the saved session, then saves the cookies Google renewed. Gives its answer or the problem. */
  async #visit(deadline, job) {
    const cookies = await this.#storage.get("cookies");
    if (!cookies) return { problem: "none" };
    let session;
    try {
      session = await decrypt(cookies, this.#env.ANDROID_SESSION_KEY);
    } catch {
      await this.#stop("session-unreadable");
      return { problem: "stopped" };
    }
    let visit;
    try {
      visit = new Visit(session, {
        ids: this.#env.ANDROID_PLAY_LIST,
        fetcher: this.#fetcher,
        clock: this.#clock,
        deadline,
      });
      return { answer: await job(visit) };
    } catch (error) {
      if (error instanceof Stop) {
        await this.#stop(error.message);
        return { problem: "stopped" };
      }
      console.error("play-list visit failed", reasonFor(error));
      return { problem: "failed" };
    } finally {
      if (visit?.renewed) {
        await this.#storage.put("cookies", await encrypt(session, this.#env.ANDROID_SESSION_KEY));
      }
    }
  }

  /** Reads the list and stops on one that can't be right. */
  async #read(visit) {
    const list = await visit.read();
    const members = list.members ?? [];
    const { people, atLeast, needsSession } = await this.#state();
    if (!Array.isArray(members) || members.some((member) => typeof member?.emailAddress !== "string")) {
      throw new Stop("list-odd");
    }
    if (members.length < atLeast) throw new Stop("people-missing");
    if (members.length !== (list.memberCount ?? 0)) throw new Stop("list-odd");
    if (members.length === 0) throw new Stop("list-empty");
    if (members.length < people * (1 - MAX_LOSS)) throw new Stop("list-shrank");
    await this.#setState({
      ...(needsSession ? {} : { status: "ok", reason: null }),
      checkedAt: this.#clock(),
      people: members.length,
      atLeast: 0,
      failures: 0,
    });
    return { ...list, members };
  }

  async #addWith(visit, email) {
    const before = await this.#read(visit);
    const has = (list, address) => list.members.some((member) => same(member.emailAddress) === same(address));
    if (has(before, email)) return "added";
    if (before.members.length >= MAX_TESTERS) throw new Stop("list-full");

    if (visit.timeLeft() < SAVE_NEEDS_MS) return "later";

    // Written before the save, so a save that is cut off is still checked.
    await this.#setState({ atLeast: before.members.length });
    let answer = "added";
    try {
      if (!(await visit.save(before, [...before.members, { emailAddress: email }]))) {
        answer = "refused";
        // If the same list as before is refused too, the problem is the request, not this email.
        if (!(await visit.save(before, before.members))) throw new Stop("saves-refused");
      }
    } catch (error) {
      if (error instanceof Stop) throw error;
      // No clear answer from Google. The read below shows whether the save went through.
      console.error("play-list save failed", reasonFor(error));
      answer = answer === "refused" ? "later" : "unsure";
    }

    const after = await this.#read(visit);
    const now = new Set(after.members.map((member) => same(member.emailAddress)));
    if (before.members.some((member) => !now.has(same(member.emailAddress))))
      throw new Stop("people-missing");
    if (answer === "unsure") return now.has(same(email)) ? "added" : "later";
    if (answer === "added" && !now.has(same(email))) throw new Stop("people-missing");
    return answer;
  }

  /** Emails Jatin when adding is off, at most once a day until a new session works. Doesn't hold up the answer. */
  #alertIfStopped() {
    this.#waitUntil(
      this.#alert().catch((error) =>
        console.error("play-list alert failed", error?.code ?? reasonFor(error)),
      ),
    );
  }

  async #alert() {
    const { status, reason } = await this.#state();
    if (status === "ok" || status === "none") return;
    const now = this.#clock();
    const alertedAt = await this.#storage.get("alertedAt");
    if (alertedAt !== undefined && now - alertedAt < DAY_MS) return;
    if (!this.#env.ANDROID_ALERT_TO) throw new Known("ANDROID_ALERT_TO isn't set");
    // Written first, so two problems at once send one email. Taken back if sending fails.
    await this.#storage.put("alertedAt", now);
    try {
      await this.#env.ANDROID_ALERT.send({
        to: this.#env.ANDROID_ALERT_TO,
        from: ALERT_FROM,
        subject: "Splito’s Android join page can’t add people",
        text: `${PROBLEMS[reason]}

The page tells people to try again later.

To sign in again, on your Mac:
1. Run: scripts run play-session -- open
2. Sign in with the testers account and check Splito opens in Play Console.
3. Quit that Firefox.
4. Run: scripts run play-session -- copy
`,
      });
    } catch (error) {
      await (alertedAt === undefined
        ? this.#storage.delete("alertedAt")
        : this.#storage.put("alertedAt", alertedAt));
      throw error;
    }
  }
}

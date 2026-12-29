/**
 * The API behind /splito/android: adds a person to Google Play's tester list
 * and takes the Google session that does it. Emails are passed to Google and
 * never stored, logged or put in an answer.
 */
export const JOIN_API = "/api/android-join";
export const SESSION_API = `${JOIN_API}/session`;

const MAX_BODY_BYTES = 8 * 1024;
const MAX_SESSION_BYTES = 64 * 1024;
const MAX_EMAIL_LENGTH = 254;
const MAX_TOKEN_LENGTH = 2048;
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const SITEVERIFY_TIMEOUT_MS = 10_000;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const COOKIE_NAME = /^[\w!#$%&'*+.^`|~-]+$/;
/** Printable ASCII without a semicolon, so a value can't add a cookie or a header. */
const COOKIE_VALUE = /^[\x20-\x3a\x3c-\x7e]*$/;
const USER_AGENT = /^[\x20-\x7e]{1,512}$/;

/** The status each answer from the list goes out with. */
const REPLIES = {
  added: [{ state: "added" }, 200],
  refused: [{ error: "refused" }, 422],
  later: [{ error: "later" }, 503],
};

const json = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });

/** The one object that holds the session and changes the list. `sessions` is the `PlaySession` class's namespace. */
const playSession = (sessions) => sessions.getByName("play");

/** Trims and lowercases an email. Gives null for anything that isn't one. */
export function cleanEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= MAX_EMAIL_LENGTH && EMAIL.test(email) ? email : null;
}

/** An IPv6 home gets a whole /64, so its addresses share one limit. */
export function limitKey(ip) {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? [] : Array(Math.max(0, 8 - start.length - end.length)).fill("0");
  return [...start, ...zeros, ...end].slice(0, 4).join(":");
}

/** The JSON object a request holds, or null when it's too big or isn't one. */
async function readBody(request, maxBytes = MAX_BODY_BYTES) {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return null;
  if (Number(request.headers.get("Content-Length") ?? 0) > maxBytes) return null;
  try {
    const text = await request.text();
    if (text.length > maxBytes) return null;
    const body = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/** Compares two secrets in the same time whether or not they match. */
async function sameSecret(given, expected) {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all(
    [given, expected].map(
      async (value) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))),
    ),
  );
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ b[i];
  return difference === 0;
}

/** Whether a request carries the session's token. No token set means nobody gets in. */
async function isOwner(request, env) {
  const [, given] = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "") ?? [];
  return Boolean(env.ANDROID_SESSION_TOKEN && given) && sameSecret(given, env.ANDROID_SESSION_TOKEN);
}

/** Asks Cloudflare whether the page's bot check passed. Any failure counts as no. */
async function passedBotCheck(token, ip, env, fetcher) {
  if (!env.TURNSTILE_SECRET || typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    return false;
  }
  try {
    const response = await fetcher(SITEVERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: env.TURNSTILE_SECRET,
        response: token,
        remoteip: ip ?? undefined,
      }),
      signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
    });
    return response.ok && (await response.json()).success === true;
  } catch {
    return false;
  }
}

async function join(request, env, { sessions, fetcher }) {
  const ip = request.headers.get("CF-Connecting-IP");
  const { success } = await env.ANDROID_JOIN_LIMIT.limit({ key: limitKey(ip) });
  if (!success) return json({ error: "tries" }, 429);

  const body = await readBody(request);
  if (!body) return json({ error: "later" }, 400);
  const email = cleanEmail(body.email);
  if (!email) return json({ error: "email" }, 400);
  if (!(await passedBotCheck(body.turnstileToken, ip, env, fetcher))) return json({ error: "check" }, 403);

  return json(...REPLIES[await playSession(sessions).add(email)]);
}

const isJar = (jar) =>
  Boolean(jar) &&
  typeof jar === "object" &&
  !Array.isArray(jar) &&
  Object.entries(jar).every(
    ([name, value]) => COOKIE_NAME.test(name) && typeof value === "string" && COOKIE_VALUE.test(value),
  );

/** Takes a new session (PUT) or tells how the current one is doing (GET). Anyone else gets a 404. */
async function session(request, env, sessions) {
  if (!(await isOwner(request, env))) return json({ error: "missing" }, 404);
  if (request.method === "GET") return json(await playSession(sessions).status());
  if (request.method !== "PUT") return json({ error: "method" }, 405, { Allow: "GET, PUT" });
  const { page, api, agent } = (await readBody(request, MAX_SESSION_BYTES)) ?? {};
  if (!isJar(page) || !isJar(api) || typeof agent !== "string" || !USER_AGENT.test(agent)) {
    return json({ error: "shape" }, 400);
  }
  return json(await playSession(sessions).load({ page, api, agent }));
}

/** Whether a path belongs to this API. */
export const isJoinPath = (pathname) => pathname === JOIN_API || pathname.startsWith(`${JOIN_API}/`);

/** Answers one API request. An unexpected failure is logged by its name only, never with what was sent. */
export async function serveJoin(request, env, { sessions, fetcher = fetch }) {
  try {
    const { pathname } = new URL(request.url);
    if (pathname === SESSION_API) return await session(request, env, sessions);
    if (pathname !== JOIN_API) return json({ error: "missing" }, 404);
    if (request.method !== "POST") return json({ error: "method" }, 405, { Allow: "POST" });
    return await join(request, env, { sessions, fetcher });
  } catch (error) {
    console.error("android-join failed", error?.name ?? "unknown");
    return json({ error: "later" }, 500);
  }
}

/** The hourly job: one read of the list. */
export async function checkPlaySession(sessions) {
  try {
    await playSession(sessions).check();
  } catch (error) {
    console.error("android-join check failed", error?.name ?? "unknown");
  }
}

/** The job every 10 minutes: keeps the Google sign-in from running out. */
export async function renewPlaySession(sessions) {
  try {
    await playSession(sessions).renew();
  } catch (error) {
    console.error("android-join renewal failed", error?.name ?? "unknown");
  }
}

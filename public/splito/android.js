/**
 * The Android join page. The slip is in one of two states (`data-state`): form and added. Join runs the bot check, then
 * waits while the server adds the person to Google's list. The button says so until the answer is in.
 */
(() => {
  const API = "/api/android-join";
  /** Cloudflare's public test key. The real one works only on niduslabs.dev. */
  const LOCAL_SITE_KEY = "1x00000000000000000000BB";
  const CHECK_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const CHECK_TIMEOUT = 20_000;
  /** Longer than the server takes at most: its bot check, then its calls to Google. */
  const ADD_TIMEOUT = 50_000;
  const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
  const LINES = {
    hint: "The Google account on your phone.",
    email: "Check your email address.",
    refused: "Google didn’t accept this email.",
    later: "Couldn’t add you right now. Try again later.",
    tries: "Too many tries. Try again later.",
  };

  const paper = document.querySelector(".paper");
  const toGoogle = document.querySelector(".view-added .go");
  const TEST_LINK = toGoogle.href;
  const form = document.querySelector(".view-form");
  const field = document.querySelector("#email");
  const line = document.querySelector("#line");
  const word = form.querySelector(".word");

  let sending = false;
  function say(key) {
    line.classList.toggle("is-bad", key !== "hint");
    line.querySelector("span").textContent = LINES[key];
    if (key === "email" || key === "refused") field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  /** Shows a state. Focus follows to its heading, unless the person is on a link further down. */
  function show(state) {
    const focused = document.activeElement;
    const follows = !focused || focused === document.body || focused.closest(".top");
    paper.dataset.state = state;
    if (follows) paper.querySelector(`.view-${state} h2`)?.focus({ preventScroll: true });
  }

  function setSending(on) {
    sending = on;
    form.classList.toggle("is-sending", on);
    field.readOnly = on;
    form.querySelector(".go").setAttribute("aria-disabled", String(on));
    word.textContent = on ? "Adding you" : "Join";
  }

  let checkScript;
  /** Loads the bot check once, when the person starts on the form. A failed load can be tried again. */
  function loadCheck() {
    checkScript ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = CHECK_SCRIPT;
      script.onload = resolve;
      script.onerror = () => {
        checkScript = undefined;
        script.remove();
        reject(new Error("check"));
      };
      document.head.append(script);
    });
    return checkScript;
  }

  let widget;
  let settle = { resolve() {}, reject() {} };
  /** Runs the bot check and gives its one-time token. */
  function runCheck() {
    const token = new Promise((resolve, reject) => {
      settle = { resolve, reject };
    });
    const fail = () => {
      settle.reject(new Error("check"));
      return true;
    };
    setTimeout(settle.reject, CHECK_TIMEOUT, new Error("check"));
    loadCheck()
      .then(() => {
        if (widget === undefined) {
          widget = window.turnstile.render(form.querySelector(".check"), {
            sitekey: location.hostname === "localhost" ? LOCAL_SITE_KEY : form.dataset.sitekey,
            execution: "execute",
            callback: (value) => settle.resolve(value),
            "error-callback": fail,
            "timeout-callback": fail,
          });
        } else {
          window.turnstile.reset(widget);
        }
        window.turnstile.execute(widget);
      })
      .catch(fail);
    return token;
  }

  async function join() {
    const email = field.value.trim().toLowerCase();
    if (!EMAIL.test(email)) {
      say("email");
      field.focus();
      return;
    }
    say("hint");
    setSending(true);
    try {
      const turnstileToken = await runCheck();
      const reply = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken }),
        signal: AbortSignal.timeout(ADD_TIMEOUT),
      });
      const { state, error } = await reply.json();
      if (state === "added") {
        for (const mail of document.querySelectorAll(".mail")) mail.textContent = email;
        // Opens Google's page in this account, or asks them to sign in with it.
        toGoogle.href = `https://accounts.google.com/AccountChooser?${new URLSearchParams({ Email: email, continue: TEST_LINK })}`;
        show("added");
        return;
      }
      // A failed bot check has no words of its own.
      say(["email", "refused", "tries"].includes(error) ? error : "later");
      if (error === "email" || error === "refused") field.focus();
    } catch {
      say("later");
    } finally {
      setSending(false);
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!sending) join();
  });
  field.addEventListener("focus", () => loadCheck().catch(() => {}), { once: true });

  form
    .closest(".top")
    .querySelector(".change")
    .addEventListener("click", () => {
      say("hint");
      paper.dataset.state = "form";
      field.focus();
    });
})();

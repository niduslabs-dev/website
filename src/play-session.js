import { DurableObject } from "cloudflare:workers";

import { TesterList } from "./play-list.js";

/** The one Durable Object behind the Android join page. Everything it does is in `TesterList`. */
export class PlaySession extends DurableObject {
  #list = new TesterList(this.ctx.storage, this.env, {
    waitUntil: (promise) => this.ctx.waitUntil(promise),
  });

  add(email) {
    return this.#list.add(email);
  }

  check() {
    return this.#list.check();
  }

  renew() {
    return this.#list.renew();
  }

  load(session) {
    return this.#list.load(session);
  }

  status() {
    return this.#list.status();
  }
}

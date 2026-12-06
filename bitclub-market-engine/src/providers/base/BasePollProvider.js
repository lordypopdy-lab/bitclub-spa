"use strict";

const EventEmitter = require("events");
const axios = require("axios");
const { createBackoff } = require("../../utils/backoff");
const logger = require("../../utils/logger");

/**
 * Resilient REST polling provider (stocks, tradfi, onchain).
 * Failures back off exponentially and never propagate out of the provider.
 */
class BasePollProvider extends EventEmitter {
  constructor({ name, intervalMs = 15000, timeoutMs = 10000 }) {
    super();
    this.name = name;
    this.intervalMs = intervalMs;
    this.log = logger.scoped(name);
    this.backoff = createBackoff({ base: intervalMs, max: intervalMs * 10 });
    this.http = axios.create({ timeout: timeoutMs });
    this.stopped = false;
    this.timeout = null;
  }

  start() {
    this.stopped = false;
    this.tick();
  }

  stop() {
    this.stopped = true;
    if (this.timeout) clearTimeout(this.timeout);
  }

  async tick() {
    if (this.stopped) return;
    let delay = this.intervalMs;
    try {
      await this.poll();
      this.backoff.reset();
      this.emit("status", { provider: this.name, connected: true });
    } catch (err) {
      delay = this.backoff.next();
      this.log.warn(`poll failed (${err.message}) — retry in ${delay}ms`);
      this.emit("status", { provider: this.name, connected: false });
    }
    if (this.stopped) return;
    this.timeout = setTimeout(() => this.tick(), delay);
  }

  publishRow(bucket, row) {
    this.emit("row", { bucket, row, provider: this.name });
  }

  async poll() {
    throw new Error("poll() not implemented");
  }
}

module.exports = BasePollProvider;

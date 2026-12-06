"use strict";

const WebSocket = require("ws");
const EventEmitter = require("events");
const { createBackoff } = require("../../utils/backoff");
const logger = require("../../utils/logger");

/**
 * Resilient upstream websocket client.
 * Emits: "row" (normalized coin row + bucket), "ticker", "status".
 * One provider crashing never takes down the engine — all errors are contained.
 */
class BaseWsProvider extends EventEmitter {
  constructor({ name, url, heartbeatMs = 20000 }) {
    super();
    this.name = name;
    this.url = url;
    this.heartbeatMs = heartbeatMs;
    this.log = logger.scoped(name);
    this.backoff = createBackoff({ base: 1000, max: 30000 });
    this.ws = null;
    this.alive = false;
    this.stopped = false;
    this.timers = new Set();
  }

  // ---- lifecycle -------------------------------------------------------
  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
        this.ws.close();
      } catch (_) {
        /* noop */
      }
      this.ws = null;
    }
  }

  connect() {
    if (this.stopped) return;
    this.log.info(`connecting -> ${this.url}`);
    let ws;
    try {
      ws = new WebSocket(this.url);
    } catch (err) {
      this.log.error("socket construction failed", err.message);
      return this.scheduleReconnect();
    }
    this.ws = ws;

    ws.on("open", () => {
      this.alive = true;
      this.backoff.reset();
      this.log.info("connected");
      this.emit("status", { provider: this.name, connected: true });
      this.safe(() => this.onOpen());
      this.startHeartbeat();
    });

    ws.on("message", (raw) => {
      this.safe(() => this.onMessage(raw));
    });

    ws.on("pong", () => {
      this.alive = true;
    });

    ws.on("error", (err) => {
      this.log.warn("socket error:", err.message);
    });

    ws.on("close", (code) => {
      this.alive = false;
      this.clearTimers();
      this.emit("status", { provider: this.name, connected: false });
      if (this.stopped) return;
      this.log.warn(`disconnected (${code}) — reconnecting`);
      this.scheduleReconnect();
    });
  }

  scheduleReconnect() {
    const delay = this.backoff.next();
    this.log.info(`reconnect in ${delay}ms (attempt ${this.backoff.attempt})`);
    this.timer(() => this.connect(), delay);
  }

  startHeartbeat() {
    const id = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (!this.alive) {
        this.log.warn("heartbeat timeout — terminating socket");
        try {
          this.ws.terminate();
        } catch (_) {
          /* noop */
        }
        return;
      }
      this.alive = false;
      this.safe(() => this.ping());
    }, this.heartbeatMs);
    this.timers.add(id);
  }

  ping() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.ping();
  }

  // ---- helpers ---------------------------------------------------------
  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
    }
  }

  timer(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  clearTimers() {
    this.timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    this.timers.clear();
  }

  safe(fn) {
    try {
      fn();
    } catch (err) {
      this.log.error("handler failure (isolated):", err.message);
    }
  }

  publishRow(bucket, row) {
    this.emit("row", { bucket, row, provider: this.name });
  }

  // ---- to implement ----------------------------------------------------
  onOpen() {}
  // eslint-disable-next-line no-unused-vars
  onMessage(raw) {}
}

module.exports = BaseWsProvider;

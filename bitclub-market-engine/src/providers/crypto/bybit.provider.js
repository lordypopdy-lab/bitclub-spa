"use strict";

const BaseWsProvider = require("../base/BaseWsProvider");
const config = require("../../config");
const { FUTURES, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/** Bybit v5 linear perpetuals -> BITCLUB Futures bucket. */
class BybitProvider extends BaseWsProvider {
  constructor() {
    super({ name: "bybit", url: config.providers.bybit.wsUrl, heartbeatMs: 20000 });
    this.symbols = FUTURES.map((f) => f.symbol);
    this.last = new Map();
  }

  onOpen() {
    this.send({ op: "subscribe", args: this.symbols.map((s) => `tickers.${s}`) });
    // Bybit requires an app-level ping.
    const id = setInterval(() => this.send({ op: "ping" }), 20000);
    this.timers.add(id);
  }

  ping() {
    this.send({ op: "ping" });
    this.alive = true;
  }

  onMessage(raw) {
    const msg = JSON.parse(raw.toString());
    if (!msg.topic || !msg.topic.startsWith("tickers.") || !msg.data) return;
    const d = msg.data;
    const symbol = d.symbol || msg.topic.split(".")[1];

    // Bybit deltas omit unchanged fields — merge against last known state.
    const prev = this.last.get(symbol) || {};
    const merged = {
      price: d.lastPrice ?? prev.price,
      change: d.price24hPcnt !== undefined ? Number(d.price24hPcnt) * 100 : prev.change,
      volume: d.turnover24h ?? prev.volume,
    };
    if (merged.price === undefined) return;
    this.last.set(symbol, merged);

    const base = symbol.replace(/USDT$/, "");
    this.publishRow(
      "Futures",
      toCoinRow({
        symbol,
        name: "Perp",
        price: merged.price,
        change: merged.change,
        volume: merged.volume,
        color: colorFor(base),
      })
    );
  }
}

module.exports = BybitProvider;

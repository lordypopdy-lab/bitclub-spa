"use strict";

const BaseWsProvider = require("../base/BaseWsProvider");
const config = require("../../config");
const { SPOT, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/**
 * OKX public tickers -> BITCLUB Spot bucket.
 * Disabled by default (ENABLE_OKX); acts as a hot-swappable Spot source.
 */
class OkxProvider extends BaseWsProvider {
  constructor() {
    super({ name: "okx", url: config.providers.okx.wsUrl, heartbeatMs: 25000 });
    this.pairs = new Map(SPOT.map((s) => [`${s.symbol}-${s.quote}`, s]));
  }

  onOpen() {
    this.send({
      op: "subscribe",
      args: Array.from(this.pairs.keys()).map((instId) => ({ channel: "tickers", instId })),
    });
  }

  ping() {
    this.send("ping");
    this.alive = true;
  }

  onMessage(raw) {
    const text = raw.toString();
    if (text === "pong") {
      this.alive = true;
      return;
    }
    const msg = JSON.parse(text);
    if (!msg.data || !msg.arg || msg.arg.channel !== "tickers") return;

    msg.data.forEach((d) => {
      const meta = this.pairs.get(d.instId);
      if (!meta) return;
      const open = Number(d.open24h) || Number(d.last);
      const change = open ? ((Number(d.last) - open) / open) * 100 : 0;
      this.publishRow(
        "Spot",
        toCoinRow({
          symbol: meta.symbol,
          name: meta.quote,
          price: d.last,
          change,
          volume: d.volCcy24h,
          color: colorFor(meta.symbol),
        })
      );
    });
  }
}

module.exports = OkxProvider;

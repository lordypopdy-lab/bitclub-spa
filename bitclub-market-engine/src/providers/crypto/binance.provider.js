"use strict";

const BaseWsProvider = require("../base/BaseWsProvider");
const config = require("../../config");
const { SPOT, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/**
 * Binance combined stream -> BITCLUB Spot bucket.
 * Raw provider payloads never leave this file.
 */
class BinanceProvider extends BaseWsProvider {
  constructor() {
    const streams = SPOT.map((s) => `${(s.symbol + s.quote).toLowerCase()}@ticker`).join("/");
    super({
      name: "binance",
      url: `${config.providers.binance.wsUrl}?streams=${streams}`,
    });
    this.pairs = new Map(SPOT.map((s) => [`${s.symbol}${s.quote}`, s]));
  }

  onMessage(raw) {
    const msg = JSON.parse(raw.toString());
    const d = msg.data || msg;
    if (!d || !d.s) return;
    const meta = this.pairs.get(d.s);
    if (!meta) return;

    this.publishRow(
      "Spot",
      toCoinRow({
        symbol: meta.symbol,
        name: meta.quote,
        price: d.c,
        change: d.P,
        volume: d.q, // quote-asset volume
        color: colorFor(meta.symbol),
      })
    );
  }
}

module.exports = BinanceProvider;

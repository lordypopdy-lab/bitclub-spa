"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { TRADFI } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/**
 * Forex + metals + commodities + indices -> BITCLUB TradFi bucket.
 * Uses Twelve Data (single vendor covers all four groups); the group is kept
 * on the row so the frontend TradFi sub-tabs can filter without changes.
 */
class TradfiProvider extends BasePollProvider {
  constructor() {
    super({ name: "tradfi", intervalMs: config.providers.tradfi.refreshMs });
    this.cfg = config.providers.stocks.twelvedata;
  }

  async poll() {
    if (!this.cfg.apiKey) throw new Error("TWELVEDATA_API_KEY missing");
    const symbols = TRADFI.map((t) => t.provider).join(",");
    const { data } = await this.http.get(`${this.cfg.url}/quote`, {
      params: { symbol: symbols, apikey: this.cfg.apiKey },
    });

    TRADFI.forEach((meta) => {
      const q = data[meta.provider] || (data.symbol === meta.provider ? data : null);
      if (!q || q.status === "error" || q.close === undefined) return;
      const row = toCoinRow({
        symbol: meta.symbol,
        name: meta.name,
        price: q.close,
        change: q.percent_change,
        vol: "—",
        fiat: 0,
        color: meta.color,
      });
      row.group = meta.group; // additive only — never replaces contract fields
      this.publishRow("TradFi", row);
    });
  }
}

module.exports = TradfiProvider;

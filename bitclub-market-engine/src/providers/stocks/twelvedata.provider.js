"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { STOCKS, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/** Twelve Data quotes -> BITCLUB Stocks bucket. */
class TwelveDataStocksProvider extends BasePollProvider {
  constructor() {
    super({ name: "twelvedata-stocks", intervalMs: config.providers.stocks.refreshMs });
    this.cfg = config.providers.stocks.twelvedata;
  }

  async poll() {
    if (!this.cfg.apiKey) throw new Error("TWELVEDATA_API_KEY missing");
    const symbols = STOCKS.map((s) => s.symbol).join(",");
    const { data } = await this.http.get(`${this.cfg.url}/quote`, {
      params: { symbol: symbols, apikey: this.cfg.apiKey },
    });

    const rows = STOCKS.map((s) => ({ meta: s, q: data[s.symbol] || (data.symbol === s.symbol ? data : null) }));
    rows.forEach(({ meta, q }) => {
      if (!q || q.status === "error" || q.close === undefined) return;
      this.publishRow(
        "Stocks",
        toCoinRow({
          symbol: meta.symbol,
          name: meta.name,
          price: q.close,
          change: q.percent_change,
          volume: q.volume,
          fiat: 0,
          color: colorFor(meta.symbol),
        })
      );
    });
  }
}

module.exports = TwelveDataStocksProvider;

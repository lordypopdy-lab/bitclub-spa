"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { STOCKS, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/**
 * Polygon.io snapshots -> BITCLUB Stocks bucket.
 * Swap in with STOCKS_PROVIDER=polygon.
 */
class PolygonStocksProvider extends BasePollProvider {
  constructor() {
    super({ name: "polygon-stocks", intervalMs: config.providers.stocks.refreshMs });
    this.cfg = config.providers.stocks.polygon;
  }

  async poll() {
    if (!this.cfg.apiKey) throw new Error("POLYGON_API_KEY missing");
    const tickers = STOCKS.map((s) => s.symbol).join(",");
    const { data } = await this.http.get(`${this.cfg.url}/v2/snapshot/locale/us/markets/stocks/tickers`, {
      params: { tickers, apiKey: this.cfg.apiKey },
    });
    const byTicker = new Map((data.tickers || []).map((t) => [t.ticker, t]));

    STOCKS.forEach((meta) => {
      const t = byTicker.get(meta.symbol);
      if (!t) return;
      const price = (t.lastTrade && t.lastTrade.p) || (t.day && t.day.c);
      if (!price) return;
      this.publishRow(
        "Stocks",
        toCoinRow({
          symbol: meta.symbol,
          name: meta.name,
          price,
          change: t.todaysChangePerc,
          volume: t.day && t.day.v,
          fiat: 0,
          color: colorFor(meta.symbol),
        })
      );
    });
  }
}

module.exports = PolygonStocksProvider;

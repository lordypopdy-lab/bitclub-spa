"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { STOCKS, colorFor } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/** Finnhub quotes -> BITCLUB Stocks bucket (alternate stocks source). */
class FinnhubStocksProvider extends BasePollProvider {
  constructor() {
    super({ name: "finnhub-stocks", intervalMs: config.providers.stocks.refreshMs });
    this.cfg = config.providers.stocks.finnhub;
  }

  async poll() {
    if (!this.cfg.apiKey) throw new Error("FINNHUB_API_KEY missing");
    await Promise.all(
      STOCKS.map(async (meta) => {
        try {
          const { data } = await this.http.get(`${this.cfg.url}/quote`, {
            params: { symbol: meta.symbol, token: this.cfg.apiKey },
          });
          if (!data || !data.c) return;
          this.publishRow(
            "Stocks",
            toCoinRow({
              symbol: meta.symbol,
              name: meta.name,
              price: data.c,
              change: data.dp,
              vol: "—",
              fiat: 0,
              color: colorFor(meta.symbol),
            })
          );
        } catch (err) {
          this.log.debug(`${meta.symbol} quote failed: ${err.message}`);
        }
      })
    );
  }
}

module.exports = FinnhubStocksProvider;

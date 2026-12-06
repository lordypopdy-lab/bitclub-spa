"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { ONCHAIN } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/** CoinGecko markets -> BITCLUB Onchain bucket (no API key required). */
class CoinGeckoProvider extends BasePollProvider {
  constructor() {
    super({ name: "coingecko", intervalMs: config.providers.onchain.refreshMs });
    this.cfg = config.providers.onchain.coingecko;
  }

  async poll() {
    const ids = ONCHAIN.map((c) => c.coingeckoId).join(",");
    const headers = this.cfg.apiKey ? { "x-cg-demo-api-key": this.cfg.apiKey } : {};
    const { data } = await this.http.get(`${this.cfg.url}/coins/markets`, {
      params: { vs_currency: "usd", ids, order: "market_cap_desc", price_change_percentage: "24h" },
      headers,
    });

    const bySymbol = new Map(data.map((d) => [d.id, d]));
    ONCHAIN.forEach((meta) => {
      const d = bySymbol.get(meta.coingeckoId);
      if (!d) return;
      this.publishRow(
        "Onchain",
        toCoinRow({
          symbol: meta.symbol,
          name: d.market_cap ? `$${(d.market_cap / 1e6).toFixed(2)}M` : "",
          price: d.current_price,
          change: d.price_change_percentage_24h,
          volume: d.total_volume,
          fiat: 0,
          color: meta.color,
        })
      );
    });
  }
}

module.exports = CoinGeckoProvider;

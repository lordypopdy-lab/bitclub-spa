"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { ONCHAIN } = require("../../config/symbols");
const { toCoinRow } = require("../../normalizers");

/**
 * DefiLlama coin prices -> BITCLUB Onchain bucket.
 * Free, keyless fallback when CoinGecko is rate-limited.
 */
const LLAMA_KEYS = {
  UNI: "coingecko:uniswap",
  NEAR: "coingecko:near",
  AVAX: "coingecko:avalanche-2",
  TON: "coingecko:the-open-network",
  LINK: "coingecko:chainlink",
};

class DefiLlamaProvider extends BasePollProvider {
  constructor() {
    super({ name: "defillama", intervalMs: config.providers.onchain.refreshMs });
    this.cfg = config.providers.onchain.defillama;
  }

  async poll() {
    const keys = ONCHAIN.map((c) => LLAMA_KEYS[c.symbol]).filter(Boolean);
    const { data } = await this.http.get(`${this.cfg.url}/prices/current/${keys.join(",")}`);
    const coins = data.coins || {};

    ONCHAIN.forEach((meta) => {
      const entry = coins[LLAMA_KEYS[meta.symbol]];
      if (!entry || entry.price === undefined) return;
      this.publishRow(
        "Onchain",
        toCoinRow({
          symbol: meta.symbol,
          name: "",
          price: entry.price,
          change: 0,
          vol: "—",
          fiat: 0,
          color: meta.color,
        })
      );
    });
  }
}

module.exports = DefiLlamaProvider;

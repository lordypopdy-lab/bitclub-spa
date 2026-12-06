"use strict";

const BasePollProvider = require("../base/BasePollProvider");
const config = require("../../config");
const { toCoinRow } = require("../../normalizers");

/**
 * Moralis ERC-20 token prices -> BITCLUB Onchain bucket.
 * Opt-in: requires MORALIS_API_KEY. Add token addresses below to track them.
 */
const TOKENS = [
  // { symbol: "UNI", address: "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984", chain: "eth", color: "#ff007a" },
];

class MoralisProvider extends BasePollProvider {
  constructor() {
    super({ name: "moralis", intervalMs: config.providers.onchain.refreshMs });
    this.cfg = config.providers.onchain.moralis;
  }

  async poll() {
    if (!this.cfg.apiKey) throw new Error("MORALIS_API_KEY missing");
    if (TOKENS.length === 0) return;

    await Promise.all(
      TOKENS.map(async (t) => {
        try {
          const { data } = await this.http.get(`${this.cfg.url}/erc20/${t.address}/price`, {
            params: { chain: t.chain || "eth" },
            headers: { "X-API-Key": this.cfg.apiKey },
          });
          this.publishRow(
            "Onchain",
            toCoinRow({
              symbol: t.symbol,
              name: "",
              price: data.usdPrice,
              change: data["24hrPercentChange"],
              vol: "—",
              fiat: 0,
              color: t.color,
            })
          );
        } catch (err) {
          this.log.debug(`${t.symbol} price failed: ${err.message}`);
        }
      })
    );
  }
}

module.exports = MoralisProvider;
module.exports.TOKENS = TOKENS;

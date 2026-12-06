"use strict";

const config = require("../config");
const log = require("../utils/logger").scoped("providers");

const BinanceProvider = require("./crypto/binance.provider");
const BybitProvider = require("./crypto/bybit.provider");
const OkxProvider = require("./crypto/okx.provider");
const TwelveDataStocksProvider = require("./stocks/twelvedata.provider");
const FinnhubStocksProvider = require("./stocks/finnhub.provider");
const PolygonStocksProvider = require("./stocks/polygon.provider");
const TradfiProvider = require("./tradfi/tradfi.provider");
const CoinGeckoProvider = require("./onchain/coingecko.provider");
const DefiLlamaProvider = require("./onchain/defillama.provider");
const MoralisProvider = require("./onchain/moralis.provider");

const STOCK_PROVIDERS = {
  twelvedata: TwelveDataStocksProvider,
  finnhub: FinnhubStocksProvider,
  polygon: PolygonStocksProvider,
};

/** Build the enabled provider set. Each entry is fully independent. */
function buildProviders() {
  const list = [];
  const add = (Ctor, label) => {
    try {
      list.push(new Ctor());
    } catch (err) {
      log.error(`failed to construct ${label}: ${err.message}`);
    }
  };

  if (config.providers.binance.enabled) add(BinanceProvider, "binance");
  if (config.providers.bybit.enabled) add(BybitProvider, "bybit");
  if (config.providers.okx.enabled) add(OkxProvider, "okx");

  if (config.providers.stocks.enabled) {
    const Ctor = STOCK_PROVIDERS[config.providers.stocks.provider] || TwelveDataStocksProvider;
    add(Ctor, `stocks:${config.providers.stocks.provider}`);
  }

  if (config.providers.tradfi.enabled) add(TradfiProvider, "tradfi");

  if (config.providers.onchain.enabled) {
    add(CoinGeckoProvider, "coingecko");
    add(DefiLlamaProvider, "defillama");
    if (config.providers.onchain.moralis.apiKey && MoralisProvider.TOKENS.length) {
      add(MoralisProvider, "moralis");
    }
  }

  return list;
}

module.exports = { buildProviders };
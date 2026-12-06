"use strict";

require("dotenv").config();

const bool = (v, def = false) => (v === undefined ? def : String(v).toLowerCase() === "true");
const num = (v, def) => (v === undefined || v === "" ? def : Number(v));

const config = {
  env: process.env.NODE_ENV || "development",
  port: num(process.env.PORT, 5000),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  logLevel: process.env.LOG_LEVEL || "info",

  ws: {
    path: process.env.WS_PATH || "/ws/markets",
    broadcastIntervalMs: num(process.env.WS_BROADCAST_INTERVAL_MS, 400),
    heartbeatMs: num(process.env.WS_HEARTBEAT_MS, 30000),
  },

  cache: {
    driver: process.env.CACHE_DRIVER || "memory",
    redisUrl: process.env.REDIS_URL || "",
  },

  providers: {
    binance: {
      enabled: bool(process.env.ENABLE_BINANCE, true),
      wsUrl: process.env.BINANCE_WS_URL || "wss://stream.binance.com:9443/stream",
      restUrl: process.env.BINANCE_REST_URL || "https://api.binance.com",
    },
    bybit: {
      enabled: bool(process.env.ENABLE_BYBIT, true),
      wsUrl: process.env.BYBIT_WS_URL || "wss://stream.bybit.com/v5/public/linear",
      restUrl: process.env.BYBIT_REST_URL || "https://api.bybit.com",
    },
    okx: {
      enabled: bool(process.env.ENABLE_OKX, false),
      wsUrl: process.env.OKX_WS_URL || "wss://ws.okx.com:8443/ws/v5/public",
      restUrl: process.env.OKX_REST_URL || "https://www.okx.com",
    },
    stocks: {
      enabled: bool(process.env.ENABLE_STOCKS, true),
      provider: process.env.STOCKS_PROVIDER || "twelvedata",
      refreshMs: num(process.env.STOCKS_REFRESH_MS, 15000),
      twelvedata: {
        url: process.env.TWELVEDATA_URL || "https://api.twelvedata.com",
        apiKey: process.env.TWELVEDATA_API_KEY || "",
      },
      finnhub: {
        url: process.env.FINNHUB_URL || "https://finnhub.io/api/v1",
        apiKey: process.env.FINNHUB_API_KEY || "",
      },
      polygon: {
        url: process.env.POLYGON_URL || "https://api.polygon.io",
        apiKey: process.env.POLYGON_API_KEY || "",
      },
    },
    tradfi: {
      enabled: bool(process.env.ENABLE_TRADFI, true),
      refreshMs: num(process.env.TRADFI_REFRESH_MS, 20000),
    },
    onchain: {
      enabled: bool(process.env.ENABLE_ONCHAIN, true),
      refreshMs: num(process.env.ONCHAIN_REFRESH_MS, 30000),
      coingecko: {
        url: process.env.COINGECKO_URL || "https://api.coingecko.com/api/v3",
        apiKey: process.env.COINGECKO_API_KEY || "",
      },
      defillama: { url: process.env.DEFILLAMA_URL || "https://coins.llama.fi" },
      moralis: {
        url: process.env.MORALIS_URL || "https://deep-index.moralis.io/api/v2.2",
        apiKey: process.env.MORALIS_API_KEY || "",
      },
    },
  },
};

module.exports = config;

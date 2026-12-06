"use strict";

/**
 * Single source of truth for what the engine tracks.
 * Everything here is expressed in BITCLUB terms — providers map INTO this,
 * never the other way around.
 */

// Brand colors used by the frontend (color field of every row).
const COLORS = {
  BTC: "#f7931a",
  ETH: "#627eea",
  BGB: "#00d1c1",
  XRP: "#23292f",
  UNI: "#ff007a",
  SOL: "#9945ff",
  DOGE: "#c2a633",
  HYPE: "#00b5a5",
  USDC: "#2775ca",
  NEAR: "#111111",
  LINK: "#2a5ada",
  AVAX: "#e84142",
  TON: "#0098ea",
  ADA: "#0033ad",
  Gold: "#f0b90b",
  Silver: "#9aa0a6",
  Oil: "#1e293b",
  NAS100: "#3b82f6",
  SPX500: "#10b981",
  EUR: "#003399",
  GBP: "#012169",
  USD: "#3c3b6e",
  JPY: "#bc002d",
  AAPL: "#a3a3a3",
  NVDA: "#76b900",
  TSLA: "#cc0000",
  MSFT: "#00a4ef",
  META: "#0866ff",
  GOOGL: "#ea4335",
  AMZN: "#ff9900",
  SPOT: "#1ed760",
  PREOPAI: "#627eea",
  TAG: "#22c1c3",
  DEFAULT: "#3a3d42",
};

const colorFor = (symbol) => COLORS[symbol] || COLORS[String(symbol).toUpperCase()] || COLORS.DEFAULT;

// Spot crypto pairs: base + quote (quote lands in the frontend `name` field).
const SPOT = [
  { symbol: "BTC", quote: "USDT" },
  { symbol: "ETH", quote: "USDT" },
  { symbol: "SOL", quote: "USDT" },
  { symbol: "XRP", quote: "USDT" },
  { symbol: "DOGE", quote: "USDT" },
  { symbol: "LINK", quote: "USDT" },
  { symbol: "AVAX", quote: "USDT" },
  { symbol: "TON", quote: "USDT" },
  { symbol: "ADA", quote: "USDT" },
  { symbol: "UNI", quote: "USDT" },
];

// Perpetual futures — frontend shows `SYMBOL` + name "Perp".
const FUTURES = [
  { symbol: "BTCUSDT" },
  { symbol: "ETHUSDT" },
  { symbol: "SOLUSDT" },
  { symbol: "XRPUSDT" },
  { symbol: "DOGEUSDT" },
  { symbol: "LINKUSDT" },
];

const STOCKS = [
  { symbol: "AAPL", name: "Apple Inc." },
  { symbol: "NVDA", name: "NVIDIA Corporation" },
  { symbol: "TSLA", name: "Tesla, Inc." },
  { symbol: "MSFT", name: "Microsoft Corporation" },
  { symbol: "META", name: "Meta Platforms, Inc." },
  { symbol: "GOOGL", name: "Alphabet Inc." },
  { symbol: "AMZN", name: "Amazon.com, Inc." },
  { symbol: "SPOT", name: "Spotify Technology S.A." },
];

// TradFi instruments grouped by the frontend sub-tabs.
const TRADFI = [
  { symbol: "XAUUSD", name: "Gold vs US Dollar", group: "Metals", provider: "XAU/USD", color: COLORS.Gold },
  { symbol: "XAGUSD", name: "Silver vs US Dollar", group: "Metals", provider: "XAG/USD", color: COLORS.Silver },
  { symbol: "EURUSD", name: "Euro vs US Dollar", group: "Forex", provider: "EUR/USD", color: COLORS.EUR },
  { symbol: "GBPUSD", name: "British Pound vs US Dollar", group: "Forex", provider: "GBP/USD", color: COLORS.GBP },
  { symbol: "USDJPY", name: "US Dollar vs Japanese Yen", group: "Forex", provider: "USD/JPY", color: COLORS.JPY },
  { symbol: "WTIUSD", name: "Crude Oil WTI", group: "Commodities", provider: "WTI/USD", color: COLORS.Oil },
  { symbol: "NAS100", name: "Nasdaq 100 Index", group: "Indices", provider: "IXIC", color: COLORS.NAS100 },
  { symbol: "SPX500", name: "S&P 500 Index", group: "Indices", provider: "SPX", color: COLORS.SPX500 },
];

// Onchain assets — resolved through CoinGecko / DefiLlama / Moralis.
const ONCHAIN = [
  { symbol: "UNI", coingeckoId: "uniswap", color: COLORS.UNI },
  { symbol: "NEAR", coingeckoId: "near", color: COLORS.NEAR },
  { symbol: "AVAX", coingeckoId: "avalanche-2", color: COLORS.AVAX },
  { symbol: "TON", coingeckoId: "the-open-network", color: COLORS.TON },
  { symbol: "LINK", coingeckoId: "chainlink", color: COLORS.LINK },
];

// Top strip on Home. category is exactly what the UI prints.
const TICKERS = [
  { symbol: "BTC", category: "Crypto", source: "spot", key: "BTC" },
  { symbol: "ETH", category: "Crypto", source: "spot", key: "ETH" },
  { symbol: "SOL", category: "Crypto", source: "spot", key: "SOL" },
  { symbol: "Gold", category: "Metal", source: "tradfi", key: "XAUUSD" },
  { symbol: "NAS100", category: "Index", source: "tradfi", key: "NAS100" },
  { symbol: "AAPL", category: "Stock", source: "stocks", key: "AAPL" },
];

const FAVORITES = ["BTC", "ETH", "SOL", "XRP", "UNI"];

// Frontend tab contract — must never change shape.
const MAIN_TABS = ["Favorites", "Spot", "Futures", "Stocks", "TradFi", "Onchain"];

const SUB_TABS = {
  Favorites: ["Watchlist", "Top Holdings", "Recently Viewed"],
  Spot: ["Hot", "Gainers", "Losers", "New", "Volume"],
  Futures: ["Hot", "Gainers", "Losers", "New", "Volume"],
  Stocks: ["Gainers", "Losers", "Volume", "Market cap"],
  TradFi: ["Metals", "Indices", "Forex", "Commodities", "Perps"],
  Onchain: ["Hot", "Latest", "Blue chip"],
};

module.exports = {
  COLORS,
  colorFor,
  SPOT,
  FUTURES,
  STOCKS,
  TRADFI,
  ONCHAIN,
  TICKERS,
  FAVORITES,
  MAIN_TABS,
  SUB_TABS,
};

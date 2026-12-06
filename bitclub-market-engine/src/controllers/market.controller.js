"use strict";

const engine = require("../services/marketEngine");
const { MAIN_TABS, SUB_TABS } = require("../config/symbols");

const ok = (res, data) => res.json(data);

module.exports = {
  // GET /api/market/tickers -> MARKET_TICKERS
  tickers: (req, res) => ok(res, engine.getTickers()),

  // GET /api/market/spot | futures | stocks | tradfi | onchain | favorites
  spot: (req, res) => ok(res, engine.getBucket("Spot")),
  futures: (req, res) => ok(res, engine.getBucket("Futures")),
  stocks: (req, res) => ok(res, engine.getBucket("Stocks")),
  tradfi: (req, res) => ok(res, engine.getBucket("TradFi")),
  onchain: (req, res) => ok(res, engine.getBucket("Onchain")),
  favorites: (req, res) => ok(res, engine.getBucket("Favorites")),

  // GET /api/market/coins -> COIN_DATA (full object)
  coins: (req, res) => ok(res, engine.getCoinData()),

  // GET /api/market/tabs -> { MAIN_TABS, SUB_TABS }
  tabs: (req, res) => ok(res, { MAIN_TABS, SUB_TABS }),

  // GET /api/market/snapshot -> everything the frontend boots with
  snapshot: (req, res) => ok(res, engine.getSnapshot()),

  health: (req, res) => ok(res, { status: "ok", uptime: process.uptime(), ...engine.getHealth() }),
};

"use strict";

const MemoryCacheDriver = require("./MemoryCacheDriver");
const config = require("../config");
const log = require("../utils/logger").scoped("cache");

/**
 * Authoritative normalized market state.
 * Buckets mirror the frontend COIN_DATA keys exactly.
 */
const BUCKETS = ["Favorites", "Spot", "Futures", "Stocks", "TradFi", "Onchain"];

function createDriver() {
  if (config.cache.driver === "redis") {
    log.warn("redis driver requested but not installed — falling back to memory");
  }
  return new MemoryCacheDriver();
}

class MarketCache {
  constructor() {
    this.driver = createDriver();
    this.driver.setSync("tickers", new Map());
    BUCKETS.forEach((b) => this.driver.setSync(`coins:${b}`, new Map()));
    this.updatedAt = 0;
  }

  /** Upsert a normalized coin row. Returns the previous row (or null). */
  upsertCoin(bucket, row) {
    const map = this.driver.getSync(`coins:${bucket}`);
    if (!map) return null;
    const prev = map.get(row.symbol) || null;
    map.set(row.symbol, row);
    this.updatedAt = Date.now();
    return prev;
  }

  getCoin(bucket, symbol) {
    const map = this.driver.getSync(`coins:${bucket}`);
    return map ? map.get(symbol) || null : null;
  }

  /** Frontend-shaped array for one bucket. */
  listCoins(bucket) {
    const map = this.driver.getSync(`coins:${bucket}`);
    return map ? Array.from(map.values()) : [];
  }

  /** Full COIN_DATA object, identical shape to the old mock. */
  snapshotCoinData() {
    const out = {};
    BUCKETS.forEach((b) => {
      out[b] = this.listCoins(b);
    });
    return out;
  }

  upsertTicker(ticker) {
    const map = this.driver.getSync("tickers");
    const prev = map.get(ticker.symbol) || null;
    map.set(ticker.symbol, ticker);
    this.updatedAt = Date.now();
    return prev;
  }

  listTickers() {
    return Array.from(this.driver.getSync("tickers").values());
  }

  stats() {
    return {
      updatedAt: this.updatedAt,
      tickers: this.listTickers().length,
      buckets: BUCKETS.reduce((acc, b) => ({ ...acc, [b]: this.listCoins(b).length }), {}),
    };
  }
}

module.exports = new MarketCache();
module.exports.BUCKETS = BUCKETS;

"use strict";

const EventEmitter = require("events");
const cache = require("../cache/marketCache");
const { buildProviders } = require("../providers");
const { toTicker, toDelta } = require("../normalizers");
const { TICKERS, FAVORITES, MAIN_TABS, SUB_TABS } = require("../config/symbols");
const log = require("../utils/logger").scoped("market-engine");

/**
 * Central aggregation layer.
 *  providers -> normalizer -> cache -> delta queue -> websocket broadcast
 * REST and WS both read the cache, never the providers.
 */
class MarketEngine extends EventEmitter {
  constructor() {
    super();
    this.providers = [];
    this.status = {};
    this.pendingCoins = new Map(); // `${bucket}:${symbol}` -> delta
    this.pendingTickers = new Map(); // symbol -> delta
  }

  start() {
    this.providers = buildProviders();
    this.providers.forEach((p) => {
      p.on("row", ({ bucket, row }) => this.ingest(bucket, row));
      p.on("status", ({ provider, connected }) => {
        this.status[provider] = { connected, at: Date.now() };
      });
      try {
        p.start();
      } catch (err) {
        log.error(`provider ${p.name} failed to start (isolated): ${err.message}`);
      }
    });
    log.info(`started with ${this.providers.length} provider(s)`);
  }

  stop() {
    this.providers.forEach((p) => {
      try {
        p.stop();
      } catch (_) {
        /* noop */
      }
    });
  }

  // ---- ingestion -------------------------------------------------------
  ingest(bucket, row) {
    const prev = cache.getCoin(bucket, row.symbol);
    const delta = toDelta(prev, row);
    cache.upsertCoin(bucket, row);
    if (delta) this.pendingCoins.set(`${bucket}:${row.symbol}`, { bucket, ...delta });

    if (bucket === "Spot") this.syncFavorites(row);
    this.syncTickers(bucket, row);
  }

  syncFavorites(row) {
    if (!FAVORITES.includes(row.symbol)) return;
    const prev = cache.getCoin("Favorites", row.symbol);
    const delta = toDelta(prev, row);
    cache.upsertCoin("Favorites", row);
    if (delta) this.pendingCoins.set(`Favorites:${row.symbol}`, { bucket: "Favorites", ...delta });
  }

  syncTickers(bucket, row) {
    TICKERS.forEach((t) => {
      const sourceBucket =
        t.source === "spot" ? "Spot" : t.source === "tradfi" ? "TradFi" : t.source === "stocks" ? "Stocks" : "Onchain";
      if (sourceBucket !== bucket || t.key !== row.symbol) return;
      const ticker = toTicker({
        symbol: t.symbol,
        category: t.category,
        price: row.price,
        change: row.change,
        color: t.color || row.color,
      });
      const prev = cache.upsertTicker(ticker);
      if (!prev || prev.price !== ticker.price || prev.change !== ticker.change) {
        this.pendingTickers.set(ticker.symbol, {
          symbol: ticker.symbol,
          price: ticker.price,
          change: ticker.change,
        });
      }
    });
  }

  /** Drain queued changes — called by the ws broadcaster on its own cadence. */
  drain() {
    if (this.pendingCoins.size === 0 && this.pendingTickers.size === 0) return null;
    const payload = {
      coins: Array.from(this.pendingCoins.values()),
      tickers: Array.from(this.pendingTickers.values()),
    };
    this.pendingCoins.clear();
    this.pendingTickers.clear();
    return payload;
  }

  // ---- read models (exact frontend shapes) -----------------------------
  getTickers() {
    return cache.listTickers();
  }

  getBucket(bucket) {
    return cache.listCoins(bucket);
  }

  getCoinData() {
    return cache.snapshotCoinData();
  }

  getSnapshot() {
    return {
      MARKET_TICKERS: this.getTickers(),
      COIN_DATA: this.getCoinData(),
      MAIN_TABS,
      SUB_TABS,
    };
  }

  getHealth() {
    return { providers: this.status, cache: cache.stats() };
  }
}

module.exports = new MarketEngine();

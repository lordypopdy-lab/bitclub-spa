"use strict";

/**
 * In-memory driver. Same async surface as a future RedisCacheDriver,
 * so swapping drivers never touches the API layer.
 */
class MemoryCacheDriver {
  constructor() {
    this.store = new Map();
  }

  async get(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }

  async set(key, value) {
    this.store.set(key, value);
    return value;
  }

  async del(key) {
    this.store.delete(key);
  }

  getSync(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }

  setSync(key, value) {
    this.store.set(key, value);
    return value;
  }
}

module.exports = MemoryCacheDriver;

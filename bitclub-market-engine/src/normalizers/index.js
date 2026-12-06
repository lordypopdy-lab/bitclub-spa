"use strict";

const { colorFor } = require("../config/symbols");
const { formatVolume, toPrice, toChange, toFiat } = require("../utils/format");

/**
 * THE data contract. Nothing leaves the engine unless it went through here.
 *
 *  Coin row  -> { symbol, name, price, change, vol, fiat, color }
 *  Ticker    -> { symbol, category, price, change, color }
 */

function toCoinRow({ symbol, name, price, change, volume, vol, fiat, color }) {
  return {
    symbol: String(symbol),
    name: name === undefined || name === null ? "" : String(name),
    price: toPrice(price),
    change: toChange(change),
    vol: vol !== undefined ? String(vol) : formatVolume(volume),
    fiat: fiat !== undefined ? toPrice(fiat) : toFiat(price),
    color: color || colorFor(symbol),
  };
}

function toTicker({ symbol, category, price, change, color }) {
  return {
    symbol: String(symbol),
    category: String(category),
    price: toPrice(price),
    change: toChange(change),
    color: color || colorFor(symbol),
  };
}

/** Minimal diff payload for the websocket: only symbol + changed values. */
function toDelta(prev, next) {
  if (!prev) return { symbol: next.symbol, price: next.price, change: next.change };
  const delta = {};
  if (prev.price !== next.price) delta.price = next.price;
  if (prev.change !== next.change) delta.change = next.change;
  if (prev.vol !== next.vol) delta.vol = next.vol;
  if (prev.fiat !== next.fiat) delta.fiat = next.fiat;
  if (Object.keys(delta).length === 0) return null;
  return { symbol: next.symbol, ...delta };
}

module.exports = { toCoinRow, toTicker, toDelta };

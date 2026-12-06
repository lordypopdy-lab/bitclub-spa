// Drop-in live replacement for `mockData.js`.
// SAME exports, SAME shapes — no component changes required.
//
//   import { MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS } from "./data/mockData";
//   ->
//   import { MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS, subscribeMarkets } from "./data/marketService";
//
// Backend: bitclub-market-engine (REST + ws://localhost:5000/ws/markets)

import {
  HERO_CARDS,
  QUICK_ACTIONS,
  MARKET_TICKERS as SEED_TICKERS,
  COIN_DATA as SEED_COINS,
  MAIN_TABS as SEED_MAIN_TABS,
  SUB_TABS as SEED_SUB_TABS,
} from "./mockData";

const API_URL = import.meta.env.VITE_MARKET_API_URL || "http://localhost:5000/api/market";
const WS_URL = import.meta.env.VITE_MARKET_WS_URL || "ws://localhost:5000/ws/markets";

// Static seed so the first paint is never empty; overwritten by live data.
export const HERO_CARDS_LIST = HERO_CARDS;
export { HERO_CARDS, QUICK_ACTIONS };
export let MARKET_TICKERS = SEED_TICKERS;
export let COIN_DATA = SEED_COINS;
export let MAIN_TABS = SEED_MAIN_TABS;
export let SUB_TABS = SEED_SUB_TABS;

const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn({ MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS }));

const applySnapshot = (s) => {
  if (Array.isArray(s.MARKET_TICKERS) && s.MARKET_TICKERS.length) MARKET_TICKERS = s.MARKET_TICKERS;
  if (s.COIN_DATA) {
    const merged = { ...COIN_DATA };
    Object.keys(s.COIN_DATA).forEach((k) => {
      if (Array.isArray(s.COIN_DATA[k]) && s.COIN_DATA[k].length) merged[k] = s.COIN_DATA[k];
    });
    COIN_DATA = merged;
  }
  if (Array.isArray(s.MAIN_TABS) && s.MAIN_TABS.length) MAIN_TABS = s.MAIN_TABS;
  if (s.SUB_TABS) SUB_TABS = s.SUB_TABS;
  emit();
};

const applyTickerDeltas = (deltas) => {
  MARKET_TICKERS = MARKET_TICKERS.map((t) => {
    const d = deltas.find((x) => x.symbol === t.symbol);
    return d ? { ...t, ...d } : t;
  });
};

const applyCoinDeltas = (deltas) => {
  const next = { ...COIN_DATA };
  deltas.forEach((d) => {
    const bucket = next[d.bucket];
    if (!bucket) return;
    next[d.bucket] = bucket.map((c) => (c.symbol === d.symbol ? { ...c, ...d, bucket: undefined } : c));
  });
  COIN_DATA = next;
};

export async function loadMarkets() {
  const res = await fetch(`${API_URL}/snapshot`);
  if (!res.ok) throw new Error("market snapshot failed");
  applySnapshot(await res.json());
}

let socket = null;
let retry = 0;

function connect() {
  socket = new WebSocket(WS_URL);
  socket.onopen = () => {
    retry = 0;
  };
  socket.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    console.log(msg)
    if (msg.type === "snapshot") return applySnapshot(msg.payload);
    if (msg.type === "ticker-update") applyTickerDeltas(msg.payload);
    if (msg.type === "coin-update") applyCoinDeltas(msg.payload);
    emit();
  };
  socket.onclose = () => {
    const delay = Math.min(30000, 1000 * 2 ** retry++);
    setTimeout(connect, delay);
  };
  socket.onerror = () => socket && socket.close();
}

/** Subscribe to live market state. Returns an unsubscribe function. */
export function subscribeMarkets(fn) {
  listeners.add(fn);
  if (!socket) {
    loadMarkets().catch(() => {});
    if (typeof WebSocket !== "undefined") connect();
  }
  fn({ MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS });
  return () => listeners.delete(fn);
}

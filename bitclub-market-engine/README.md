# BITCLUB Market Data Engine

Centralized, provider-agnostic market data engine for the BITCLUB exchange client.
It aggregates crypto, stocks, TradFi and onchain feeds, normalizes everything into
the **exact data shapes the React app already consumes**, and exposes one REST API
plus one WebSocket stream.

```
BITCLUB/
├── bitclub-client/         # existing React Vite app (unchanged)
└── bitclub-market-engine/  # this backend
```

> Note: in this workspace the React app lives at the repo root, so the engine sits
> beside it in `bitclub-market-engine/`. Move it out to a sibling folder verbatim —
> it has zero dependencies on the frontend.

## Run

```bash
cd bitclub-market-engine
cp .env.example .env      # add API keys
npm install
npm run dev               # or: npm start
```

REST → `http://localhost:5000/api/market`
WS   → `ws://localhost:5000/ws/markets`

## Architecture

```
providers/  →  normalizers/  →  cache/  →  ┬→ routes/ (REST)
(binance, bybit, okx,                      └→ websocket/ (deltas)
 twelvedata, finnhub, polygon,
 tradfi, coingecko, defillama, moralis)
```

- **providers/** — one isolated module per upstream. WS providers extend
  `BaseWsProvider` (auto-reconnect, exponential backoff w/ jitter, heartbeats,
  error containment); REST providers extend `BasePollProvider`. A failing
  provider can never stop the engine.
- **normalizers/** — the single data contract. Raw provider JSON never escapes
  its provider file.
- **cache/** — in-memory authoritative state (`MemoryCacheDriver`). REST and WS
  read only from here. Driver interface is async-shaped so Redis drops in with
  no API-layer change (`CACHE_DRIVER=redis`).
- **services/marketEngine.js** — ingest → diff → cache → delta queue.
- **websocket/** — one public stream, coalesced broadcast, per-client heartbeat.

## Data contract (unchanged from the frontend)

`MARKET_TICKERS`
```json
[{ "symbol": "BTC", "category": "Crypto", "price": 77500, "change": 1.3, "color": "#f7931a" }]
```

`COIN_DATA`
```json
{ "Spot": [{ "symbol": "BTC", "name": "USDT", "price": 77500, "change": 1.2,
             "vol": "291M", "fiat": 66749, "color": "#f7931a" }] }
```

`MAIN_TABS` — `["Favorites","Spot","Futures","Stocks","TradFi","Onchain"]`
`SUB_TABS`  — same object as before.

## REST endpoints

| Endpoint | Returns |
|---|---|
| `GET /api/market/tickers` | `MARKET_TICKERS` array |
| `GET /api/market/spot` | `COIN_DATA.Spot` |
| `GET /api/market/futures` | `COIN_DATA.Futures` |
| `GET /api/market/stocks` | `COIN_DATA.Stocks` |
| `GET /api/market/tradfi` | `COIN_DATA.TradFi` |
| `GET /api/market/onchain` | `COIN_DATA.Onchain` |
| `GET /api/market/favorites` | `COIN_DATA.Favorites` |
| `GET /api/market/coins` | full `COIN_DATA` object |
| `GET /api/market/tabs` | `{ MAIN_TABS, SUB_TABS }` |
| `GET /api/market/snapshot` | `{ MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS }` |
| `GET /api/market/health` | provider + cache status |

## WebSocket protocol

On connect the server pushes one full snapshot:

```json
{ "type": "snapshot", "payload": { "MARKET_TICKERS": [...], "COIN_DATA": {...},
                                   "MAIN_TABS": [...], "SUB_TABS": {...} } }
```

Then **deltas only** (changed symbols, coalesced every `WS_BROADCAST_INTERVAL_MS`):

```json
{ "type": "ticker-update", "payload": [{ "symbol": "BTC", "price": 118452.21, "change": 1.34 }] }
{ "type": "coin-update",   "payload": [{ "bucket": "Spot", "symbol": "BTC", "price": 118452.21 }] }
```

Client may send `{"type":"ping"}` or `{"type":"snapshot"}` to re-sync.

## Frontend integration (minimal)

A drop-in client already exists at
`src/modules/home/data/marketService.js` in the React app. It exports the same
names as `mockData.js` plus `subscribeMarkets(cb)`:

```js
import { MARKET_TICKERS, COIN_DATA, MAIN_TABS, SUB_TABS, subscribeMarkets } from "./data/marketService";
```

It seeds from the existing mock so the first paint is identical, fetches
`/snapshot`, then merges WS deltas in place. No component props, field names or
nesting change. Configure with `VITE_MARKET_API_URL` / `VITE_MARKET_WS_URL`.

## Adding a provider

1. Extend `BaseWsProvider` or `BasePollProvider` in `src/providers/<domain>/`.
2. Emit only rows produced by `toCoinRow()` / `toTicker()`.
3. Register it in `src/providers/index.js` behind an env flag.

Nothing else in the engine changes.

## Symbols

All tracked instruments, buckets, tab definitions and brand colors live in
`src/config/symbols.js` — the one place to edit coverage.
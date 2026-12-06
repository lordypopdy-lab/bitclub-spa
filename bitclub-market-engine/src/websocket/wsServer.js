"use strict";

const { WebSocketServer, WebSocket } = require("ws");
const config = require("../config");
const engine = require("../services/marketEngine");
const log = require("../utils/logger").scoped("ws");

/**
 * Single public stream: ws://host:PORT/ws/markets
 * - on connect: one full "snapshot" (exact frontend shapes)
 * - afterwards: "ticker-update" deltas only, coalesced on an interval
 */
function attachWebSocket(server) {
  const wss = new WebSocketServer({ server, path: config.ws.path, perMessageDeflate: false });

  const send = (client, obj) => {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(obj));
  };

  wss.on("connection", (ws, req) => {
    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });
    log.info(`client connected (${wss.clients.size} total) from ${req.socket.remoteAddress}`);

    send(ws, { type: "snapshot", payload: engine.getSnapshot() });

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "ping") send(ws, { type: "pong", ts: Date.now() });
        if (msg.type === "snapshot") send(ws, { type: "snapshot", payload: engine.getSnapshot() });
      } catch (_) {
        /* ignore malformed client frames */
      }
    });

    ws.on("error", (err) => log.debug("client error:", err.message));
    ws.on("close", () => log.debug(`client disconnected (${wss.clients.size} remaining)`));
  });

  // Coalesced broadcast — one serialization for all clients.
  const broadcast = setInterval(() => {
    const payload = engine.drain();
    if (!payload || wss.clients.size === 0) return;

    const frames = [];
    if (payload.tickers.length) frames.push(JSON.stringify({ type: "ticker-update", payload: payload.tickers }));
    if (payload.coins.length) frames.push(JSON.stringify({ type: "coin-update", payload: payload.coins }));

    wss.clients.forEach((client) => {
      if (client.readyState !== WebSocket.OPEN) return;
      frames.forEach((f) => client.send(f));
    });
  }, config.ws.broadcastIntervalMs);

  // Heartbeat — drop dead sockets so memory stays flat under thousands of clients.
  const heartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      if (client.isAlive === false) return client.terminate();
      client.isAlive = false;
      try {
        client.ping();
      } catch (_) {
        /* noop */
      }
    });
  }, config.ws.heartbeatMs);

  wss.on("close", () => {
    clearInterval(broadcast);
    clearInterval(heartbeat);
  });

  return wss;
}

module.exports = { attachWebSocket };

"use strict";

const http = require("http");
const express = require("express");
const cors = require("cors");

const config = require("./config");
const log = require("./utils/logger");
const marketRoutes = require("./routes/market.routes");
const rateLimit = require("./middleware/rateLimit");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const engine = require("./services/marketEngine");
const { attachWebSocket } = require("./websocket/wsServer");

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 60000, max: 600 }));

app.get("/", (req, res) => res.json({ name: "bitclub-market-engine", ws: config.ws.path }));
app.use("/api/market", marketRoutes);
app.use(notFound);
app.use(errorHandler);

const server = http.createServer(app);
attachWebSocket(server);
engine.start();

server.listen(config.port, () => {
  log.info(`REST  http://localhost:${config.port}/api/market`);
  log.info(`WS    ws://localhost:${config.port}${config.ws.path}`);
});

const shutdown = (signal) => {
  log.info(`${signal} received — shutting down`);
  engine.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (err) => log.error("unhandledRejection:", err && err.message));
process.on("uncaughtException", (err) => log.error("uncaughtException:", err && err.message));

module.exports = { app, server };
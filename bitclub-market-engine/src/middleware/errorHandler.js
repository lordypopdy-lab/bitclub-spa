"use strict";

const log = require("../utils/logger").scoped("http");

function notFound(req, res) {
  res.status(404).json({ error: "Not found", path: req.originalUrl });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  log.error(err.message);
  res.status(err.status || 500).json({ error: "Internal error" });
}

module.exports = { notFound, errorHandler };

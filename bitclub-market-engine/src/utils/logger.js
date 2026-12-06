"use strict";

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const current = () => LEVELS[process.env.LOG_LEVEL || "info"] ?? 2;

const stamp = () => new Date().toISOString();

const write = (level, scope, args) => {
  if (LEVELS[level] > current()) return;
  const prefix = `${stamp()} [${level.toUpperCase()}]${scope ? ` [${scope}]` : ""}`;
  // eslint-disable-next-line no-console
  (level === "error" ? console.error : console.log)(prefix, ...args);
};

const make = (scope) => ({
  error: (...a) => write("error", scope, a),
  warn: (...a) => write("warn", scope, a),
  info: (...a) => write("info", scope, a),
  debug: (...a) => write("debug", scope, a),
  child: (sub) => make(scope ? `${scope}:${sub}` : sub),
});

module.exports = make("engine");
module.exports.scoped = make;

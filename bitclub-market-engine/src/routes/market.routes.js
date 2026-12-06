"use strict";

const express = require("express");
const c = require("../controllers/market.controller");

const router = express.Router();

router.get("/tickers", c.tickers);
router.get("/spot", c.spot);
router.get("/futures", c.futures);
router.get("/stocks", c.stocks);
router.get("/tradfi", c.tradfi);
router.get("/onchain", c.onchain);
router.get("/favorites", c.favorites);
router.get("/coins", c.coins);
router.get("/tabs", c.tabs);
router.get("/snapshot", c.snapshot);
router.get("/health", c.health);

module.exports = router;

// Orchestrates risk control, validation, fee, balance freeze, transaction creation, and async finalize.
// UI calls into this service — never repositories directly.
import { WithdrawalRepository, BalanceRepository, NotificationRepository } from "../repositories/index.js";
import { AddressValidator } from "./addressValidator.js";
import { FeeEngine } from "./feeEngine.js";
import { LimitsEngine } from "./limitsEngine.js";
import { getAsset } from "../data/assets.js";

const usdOf = (symbol, amount) => {
  const a = getAsset(symbol);
  return (a?.priceUsd || 0) * Number(amount || 0);
};

// Anti-duplicate: same address+amount+symbol within 30s blocked
const recent = [];
const isDuplicate = (key) => {
  const now = Date.now();
  for (let i = recent.length - 1; i >= 0; i--) if (now - recent[i].t > 30000) recent.splice(i, 1);
  return recent.some((r) => r.key === key);
};

export const WithdrawalService = {
  validateOnChain({ symbol, networkId, address, amount, memo }) {
    if (!symbol || !networkId) return { ok: false, error: "Select asset and network" };
    const amt = Number(amount);
    if (!amt || amt <= 0) return { ok: false, error: "Enter a valid amount" };
    const addr = AddressValidator.validate(symbol, networkId, address);
    if (!addr.ok) return addr;
    const fee = FeeEngine.calculate({ symbol, networkId, amount: amt });
    if (amt < fee.min) return { ok: false, error: `Minimum withdrawal is ${fee.min} ${symbol}` };
    if (amt > fee.max) return { ok: false, error: `Maximum withdrawal is ${fee.max} ${symbol}` };
    if (fee.receive <= 0) return { ok: false, error: "Amount must exceed network fee" };
    const bal = BalanceRepository.get(symbol);
    if (bal.available < amt) return { ok: false, error: "Insufficient available balance" };
    const usd = usdOf(symbol, amt);
    const lim = LimitsEngine.check(usd);
    if (!lim.ok) return lim;
    return { ok: true, fee: fee.fee, receive: fee.receive, usdValue: usd };
  },

  async submitOnChain(req) {
    const v = this.validateOnChain(req);
    if (!v.ok) throw new Error(v.error);
    const key = `${req.symbol}|${req.address}|${req.amount}`;
    if (isDuplicate(key)) throw new Error("Duplicate withdrawal blocked. Please wait.");
    recent.push({ key, t: Date.now() });

    // NOTE: until the server-side withdrawal pipeline lands (Phase 2),
    // requests are recorded as PENDING only. We deliberately do NOT
    // simulate broadcast or completion — no fake transaction success.
    BalanceRepository.freeze(req.symbol, Number(req.amount));
    const tx = WithdrawalRepository.create({
      type: "onchain",
      symbol: req.symbol,
      network: req.networkId,
      address: req.address,
      memo: req.memo || "",
      amount: Number(req.amount),
      fee: v.fee,
      receive: v.receive,
      usdValue: v.usdValue,
      status: "pending",
    });
    NotificationRepository.push({
      title: "Withdrawal request submitted",
      body: `${req.amount} ${req.symbol} to ${req.address.slice(0, 8)}…${req.address.slice(-6)} is pending processing.`,
    });

    return tx;
  },

  validateInternal({ symbol, amount, recipient, self }) {
    if (!recipient) return { ok: false, error: "Enter recipient email or UID" };
    if (self && (recipient === self.email || recipient === self.uid)) return { ok: false, error: "You cannot transfer to yourself" };
    const amt = Number(amount);
    if (!amt || amt <= 0) return { ok: false, error: "Enter a valid amount" };
    const bal = BalanceRepository.get(symbol);
    if (bal.available < amt) return { ok: false, error: "Insufficient available balance" };
    const usd = usdOf(symbol, amt);
    const lim = LimitsEngine.check(usd);
    if (!lim.ok) return lim;
    return { ok: true, usdValue: usd };
  },

  async submitInternal(req) {
    const v = this.validateInternal(req);
    if (!v.ok) throw new Error(v.error);
    BalanceRepository.debit(req.symbol, Number(req.amount));
    // Recorded as pending until the server-side transfer pipeline exists —
    // no fake "received" notification, no fake completion.
    const tx = WithdrawalRepository.create({
      type: "internal",
      symbol: req.symbol,
      network: "BITCLUB",
      address: req.recipient,
      memo: req.memo || "",
      amount: Number(req.amount),
      fee: 0,
      receive: Number(req.amount),
      usdValue: v.usdValue,
      status: "pending",
    });
    NotificationRepository.push({
      title: "Internal transfer submitted",
      body: `${req.amount} ${req.symbol} to ${req.recipient} is pending processing.`,
    });
    return tx;
  },

  validateSell({ symbol, amount, fiat, method }) {
    if (!fiat || !method) return { ok: false, error: "Choose fiat & payment method" };
    const amt = Number(amount);
    if (!amt || amt <= 0) return { ok: false, error: "Enter a valid amount" };
    const bal = BalanceRepository.get(symbol);
    if (bal.available < amt) return { ok: false, error: "Insufficient balance" };
    const usd = usdOf(symbol, amt);
    const lim = LimitsEngine.check(usd);
    if (!lim.ok) return lim;
    return { ok: true, usdValue: usd };
  },

  async submitSell(req) {
    const v = this.validateSell(req);
    if (!v.ok) throw new Error(v.error);
    const a = getAsset(req.symbol);
    const fiatRate = req.fiat === "EUR" ? 0.92 : req.fiat === "GBP" ? 0.78 : 1;
    const gross = a.priceUsd * Number(req.amount) * fiatRate;
    const fee = gross * (req.feeRate / 100);
    const net = gross - fee;

    BalanceRepository.freeze(req.symbol, Number(req.amount));
    // Recorded as pending until the server-side sell pipeline exists —
    // fiat is NOT credited and the sale is NOT marked completed.
    const tx = WithdrawalRepository.create({
      type: "sell",
      symbol: req.symbol,
      network: req.method,
      address: req.fiat,
      amount: Number(req.amount),
      fee,
      receive: net,
      fiat: req.fiat,
      usdValue: v.usdValue,
      status: "pending",
    });
    NotificationRepository.push({
      title: "Sell request submitted",
      body: `Sell ${req.amount} ${req.symbol} for ${net.toFixed(2)} ${req.fiat} is pending processing.`,
    });
    return tx;
  },
};

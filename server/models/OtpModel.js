const mongoose = require("mongoose");
const { Schema } = mongoose;

/**
 * KYC submission record.
 *
 * NOTE: this historically lived on the "otp" collection (OTP fields have
 * been removed — registration/login are direct with email+password). The
 * collection name is kept so existing KYC submissions remain readable.
 * The legacy `Otp`, `otpCreatedAt` and `status` fields are no longer part
 * of the schema; any leftover values in old documents are ignored.
 */
const verificationSchema = new Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  kycStatus: {
    type: String,
    default: "",
  },
  kycPic: {
    type: String, // base64 identity document — admin-only access
    default: "",
  },
  submittedAt: {
    type: Date,
    default: Date.now,
  },
  reviewedBy: {
    type: String, // admin email who last reviewed
    default: "",
  },
});

const KycModel = mongoose.model("otp", verificationSchema);
module.exports = KycModel;

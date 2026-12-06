const mongoose = require("mongoose");
const { Schema } = mongoose;

const verificationSchema = new Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  Otp: {
    type: String,       // stored as bcrypt hash — never plaintext
    default: "",
  },
  otpCreatedAt: {
    type: Date,         // used for 15-minute expiry check
    default: null,
  },
  status: {
    type: String,
    default: "",
  },
  kycStatus: {
    type: String,
    default: "",
  },
  kycPic: {
    type: String,
    default: "",
  },
});

const OtpModel = mongoose.model("otp", verificationSchema);
module.exports = OtpModel;

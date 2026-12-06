const express      = require("express");
const dotenv       = require("dotenv");
const mongoose     = require("mongoose");
const cookieParser = require("cookie-parser");
const cors         = require("cors");
const http         = require("http");

dotenv.config();

// =============================================================================
// App + Server
// =============================================================================
const app    = express();
const server = http.createServer(app);

app.set("trust proxy", 1);

// =============================================================================
// CORS — strict allowlist
// =============================================================================
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  "https://kyc-rho.vercel.app",
  "https://bitclub.vercel.app",
  "https://bitclub-spa.vercel.app",
  "https://apex-investment.vercel.app",
];

// Allow any *.vercel.app subdomain to support preview deployments,
// but reject all other unknown origins.
function isOriginAllowed(origin) {
  if (!origin) return false; // block requests with no origin (non-browser)
  if (allowedOrigins.includes(origin)) return true;
  // Only BITCLUB's own preview deployments — a generic *.vercel.app rule
  // would let any unrelated Vercel project call this API with credentials.
  if (/^https:\/\/bitclub[a-z0-9-]*\.vercel\.app$/.test(origin)) return true;
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow during local development (no origin header from same-host requests)
      if (process.env.NODE_ENV !== "production" && !origin) {
        return callback(null, true);
      }
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
  })
);

// =============================================================================
// Body parsing
// =============================================================================
app.use(express.json({ limit: "2mb" }));           // cap payload to prevent abuse
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// =============================================================================
// Routes
// =============================================================================
app.use("/", require("./routes/authRoute"));
app.use("/api", require("./routes/newsRoute"));

app.get("/", (req, res) => {
  res.send("BITCLUB API running.");
});

// =============================================================================
// Database
// =============================================================================
mongoose
  .connect(process.env.MONGO_URL)
  .then(() => console.log("✅ Database connected"))
  .catch((err) => console.error("❌ Database connection failed:", err.message));

// =============================================================================
// Start server + WebSocket
// =============================================================================
const PORT = process.env.PORT || 8080;

server.listen(PORT, () => {
  console.log(`🚀 BITCLUB server running on port ${PORT}`);

  // Start the news WebSocket on the same HTTP server.
  // The newsSocket module attaches a ws.Server to the http.Server,
  // which co-exists with Express without port conflicts.
  const startNewsSocket = require("./ws/newsSocket");
  startNewsSocket(server);
});

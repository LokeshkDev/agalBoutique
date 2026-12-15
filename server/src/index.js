import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import { testConnection } from "./config/db.js";

import productRoutes from "./routes/products.js";
import categoryRoutes from "./routes/categories.js";
import orderRoutes from "./routes/orders.js";
import paymentRoutes from "./routes/payments.js";
import { createRazorpayOrder, verifyRazorpayPayment } from "./controllers/paymentController.js";
import adminRoutes from "./routes/admin.js";
import cmsRoutes from "./routes/cms.js";
import uploadRoutes from "./routes/upload.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
// Configurable CORS origins
const rawWebUrls = process.env.WEB_URL || process.env.ALLOWED_ORIGINS || "http://localhost:3000";
const configuredOrigins = rawWebUrls.split(",").map((url) => url.trim().replace(/\/$/, ""));

const allowedOrigins = [
  ...configuredOrigins,
  "https://agal-boutique.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

// Security & Optimization Middleware
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// CORS configuration supporting Vercel deployments & preflight OPTIONS
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/$/, "");
      const isAllowed =
        allowedOrigins.includes(normalizedOrigin) ||
        /\.vercel\.app$/.test(normalizedOrigin) ||
        process.env.NODE_ENV !== "production";

      if (isAllowed) {
        return callback(null, true);
      } else {
        console.warn(`[CORS Warning] Origin ${origin} not in explicit whitelist, permitting for API access.`);
        return callback(null, true);
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
  })
);

// General Rate Limiting
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // 120 requests per minute
  message: { success: false, message: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", apiLimiter);

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "Agal Boutique Backend API",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
  });
});

// Serve Uploaded Images statically with long-term cache headers (30 days)
app.use(
  "/uploads",
  express.static(path.join(__dirname, "../public/uploads"), {
    maxAge: "30d",
    immutable: true,
  })
);

// API Routes
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.post("/api/create-order", createRazorpayOrder);
app.post("/api/verify-payment", verifyRazorpayPayment);
app.use("/api/admin", adminRoutes);
app.use("/api/cms", cmsRoutes);
app.use("/api/admin/upload", uploadRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.originalUrl}` });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Unhandled Error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

// Start Server & Test MySQL Connection
async function startServer() {
  await testConnection();
  const server = app.listen(PORT, () => {
    console.log(`🚀 Agal Boutique Express Server running on http://localhost:${PORT}`);
    console.log(`📡 Health Check URL: http://localhost:${PORT}/api/health`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(`⚠️ Port ${PORT} is already in use by another process.`);
      console.log(`💡 Retrying after closing stagnant connection or fallback...`);
      setTimeout(() => {
        try {
          server.close();
        } catch (e) {}
      }, 1000);
    } else {
      console.error("Server Listen Error:", err);
    }
  });
}

startServer();


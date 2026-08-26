require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const productRoutes = require("./routes/products");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orders");
const analyticsRoutes = require("./routes/analytics");
const categoryRoutes = require("./routes/categories");
const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

const allowedOrigins = [
  "https://www.mamidi.store",
  "https://mamidi.store",
  "http://localhost:5173",
  "http://localhost:3000",
];

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.use(express.json()); // parse JSON bodies
app.use(express.urlencoded({ extended: true })); // parse FormData text fields

let isMongoConnected = false;

// Connect to MongoDB
if (!MONGO_URI) {
  console.error("MONGO_URI is not configured. API routes will return 503 until it is set.");
} else {
  mongoose
    .connect(MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    })
    .then(() => {
      isMongoConnected = true;
      console.log("MongoDB connected");
    })
    .catch((err) => {
      isMongoConnected = false;
      console.error("MongoDB connection error:", err.message);
    });
}

mongoose.connection.on("connected", () => {
  isMongoConnected = true;
});

mongoose.connection.on("disconnected", () => {
  isMongoConnected = false;
});

mongoose.connection.on("error", (err) => {
  isMongoConnected = false;
  console.error("MongoDB runtime error:", err.message);
});

// Basic root / health
app.get("/", (req, res) => {
  res.send({
    message: "Mamidi ecom backend is running",
    mongo: isMongoConnected ? "connected" : "disconnected",
  });
});

app.get("/health", (req, res) => {
  res.status(isMongoConnected ? 200 : 503).json({
    status: isMongoConnected ? "ok" : "degraded",
    mongo: isMongoConnected ? "connected" : "disconnected",
  });
});

app.use("/api", (req, res, next) => {
  if (isMongoConnected) {
    return next();
  }

  return res.status(503).json({
    message: "Database connection is not ready. Check MONGO_URI and Render environment variables.",
  });
});

// Routes
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/uploads", express.static("uploads"));

// Error handler
app.use((err, req, res, next) => {
  console.error("🔥 FULL ERROR 👉", err);  // 👈 real error

  res.status(500).json({
    message: err?.message || "Server error",
  });
});

app.listen(PORT, () => {
  console.log(`Server started on http://localhost:${PORT}`);
});




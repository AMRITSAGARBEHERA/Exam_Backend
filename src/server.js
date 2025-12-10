require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const mongoose = require("mongoose");
const listEndpoints = require("express-list-endpoints");

// Load Models
require("./models/Subscription");

// Import Routes
const authRoutes = require("./routes/authRoutes");
const examRoutes = require("./routes/examRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");   // ⭐ ADDED

// Import Middleware
const { errorHandler } = require("./middlewares/errorHandler");

// Initialize App
const app = express();

// ========== Global Middleware ==========
app.use(helmet()); 
app.use(express.json());
app.use(morgan("dev"));
app.use(
  cors({
    origin: process.env.CLIENT_URL || "*",
    credentials: true,
  })
);

// ========== Routes ==========
app.use("/api/auth", authRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/dashboard", dashboardRoutes);


// Health check route
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date() });
});

// Error Handler Middleware
app.use(errorHandler);

// ========== Database Connection ==========
const PORT = process.env.PORT || 4000;

mongoose
  .connect(process.env.MONGO_URI, {
    autoIndex: true,
  })
  .then(() => {
    console.log("✅ MongoDB connected successfully");

    const endpoints = listEndpoints(app);

    app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}\n`);
    });
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });

module.exports = app;

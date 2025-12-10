// const express = require("express");
// const router = express.Router();
// const authController = require("../controllers/authController");
// const { authMiddleware } = require("../middlewares/authMiddleware");

// router.post("/register", authController.register);
// router.post("/login", authController.login);
// router.post("/forgot-password", authController.forgotPassword);
// router.post("/reset-password/:token", authController.resetPassword);

// router.post("/refresh", authController.refresh);
// router.get("/me", authMiddleware, authController.me);

// module.exports = router;

// ===============================================
// 🔐 AUTH ROUTES — SECURITY HARDENED
// ===============================================
const express = require("express");
const router = express.Router();

const rateLimit = require("express-rate-limit");
const { body, param } = require("express-validator");

const authController = require("../controllers/authController");
const { authMiddleware } = require("../middlewares/authMiddleware");

// =====================================================
// 🛡 Rate Limiting (Hard Protection for Auth Endpoints)
// =====================================================
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max attempts
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again later.",
  },
});

// =====================================================
// 🧼 Input Validation + Sanitization
// =====================================================

// Registration
const validateRegister = [
  body("name")
    .trim()
    .escape()
    .isLength({ min: 2, max: 120 })
    .withMessage("Name must be 2–120 characters"),

  body("email")
    .trim()
    .normalizeEmail()
    .isEmail()
    .withMessage("Invalid email"),

  body("password")
    .isStrongPassword()
    .withMessage("Password must be strong (min 8 chars, upper+lower+number+symbol)"),
];

// Login
const validateLogin = [
  body("email").trim().normalizeEmail().isEmail(),
  body("password").exists().withMessage("Password required"),
];

// Forgot Password
const validateForgotPassword = [
  body("email").trim().normalizeEmail().isEmail(),
];

// Reset Password
const validateResetPassword = [
  param("token").isString().withMessage("Invalid token"),
  body("password").isStrongPassword(),
];

// =====================================================
// 🔐 Secure Auth Routes
// =====================================================

// Register
router.post(
  "/register",
  authLimiter,
  validateRegister,
  authController.register
);

// Login
router.post(
  "/login",
  authLimiter,
  validateLogin,
  authController.login
);

// Forgot password
router.post(
  "/forgot-password",
  authLimiter,
  validateForgotPassword,
  authController.forgotPassword
);

// Reset password
router.post(
  "/reset-password/:token",
  authLimiter,
  validateResetPassword,
  authController.resetPassword
);

// Refresh token
router.post("/refresh", authLimiter, authController.refresh);

// Authenticated user info
router.get("/me", authMiddleware, authController.me);

module.exports = router;

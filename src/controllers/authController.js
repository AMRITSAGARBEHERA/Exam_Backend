// const bcrypt = require("bcryptjs");
// const jwt = require("jsonwebtoken");
// const User = require("../models/User");
// const crypto = require("crypto");
// const nodemailer = require("nodemailer");
// // Helper: create JWT
// const createToken = (payload, secret, expiresIn) => {
//   try {
//     return jwt.sign(payload, secret, { expiresIn });
//   } catch (err) {
//     console.error("Error creating JWT:", err);
//     throw err;
//   }
// };

// // ==================== FORGOT PASSWORD ====================

// exports.forgotPassword = async (req, res, next) => {
//   try {
//     const { email } = req.body;

//     if (!email) {
//       return res.status(400).json({ message: "Email is required" });
//     }

//     const user = await User.findOne({ email });
//     if (!user) {
//       return res.status(404).json({ message: "User not found" });
//     }

//     // Generate reset token
//     const resetToken = crypto.randomBytes(32).toString("hex");
//     user.resetToken = resetToken;
//     user.resetTokenExpiry = Date.now() + 3600000; // 1 hour
//     await user.save();

//     // Send email (using a dummy transporter for now)
//     const transporter = nodemailer.createTransport({
//       service: "gmail",
//       auth: {
//         user: process.env.EMAIL_USER,
//         pass: process.env.EMAIL_PASS,
//       },
//     });

//     const resetLink = `http://localhost:3000/reset-password/${resetToken}`;
//     await transporter.sendMail({
//       to: user.email,
//       subject: "Password Reset Request",
//       html: `<p>Click the link below to reset your password:</p>
//              <a href="${resetLink}">${resetLink}</a>`,
//     });

//     res.status(200).json({ message: "Password reset link sent to email" });
//   } catch (err) {
//     console.error("Error in forgotPassword:", err);
//     next(err);
//   }
// };
 
// // ==================== RESET PASSWORD ====================
// exports.resetPassword = async (req, res, next) => {
//   try {
//     const { token } = req.params;
//     const { newPassword } = req.body;

//     if (!token) {
//       return res.status(400).json({ message: "Reset token is required" });
//     }
//     if (!newPassword) {
//       return res.status(400).json({ message: "New password is required" });
//     }

//     // Find user with valid token
//     const user = await User.findOne({
//       resetToken: token,
//       resetTokenExpiry: { $gt: Date.now() },
//     });

//     if (!user) {
//       return res.status(400).json({ message: "Invalid or expired token" });
//     }

//     // Hash new password
//     const salt = await bcrypt.genSalt(12);
//     const passwordHash = await bcrypt.hash(newPassword, salt);

//     // Update user password and clear token
//     user.passwordHash = passwordHash;
//     user.resetToken = undefined;
//     user.resetTokenExpiry = undefined;
//     await user.save();

//     res.status(200).json({ message: "Password has been reset successfully" });
//   } catch (err) {
//     console.error("Error in resetPassword:", err);
//     res.status(500).json({ message: "Internal server error" });
//   }
// };

// // ==================== REGISTER ====================
// exports.register = async (req, res, next) => {
//   try {
//     const { name, email, password } = req.body;
//     console.log("Register request body:", req.body);

//     if (!name || !email || !password) {
//       console.warn("Missing fields in registration");
//       return res.status(400).json({ message: "Missing fields" });
//     }

//     // Check if user exists
//     let existing;
//     try {
//       existing = await User.findOne({ email });
//     } catch (err) {
//       console.error("Error checking existing user:", err);
//       return next(err);
//     }

//     if (existing) {
//       console.warn("Email already registered:", email);
//       return res.status(409).json({ message: "Email already registered" });
//     }

//     // Hash password
//     let passwordHash;
//     try {
//       const salt = await bcrypt.genSalt(12);
//       passwordHash = await bcrypt.hash(password, salt);
//       console.log("Password hashed successfully");
//     } catch (err) {
//       console.error("Error hashing password:", err);
//       return next(err);
//     }

//     // Create user
//     let user;
//     try {
//       user = await User.create({
//         name,
//         email,
//         passwordHash,
//         role: "candidate",
//       });
//       console.log("User created:", user._id);
//     } catch (err) {
//       console.error("Error creating user:", err);
//       return next(err);
//     }

//     // Generate JWT tokens
//     let token, refreshToken;
//     try {
//       token = createToken(
//         { id: user._id, role: user.role },
//         process.env.JWT_SECRET,
//         process.env.JWT_EXPIRES_IN || "1d"
//       );

//       refreshToken = createToken(
//         { id: user._id },
//         process.env.REFRESH_TOKEN_SECRET,
//         process.env.REFRESH_TOKEN_EXPIRES_IN || "7d"
//       );

//       console.log("Tokens generated successfully");
//     } catch (err) {
//       console.error("Error generating tokens:", err);
//       return next(err);
//     }

//     res.status(201).json({
//       user: { id: user._id, name: user.name, email: user.email, role: user.role },
//       token,
//       refreshToken,
//       message: "Registration successful",
//     });
//   } catch (err) {
//     console.error("Error in register endpoint:", err);
//     next(err);
//   }
// };

// // ==================== LOGIN ====================
// exports.login = async (req, res, next) => {
//   try {
//     const { email, password } = req.body;
//     console.log("Login request body:", req.body);

//     if (!email || !password) {
//       console.warn("Missing fields in login");
//       return res.status(400).json({ message: "Missing fields" });
//     }

//     let user;
//     try {
//       user = await User.findOne({ email });
//     } catch (err) {
//       console.error("Error finding user:", err);
//       return next(err);
//     }

//     if (!user) {
//       console.warn("User not found for email:", email);
//       return res.status(401).json({ message: "Invalid credentials" });
//     }

//     let valid;
//     try {
//       valid = await bcrypt.compare(password, user.passwordHash);
//     } catch (err) {
//       console.error("Error comparing password:", err);
//       return next(err);
//     }

//     if (!valid) {
//       console.warn("Invalid password for email:", email);
//       return res.status(401).json({ message: "Invalid credentials" });
//     }

//     let token, refreshToken;
//     try {
//       token = createToken(
//         { id: user._id, role: user.role },
//         process.env.JWT_SECRET,
//         process.env.JWT_EXPIRES_IN || "1d"
//       );

//       refreshToken = createToken(
//         { id: user._id },
//         process.env.REFRESH_TOKEN_SECRET,
//         process.env.REFRESH_TOKEN_EXPIRES_IN || "7d"
//       );

//       console.log("Login tokens generated for user:", user._id);
//     } catch (err) {
//       console.error("Error generating tokens:", err);
//       return next(err);
//     }

//     res.json({
//       user: { id: user._id, name: user.name, email: user.email, role: user.role },
//       token,
//       refreshToken,
//       message: "Login successful",
//     });
//   } catch (err) {
//     console.error("Error in login endpoint:", err);
//     next(err);
//   }
// };

// // ==================== REFRESH TOKEN ====================
// exports.refresh = async (req, res, next) => {
//   try {
//     const { refreshToken } = req.body;
//     console.log("Refresh token request:", refreshToken);

//     if (!refreshToken) {
//       console.warn("Missing refresh token");
//       return res.status(400).json({ message: "Missing refresh token" });
//     }

//     let payload;
//     try {
//       payload = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
//     } catch (e) {
//       console.warn("Invalid refresh token");
//       return res.status(401).json({ message: "Invalid refresh token" });
//     }

//     let user;
//     try {
//       user = await User.findById(payload.id);
//     } catch (err) {
//       console.error("Error fetching user for refresh token:", err);
//       return next(err);
//     }

//     if (!user) {
//       console.warn("User not found for refresh token");
//       return res.status(404).json({ message: "User not found" });
//     }

//     let token;
//     try {
//       token = createToken(
//         { id: user._id, role: user.role },
//         process.env.JWT_SECRET,
//         process.env.JWT_EXPIRES_IN || "1d"
//       );
//       console.log("New access token generated for user:", user._id);
//     } catch (err) {
//       console.error("Error generating new token:", err);
//       return next(err);
//     }

//     res.json({ token });
//   } catch (err) {
//     console.error("Error in refresh endpoint:", err);
//     next(err);
//   }
// };

// // ==================== GET CURRENT USER ====================
// exports.me = async (req, res, next) => {
//   try {
//     console.log("Fetching current user:", req.user?.id);
//     let user;
//     try {
//       user = await User.findById(req.user.id).select("-passwordHash");
//     } catch (err) {
//       console.error("Error fetching user:", err);
//       return next(err);
//     }

//     if (!user) {
//       console.warn("User not found:", req.user.id);
//       return res.status(404).json({ message: "User not found" });
//     }

//     res.json({ user });
//   } catch (err) {
//     console.error("Error in me endpoint:", err);
//     next(err);
//   }
// };


const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const sanitizeHtml = require("sanitize-html");

// Helper: create JWT
const createToken = (payload, secret, expiresIn) => {
  try {
    return jwt.sign(payload, secret, { expiresIn });
  } catch (err) {
    console.error("Error creating JWT:", err);
    throw err;
  }
};

// Utility: sanitize input
const cleanInput = (text) => sanitizeHtml(text || "", { allowedTags: [], allowedAttributes: {} }).trim();

// ==================== FORGOT PASSWORD ====================
exports.forgotPassword = async (req, res, next) => {
  try {
    const email = cleanInput(req.body.email);

    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetToken = resetToken;
    user.resetTokenExpiry = Date.now() + 3600000; // 1 hour
    await user.save();

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const resetLink = `${process.env.FRONTEND_URL || "http://localhost:3000"}/reset-password/${resetToken}`;
    await transporter.sendMail({
      to: user.email,
      subject: "Password Reset Request",
      html: `<p>Click the link below to reset your password:</p>
             <a href="${resetLink}">${resetLink}</a>`,
    });

    res.status(200).json({ message: "Password reset link sent to email" });
  } catch (err) {
    console.error("Error in forgotPassword:", err);
    next(err);
  }
};

// ==================== RESET PASSWORD ====================
exports.resetPassword = async (req, res, next) => {
  try {
    const token = cleanInput(req.params.token);
    const newPassword = cleanInput(req.body.newPassword);

    if (!token) return res.status(400).json({ message: "Reset token is required" });
    if (!newPassword) return res.status(400).json({ message: "New password is required" });

    const user = await User.findOne({ resetToken: token, resetTokenExpiry: { $gt: Date.now() } });
    if (!user) return res.status(400).json({ message: "Invalid or expired token" });

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    user.resetToken = undefined;
    user.resetTokenExpiry = undefined;
    await user.save();

    res.status(200).json({ message: "Password has been reset successfully" });
  } catch (err) {
    console.error("Error in resetPassword:", err);
    next(err);
  }
};

// ==================== REGISTER ====================
exports.register = async (req, res, next) => {
  try {
    const name = cleanInput(req.body.name);
    const email = cleanInput(req.body.email);
    const password = req.body.password;

    if (!name || !email || !password) return res.status(400).json({ message: "Missing fields" });

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ message: "Email already registered" });

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({ name, email, passwordHash, role: "candidate" });

    const token = createToken({ id: user._id, role: user.role }, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN || "1d");
    const refreshToken = createToken({ id: user._id }, process.env.REFRESH_TOKEN_SECRET, process.env.REFRESH_TOKEN_EXPIRES_IN || "7d");

    res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      token,
      refreshToken,
      message: "Registration successful",
    });
  } catch (err) {
    console.error("Error in register:", err);
    next(err);
  }
};

// ==================== LOGIN ====================
exports.login = async (req, res, next) => {
  try {
    const email = cleanInput(req.body.email);
    const password = req.body.password;

    if (!email || !password) return res.status(400).json({ message: "Missing fields" });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: "Invalid credentials" });

    const token = createToken({ id: user._id, role: user.role }, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN || "1d");
    const refreshToken = createToken({ id: user._id }, process.env.REFRESH_TOKEN_SECRET, process.env.REFRESH_TOKEN_EXPIRES_IN || "7d");

    res.json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      token,
      refreshToken,
      message: "Login successful",
    });
  } catch (err) {
    console.error("Error in login:", err);
    next(err);
  }
};

// ==================== REFRESH TOKEN ====================
exports.refresh = async (req, res, next) => {
  try {
    const refreshToken = cleanInput(req.body.refreshToken);
    if (!refreshToken) return res.status(400).json({ message: "Missing refresh token" });

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
    } catch {
      return res.status(401).json({ message: "Invalid refresh token" });
    }

    const user = await User.findById(payload.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const token = createToken({ id: user._id, role: user.role }, process.env.JWT_SECRET, process.env.JWT_EXPIRES_IN || "1d");

    res.json({ token });
  } catch (err) {
    console.error("Error in refresh:", err);
    next(err);
  }
};

// ==================== GET CURRENT USER ====================
exports.me = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("-passwordHash -resetToken -resetTokenExpiry -__v");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error("Error in me endpoint:", err);
    next(err);
  }
};

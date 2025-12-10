
const mongoose = require("mongoose");
const crypto = require("crypto");
const sanitizeHtml = require("sanitize-html");

// ============================================================
// 🔐 Encryption Setup (AES-256-GCM)
// ============================================================
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;

// Ensure Key is exactly 32 Bytes (Fixed Key)
let RAW_KEY = process.env.EXAM_SECRET_KEY || "12345678901234567890123456789012"; 
if (RAW_KEY.length < 32) RAW_KEY = RAW_KEY.padEnd(32, "0");
if (RAW_KEY.length > 32) RAW_KEY = RAW_KEY.slice(0, 32);
const ENCRYPTION_KEY = Buffer.from(RAW_KEY);

// 1. Encrypt Helper (Setter)
const encryptBoolean = (value) => {
  // Prevent Double Encryption
  if (typeof value === "string" && value.includes(":") && value.split(":").length === 3) {
    return value;
  }

  // Normalize boolean
  const boolValue = value === true || value === "true" || value === "1";

  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(boolValue ? "1" : "0", "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");
    return `${iv.toString("hex")}:${authTag}:${encrypted}`;
  } catch (err) {
    console.error("Encryption failed:", err);
    return "0"; 
  }
};

// 2. Decrypt Helper (Getter)
const decryptBoolean = (value) => {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  if (!value || typeof value !== "string" || !value.includes(":")) return false;
  
  try {
    const [ivHex, authTagHex, encrypted] = value.split(":");
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");
    
    return decrypted === "1";
  } catch (err) {
    return false;
  }
};

// ============================================================
// ✨ Sanitization Helper
// ============================================================
const clean = (text) => sanitizeHtml(text || "", { allowedTags: [], allowedAttributes: {} }).trim();

// ============================================================
// ✅ Option Schema
// ============================================================
const optionSchema = new mongoose.Schema({
  text: { type: String, required: true, set: clean },
  isCorrect: {
    type: String, 
    required: true,
    default: "false",
    set: encryptBoolean, // Encrypt on Save
    get: decryptBoolean, // Decrypt on Fetch
  },
}, { 
  toJSON: { getters: true }, 
  toObject: { getters: true } 
});

// ============================================================
// ✅ Question Schema
// ============================================================
const questionSchema = new mongoose.Schema({
  questionText: { type: String, required: true, set: clean },
  explanation: { type: String, set: clean },
  options: {
    type: [optionSchema],
    validate: {
      validator: function (options) {
        if (!Array.isArray(options) || options.length < 2) return false;
        // Validate raw or encrypted values
        return options.some((o) => {
          const val = o.isCorrect;
          if (val === true || val === "true") return true;
          if (typeof val === "string" && val.includes(":")) {
             return decryptBoolean(val) === true;
          }
          return false;
        });
      },
      message: "A question must have at least one correct option.",
    },
  },
});

// ============================================================
// ✅ Exam Schema (REMOVED SETS)
// ============================================================
const examSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, set: clean },
    subject: { type: String, required: true, set: clean },
    totalQuestions: { type: Number, required: true },
    duration: { type: Number, default: 60 },
    isFree: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    demoQuestions: [questionSchema],
    fullQuestions: [questionSchema],
    
    // examSets: []  <-- REMOVED
  },
  { 
    timestamps: true, 
    toJSON: { getters: true }, 
    toObject: { getters: true } 
  }
);

module.exports = mongoose.model("Exam", examSchema);
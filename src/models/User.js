const mongoose = require("mongoose");
const crypto = require("crypto");

// AES encryption key (store securely in .env)
const ENC_KEY = process.env.USER_ENC_KEY; // 32 bytes hex string
const IV_LENGTH = 16; // AES block size

// Encrypt text
function encrypt(text) {
  if (!text) return text;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(
    "aes-256-cbc",
    Buffer.from(ENC_KEY, "hex"),
    iv
  );
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return iv.toString("hex") + ":" + encrypted;
}

// Decrypt text
function decrypt(text) {
  if (!text) return text;
  const textParts = text.split(":");
  const iv = Buffer.from(textParts[0], "hex");
  const encryptedText = textParts[1];
  const decipher = crypto.createDecipheriv(
    "aes-256-cbc",
    Buffer.from(ENC_KEY, "hex"),
    iv
  );
  let decrypted = decipher.update(encryptedText, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, "Password is required"],
    },
    role: {
      type: String,
      enum: ["candidate", "admin"],
      default: "candidate",
    },

    // Track free attempts per exam
    freeAttemptsUsed: {
      type: Map,
      of: Number,
      default: {},
    },

    // Subscription details
    activeSubscription: {
      planId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subscription",
        default: null,
      },
      startDate: Date,
      endDate: Date,
      status: {
        type: String,
        enum: ["ACTIVE", "EXPIRED", "CANCELLED"],
        default: "EXPIRED",
      },
    },

    // ===============================
    // ⭐ COMPLETED EXAMS HISTORY FIELD
    // ===============================
    completedExams: [
      {
        examId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Exam",
        },
        examTitle: String,
        score: Number,      // percentage score
        status: String,     // Passed / Failed
        date: Date,         // submission date
      },
    ],

    // Others
    isVerified: { type: Boolean, default: false },
    verificationToken: String,
    resetToken: String,
    resetTokenExpiry: Date,
  },
  { timestamps: true }
);

// Pre-save hook to encrypt email before saving
userSchema.pre("save", function (next) {
  if (this.isModified("email")) {
    this.email = encrypt(this.email);
  }
  next();
});

// Instance method to get decrypted email
userSchema.methods.getDecryptedEmail = function () {
  return decrypt(this.email);
};

// Static method to encrypt email before searching
userSchema.statics.encryptEmail = function (email) {
  return encrypt(email);
};

module.exports = mongoose.model("User", userSchema);

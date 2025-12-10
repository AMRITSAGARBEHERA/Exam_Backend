const mongoose = require("mongoose");
const Result = require("../models/Result");
const Exam = require("../models/Exam");
const crypto = require("crypto");

// Same decrypt helper (isolated here so controller is independent)
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
let key = process.env.EXAM_SECRET_KEY || "12345678901234567890123456789012";
if (key.length !== 32) key = key.padEnd(32, "0").slice(0, 32);
const ENCRYPTION_KEY = Buffer.from(key, "utf8");

const decryptBoolean = (data) => {
  try {
    if (!data || typeof data !== "string") return false;
    const [ivHex, authTagHex, encrypted] = data.split(":");
    if (!ivHex || !authTagHex || !encrypted) {
      if (data === "true" || data === true) return true;
      if (data === "false" || data === false) return false;
      return data === "1";
    }
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted === "1";
  } catch (err) {
    console.error("Decryption error:", err);
    return false;
  }
};

// GET result by examId (for current user)
exports.getResultByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const userId = req.user?.id;

    if (!mongoose.Types.ObjectId.isValid(examId)) return res.status(400).json({ success: false, message: "Invalid exam ID" });

    const result = await Result.findOne({ userId, examId }).lean();
    if (!result) return res.status(404).json({ success: false, message: "Result not found" });

    const exam = await Exam.findById(examId).lean();
    const questions = exam.fullQuestions || [];

    const mappedDetails = (result.details || []).map((d) => {
      const q = questions.find((qItem) => qItem._id?.toString() === d.questionId?.toString());
      if (!q) return d;

      const decryptedOptions = (q.options || []).map((o) => ({
        text: o.text,
        isCorrect: decryptBoolean(o.isCorrect),
      }));

      return {
        ...d,
        questionText: q.questionText,
        options: decryptedOptions.map((o) => o.text),
        explanation: q.explanation,
        correctOption: decryptedOptions.findIndex((o) => o.isCorrect === true),
      };
    });

    const score = result?.score || 0;
    const total = result?.selectedQuestionCount || mappedDetails.length;
    const percentage = total > 0 ? Number(((score / total) * 100).toFixed(2)) : 0;

    return res.status(200).json({
      success: true,
      result: {
        ...result,
        totalQuestions: total,
        percentage,
        details: mappedDetails,
      },
    });
  } catch (error) {
    console.error("❌ getResultByExam Error:", error);
    return res.status(500).json({ success: false, message: "Server error fetching result" });
  }
};

// Check if the user already completed the exam
exports.checkCompletion = async (req, res) => {
  try {
    const { examId } = req.params;
    const userId = req.user?.id;

    if (!mongoose.Types.ObjectId.isValid(examId)) return res.status(400).json({ success: false, message: "Invalid exam ID" });

    const result = await Result.findOne({ examId, userId }).lean();
    if (!result) {
      return res.status(200).json({ success: true, completed: false });
    }

    return res.status(200).json({ success: true, completed: true, resultId: result._id });
  } catch (error) {
    console.error("❌ checkCompletion Error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Admin: list results for an exam (paginated)
exports.listResultsForExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Number(req.query.limit) || 25);
    const skip = (page - 1) * limit;

    const query = { examId };
    const total = await Result.countDocuments(query);
    const results = await Result.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();

    return res.status(200).json({ success: true, total, page, limit, results });
  } catch (error) {
    console.error("❌ listResultsForExam Error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

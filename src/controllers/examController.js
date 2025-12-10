const mongoose = require("mongoose");
const Exam = require("../models/Exam");
const User = require("../models/User");
const Result = require("../models/Result");

const csv = require("csv-parser");
const { Readable } = require("stream");
const sanitizeHtml = require("sanitize-html");
const crypto = require("crypto");

// ============================================================
// 🔐 Encryption Setup (AES-256-GCM)
// ============================================================
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16; // AES GCM IV length in bytes

let key = process.env.EXAM_SECRET_KEY || "12345678901234567890123456789012"; // 32 chars fallback

if (key.length !== 32) {
  console.warn("⚠️ EXAM_SECRET_KEY is not 32 chars. Using fallback/padded key.");
  key = key.padEnd(32, "0").slice(0, 32);
}

const ENCRYPTION_KEY = Buffer.from(key, "utf8");

// ============================================================
// Encryption / Decryption helpers
// ============================================================
const encryptBoolean = (value) => {
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(value ? "1" : "0", "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");
    return `${iv.toString("hex")}:${authTag}:${encrypted}`;
  } catch (err) {
    console.error("Encryption error:", err);
    return value ? "1" : "0";
  }
};

const decryptBoolean = (data) => {
  try {
    if (!data || typeof data !== "string") return false;
    const [ivHex, authTagHex, encrypted] = data.split(":");
    if (!ivHex || !authTagHex || !encrypted) {
      // not in encrypted format -> try to interpret simple strings
      if (data === "true" || data === true) return true;
      if (data === "false" || data === false) return false;
      // fallback for "0"/"1"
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

// ============================================================
// Helper utilities
// ============================================================
const clean = (text) =>
  sanitizeHtml(text || "", { allowedTags: [], allowedAttributes: {} }).trim();

const parseBoolean = (val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    val = val.toLowerCase().trim();
    return val === "true" || val === "1" || val === "yes";
  }
  return val === 1;
};

const sanitizeQuestion = (q) => ({
  questionText: clean(q.questionText),
  explanation: clean(q.explanation),
  options: (q.options || []).map((o) => ({
    text: clean(o.text),
    // Store as String to prevent CastError in Mongoose schema expecting string
    isCorrect: parseBoolean(o.isCorrect) ? "true" : "false",
  })),
});

const validateQuestions = (questions) => {
  if (!Array.isArray(questions)) throw new Error("Questions must be an array.");
  questions.forEach((q, index) => {
    if (!q.questionText) throw new Error(`Question ${index + 1} is missing text.`);
    if (!q.options || q.options.length < 2)
      throw new Error(`Question ${index + 1} needs 2+ options.`);

    const hasCorrect = q.options.some((o) => {
      const val = o.isCorrect;
      return val === true || val === "true" || (typeof val === "string" && val.length > 20);
    });

    if (!hasCorrect) {
      throw new Error(`Question ${index + 1} must have at least one correct answer.`);
    }
  });
};

const encryptFullQuestions = (questions = []) =>
  questions.map((q) => ({
    questionText: clean(q.questionText),
    explanation: clean(q.explanation),
    options: (q.options || []).map((o) => ({
      text: clean(o.text),
      isCorrect: encryptBoolean(o.isCorrect),
    })),
  }));

const decryptFullQuestions = (questions = []) =>
  questions.map((q) => ({
    questionText: q.questionText,
    explanation: q.explanation,
    options: (q.options || []).map((o) => ({
      text: o.text,
      isCorrect: decryptBoolean(o.isCorrect),
    })),
  }));

const pickRandom = (arr, n) => arr.sort(() => 0.5 - Math.random()).slice(0, n);

// ============================================================
// Controller functions
// ============================================================

exports.getAllExams = async (req, res) => {
  try {
    const exams = await Exam.find().select("title subject duration totalQuestions isFree");
    res.status(200).json({ success: true, exams });
  } catch (error) {
    console.error("Error fetching exams:", error);
    res.status(500).json({ success: false, message: "Failed to fetch exams" });
  }
};

exports.createExam = async (req, res) => {
  try {
    const title = clean(req.body.title);
    const subject = clean(req.body.subject);
    const duration = Number(req.body.duration);
    const totalQuestions = Number(req.body.totalQuestions);
    const isFree = req.body.isFree ?? true;

    if (!title || !subject || !duration || !totalQuestions)
      return res.status(400).json({ message: "All fields are required" });

    const exam = new Exam({
      title,
      subject,
      duration,
      totalQuestions,
      isFree,
      createdBy: req.user?.id,
    });
    await exam.save();
    res.status(201).json({ success: true, message: "Exam created successfully", exam });
  } catch (error) {
    console.error("Error creating exam:", error);
    res.status(500).json({ success: false, message: "Error creating exam" });
  }
};

exports.updateExam = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = {
      title: clean(req.body.title),
      subject: clean(req.body.subject),
      duration: Number(req.body.duration),
      totalQuestions: Number(req.body.totalQuestions),
      isFree: req.body.isFree,
    };

    const updatedExam = await Exam.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    if (!updatedExam) return res.status(404).json({ success: false, message: "Exam not found" });

    res.status(200).json({ success: true, message: "Exam updated successfully", exam: updatedExam });
  } catch (error) {
    console.error("Error updating exam:", error);
    res.status(500).json({ success: false, message: "Error updating exam" });
  }
};

exports.deleteExam = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedExam = await Exam.findByIdAndDelete(id);
    if (!deletedExam) return res.status(404).json({ success: false, message: "Exam not found" });

    res.status(200).json({ success: true, message: "Exam deleted successfully" });
  } catch (error) {
    console.error("Error deleting exam:", error);
    res.status(500).json({ success: false, message: "Error deleting exam" });
  }
};

exports.getExamById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "Invalid exam ID" });

    const exam = await Exam.findById(id).lean();
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });

    const hasActivePlan = req.user?.activeSubscription?.status === "ACTIVE" || process.env.DEV_PREMIUM_ACCESS === "true";

    res.status(200).json({
      success: true,
      exam: {
        ...exam,
        questions: hasActivePlan ? decryptFullQuestions(exam.fullQuestions) : exam.demoQuestions,
        accessType: hasActivePlan ? "FULL" : "DEMO",
      },
    });
  } catch (error) {
    console.error("Error fetching exam details:", error);
    res.status(500).json({ success: false, message: "Error fetching exam details" });
  }
};

exports.startExam = async (req, res) => {
  try {
    const { id } = req.params;
    const { desiredCount, mode } = req.query;
    const count = Number(desiredCount);

    if (!mongoose.Types.ObjectId.isValid(id))
      return res.status(400).json({ success: false, message: "Invalid exam ID" });

    const exam = await Exam.findById(id).lean();
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });

    const demoQuestions = exam.demoQuestions || [];
    const totalFullQuestions = exam.fullQuestions?.length || 0;

    let selectedQuestions = [];

    if (mode === "STUDY") {
      const limit = desiredCount ? Math.min(count, demoQuestions.length) : demoQuestions.length;
      selectedQuestions = pickRandom(demoQuestions, limit);
      return res.status(200).json({
        success: true,
        exam: {
          title: clean(exam.title),
          subject: clean(exam.subject),
          mode: "STUDY",
          totalQuestions: selectedQuestions.length,
          questions: selectedQuestions,
          accessType: "DEMO",
        },
      });
    }

    if (mode === "EXAM") {
      if (!desiredCount)
        return res.status(400).json({
          success: false,
          message: "desiredCount is required for EXAM mode",
        });

      const indices = Array.from({ length: totalFullQuestions }, (_, i) => i);
      const shuffled = pickRandom(indices, Math.min(count, totalFullQuestions));

      selectedQuestions = shuffled.map((i) => {
        const q = exam.fullQuestions[i];

        const decryptedOptions = (q.options || []).map((o) => {
          // handle pre-decrypted booleans, "true"/"false" or encrypted strings
          const isCorrect = (() => {
            try {
              if (typeof o.isCorrect === "boolean") return o.isCorrect;
              if (o.isCorrect === "true") return true;
              if (o.isCorrect === "false") return false;
              if (typeof o.isCorrect === "string" && o.isCorrect.includes(":")) return decryptBoolean(o.isCorrect);
              if (typeof o.isCorrect === "string" && o.isCorrect.length > 20) return decryptBoolean(o.isCorrect);
            } catch (err) {}
            return false;
          })();

          return {
            text: o.text,
            isCorrect,
          };
        });

        const correctIndex = decryptedOptions.findIndex((o) => o.isCorrect === true);

        return {
          questionId: q._id,
          questionText: q.questionText,
          options: decryptedOptions.map((o) => ({ text: o.text })), // hide correctness
          correctIndex, // optional: remove if you don't want client to know
          explanation: "",
        };
      });

      return res.status(200).json({
        success: true,
        exam: {
          title: clean(exam.title),
          subject: clean(exam.subject),
          mode: "EXAM",
          totalQuestions: selectedQuestions.length,
          questions: selectedQuestions,
          accessType: "FULL",
        },
      });
    }

    return res.status(400).json({
      success: false,
      message: "Invalid mode. Use STUDY or EXAM",
    });
  } catch (error) {
    console.error("❌ Error starting exam:", error);
    res.status(500).json({
      success: false,
      message: "Server error while starting exam",
    });
  }
};

exports.updateExamQuestions = async (req, res) => {
  try {
    const { id } = req.params;
    const { demoQuestions = [], fullQuestions = [] } = req.body;

    const exam = await Exam.findById(id);
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });

    if (demoQuestions.length > 0) {
      const sanitizedDemo = demoQuestions.map(sanitizeQuestion);
      validateQuestions(sanitizedDemo);
      exam.demoQuestions = sanitizedDemo;
    }

    if (fullQuestions.length > 0) {
      const sanitizedFull = fullQuestions.map(sanitizeQuestion);
      validateQuestions(sanitizedFull);
      // If you want to encrypt fullQuestions before saving uncomment line below:
      // exam.fullQuestions = encryptFullQuestions(sanitizedFull);
      // For backward compatibility we keep storing plain sanitizedFull but you can encrypt if desired:
      exam.fullQuestions = sanitizedFull;
    }

    await exam.save();
    res.json({ success: true, message: "Questions updated successfully.", exam });
  } catch (error) {
    console.error("❌ Update Error:", error);
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.uploadCSVQuestions = async (req, res) => {
  try {
    const { id, type } = req.params; // type = 'demo' or 'full'
    if (!["demo", "full"].includes(type)) return res.status(400).json({ message: "Invalid type." });
    if (!req.file) return res.status(400).json({ message: "CSV file required" });

    const exam = await Exam.findById(id);
    if (!exam) return res.status(404).json({ message: "Exam not found" });

    const stream = Readable.from(req.file.buffer);
    const parsedQuestions = [];

    stream
      .pipe(csv({ mapHeaders: ({ header }) => header.trim().toLowerCase() }))
      .on("data", (row) => {
        const questionText = clean(row.question || row.questiontext || "");
        const correctVal = (row.correct || row.correctoption || "").toString().trim();

        const options = [
          { text: clean(row.option1 || ""), isCorrect: correctVal === "1" || correctVal.toLowerCase() === "a" ? "true" : "false" },
          { text: clean(row.option2 || ""), isCorrect: correctVal === "2" || correctVal.toLowerCase() === "b" ? "true" : "false" },
          { text: clean(row.option3 || ""), isCorrect: correctVal === "3" || correctVal.toLowerCase() === "c" ? "true" : "false" },
          { text: clean(row.option4 || ""), isCorrect: correctVal === "4" || correctVal.toLowerCase() === "d" ? "true" : "false" },
        ];
        const explanation = clean(row.explanation || "");
        parsedQuestions.push({ questionText, options, explanation });
      })
      .on("end", async () => {
        if (!parsedQuestions.length) return res.status(400).json({ message: "CSV is empty." });

        try {
          validateQuestions(parsedQuestions);

          if (type === "demo") {
            exam.demoQuestions = parsedQuestions;
          } else {
            exam.fullQuestions = parsedQuestions;
          }

          await exam.save();
          res.status(200).json({
            success: true,
            message: `${type.toUpperCase()} questions uploaded.`,
            totalQuestions: parsedQuestions.length,
          });
        } catch (err) {
          res.status(400).json({ success: false, message: err.message });
        }
      });
  } catch (error) {
    console.error("❌ CSV Upload Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// ----------------- Submit Exam (stores to Result & User) -----------------
exports.submitExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { answers, startTime, endTime, mode, desiredCount } = req.body;
    const userId = req.user.id;

    console.log("📝 Submit Exam Request:", { examId, userId, answers, startTime, endTime, mode, desiredCount });

    const exam = await Exam.findById(examId).lean();
    if (!exam) {
      console.log("⚠️ Exam not found:", examId);
      return res.status(404).json({ success: false, message: "Exam not found" });
    }

    const questions = exam.fullQuestions || [];
    let correctCount = 0;
    let attempted = 0;
    const details = [];

    console.log(`📚 Total Questions in Exam: ${questions.length}`);

    for (const ans of answers) {
      const { questionIndex, answer: selectedAnswer } = ans;

      const q = questions.find(
        (qItem) => qItem._id?.toString() === questionIndex?.toString() || qItem.questionId === questionIndex
      );

      if (!q) {
        console.log(`⚠️ Question not found for ID: ${questionIndex}`);
        continue;
      }

      attempted++;

      const decryptedOptions = (q.options || []).map((o) => ({
        ...o,
        isCorrect: decryptBoolean(o.isCorrect),
      }));

      const correctIndex = decryptedOptions.findIndex((o) => o.isCorrect);
      const isCorrect = selectedAnswer === decryptedOptions[correctIndex]?.text;

      if (isCorrect) correctCount++;

      details.push({
        questionId: q._id,
        selected: selectedAnswer,
        correct: isCorrect,
        correctOption: correctIndex,
        attempted: true,
      });
    }

    const score = correctCount;
    console.log(`📊 Exam Summary: attempted=${attempted}, correct=${correctCount}, totalSelected=${desiredCount}, score=${score}`);

    const totalQuestionsToSave = Number(desiredCount) || answers.length || questions.length;

    // ⭐ Save result to Result table
    const result = await Result.findOneAndUpdate(
      { examId, userId },
      {
        score,
        correctCount,
        attempted,
        selectedQuestionCount: totalQuestionsToSave,
        details,
        submittedAt: endTime ? new Date(endTime) : new Date(),
      },
      { new: true, upsert: true }
    );

    console.log("💾 Result saved/updated:", result);

    // ==========================================
    // ⭐ NEW — PUSH to USER.completedExams ARRAY
    // ==========================================
    const percentage = Math.round((correctCount / totalQuestionsToSave) * 100);
    const passed = percentage >= (exam.passingMarks || 35); // Default 35 passing if not defined

    await User.findByIdAndUpdate(
      userId,
      {
        $push: {
          completedExams: {
            examId,
            examTitle: exam.title,
            score: percentage,
            status: passed ? "Passed" : "Failed",
            date: new Date(),
          },
        },
      }
    );

    console.log("🎉 Completed exam stored in user profile");

    return res.status(200).json({
      success: true,
      message: "Exam submitted successfully",
      result,
    });
  } catch (error) {
    console.error("❌ Submit Exam Error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};


// ----------------- Get Exam Result (with mapped question details) -----------------
exports.getExamResult = async (req, res) => {
  try {
    const { examId } = req.params;
    const userId = req.user?.id;

    const result = await Result.findOne({ userId, examId }).lean();
    if (!result) {
      return res.status(404).json({ success: false, message: "No result found for this exam" });
    }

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

    // Persist percentage if desired
    try {
      await Result.updateOne({ _id: result._id }, { percentage });
    } catch (err) {
      // non-fatal
    }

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
    console.error("❌ Get Exam Result Error:", error);
    return res.status(500).json({ success: false, message: "Server error fetching exam result" });
  }
};

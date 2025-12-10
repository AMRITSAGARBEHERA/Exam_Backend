const express = require("express");
const router = express.Router();
const multer = require("multer");

const { authMiddleware, adminOnly } = require("../middlewares/authMiddleware");
const examController = require("../controllers/examController");

// Destructure controller functions
const {
  getAllExams,
  createExam,
  updateExam,
  deleteExam,
  getExamById,
  startExam,
  updateExamQuestions,
  getExamResult,
  submitExam,
  uploadCSVQuestions,
} = examController;

// Multer setup for CSV uploads
const upload = multer({ storage: multer.memoryStorage() });


// ====================================================================
// 🧾 PUBLIC / STUDENT ROUTES
// ====================================================================

// Start an exam (Study/Exam Mode) ⇒ GET
router.get("/start/:id", authMiddleware, startExam);

// Submit an exam ⇒ POST
router.post("/submit/:examId", authMiddleware, submitExam);

// Fetch exam result ⇒ GET
router.get("/result/:examId", authMiddleware, getExamResult);

// Fetch single exam details ⇒ GET
router.get("/:id", authMiddleware, getExamById);

// Fetch all exams (student can view available exams) ⇒ GET
router.get("/", authMiddleware, getAllExams);


// ====================================================================
// 🔐  ADMIN ONLY ROUTES
// ====================================================================

// Create exam
router.post("/create", authMiddleware, adminOnly, createExam);

// Update exam metadata only (title, category, marks etc.)
router.put("/:id", authMiddleware, adminOnly, updateExam);

// Delete exam
router.delete("/:id", authMiddleware, adminOnly, deleteExam);

// Upload CSV Questions (full set / topic-wise)
router.post(
  "/upload-csv/:id/:type",
  authMiddleware,
  adminOnly,
  upload.single("file"),
  uploadCSVQuestions
);

// Update existing saved exam questions manually
router.put("/:id/questions", authMiddleware, adminOnly, updateExamQuestions);


// ====================================================================
// EXPORT
// ====================================================================
module.exports = router;

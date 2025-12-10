const User = require("../models/User");
const Exam = require("../models/Exam");
const Result = require("../models/Result");


exports.getDashboardData = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await User.findById(userId)
      .select("name activeSubscription completedExams")
      .lean();

    const exams = await Exam.find({})
      .select("title duration subject totalQuestions isFree")
      .lean();

    // recentAttempts = last 3 completed exams with marks
    const recentAttempts = (user.completedExams || [])
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 3) // last 3 only
      .map((attempt) => ({
        examId: attempt.examId,
        examTitle: attempt.examTitle,
        score: attempt.score,
        status: attempt.status,
        date: attempt.date,
      }));

    return res.json({
      success: true,
      user,
      exams,
      recentAttempts,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

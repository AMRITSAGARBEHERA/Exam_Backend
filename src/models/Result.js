const mongoose = require("mongoose");

const resultSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
    },
    score: {
      type: Number,
      required: true,
    },
    correctCount: {
      type: Number,
      required: true,
    },
    attempted: {
      type: Number,
      required: true,
    },
    selectedQuestionCount: {
      type: Number,
      required: true,
    },
    details: [
      {
        questionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Question",
        },
        selected: { type: String, default: null },
        selectedIndex: { type: Number, default: -1 },
        correct: { type: Boolean, default: false },
        correctOption: { type: Number, default: -1 },
        attempted: { type: Boolean, default: false },
      },
    ],
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Result", resultSchema);

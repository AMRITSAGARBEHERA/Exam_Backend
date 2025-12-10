const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    price: { type: Number, required: true },
    contactLimit: { type: Number, default: 0 },
    primeAccess: { type: Boolean, default: false },
    validityInMonths: { type: Number, default: 1 },
    razorpayPlanId: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subscription", subscriptionSchema);

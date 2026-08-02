const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Student",
    required: true,
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
  },
  productName: { type: String, required: true },
  xpSpent: { type: Number, required: true },
  // 🎯 YANGA QO'SHILGAN MAYDON:
  status: {
    type: String,
    enum: ["pending", "completed", "cancelled"],
    default: "pending", // Yaratilganda avtomatsiz 'pending' bo'ladi
  },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Order", orderSchema);
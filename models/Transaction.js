const mongoose = require("mongoose");

// XP tranzaksiyalari tarixi: har bir qo'shish/ayirish alohida yozuv
const transactionSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    // Ishorali miqdor: +50 (qo'shildi) yoki -10 (ayirildi)
    amount: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      enum: ["plus", "minus"],
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: "",
    },
    // O'zgarishdan keyingi balans
    balanceAfter: {
      type: Number,
    },
  },
  { timestamps: true }
);

// "Oxirgi tranzaksiyalar" so'rovi uchun
transactionSchema.index({ student: 1, createdAt: -1 });

module.exports =
  mongoose.models.Transaction || mongoose.model("Transaction", transactionSchema);

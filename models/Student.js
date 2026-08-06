const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Talabaning to'liq ismi (fullName) kiritilishi shart!"],
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      required: [true, "Telefon raqami (phone) kiritilishi shart!"],
      unique: true,
      trim: true,
    },
    xp: {
      type: Number,
      default: 0,
      min: [0, "XP qiymati manfiy bo'lishi mumkin emas!"],
    },
    group: {
      type: String,
      required: [true, "Guruh nomi (group) kiritilishi shart!"],
      trim: true,
    },
    telegramId: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model("Student", studentSchema);
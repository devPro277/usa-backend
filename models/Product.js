const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Mahsulot nomi kiritilishi shart!"],
      trim: true,
    },
    xp_cost: {
      type: Number,
      required: [true, "Mahsulot narxi (xp_cost) kiritilishi shart!"],
      min: [0, "Narx manfiy bo'lishi mumkin emas!"],
    },
    stock: {
      type: Number,
      required: [true, "Ombordagi son (stock) kiritilishi shart!"],
      min: [0, "Ombordagi son manfiy bo'lishi mumkin emas!"],
      default: 0,
    },
    imageUrl: {
      type: String,
      required: [true, "Mahsulot rasmi (imageUrl) kiritilishi shart!"],
      trim: true,
    },
  },
  {
    timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" },
    versionKey: false,
  }
);

module.exports = mongoose.model("Product", productSchema);

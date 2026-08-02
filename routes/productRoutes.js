const express = require("express");
const router = express.Router();
const Product = require("../models/Product");

const {
  getAllProducts,
  createProduct,
  deleteProduct,
  buyProduct,
} = require("../controllers/productController");

// 🎯 Barcha mahsulotlarni olish (GET) va Yangi mahsulot qo'shish (POST)
router.route("/")
  .get(getAllProducts)
  .post(createProduct);

// 🎯 Xarid qilish (POST)
router.route("/buy").post(buyProduct);

// 🎯 Mahsulotni tahrirlash (PUT)
router.put("/:id", async (req, res) => {
  try {
    const { name, xp_cost, stock, imageUrl } = req.body;

    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id,
      { name, xp_cost, stock, imageUrl },
      { new: true } // Yangilangan hujjatni qaytarish uchun
    );

    if (!updatedProduct) {
      return res.status(404).json({ message: "Mahsulot topilmadi!" });
    }

    res.json({ success: true, data: updatedProduct });
  } catch (error) {
    console.error("PUT Error:", error);
    res.status(500).json({ message: "Serverda xatolik yuz berdi" });
  }
});

// 🎯 Mahsulotni o'chirish (DELETE)
router.route("/:id").delete(deleteProduct);

module.exports = router;
const express = require("express");
const router = express.Router();
const Product = require("../models/Product");

const {
  getAllProducts,
  createProduct,
  deleteProduct,
  buyProduct,
} = require("../controllers/productController");

// 1. Barcha mahsulotlarni olish (GET) va Yangi mahsulot qo'shish (POST)
router.route("/")
  .get(getAllProducts)
  .post(createProduct);

// 2. Xarid qilish (POST) - Parametrli route'lardan TEPADA turishi shart!
router.post("/buy", buyProduct);

// 3. ID bo'yicha mahsulotni tahrirlash (PUT)
router.put("/:id", async (req, res) => {
  try {
    const { name, xp_cost, stock, imageUrl } = req.body;

    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id,
      { name, xp_cost, stock, imageUrl },
      { new: true }
    );

    if (!updatedProduct) {
      return res.status(404).json({ success: false, message: "Mahsulot topilmadi!" });
    }

    return res.json({ success: true, data: updatedProduct });
  } catch (error) {
    console.error("PUT Error:", error);
    return res.status(500).json({ success: false, message: "Serverda xatolik yuz berdi" });
  }
});

// 4. Mahsulotni o'chirish (DELETE)
router.delete("/:id", deleteProduct);

module.exports = router;
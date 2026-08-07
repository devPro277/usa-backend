const express = require("express");
const router = express.Router();
const Product = require("../models/Product");

const {
  getAllProducts,
  createProduct,
  deleteProduct,
  buyProduct,
} = require("../controllers/productController");

// Barcha mahsulotlarni olish va yangi qo'shish
router.get("/", getAllProducts);
router.post("/", createProduct);

// Mahsulot xarid qilish
router.post("/buy", buyProduct);

// Mahsulotni tahrirlash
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

// Mahsulotni o'chirish
router.delete("/:id", deleteProduct);

module.exports = router;
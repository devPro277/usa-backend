const Product = require("../models/Product");
const bot = require("../bot/index");
const { purchaseProduct, notifyAdmins, PurchaseError } = require("../services/purchaseService");

// @desc    Barcha mahsulotlarni olish
// @route   GET /api/products
const getAllProducts = async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: products,
    });
  } catch (error) {
    console.error(`productController.getAll xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Mahsulotlarni olishda server xatoligi yuz berdi!",
    });
  }
};

// @desc    Yangi mahsulot qo'shish
// @route   POST /api/products
const createProduct = async (req, res) => {
  try {
    const { name, xp_cost, stock, imageUrl } = req.body;

    if (!name || xp_cost === undefined || stock === undefined || !imageUrl) {
      return res.status(400).json({
        success: false,
        message: "Iltimos, barcha majburiy maydonlarni to'ldiring!",
      });
    }

    const newProduct = await Product.create({
      name: String(name).trim(),
      xp_cost: Number(xp_cost),
      stock: Number(stock),
      imageUrl: String(imageUrl).trim(),
    });

    return res.status(201).json({
      success: true,
      data: newProduct,
    });
  } catch (error) {
    console.error(`productController.create xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: error.message || "Mahsulot qo'shishda server xatoligi yuz berdi!",
    });
  }
};

// @desc    Mahsulotni o'chirish
// @route   DELETE /api/products/:id
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Mahsulot topilmadi!",
      });
    }

    await Product.deleteOne({ _id: id });

    return res.status(200).json({
      success: true,
      data: { _id: id },
    });
  } catch (error) {
    console.error(`productController.delete xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Mahsulotni o'chirishda server xatoligi yuz berdi!",
    });
  }
};

// @desc    Mahsulot xarid qilish (XP yechiladi, ombor kamayadi, Order va Transaction yoziladi, adminga xabar ketadi)
// @route   POST /api/products/buy
// Asosiy mantiq services/purchaseService.js da — Telegram botdagi "Market" xaridi ham aynan shuni ishlatadi.
const buyProduct = async (req, res) => {
  const { studentId, productId } = req.body || {};

  console.log("📥 BUY REQUEST RECEIVED:", { studentId, productId });

  if (!studentId || !productId) {
    return res.status(400).json({
      success: false,
      message: "studentId va productId kiritilishi shart!",
    });
  }

  try {
    const result = await purchaseProduct({ student: studentId, productId });

    // Adminga xabar javobni kechiktirmasligi uchun kutib o'tirilmaydi (notifyAdmins xato tashlamaydi)
    notifyAdmins(bot, result);

    return res.status(200).json({
      success: true,
      message: `Tabriklaymiz! "${result.product.name}" muvaffaqiyatli xarid qilindi!`,
      data: {
        remainingXP: result.student.xp,
        remainingStock: result.product.stock,
        orderId: result.order._id,
      },
    });
  } catch (error) {
    if (error instanceof PurchaseError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error(`❌ productController.buyProduct xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Xaridni amalga oshirishda server xatoligi yuz berdi!",
    });
  }
};

module.exports = {
  getAllProducts,
  createProduct,
  deleteProduct,
  buyProduct,
};

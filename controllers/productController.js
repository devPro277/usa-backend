const mongoose = require("mongoose");
const Product = require("../models/Product");
const Student = require("../models/Student");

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

// @desc    Mahsulot xarid qilish (Atomik va Race-Condition xavfsiz)
// @route   POST /api/products/buy
const buyProduct = async (req, res) => {
  // Parallel so'rovlarda ma'lumotlar uzviyligini ta'minlash uchun Transaction ishlatamiz
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { studentId, productId } = req.body;

    if (!studentId || !productId) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: "studentId va productId kiritilishi shart!",
      });
    }

    // DB so'rovlarini session bilan bog'laymiz
    const student = await Student.findById(studentId).session(session);
    const product = await Product.findById(productId).session(session);

    if (!student) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }

    if (!product) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ success: false, message: "Mahsulot topilmadi!" });
    }

    if (product.stock <= 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: "Afsuski, ushbu mahsulot omborda tugagan!",
      });
    }

    if ((student.xp || 0) < product.xp_cost) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: `Sizda XP yetarli emas! Kerakli XP: ${product.xp_cost}, sizda: ${student.xp || 0} XP`,
      });
    }

    // Atomik amallar: stock va xp ni kamaytirish
    student.xp -= product.xp_cost;
    product.stock -= 1;

    await student.save({ session });
    await product.save({ session });

    // Tranzaksiyani muvaffaqiyatli yakunlaymiz
    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: `Tabriklaymiz! "${product.name}" muvaffaqiyatli xarid qilindi!`,
      data: {
        remainingXP: student.xp,
        remainingStock: product.stock,
      },
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(`productController.buyProduct xatoligi: ${error.message}`);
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
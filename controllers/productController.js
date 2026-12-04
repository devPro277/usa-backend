const Product = require("../models/Product");
const bot = require("../bot/index");
const {
  purchaseProduct,
  findStudent,
  PurchaseError,
} = require("../services/purchaseService");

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

// @desc    Mahsulot xarid qilish (Web App "Do'kon") va Adminga bildirishnoma yuborish
// @route   POST /api/products/buy
// Xarid mantig'i (XP/ombor tekshiruvi, Order va Transaction yozish) services/purchaseService.js da —
// Telegram botdagi "Market" ham aynan shuni ishlatadi.
const buyProduct = async (req, res) => {
  try {
    const { studentId, productId } = req.body;

    console.log("📥 BUY REQUEST RECEIVED:", { studentId, productId });

    if (!studentId || !productId) {
      return res.status(400).json({
        success: false,
        message: "studentId va productId kiritilishi shart!",
      });
    }

    const foundStudent = await findStudent(studentId);
    if (!foundStudent) {
      console.error("❌ Student topilmadi:", studentId);
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }

    const { student, product } = await purchaseProduct({
      student: foundStudent,
      productId,
    });

    // 📩 ADMIN TELEGRAM BOTIGA XABAR YUBORISH (Bir nechta admin ID bo'lsa ham ishlaydi)
    // Xarid allaqachon saqlangan: xabar yuborilmay qolsa ham xarid bekor bo'lmaydi.
    const adminIds = process.env.ADMIN_TELEGRAM_ID
      ? process.env.ADMIN_TELEGRAM_ID.split(",").map((id) => id.trim()).filter(Boolean)
      : [];

    if (adminIds.length > 0) {
      const messageText =
`🛍 *YANGI XARID AMALGA OSHIRILDI!*

👤 *Talaba:* ${student.fullName || student.firstName || student.name || "Noma'lum"}
📞 *Tel:* ${student.phone || student.phoneNumber || "Kiritilmagan"}
👥 *Guruh:* ${student.group || "Noma'lum"}
🎁 *Mahsulot:* ${product.name}
💰 *Narxi:* ${product.xp_cost} XP
📉 *Qolgan balans:* ${student.xp} XP
📦 *Qolgan sotuv soni:* ${product.stock} ta`;

      for (const adminId of adminIds) {
        try {
          if (bot && typeof bot.sendMessage === "function") {
            await bot.sendMessage(adminId, messageText, { parse_mode: "Markdown" });
            console.log(`✅ Adminga (${adminId}) xabar muvaffaqiyatli ketdi!`);
          } else {
            console.warn("⚠️ Bot instance topilmadi yoki sendMessage funksiyasi yo'q!");
          }
        } catch (botErr) {
          console.error(`❌ Admin (${adminId}) ga Telegram xabar yuborishda xatolik:`, botErr.message);
        }
      }
    } else {
      console.warn("⚠️ ADMIN_TELEGRAM_ID .env da topilmadi yoki bo'sh!");
    }

    return res.status(200).json({
      success: true,
      message: `Tabriklaymiz! "${product.name}" muvaffaqiyatli xarid qilindi!`,
      data: {
        remainingXP: student.xp,
        remainingStock: product.stock,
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
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Student = require("../models/Student");
const bot = require("../bot/index"); 
const Transaction = require("../models/Transaction");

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

// @desc    Mahsulot xarid qilish va Adminga bildirishnoma yuborish
// @route   POST /api/products/buy
// controllers/productController.js


// ... (getAllProducts, createProduct, deleteProduct o'zgarishsiz qoladi)

const buyProduct = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { studentId, productId } = req.body;

    console.log("📥 BUY REQUEST RECEIVED:", { studentId, productId });

    if (!studentId || !productId) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: "studentId va productId kiritilishi shart!",
      });
    }

    // 💡 ID MongoDB _id, telegramId yoki telegram_id bo'lishini e'tiborga olib qidiramiz
    let student = null;
    if (mongoose.Types.ObjectId.isValid(studentId)) {
      student = await Student.findById(studentId).session(session);
    }
    
    if (!student) {
      student = await Student.findOne({
        $or: [{ telegramId: String(studentId) }, { telegram_id: String(studentId) }],
      }).session(session);
    }

    const product = await Product.findById(productId).session(session);

    if (!student) {
      await session.abortTransaction();
      session.endSession();
      console.error("❌ Student topilmadi:", studentId);
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }

    if (!product) {
      await session.abortTransaction();
      session.endSession();
      console.error("❌ Product topilmadi:", productId);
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

    // Tranzaksiyani bajarish
    student.xp -= product.xp_cost;
    product.stock -= 1;

    await student.save({ session });
    await product.save({ session });

    await session.commitTransaction();
    session.endSession();

    // Ayirilgan XP "Oxirgi tranzaksiyalar" tarixiga yoziladi.
    // Commitdan keyin yoziladi: tarix yozilmay qolsa ham xarid bekor bo'lmaydi (xato faqat logga tushadi).
    await Transaction.log(student, -product.xp_cost, `Xarid: ${product.name}`);

    // 📩 ADMIN TELEGRAM BOTIGA XABAR YUBORISH (Bir nechta admin ID bo'lsa ham ishlaydi)
    const adminIds = process.env.ADMIN_TELEGRAM_ID
      ? process.env.ADMIN_TELEGRAM_ID.split(",").map((id) => id.trim()).filter(Boolean)
      : [];

    if (adminIds.length > 0) {
      const messageText = 
`🛍 *YANGI XARID AMALGA OSHIRILDI!*

👤 *Talaba:* ${student.fullName || student.firstName || student.name || 'Noma\'lum'}
📞 *Tel:* ${student.phone || student.phoneNumber || 'Kiritilmagan'}
👥 *Guruh:* ${student.group || 'Noma\'lum'}
🎁 *Mahsulot:* ${product.name}
💰 *Narxi:* ${product.xp_cost} XP
📉 *Qolgan balans:* ${student.xp} XP
📦 *Qolgan sotuv soni:* ${product.stock} ta`;

      for (const adminId of adminIds) {
        try {
          if (bot && typeof bot.sendMessage === "function") {
            await bot.sendMessage(adminId, messageText, { parse_mode: "Markdown" });
            console.log(`✅ Adminga (${adminId}) xabar muvaffaqiyatli ketdi!`);
          } else if (bot && bot.telegram && typeof bot.telegram.sendMessage === "function") {
            await bot.telegram.sendMessage(adminId, messageText, { parse_mode: "Markdown" });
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
    await session.abortTransaction();
    session.endSession();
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


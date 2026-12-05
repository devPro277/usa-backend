// services/purchaseService.js
//
// Do'kon xaridining YAGONA mantiqi. Uni ham Mini App endpointi (controllers/productController.js),
// ham Telegram bot (bot/index.js) chaqiradi, shuning uchun ikkalasida XP tekshiruvi, ombor,
// buyurtma (Order) va tranzaksiya (Transaction) yozuvlari bir xil ishlaydi.
//
// Xavfsizlik: XP va ombor shartli atomik yangilanishlar bilan o'zgaradi
//   - ombor:  { stock: { $gt: 0 } }  -> $inc stock -1   (omborda yo'q bo'lsa ketmaydi)
//   - XP:     { xp: { $gte: narx } } -> $inc xp -narx   (XP yetmasa ketmaydi, manfiy bo'lmaydi)
// Ikki xarid bir vaqtda kelsa ham ortiqcha sotilmaydi. Keyingi qadam yiqilsa, avvalgisi qaytariladi.
// MongoDB sessiya/replica set talab qilinmaydi (standalone bazada ham ishlaydi).

const mongoose = require("mongoose");
const Student = require("../models/Student");
const Product = require("../models/Product");
const Order = require("../models/Order");
const Transaction = require("../models/Transaction");

class PurchaseError extends Error {
  // code: STUDENT_NOT_FOUND | PRODUCT_NOT_FOUND | OUT_OF_STOCK | NOT_ENOUGH_XP | PURCHASE_FAILED
  constructor(code, message, status = 400, details = {}) {
    super(message);
    this.name = "PurchaseError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const isDoc = (value) => value && typeof value === "object" && value._id;

// student: Student hujjati, Mongo _id yoki Telegram ID bo'lishi mumkin
const findStudent = async (ref) => {
  if (isDoc(ref)) return Student.findById(ref._id); // XP ning eng yangi qiymati uchun qayta o'qiymiz

  const key = String(ref ?? "").trim();
  if (!key) return null;

  let student = null;
  if (mongoose.Types.ObjectId.isValid(key)) student = await Student.findById(key);
  if (!student) {
    student = await Student.findOne({ $or: [{ telegramId: key }, { telegram_id: key }] });
  }
  return student;
};

const restoreStock = async (productId) => {
  try {
    await Product.updateOne({ _id: productId }, { $inc: { stock: 1 } });
  } catch (err) {
    console.error(`❌ Ombor qaytarilmadi (productId=${productId}): ${err.message}`);
  }
};

const outOfStock = () =>
  new PurchaseError("OUT_OF_STOCK", "Afsuski, ushbu mahsulot omborda tugagan!", 400);

const notEnoughXp = (have, need) =>
  new PurchaseError(
    "NOT_ENOUGH_XP",
    `Sizda XP yetarli emas! Kerakli XP: ${need}, sizda: ${have} XP`,
    400,
    { have, need }
  );

/**
 * Mahsulot xarid qilish.
 * @param {{ student: object|string, productId: string }} params
 * @returns {Promise<{ student, product, order, xpSpent }>} student/product — YANGILANGAN hujjatlar
 * @throws {PurchaseError}
 */
const purchaseProduct = async ({ student: studentRef, productId }) => {
  const student = await findStudent(studentRef);
  if (!student) throw new PurchaseError("STUDENT_NOT_FOUND", "Talaba topilmadi!", 404);

  const product = mongoose.Types.ObjectId.isValid(String(productId || ""))
    ? await Product.findById(productId)
    : null;
  if (!product) throw new PurchaseError("PRODUCT_NOT_FOUND", "Mahsulot topilmadi!", 404);

  const cost = Number(product.xp_cost) || 0;
  const have = Number(student.xp) || 0;

  // Tez tekshiruv (foydalanuvchiga aniq xabar berish uchun). Haqiqiy himoya pastdagi atomik yangilanishlarda.
  if (product.stock <= 0) throw outOfStock();
  if (have < cost) throw notEnoughXp(have, cost);

  // 1) Ombordan 1 ta ayiramiz
  const updatedProduct = await Product.findOneAndUpdate(
    { _id: product._id, stock: { $gt: 0 } },
    { $inc: { stock: -1 } },
    { new: true }
  );
  if (!updatedProduct) throw outOfStock();

  // 2) XP ni yechamiz (narx 0 bo'lsa yechiladigan narsa yo'q)
  let updatedStudent = student;
  if (cost > 0) {
    try {
      updatedStudent = await Student.findOneAndUpdate(
        { _id: student._id, xp: { $gte: cost } },
        { $inc: { xp: -cost } },
        { new: true }
      );
    } catch (err) {
      await restoreStock(product._id);
      throw err;
    }

    if (!updatedStudent) {
      // Tekshiruvdan keyin XP kamayib qolgan (parallel xarid): omborni qaytaramiz
      await restoreStock(product._id);
      const fresh = await Student.findById(student._id);
      throw notEnoughXp(Number(fresh?.xp) || 0, cost);
    }
  }

  // 3) Buyurtma — botdagi "Xaridlarim" shu modeldan o'qiydi
  let order;
  try {
    order = await Order.create({
      student: updatedStudent._id,
      product: updatedProduct._id,
      productName: updatedProduct.name,
      xpSpent: cost,
      status: "pending",
    });
  } catch (err) {
    console.error(`❌ Buyurtma yozilmadi, XP va ombor qaytarilmoqda: ${err.message}`);
    const rollback = [Product.updateOne({ _id: product._id }, { $inc: { stock: 1 } })];
    if (cost > 0) rollback.push(Student.updateOne({ _id: student._id }, { $inc: { xp: cost } }));
    const results = await Promise.allSettled(rollback);
    results
      .filter((r) => r.status === "rejected")
      .forEach((r) => console.error(`❌ Qaytarishda xatolik: ${r.reason?.message}`));
    throw new PurchaseError(
      "PURCHASE_FAILED",
      "Xaridni amalga oshirishda server xatoligi yuz berdi!",
      500
    );
  }

  // 4) Tranzaksiya (-XP) — Mini App "Asosiy" sahifasidagi "Oxirgi tranzaksiyalar" shu modeldan o'qiydi.
  //    Tarix yozilmay qolsa ham xarid bekor qilinmaydi (xato faqat logga tushadi).
  if (cost > 0) {
    try {
      await Transaction.create({
        student: updatedStudent._id,
        amount: -cost,
        type: "minus",
        title: `Xarid: ${updatedProduct.name}`,
        balanceAfter: Number(updatedStudent.xp) || 0,
      });
    } catch (err) {
      console.error(`❌ Tranzaksiya yozilmadi (xarid muvaffaqiyatli): ${err.message}`);
    }
  }

  return { student: updatedStudent, product: updatedProduct, order, xpSpent: cost };
};

/**
 * Adminlarga Telegram orqali xabar (ADMIN_TELEGRAM_ID — vergul bilan ajratilgan bir nechta ID bo'lishi mumkin).
 * Hech qachon xato tashlamaydi.
 */
const notifyAdmins = async (bot, { student, product, xpSpent }) => {
  try {
    const adminIds = process.env.ADMIN_TELEGRAM_ID
      ? process.env.ADMIN_TELEGRAM_ID.split(",").map((id) => id.trim()).filter(Boolean)
      : [];

    if (adminIds.length === 0) {
      console.warn("⚠️ ADMIN_TELEGRAM_ID .env da topilmadi yoki bo'sh!");
      return;
    }

    const send =
      bot && typeof bot.sendMessage === "function"
        ? (id, text, opts) => bot.sendMessage(id, text, opts)
        : bot && bot.telegram && typeof bot.telegram.sendMessage === "function"
          ? (id, text, opts) => bot.telegram.sendMessage(id, text, opts)
          : null;

    if (!send) {
      console.warn("⚠️ Bot instance topilmadi yoki sendMessage funksiyasi yo'q!");
      return;
    }

    const text =
      `🛍 *YANGI XARID AMALGA OSHIRILDI!*\n\n` +
      `👤 *Talaba:* ${student.fullName || student.firstName || student.name || "Noma'lum"}\n` +
      `📞 *Tel:* ${student.phone || student.phoneNumber || "Kiritilmagan"}\n` +
      `👥 *Guruh:* ${student.group || "Noma'lum"}\n` +
      `🎁 *Mahsulot:* ${product.name}\n` +
      `💰 *Narxi:* ${xpSpent} XP\n` +
      `📉 *Qolgan balans:* ${student.xp} XP\n` +
      `📦 *Qolgan sotuv soni:* ${product.stock} ta`;

    for (const adminId of adminIds) {
      try {
        await send(adminId, text, { parse_mode: "Markdown" });
      } catch (markdownErr) {
        try {
          // Ism/mahsulot nomidagi "_" yoki "*" Markdown'ni buzsa, oddiy matn sifatida yuboramiz
          await send(adminId, text.replace(/\*/g, ""));
        } catch (err) {
          console.error(`❌ Admin (${adminId}) ga Telegram xabar yuborishda xatolik: ${err.message}`);
        }
      }
    }
  } catch (err) {
    console.error(`❌ Adminlarga xabar yuborishda xatolik: ${err.message}`);
  }
};

module.exports = { purchaseProduct, notifyAdmins, PurchaseError };

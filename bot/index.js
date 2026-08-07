require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const Student = require('../models/Student'); 
const Product = require('../models/Product');
const Order = require('../models/Order');

// Telefon raqamidan faqat oxirgi 9 ta raqamni ajratib olish
const normalizePhone = (rawPhone) => {
  if (!rawPhone) return "";
  const digits = String(rawPhone).replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : digits;
};

// Web App URL 'ini .env dan yoki default qiymatdan olish
const WEB_APP_URL = process.env.WEB_APP_URL || "https://sizning-webapp-url.netlify.app";

const buildMainMenuKeyboard = () => ({
  reply_markup: {
    inline_keyboard: [
      // 🚀 WEB APP (MINI APP) TUGMASI
      [{ text: "🚀 Web App Profil (Mini App)", web_app: { url: WEB_APP_URL } }],
      [{ text: "👤 Profil", callback_data: "menu:profile" }],
      [{ text: "🛒 Market", callback_data: "menu:market" }],
      [{ text: "📜 Xaridlarim", callback_data: "menu:history" }],
    ],
  },
});

const buildPhoneRequestKeyboard = () => ({
  reply_markup: {
    keyboard: [
      [
        {
          text: "📱 Telefon raqamni yuborish",
          request_contact: true,
        },
      ],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
});

const startBot = async () => {
  const token = process.env.BOT_TOKEN;

  if (!token) {
    console.warn("OGOHLANTIRISH: BOT_TOKEN .env faylida topilmadi.");
    return null;
  }

  const bot = new TelegramBot(token, {
    polling: {
      interval: 300,
      autoStart: true,
      params: { timeout: 10 }
    }
  });

  try {
    await bot.deleteWebHook();
    console.log("--> Webhook muvaffaqiyatli o'chirildi (Polling rejimiga o'tildi).");
  } catch (whErr) {
    console.error("Webhook o'chirishda xatolik:", whErr.message);
  }

  bot.on("polling_error", (error) => {
    console.error(`Telegram bot polling xatoligi: ${error.message}`);
  });

  // --- /start buyrug'i ---
  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    const telegramId = String(msg.from.id);

    try {
      // Telegram ID bo'yicha ham telegramId, ham telegram_id kalitlarini tekshiramiz
      const existingStudent = await Student.findOne({
        $or: [{ telegramId: telegramId }, { telegram_id: telegramId }]
      });

      if (existingStudent) {
        await bot.sendMessage(
          chatId,
          `Xush kelibsiz, *${existingStudent.fullName || existingStudent.firstName || "O'quvchi"}*! Quyidagi menyudan birini tanlang:`,
          { parse_mode: "Markdown", ...buildMainMenuKeyboard() }
        );
        return;
      }

      // Agar topilmasa, kontakt so'raymiz
      await bot.sendMessage(
        chatId,
        "Assalomu alaykum! *UniSphere Academy* botiga xush kelibsiz.\n\n" +
        "⚠️ *Diqqat:* Botdan foydalanish uchun o'quv markaz administratori sizni tizimga qo'shgan bo'lishi kerak.\n\n" +
        "Profilingizni tasdiqlash uchun pastdagi *'📱 Telefon raqamni yuborish'* tugmasini bosing.",
        { parse_mode: "Markdown", ...buildPhoneRequestKeyboard() }
      );
    } catch (error) {
      console.error(`/start xatoligi: ${error.message}`);
      await bot.sendMessage(chatId, "Kutilmagan xatolik yuz berdi. Iltimos, keyinroq urinib ko'ring.");
    }
  });

  // --- Kontakt qabul qilish ---
  bot.on("contact", async (msg) => {
    const chatId = msg.chat.id;
    const telegramId = String(msg.from.id);

    try {
      if (!msg.contact || String(msg.contact.user_id) !== telegramId) {
        await bot.sendMessage(chatId, "⚠️ Iltimos, faqat o'zingizning telefon raqamingizni yuboring.");
        return;
      }

      const rawPhone = msg.contact.phone_number;
      const incomingShortPhone = normalizePhone(rawPhone);

      console.log(`\n--- KONTAKT QABUL QILINDI ---`);
      console.log(`Telegram User ID: ${telegramId}`);
      console.log(`Kelgan telefon: ${rawPhone} -> Normalizatsiya: ${incomingShortPhone}`);

      const allStudents = await Student.find();
      console.log(`Bazadagi umumiy talabalar soni: ${allStudents.length}`);

      const matchedStudent = allStudents.find((student) => {
        const storedPhone = student.phone || student.phoneNumber || "";
        const storedShortPhone = normalizePhone(storedPhone);
        return storedShortPhone.length >= 9 && storedShortPhone === incomingShortPhone;
      });

      if (!matchedStudent) {
        console.log(`❌ MOS KELADIGAN TALABA TOPILMADI!`);

        await bot.sendMessage(
          chatId,
          "❌ Kechirasiz, sizning telefon raqamingiz tizimda topilmadi!\n\n" +
          "Iltimos, o'quv markaz administratoriga murojaat qiling va telefon raqamingizni ro'yxatga qo'shdiring.",
          { reply_markup: { remove_keyboard: true } }
        );
        return;
      }

      console.log(`✅ Talaba topildi: ${matchedStudent.fullName || matchedStudent.firstName} (ID: ${matchedStudent._id})`);

      // IKKALA MAYDONGA HAM TELEGRAM ID NI SAQLAYMIZ (Backend ham, WebApp ham muammosiz tanishi uchun)
      matchedStudent.telegramId = telegramId;
      matchedStudent.telegram_id = telegramId;
      await matchedStudent.save();

      await bot.sendMessage(
        chatId,
        `Tabriklaymiz, *${matchedStudent.fullName || matchedStudent.firstName}*! Profilingiz muvaffaqiyatli bog'landi. 🎉`,
        { parse_mode: "Markdown", reply_markup: { remove_keyboard: true } }
      );

      await bot.sendMessage(chatId, "Quyidagi menyudan birini tanlang:", buildMainMenuKeyboard());
    } catch (error) {
      console.error(`contact handler xatoligi: ${error.message}`);
      await bot.sendMessage(chatId, "Profilni bog'lashda xatolik yuz berdi. Iltimos qaytadan urinib ko'ring.");
    }
  });

  // --- Market mahsulotlarini yuborish ---
  const sendMarketProducts = async (chatId) => {
    try {
      const products = await Product.find({ stock: { $gt: 0 } }).sort({ createdAt: -1 });

      if (products.length === 0) {
        return bot.sendMessage(chatId, "Hozircha marketda sotuvda mahsulotlar yo'q.", buildMainMenuKeyboard());
      }

      await bot.sendMessage(chatId, "🛒 *UniSphere Market* — Mavjud sovg'alar va mahsulotlar:", { parse_mode: "Markdown" });

      for (const product of products) {
        const caption = `🎁 *${product.name}*\n\n💰 Narxi: *${product.xp_cost} XP*\n📦 Omborda: *${product.stock} ta*`;
        const keyboard = {
          inline_keyboard: [
            [{ text: `🛍️ Xarid qilish (${product.xp_cost} XP)`, callback_data: `buy:${product._id}` }]
          ]
        };

        if (product.imageUrl) {
          try {
            let photoPayload = product.imageUrl;
            if (product.imageUrl.startsWith("data:image")) {
              const base64Data = product.imageUrl.replace(/^data:image\/\w+;base64,/, "");
              photoPayload = Buffer.from(base64Data, "base64");
            }

            await bot.sendPhoto(chatId, photoPayload, { caption, parse_mode: "Markdown", reply_markup: keyboard });
          } catch (imgErr) {
            await bot.sendMessage(chatId, caption, { parse_mode: "Markdown", reply_markup: keyboard });
          }
        } else {
          await bot.sendMessage(chatId, caption, { parse_mode: "Markdown", reply_markup: keyboard });
        }
      }
    } catch (error) {
      await bot.sendMessage(chatId, "Market mahsulotlarini yuklashda xatolik yuz berdi.");
    }
  };

  // --- Xaridlar tarixi ---
  const sendPurchaseHistory = async (chatId, telegramId) => {
    try {
      const student = await Student.findOne({
        $or: [{ telegramId: telegramId }, { telegram_id: telegramId }]
      });

      if (!student) {
        return bot.sendMessage(chatId, "⚠️ Profilingiz topilmadi yoki admin tomonidan o'chirilgan. Qaytadan /start bosing.");
      }

      const orders = await Order.find({ student: student._id }).sort({ createdAt: -1 }).limit(10);

      if (orders.length === 0) {
        return bot.sendMessage(chatId, "🛒 Sizda hali xaridlar tarixi mavjud emas.", buildMainMenuKeyboard());
      }

      let historyText = "📜 *Sizning oxirgi xaridlaringiz:*\n\n";
      orders.forEach((ord, index) => {
        const date = new Date(ord.createdAt).toLocaleDateString("uz-UZ", {
          timeZone: "Asia/Tashkent",
          day: "2-digit",
          month: "2-digit",
          year: "numeric"
        });
        historyText += `${index + 1}. *${ord.productName}* — ${ord.xpSpent} XP\n📅 _${date}_\n\n`;
      });

      await bot.sendMessage(chatId, historyText, { parse_mode: "Markdown", ...buildMainMenuKeyboard() });
    } catch (error) {
      await bot.sendMessage(chatId, "Xaridlar tarixini yuklashda xatolik yuz berdi.");
    }
  };

  // --- Text xabarlar ---
  bot.on("message", async (msg) => {
    if (!msg.text || msg.text.startsWith("/")) return;

    const chatId = msg.chat.id;
    const telegramId = String(msg.from.id);
    const text = msg.text.trim();

    const student = await Student.findOne({
      $or: [{ telegramId: telegramId }, { telegram_id: telegramId }]
    });

    if (!student) {
      return bot.sendMessage(chatId, "⚠️ Profilingiz topilmadi. Qaytadan /start buyrug'ini yuboring.");
    }

    if (text.includes("Profil")) {
      return bot.sendMessage(
        chatId,
        `👤 *Profil ma'lumotlari*\n\nIsm: *${student.fullName || student.firstName}*\nGuruh: *${student.group || "Kiritilmagan"}*\n💰 XP balans: *${student.xp || 0} XP*`,
        { parse_mode: "Markdown", ...buildMainMenuKeyboard() }
      );
    }

    if (text.includes("Market")) return sendMarketProducts(chatId);
    if (text.includes("Xaridlarim")) return sendPurchaseHistory(chatId, telegramId);
  });

  // --- Callback Queries ---
  bot.on("callback_query", async (query) => {
    const chatId = query.message ? query.message.chat.id : query.from.id;
    const telegramId = String(query.from.id);
    const data = query.data;

    try {
      await bot.answerCallbackQuery(query.id).catch(() => {});

      const student = await Student.findOne({
        $or: [{ telegramId: telegramId }, { telegram_id: telegramId }]
      });

      if (!student) {
        await bot.sendMessage(chatId, "⚠️ Profilingiz topilmadi yoki o'chirilgan. Iltimos, /start buyrug'ini yuboring.");
        return;
      }

      if (data === "menu:profile") {
        const profileText = `👤 *Profil ma'lumotlari*\n\nIsm: *${student.fullName || student.firstName}*\nGuruh: *${student.group || "Kiritilmagan"}*\n💰 XP balans: *${student.xp || 0} XP*`;
        await bot.sendMessage(chatId, profileText, { parse_mode: "Markdown", ...buildMainMenuKeyboard() });
        return;
      }

      if (data === "menu:market") return sendMarketProducts(chatId);
      if (data === "menu:history") return sendPurchaseHistory(chatId, telegramId);

      if (data.startsWith("buy:")) {
        const productId = data.replace("buy:", "");
        const product = await Product.findById(productId);

        if (!product || product.stock <= 0) {
          await bot.sendMessage(chatId, "⚠️ Kechirasiz, ushbu mahsulot omborda tugagan.");
          return;
        }

        if ((student.xp || 0) < product.xp_cost) {
          await bot.sendMessage(
            chatId,
            `⚠️ *XP yetarli emas!*\n\nSizda: *${student.xp || 0} XP*\nKerak: *${product.xp_cost} XP*`,
            { parse_mode: "Markdown" }
          );
          return;
        }

        const updatedProduct = await Product.findOneAndUpdate(
          { _id: product._id, stock: { $gt: 0 } },
          { $inc: { stock: -1 } },
          { new: true }
        );

        const updatedStudent = await Student.findOneAndUpdate(
          { _id: student._id, xp: { $gte: product.xp_cost } },
          { $inc: { xp: -product.xp_cost } },
          { new: true }
        );

        if (!updatedStudent) {
          await Product.findOneAndUpdate({ _id: product._id }, { $inc: { stock: 1 } });
          await bot.sendMessage(chatId, "⚠️ Tranzaksiyada xatolik yuz berdi.");
          return;
        }

        await Order.create({
          student: updatedStudent._id,
          product: updatedProduct._id,
          productName: updatedProduct.name,
          xpSpent: product.xp_cost,
          status: 'pending',
        });

        await bot.sendMessage(
          chatId,
          `🎉 *Xarid muvaffaqiyatli amalga oshirildi!*\n\n📦 Mahsulot: *${updatedProduct.name}*\n💳 Yechilgan XP: *-${product.xp_cost} XP*\n💰 Qolgan XP balans: *${updatedStudent.xp} XP*`,
          { parse_mode: "Markdown", ...buildMainMenuKeyboard() }
        );

        // Admin telegram notification
        const adminIds = process.env.ADMIN_TELEGRAM_ID ? process.env.ADMIN_TELEGRAM_ID.split(",") : [];
        const adminMessage = 
          `🛍️ *YANGI XARID AMALGA OSHIRILDI!*\n\n` +
          `👤 *O'quvchi:* ${updatedStudent.fullName || updatedStudent.firstName}\n` +
          `📞 *Telefon:* ${updatedStudent.phone || "Kiritilmagan"}\n` +
          `📚 *Guruh:* ${updatedStudent.group || "Kiritilmagan"}\n` +
          `🎁 *Mahsulot:* ${updatedProduct.name}\n` +
          `💰 *Sarflangan XP:* ${product.xp_cost} XP\n` +
          `📦 *Omborda qoldi:* ${updatedProduct.stock} ta`;

        for (const adminId of adminIds) {
          try {
            await bot.sendMessage(adminId.trim(), adminMessage, { parse_mode: "Markdown" });
          } catch (err) {}
        }
      }
    } catch (error) {
      console.error(`callback_query xatoligi: ${error.message}`);
    }
  });

  console.log("Telegram bot muvaffaqiyatli ishga tushdi (polling rejimida).");
  return bot;
};
// bot/index.js fayli oxirida:
module.exports = bot;
module.exports = startBot;
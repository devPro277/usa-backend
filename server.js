const path = require("path");
// .env faylini loyiha ildizidan aniq yuklaymiz
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");
const productRoutes = require("./routes/productRoutes");
const studentRoutes = require("./routes/studentRoutes");
const startBot = require("./bot/index"); 

const app = express();

// Middlewares (Mo'ljallangan so'rovlarni qabul qilish sozlamalari)
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Bosh sahifa API testi
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "UniSphere Academy backend API ishlamoqda!",
  });
});

// API Yo'nalishlari (Routelar)
app.use("/api/products", productRoutes);
app.use("/api/students", studentRoutes);

// 404 Handler (Mavjud bo'lmagan marshrutlar uchun)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `So'ralgan manzil topilmadi: ${req.originalUrl}`,
  });
});

// Server xatoliklarini markazlashtirilgan holda ushlash
app.use((err, req, res, next) => {
  console.error(`Kutilmagan server xatoligi: ${err.stack}`);
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Serverda kutilmagan xatolik yuz berdi!",
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // 1. MongoDB bazasiga ulanamiz
    await connectDB();

    // 2. HTTP Serverni ishga tushiramiz
    const server = app.listen(PORT, () => {
      console.log(`Server ${PORT}-portda muvaffaqiyatli ishga tushdi.`);
    });

    // 3. Telegram Botni ishga tushiramiz
    startBot();

    // Ishlanmay qolgan unhandledRejection xatoliklarini ushlash
    process.on("unhandledRejection", (err) => {
      console.error(`Ishlanmagan Promise xatoligi: ${err.message}`);
      server.close(() => process.exit(1));
    });
  } catch (error) {
    console.error(`Serverni ishga tushirishda xatolik: ${error.message}`);
  }
};
// Express Backend: routes/attendance.js yoki server.js

app.post('/api/attendance/qr-checkin', async (req, res) => {
  try {
    const { code } = req.body;
    console.log("Skanerlangan QR kod matni:", code);

    // 1. QR kodni tekshirish (Masalan: test uchun har qanday kodni qabul qilamiz)
    if (!code) {
      return res.status(400).json({ message: "QR kod kelmadi" });
    }

    // 2. Shu yerda o'quvchiga MongoDB'da +10 XP yoziladi
    // req.user orqali o'quvchi ID'si olinadi (Telegram initData bergan bo'lsa)

    return res.status(200).json({
      success: true,
      message: "Davomat tasdiqlandi!",
      earnedPoints: 10
    });
  } catch (error) {
    console.error("QR Check-in xatosi:", error);
    return res.status(500).json({ message: "Serverda xatolik yuz berdi" });
  }
});
// ADMIN LOGIN ENDPOINT
app.post("/api/admin/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Admin paroli va loginingizni SHU YERDA o'zingiz belgilaysiz:
    const ADMIN_EMAIL = "admin@unisphera.uz"; // yoki test uchun o'zingiz xohlagan email
    const ADMIN_PASSWORD = "Admin#123!user";  // Maxsus belgilari bor o'sha parolingiz

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      return res.status(200).json({
        success: true,
        message: "Muvaffaqiyatli login qilindi!",
        token: "admin-fake-jwt-token-12345", // Frontend saqlab olishi uchun token
        admin: {
          email: ADMIN_EMAIL,
          role: "admin"
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        message: "Email yoki parol noto'g'ri!"
      });
    }
  } catch (error) {
    console.error("Admin login xatosi:", error);
    return res.status(500).json({ message: "Serverda xatolik yuz berdi" });
  }
});

startServer();
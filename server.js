const path = require("path");
// .env faylini loyiha ildizidan aniq yuklaymiz
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");
const productRoutes = require("./routes/productRoutes");
const studentRoutes = require("./routes/studentRoutes");
const teacherRoutes = require("./routes/teacherRoutes");
const groupRoutes = require("./routes/groupRoutes");
const startBot = require("./bot/index"); 

const app = express();

app.use(cors({
  origin: [
    /\.vercel\.app$/,
    'http://localhost:5173'
  ],
  credentials: true
}));

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 1. Bosh sahifa API testi
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "UniSphere Academy backend API ishlamoqda!",
  });
});

// 2. API Yo'nalishlari (Routelar)
app.use("/api/products", productRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/groups", groupRoutes);

// 3. ADMIN LOGIN ENDPOINT
app.post("/api/admin/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const ADMIN_EMAIL = "admin@unisphera.uz"; 
    const ADMIN_PASSWORD = "Admin#123!user"; 

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      return res.status(200).json({
        success: true,
        message: "Muvaffaqiyatli login qilindi!",
        token: "admin-fake-jwt-token-12345",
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

// 4. QR DAVOMAT ENDPOINT
app.post('/api/attendance/qr-checkin', async (req, res) => {
  try {
    const { code } = req.body;
    console.log("Skanerlangan QR kod matni:", code);

    if (!code) {
      return res.status(400).json({ message: "QR kod kelmadi" });
    }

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

// =========================================================
// MUHIM: 404 VA ERROR HANDLERLAR BARCHA ROUTELARDAN KEYIN BO'LISHI SHART!
// =========================================================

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

    // 3. Telegram Botni xavfsiz ishga tushiramiz
    try {
      if (typeof startBot === 'function') {
        startBot();
      }
    } catch (botErr) {
      console.error("Telegram botni ishga tushirishda xato (Server ishlashda davom etadi):", botErr.message);
    }

    // Ishlanmay qolgan unhandledRejection xatoliklarini ushlash
    process.on("unhandledRejection", (err) => {
      console.error(`Ishlanmagan Promise xatoligi: ${err.message}`);
      server.close(() => process.exit(1));
    });
  } catch (error) {
    console.error(`Serverni ishga tushirishda xatolik: ${error.message}`);
  }
};
// Express keshini (ETag) o'chiramiz - har doim 200 OK va yangi ma'lumot ketsin
app.disable('etag');

startServer();
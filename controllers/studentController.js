const Student = require("../models/Student");
const Order = require("../models/Order");
const Transaction = require("../models/Transaction");

// Telefon raqamni standart shaklga keltirish (faqat raqamlar)
const cleanPhone = (phone) => String(phone || "").replace(/\D/g, "");

// Oxirgi 9 raqam bo'yicha regex. Bazada "+998 90 123 45 67" kabi saqlangan bo'lsa ham mos keladi.
// Raqam 9 tadan kam bo'lsa null qaytaradi (aks holda bo'sh regex HAMMA talabaga mos kelib qolardi).
const phoneRegex = (phone) => {
  const last9 = cleanPhone(phone).slice(-9);
  if (last9.length < 9) return null;
  return new RegExp(last9.split("").join("\\D*") + "\\D*$");
};

// Guruh nomini regex uchun xavfsiz qilish (".", "+", "(" kabi belgilar maxsus ma'no bermasin)
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// XP o'zgarishini tarixga yozish. Tarix yozilmay qolsa ham XP o'zgarishi bekor qilinmaydi.
const logTransaction = async (student, delta, title) => {
  if (!delta) return;
  try {
    await Transaction.create({
      student: student._id,
      amount: delta,
      type: delta > 0 ? "plus" : "minus",
      title: (title && String(title).trim()) || (delta > 0 ? "XP mukofoti" : "XP ayirildi"),
      balanceAfter: Number(student.xp) || 0,
    });
  } catch (error) {
    console.error(`Tranzaksiyani yozishda xatolik: ${error.message}`);
  }
};

// @desc    Hamma talabalarni olish
// @route   GET /api/students
// @access  Public
// controllers/studentController.js

const getAll = async (req, res) => {
  try {
    const { group } = req.query;
    let query = {};

    if (group) {
      // "frontend-01" va "Frontend-01" bir xil guruh sanaladi (katta-kichik harf va chetdagi bo'shliqlar e'tiborga olinmaydi)
      query.group = new RegExp(`^\\s*${escapeRegex(String(group).trim())}\\s*$`, "i");
    }

    const students = await Student.find(query).sort({ xp: -1 });

    res.status(200).json({
      success: true,
      data: students,
    });
  } catch (error) {
    console.error("Talabalarni olishda xatolik:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Yangi talaba qo'shish (Admin tomonidan)
// @route   POST /api/students
// @access  Public
const create = async (req, res) => {
  try {
    const { fullName, name, phone, xp, points, group } = req.body;

    const studentName = fullName || name;
    const studentXp = xp !== undefined ? xp : (points !== undefined ? points : 0);

    if (!studentName || !phone || !group) {
      return res.status(400).json({
        success: false,
        message: "Iltimos, barcha majburiy maydonlarni to'ldiring: Ism, Telefon, Guruh!",
      });
    }

    const rawPhone = cleanPhone(phone);

    const dupRegex = phoneRegex(rawPhone);
    const existingStudent = dupRegex ? await Student.findOne({ phone: dupRegex }) : null;

    if (existingStudent) {
      return res.status(400).json({
        success: false,
        message: "Bu telefon raqami bilan talaba allaqachon ro'yxatdan o'tgan!",
      });
    }

    const student = await Student.create({
      fullName: String(studentName).trim(),
      phone: String(phone).trim(),
      xp: Number(studentXp) || 0,
      group: String(group).trim(),
    });

    const studentObj = student.toObject();

    return res.status(201).json({
      success: true,
      data: {
        ...studentObj,
        name: studentObj.fullName,
        points: studentObj.xp,
      },
    });
  } catch (error) {
    console.error(`studentController.create xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Talaba qo'shishda server xatoligi yuz berdi!",
    });
  }
};

// @desc    Talabaning XP balansini yangilash
// @route   PATCH /api/students/:id/xp
// @access  Public
const updateXP = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, reason } = req.body;

    if (amount === undefined || isNaN(amount)) {
      return res.status(400).json({
        success: false,
        message: "XP miqdori (amount) to'g'ri ko'rsatilmadi!",
      });
    }

    const updatedStudent = await Student.findByIdAndUpdate(
      id,
      { $inc: { xp: Number(amount) } },
      { new: true, runValidators: true }
    );

    if (!updatedStudent) {
      return res.status(404).json({
        success: false,
        message: "Talaba topilmadi!",
      });
    }

    // XP o'zgarishi "Oxirgi tranzaksiyalar" tarixiga yoziladi
    await logTransaction(updatedStudent, Number(amount), reason);

    const studentObj = updatedStudent.toObject();

    return res.status(200).json({
      success: true,
      data: {
        ...studentObj,
        name: studentObj.fullName,
        points: studentObj.xp,
      },
    });
  } catch (error) {
    console.error(`studentController.updateXP xatoligi: ${error.message}`);
    return res.status(500).json({ success: false, message: "XP yangilashda xatolik!" });
  }
};

// @desc    Talabani ID bo'yicha tahrirlash
// @route   PUT /api/students/:id
// @access  Public
const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, name, phone, xp, points, group } = req.body;

    const student = await Student.findById(id);

    if (!student) {
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }

    const oldXp = Number(student.xp) || 0;

    const newName = fullName || name;
    if (newName !== undefined) student.fullName = String(newName).trim();

    if (phone !== undefined) {
      student.phone = String(phone).trim();
    }

    const newXp = xp !== undefined ? xp : points;
    if (newXp !== undefined) {
      student.xp = Number(newXp) >= 0 ? Number(newXp) : 0;
    }

    if (group !== undefined) student.group = String(group).trim();

    const updatedStudent = await student.save();

    // Admin XP ni to'g'ridan-to'g'ri o'zgartirgan bo'lsa, farq tarixga yoziladi
    await logTransaction(
      updatedStudent,
      (Number(updatedStudent.xp) || 0) - oldXp,
      "Admin tomonidan tuzatildi"
    );

    const studentObj = updatedStudent.toObject();

    return res.status(200).json({
      success: true,
      data: {
        ...studentObj,
        name: studentObj.fullName,
        points: studentObj.xp,
      },
    });
  } catch (error) {
    console.error(`studentController.update xatoligi: ${error.message}`);
    return res.status(500).json({ success: false, message: "Talabani yangilashda xatolik!" });
  }
};

// @desc    Talabani ID bo'yicha olish
// @route   GET /api/students/:id
const getById = async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }
    const obj = student.toObject();
    return res.status(200).json({
      success: true,
      data: { ...obj, name: obj.fullName, points: obj.xp },
    });
  } catch (error) {
    console.error(`studentController.getById xatoligi: ${error.message}`);
    return res.status(400).json({ success: false, message: "Noto'g'ri talaba ID!" });
  }
};

// @desc    Talabani ID bo'yicha o'chirish
// @route   DELETE /api/students/:id
// @access  Public
const remove = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await Student.findById(id);

    if (!student) {
      return res.status(404).json({ success: false, message: "Talaba topilmadi!" });
    }

    await Student.deleteOne({ _id: id });
    // O'chirilgan talabaning tranzaksiyalari ham tozalanadi
    await Transaction.deleteMany({ student: id });

    return res.status(200).json({
      success: true,
      data: { _id: id },
    });
  } catch (error) {
    console.error(`studentController.remove xatoligi: ${error.message}`);
    return res.status(500).json({ success: false, message: "Talabani o'chirishda xatolik!" });
  }
};

// @desc    Admin statistikalarini olish
// @route   GET /api/students/admin/stats
// @access  Public
const getAdminStats = async (req, res) => {
  try {
    const totalStudents = await Student.countDocuments();

    const pendingOrders = await Order.countDocuments({
      $or: [{ status: "pending" }, { status: { $exists: false } }],
    });

    const xpAggregation = await Student.aggregate([
      {
        $group: {
          _id: null,
          totalXp: { $sum: { $ifNull: ["$xp", 0] } },
        },
      },
    ]);

    const totalXpInCirculation = xpAggregation[0]?.totalXp || 0;

    return res.status(200).json({
      success: true,
      totalStudents,
      totalTeachers: 4,
      totalGroups: 4,
      pendingOrders,
      totalXpInCirculation,
    });
  } catch (error) {
    console.error("Stats xatolik:", error);
    return res.status(500).json({ success: false, message: "Server statistikalarida xatolik!" });
  }
};

// @desc    Telegram ID bo'yicha student profilini olish va bog'lash
// @route   GET /api/students/profile
// @route   GET /api/students/telegram/:telegramId
const getStudentByTelegramId = async (req, res) => {
  try {
    const rawId = req.params.telegramId || req.query.telegram_id || req.query.telegramId;
    const { email, phone } = req.query;

    if (!rawId) {
      return res.status(400).json({
        success: false,
        message: "Telegram ID ko'rsatilmadi!",
      });
    }

    const strId = String(rawId).trim();
    // "undefined", "null", NaN va hokazolarni Mongo'ga yubormaymiz
    if (!/^\d+$/.test(strId)) {
      return res.status(400).json({
        success: false,
        message: "Telegram ID noto'g'ri formatda!",
      });
    }

    // 1. Avval talabani telegramId bo'yicha qidiramiz
    // Faqat sxemada bor maydon (telegramId). Sxemada yo'q maydonlar so'rovdan olib tashlanib,
    // filtr bo'sh qolsa, har kimga birinchi talaba qaytishi mumkin.
    let student = await Student.findOne({ telegramId: strId });

    // 2. Agar topilmasa, so'rovda yuborilgan boshqa ma'lumotlar (email yoki phone) orqali qidirib ko'ramiz
    if (!student && (email || phone)) {
      const queryConditions = [];
      if (email) {
        queryConditions.push({ email: String(email).trim().toLowerCase() });
      }
      if (phone) {
        const reqPhoneRegex = phoneRegex(phone);
        if (reqPhoneRegex) queryConditions.push({ phone: reqPhoneRegex });
      }

      if (queryConditions.length > 0) {
        const foundByDetails = await Student.findOne({ $or: queryConditions });
        
        // 3. Agar bu usul bilan talaba topilsa, uning profiliga Telegram ID'sini update qilamiz
        if (foundByDetails) {
          foundByDetails.telegramId = strId;
          student = await foundByDetails.save();
        }
      }
    }

    // 4. Agar hech qaysi holatda topilmasa
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Haqiqiy talaba topilmadi, iltimos admin bilan bog'laning",
      });
    }

    const studentObj = student.toObject ? student.toObject() : student;

    // Oxirgi 10 ta XP tranzaksiyasi (yangisi birinchi). Xato bo'lsa profil baribir qaytadi.
    const recentTransactions = await Transaction.find({ student: student._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
      .catch(() => []);

    const formattedStudent = {
      ...studentObj,
      fullName: studentObj.fullName || studentObj.name || "Talaba",
      phone: studentObj.phone || "Biriktirilmagan",
      group: studentObj.group || studentObj.groupName || "Guruhsiz",
      xp: studentObj.xp !== undefined ? studentObj.xp : (studentObj.points || 0),
      transactions: recentTransactions.map((tx) => ({
        id: String(tx._id),
        title: tx.title,
        amount: tx.amount,
        type: tx.type,
        balanceAfter: tx.balanceAfter,
        date: tx.createdAt,
      })),
    };

    return res.status(200).json({
      success: true,
      data: formattedStudent,
    });
  } catch (error) {
    console.error(`getStudentByTelegramId xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Serverda xatolik yuz berdi!",
    });
  }
};
module.exports = {
  getAll,
  create,
  updateXP,
  update,
  remove,
  getAdminStats,
  getStudentByTelegramId,
  getById,
};
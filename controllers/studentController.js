const Student = require("../models/Student");
const Order = require("../models/Order");

// Telefon raqamni standart shaklga keltirish (faqat raqamlar)
const cleanPhone = (phone) => String(phone || "").replace(/\D/g, "");

// @desc    Hamma talabalarni olish
// @route   GET /api/students
// @access  Public
const getAll = async (req, res) => {
  try {
    const { search, group } = req.query;
    const query = {};

    if (search) {
      query.fullName = { $regex: search, $options: "i" };
    }

    if (group) {
      query.group = group;
    }

    const students = await Student.find(query).sort({ createdAt: -1 }).lean();

    const formattedStudents = students.map((s) => ({
      ...s,
      name: s.fullName,
      points: s.xp || 0,
    }));

    return res.status(200).json({
      success: true,
      data: formattedStudents,
    });
  } catch (error) {
    console.error(`studentController.getAll xatoligi: ${error.message}`);
    return res.status(500).json({
      success: false,
      message: "Talabalarni olishda server xatoligi yuz berdi!",
    });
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

    const existingStudent = await Student.findOne({
      phone: { $regex: rawPhone.slice(-9), $options: "i" },
    });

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
    const { amount } = req.body;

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

// @desc    Telegram ID bo'yicha student profilini olish
// @route   GET /api/students/profile
// @route   GET /api/students/telegram/:telegramId
const getStudentByTelegramId = async (req, res) => {
  try {
    const rawId = req.params.telegramId || req.query.telegram_id || req.query.telegramId;

    if (!rawId) {
      return res.status(400).json({
        success: false,
        message: "Telegram ID ko'rsatilmadi!",
      });
    }

    const numId = Number(rawId);
    const strId = String(rawId);

    // 1. Bazadan telegramId / telegram_id / tgId bo'yicha izlaymiz (String ham, Number ham)
    const student = await Student.findOne({
      $or: [
        { telegramId: strId },
        { telegramId: numId },
        { telegram_id: strId },
        { telegram_id: numId },
        { tgId: strId },
        { tgId: numId },
      ],
    }).lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Telegram hisobingizga bog'langan o'quvchi topilmadi!",
      });
    }

    // 2. Frontend (StudentLayout.jsx) kutayotgan aniq formatda formatlaymiz
    const formattedStudent = {
      ...student,
      fullName: student.fullName || student.name || "Talaba",
      phone: student.phone || "Biriktirilmagan",
      group: student.group || student.groupName || "Guruhsiz",
      xp: student.xp !== undefined ? student.xp : (student.points || 0),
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
};
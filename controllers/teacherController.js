const Teacher = require("../models/Teacher");
const Group = require("../models/Group");

const handleError = (res, error, context) => {
  console.error(`${context}:`, error);

  if (error.name === "ValidationError") {
    const message = Object.values(error.errors)
      .map((e) => e.message)
      .join(", ");
    return res.status(400).json({ success: false, message });
  }
  if (error.name === "CastError") {
    return res.status(400).json({ success: false, message: "Noto'g'ri ID formati!" });
  }
  return res.status(500).json({ success: false, message: error.message });
};

// Barcha ustozlarni olish
const getAll = async (req, res) => {
  try {
    const teachers = await Teacher.find().sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: teachers,
    });
  } catch (error) {
    return handleError(res, error, "Ustozlarni olishda xatolik");
  }
};

// Yangi ustoz qo'shish
const create = async (req, res) => {
  try {
    const { name, phone, subject, telegramChatId } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        message: "Ustozning ismi (name) kiritilishi shart!",
      });
    }

    const teacher = await Teacher.create({
      name: String(name).trim(),
      phone: phone ? String(phone).trim() : "",
      subject: subject ? String(subject).trim() : "",
      telegramChatId: telegramChatId ? String(telegramChatId).trim() : "",
    });

    return res.status(201).json({
      success: true,
      data: teacher,
    });
  } catch (error) {
    return handleError(res, error, "Ustoz qo'shishda xatolik");
  }
};

// Ustozni tahrirlash
const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, phone, subject, telegramChatId } = req.body;

    const teacher = await Teacher.findById(id);
    if (!teacher) {
      return res.status(404).json({ success: false, message: "Ustoz topilmadi!" });
    }

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({
          success: false,
          message: "Ustozning ismi (name) bo'sh bo'lishi mumkin emas!",
        });
      }
      teacher.name = String(name).trim();
    }
    if (phone !== undefined) teacher.phone = String(phone).trim();
    if (subject !== undefined) teacher.subject = String(subject).trim();
    if (telegramChatId !== undefined) teacher.telegramChatId = String(telegramChatId).trim();

    const updatedTeacher = await teacher.save();

    return res.status(200).json({
      success: true,
      data: updatedTeacher,
    });
  } catch (error) {
    return handleError(res, error, "Ustozni tahrirlashda xatolik");
  }
};

// Ustozni o'chirish
const remove = async (req, res) => {
  try {
    const { id } = req.params;
    const teacher = await Teacher.findById(id);

    if (!teacher) {
      return res.status(404).json({ success: false, message: "Ustoz topilmadi!" });
    }

    await Teacher.deleteOne({ _id: id });

    // Shu ustozga biriktirilgan guruhlar ustozsiz qoladi (osilib qolgan ID bo'lmasin)
    await Group.updateMany({ teacher: id }, { $set: { teacher: null } });

    return res.status(200).json({
      success: true,
      data: { _id: id },
    });
  } catch (error) {
    return handleError(res, error, "Ustozni o'chirishda xatolik");
  }
};

module.exports = {
  getAll,
  create,
  update,
  remove,
};

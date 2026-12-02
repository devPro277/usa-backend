const Group = require("../models/Group");
const Teacher = require("../models/Teacher");

// Xatoliklarni frontend o'qiy oladigan { success:false, message } shakliga keltirish
const handleError = (res, error, context) => {
  console.error(`${context}:`, error);

  // unique index (guruh nomi) buzilgan
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Bunday nomli guruh allaqachon mavjud!",
    });
  }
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

// Barcha guruhlarni olish (ustoz ma'lumotlari bilan birga). Ustozsiz guruhda teacher = null
const getAll = async (req, res) => {
  try {
    const groups = await Group.find().populate("teacher").sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: groups,
    });
  } catch (error) {
    return handleError(res, error, "Guruhlarni olishda xatolik");
  }
};

// Yangi guruh qo'shish (ustoz ixtiyoriy)
const create = async (req, res) => {
  try {
    const { name, teacher, schedule, room } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        message: "Guruh nomi (name) kiritilishi shart!",
      });
    }

    // Ustoz ixtiyoriy: faqat berilgan bo'lsa mavjudligini tekshiramiz
    const teacherId = teacher || null;
    if (teacherId) {
      const teacherExists = await Teacher.findById(teacherId);
      if (!teacherExists) {
        return res.status(404).json({
          success: false,
          message: "Ko'rsatilgan ID bo'yicha ustoz topilmadi!",
        });
      }
    }

    const group = await Group.create({
      name: String(name).trim(),
      teacher: teacherId,
      schedule: schedule ? String(schedule).trim() : "",
      room: room ? String(room).trim() : "",
    });

    const populatedGroup = await Group.findById(group._id).populate("teacher");

    return res.status(201).json({
      success: true,
      data: populatedGroup,
    });
  } catch (error) {
    return handleError(res, error, "Guruh qo'shishda xatolik");
  }
};

// Guruhni tahrirlash
const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, teacher, schedule, room } = req.body;

    const group = await Group.findById(id);
    if (!group) {
      return res.status(404).json({ success: false, message: "Guruh topilmadi!" });
    }

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({
          success: false,
          message: "Guruh nomi (name) bo'sh bo'lishi mumkin emas!",
        });
      }
      group.name = String(name).trim();
    }
    if (teacher !== undefined) {
      if (!teacher) {
        // Ustozni guruhdan ajratish
        group.teacher = null;
      } else {
        const teacherExists = await Teacher.findById(teacher);
        if (!teacherExists) {
          return res.status(404).json({
            success: false,
            message: "Ko'rsatilgan ID bo'yicha ustoz topilmadi!",
          });
        }
        group.teacher = teacher;
      }
    }
    if (schedule !== undefined) group.schedule = String(schedule).trim();
    if (room !== undefined) group.room = String(room).trim();

    await group.save();
    const updatedGroup = await Group.findById(id).populate("teacher");

    return res.status(200).json({
      success: true,
      data: updatedGroup,
    });
  } catch (error) {
    return handleError(res, error, "Guruhni tahrirlashda xatolik");
  }
};

// Guruhni o'chirish
const remove = async (req, res) => {
  try {
    const { id } = req.params;
    const group = await Group.findById(id);

    if (!group) {
      return res.status(404).json({ success: false, message: "Guruh topilmadi!" });
    }

    await Group.deleteOne({ _id: id });

    return res.status(200).json({
      success: true,
      data: { _id: id },
    });
  } catch (error) {
    return handleError(res, error, "Guruhni o'chirishda xatolik");
  }
};

module.exports = {
  getAll,
  create,
  update,
  remove,
};

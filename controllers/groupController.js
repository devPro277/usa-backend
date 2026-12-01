const Group = require("../models/Group");
const Teacher = require("../models/Teacher");

// Barcha guruhlarni olish (ustoz ma'lumotlari bilan birga)
const getAll = async (req, res) => {
  try {
    const groups = await Group.find().populate("teacher").sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: groups,
    });
  } catch (error) {
    console.error("Guruhlarni olishda xatolik:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Yangi guruh qo'shish
const create = async (req, res) => {
  try {
    const { name, teacher, schedule, room } = req.body;

    if (!name) {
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
    console.error("Guruh qo'shishda xatolik:", error);
    return res.status(500).json({ success: false, message: error.message });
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

    if (name !== undefined) group.name = String(name).trim();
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
    console.error("Guruhni tahrirlashda xatolik:", error);
    return res.status(500).json({ success: false, message: error.message });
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
    console.error("Guruhni o'chirishda xatolik:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAll,
  create,
  update,
  remove,
};

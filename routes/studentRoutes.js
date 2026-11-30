const express = require("express");
const router = express.Router();

// 1. Controller'dan barcha kerakli funksiyalarni import qilamiz (getStudentByTelegramId qo'shildi)
const {
  getAll,
  create,
  update,
  remove,
  updateXP,
  getAdminStats,
  getStudentByTelegramId,
  getById,
} = require("../controllers/studentController");

// 2. Maxsus routelar (/:id lardan YUQORIDA bo'lishi shart!)
router.get("/stats", getAdminStats);

// 3. Mini App profil ma'lumotlarini olish uchun routelar
router.get("/profile", getStudentByTelegramId);
router.get("/telegram/:telegramId", getStudentByTelegramId);

// 4. Asosiy CRUD routelar
router.route("/").get(getAll).post(create);
router.route("/:id").get(getById).put(update).delete(remove);
router.route("/:id/xp").patch(updateXP);

module.exports = router;
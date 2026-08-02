const express = require("express");
const router = express.Router();

// 1. getAdminStats funksiyasini ham import qilamiz
const { getAll, create, update, remove, updateXP, getAdminStats } = require("../controllers/studentController");

// 2. Stats route (/:id lardan YUQORIDA bo'lishi shart!)
router.get("/stats", getAdminStats);

// Qolgan e'lon qilingan routelar
router.route("/").get(getAll).post(create);
router.route("/:id").put(update).delete(remove);
router.route("/:id/xp").patch(updateXP);

module.exports = router;
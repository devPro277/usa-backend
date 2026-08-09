const express = require("express");
const router = express.Router();
const {
  getAll,
  create,
  update,
  remove,
} = require("../controllers/teacherController");

router.route("/").get(getAll).post(create);
router.route("/:id").put(update).delete(remove);

module.exports = router;

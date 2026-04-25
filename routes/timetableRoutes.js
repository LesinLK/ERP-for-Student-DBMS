const express = require("express");
const timetableController = require("../controllers/timetableController");

const router = express.Router();

router.get("/timetables", timetableController.getTimetable);

module.exports = router;

const express = require("express");
const facultyController = require("../controllers/facultyController");

const router = express.Router();

router.get("/faculty", facultyController.getFaculty);
router.get("/faculty/:id", facultyController.getFacultyById);
router.post("/faculty", facultyController.addFaculty);
router.put("/faculty/:id", facultyController.updateFaculty);
router.delete("/faculty/:id", facultyController.deleteFaculty);

module.exports = router;

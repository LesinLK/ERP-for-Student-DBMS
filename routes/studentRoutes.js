const express = require("express");
const studentController = require("../controllers/studentController");

const router = express.Router();

router.get("/students", studentController.getStudents);
router.get("/students/:id", studentController.getStudentById);
router.post("/students", studentController.addStudent);
router.put("/students/:id", studentController.updateStudent);
router.delete("/students/:id", studentController.deleteStudent);
router.post("/students/:id/payments", studentController.payFees);
router.post("/students/:id/attendance", studentController.adjustAttendance);
router.post("/students/:id/subject-attendance", studentController.markSubjectAttendance);
router.get("/attendance-sessions/status", studentController.getAttendanceSessionStatus);
router.post("/attendance-sessions/submit", studentController.submitAttendanceSession);
router.post("/students/:id/marks", studentController.adjustMarks);

module.exports = router;

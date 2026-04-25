const express = require("express");
const assessmentController = require("../controllers/assessmentController");

const router = express.Router();

router.get("/assessments", assessmentController.getAssessments);
router.post("/assessments", assessmentController.saveAssessments);

module.exports = router;

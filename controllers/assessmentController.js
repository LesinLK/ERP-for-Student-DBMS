const { getDb } = require("../db");

const ASSESSMENT_NAMES = ["Internal Assessment 1", "Internal Assessment 2", "Internal Assessment 3", "Internal Assessment 4"];

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function refreshStudentAverageMarks(studentId) {
  const [rows] = await getDb().execute(
    `SELECT scored_marks, out_of_marks
     FROM student_assessments
     WHERE student_id = ?`,
    [studentId]
  );

  const percentages = rows
    .filter((row) => Number(row.out_of_marks) > 0)
    .map((row) => Math.round((Number(row.scored_marks) / Number(row.out_of_marks)) * 100));

  const averageMarks = percentages.length
    ? Math.round(percentages.reduce((sum, value) => sum + value, 0) / percentages.length)
    : 0;

  await getDb().execute("UPDATE students SET average_marks = ? WHERE student_id = ?", [averageMarks, studentId]);
  return averageMarks;
}

exports.getAssessments = async (req, res) => {
  const { department, section, subjectName } = req.query;

  if (!department || !section || !subjectName) {
    res.status(400).json({ success: false, message: "Department, section, and subject are required." });
    return;
  }

  try {
    const [studentRows, assessmentRows] = await Promise.all([
      getDb().execute(
        "SELECT student_id, name, department, section, semester FROM students WHERE department = ? AND section = ? ORDER BY student_id",
        [department, section]
      ),
      getDb().execute(
        `SELECT student_id, assessment_name, scored_marks, out_of_marks
         FROM student_assessments
         WHERE subject_name = ?
         ORDER BY student_id, assessment_name`,
        [subjectName]
      )
    ]);

    const assessmentMap = new Map();
    assessmentRows[0].forEach((row) => {
      if (!assessmentMap.has(row.student_id)) {
        assessmentMap.set(row.student_id, new Map());
      }
      assessmentMap.get(row.student_id).set(row.assessment_name, {
        scoredMarks: Number(row.scored_marks),
        outOfMarks: Number(row.out_of_marks)
      });
    });

    const students = studentRows[0].map((student) => ({
      studentId: student.student_id,
      name: student.name,
      semester: student.semester,
      assessments: ASSESSMENT_NAMES.map((assessmentName) => ({
        assessmentName,
        ...(assessmentMap.get(student.student_id)?.get(assessmentName) || { scoredMarks: 0, outOfMarks: 25 })
      }))
    }));

    res.json({ success: true, students, assessmentNames: ASSESSMENT_NAMES });
  } catch (error) {
    console.error("Assessment fetch error:", error);
    res.status(500).json({
      success: false,
      message: error && error.message
        ? `Unable to fetch assessments: ${error.message}`
        : "Unable to fetch assessments."
    });
  }
};

exports.saveAssessments = async (req, res) => {
  const { subjectName, entries } = req.body;

  if (!subjectName || !Array.isArray(entries) || !entries.length) {
    res.status(400).json({ success: false, message: "Subject name and assessment entries are required." });
    return;
  }

  const connection = await getDb().getConnection();
  try {
    await connection.beginTransaction();
    const touchedStudents = new Set();

    for (const entry of entries) {
      const { studentId, assessments } = entry;
      if (!studentId || !Array.isArray(assessments)) {
        continue;
      }

      touchedStudents.add(studentId);

      for (const assessment of assessments) {
        if (!assessment || !assessment.assessmentName) {
          continue;
        }

        const scoredMarks = Math.max(0, toNumber(assessment.scoredMarks));
        const outOfMarks = Math.max(0, toNumber(assessment.outOfMarks));

        if (outOfMarks > 0 && scoredMarks > outOfMarks) {
          await connection.rollback();
          res.status(400).json({
            success: false,
            message: `Scored marks cannot exceed out of marks for ${assessment.assessmentName}.`
          });
          return;
        }

        await connection.execute(
          `INSERT INTO student_assessments (student_id, subject_name, assessment_name, scored_marks, out_of_marks)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE scored_marks = VALUES(scored_marks), out_of_marks = VALUES(out_of_marks)`,
          [studentId, subjectName, assessment.assessmentName, scoredMarks, outOfMarks]
        );
      }
    }

    await connection.commit();

    for (const studentId of touchedStudents) {
      await refreshStudentAverageMarks(studentId);
    }

    res.json({ success: true, message: "Assessment marks saved successfully." });
  } catch (error) {
    await connection.rollback();
    console.error("Assessment save error:", error);
    res.status(500).json({
      success: false,
      message: error && error.message
        ? `Unable to save assessment marks: ${error.message}`
        : "Unable to save assessment marks."
    });
  } finally {
    connection.release();
  }
};

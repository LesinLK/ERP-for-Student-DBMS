const { getDb } = require("../db");

exports.getTimetable = async (req, res) => {
  try {
    const { studentId, facultyId } = req.query;

    if (studentId) {
      const [studentRows] = await getDb().execute(
        "SELECT department, section, semester FROM students WHERE student_id = ?",
        [studentId]
      );
      if (!studentRows.length) {
        res.status(404).json({ success: false, message: "Student not found." });
        return;
      }
      const student = studentRows[0];
      const [rows] = await getDb().execute(
        `SELECT
           t.*,
           ssa.attendance_status
         FROM timetables t
         LEFT JOIN student_session_attendance ssa
           ON ssa.student_id = ?
          AND ssa.subject_name = t.subject_name
          AND ssa.day_name = t.day_name
          AND ssa.period_number = t.period_number
         WHERE t.department = ? AND t.section = ? AND t.semester = ?
         ORDER BY FIELD(t.day_name,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.period_number`,
        [studentId, student.department, student.section, student.semester]
      );
      res.json(rows);
      return;
    }

    if (facultyId) {
      const [rows] = await getDb().execute(
        `SELECT
           t.*,
           CASE WHEN attendance_sessions.id IS NULL THEN 0 ELSE 1 END AS attendance_marked
         FROM timetables t
         LEFT JOIN attendance_sessions
           ON attendance_sessions.faculty_id = t.faculty_id
          AND attendance_sessions.department = t.department
          AND attendance_sessions.section = t.section
          AND attendance_sessions.semester = t.semester
          AND attendance_sessions.subject_name = t.subject_name
          AND attendance_sessions.day_name = t.day_name
          AND attendance_sessions.period_number = t.period_number
         WHERE t.faculty_id = ?
         ORDER BY FIELD(t.day_name,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.period_number`,
        [facultyId]
      );
      res.json(rows);
      return;
    }

    const [rows] = await getDb().query(
      "SELECT * FROM timetables ORDER BY department, section, semester, FIELD(day_name,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), period_number"
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch timetable." });
  }
};

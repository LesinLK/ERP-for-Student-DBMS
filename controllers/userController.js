const { getDb } = require("../db");

exports.createUser = async (req, res) => {
  const { username, password, role, name, studentId = null, linkedStudentId = null, facultyId = null } = req.body;

  if (!username || !password || !role || !name) {
    res.status(400).json({ success: false, message: "Please fill all required user fields." });
    return;
  }

  try {
    if (role === "student") {
      if (!studentId) {
        res.status(400).json({ success: false, message: "Student accounts must be linked to a student record." });
        return;
      }

      const [studentRows] = await getDb().execute("SELECT student_id FROM students WHERE student_id = ?", [studentId]);
      if (!studentRows.length) {
        res.status(400).json({ success: false, message: "Linked student record was not found." });
        return;
      }
    }

    if (role === "parent") {
      if (!linkedStudentId) {
        res.status(400).json({ success: false, message: "Parent accounts must be linked to a student record." });
        return;
      }

      const [studentRows] = await getDb().execute("SELECT student_id FROM students WHERE student_id = ?", [linkedStudentId]);
      if (!studentRows.length) {
        res.status(400).json({ success: false, message: "Linked student record was not found." });
        return;
      }
    }

    if (role === "faculty") {
      if (!facultyId) {
        res.status(400).json({ success: false, message: "Faculty accounts must be linked to a faculty record." });
        return;
      }

      const [facultyRows] = await getDb().execute("SELECT faculty_id FROM faculty WHERE faculty_id = ?", [facultyId]);
      if (!facultyRows.length) {
        res.status(400).json({ success: false, message: "Linked faculty record was not found." });
        return;
      }
    }

    await getDb().execute(
      "INSERT INTO users (username, password, role, name, student_id, linked_student_id, faculty_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [username, password, role, name, studentId, linkedStudentId, facultyId]
    );
    res.json({ success: true, username });
  } catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      res.status(400).json({ success: false, message: "This username already exists." });
      return;
    }
    res.status(500).json({ success: false, message: "Unable to create user." });
  }
};

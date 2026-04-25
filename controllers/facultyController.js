const { getDb } = require("../db");

function mapFaculty(row) {
  return {
    facultyId: row.faculty_id,
    name: row.name,
    department: row.department,
    email: row.email,
    phone: row.phone,
    designation: row.designation,
    subjects: row.subjects ? row.subjects.split(",").map((value) => value.trim()).filter(Boolean) : [],
    advisorSection: row.advisor_section
  };
}

async function generateFacultyId(department) {
  const normalizedDepartment = String(department || "").trim().toUpperCase();
  const [rows] = await getDb().execute(
    "SELECT faculty_id FROM faculty WHERE department = ? ORDER BY faculty_id DESC LIMIT 1",
    [normalizedDepartment]
  );

  if (!rows.length) {
    return `FC-${normalizedDepartment}-01`;
  }

  const lastId = rows[0].faculty_id;
  const match = /(\d+)$/.exec(lastId);
  const nextNumber = match ? String(Number(match[1]) + 1).padStart(2, "0") : "01";
  return `FC-${normalizedDepartment}-${nextNumber}`;
}

exports.getFaculty = async (req, res) => {
  try {
    const [rows] = await getDb().query("SELECT * FROM faculty ORDER BY faculty_id");
    res.json(rows.map(mapFaculty));
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch faculty." });
  }
};

exports.getFacultyById = async (req, res) => {
  try {
    const [rows] = await getDb().execute("SELECT * FROM faculty WHERE faculty_id = ?", [req.params.id]);
    if (!rows.length) {
      res.status(404).json({ success: false, message: "Faculty record not found." });
      return;
    }
    res.json(mapFaculty(rows[0]));
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch faculty record." });
  }
};

exports.addFaculty = async (req, res) => {
  const { facultyId, name, department, email, phone, designation, subjects = [] } = req.body;

  if (!name || !department || !email || !phone || !designation) {
    res.status(400).json({ success: false, message: "Please fill all required faculty fields." });
    return;
  }

  try {
    const resolvedFacultyId = facultyId || await generateFacultyId(department);
    await getDb().execute(
      "INSERT INTO faculty (faculty_id, name, department, email, phone, designation, subjects) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        resolvedFacultyId,
        name,
        String(department).trim().toUpperCase(),
        email,
        phone,
        designation,
        Array.isArray(subjects) ? subjects.join(", ") : subjects
      ]
    );
    res.json({ success: true, facultyId: String(resolvedFacultyId) });
    return;
  }
  catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      res.status(400).json({ success: false, message: "A faculty record with this ID already exists." });
      return;
    }
    res.status(500).json({
      success: false,
      message: error && error.message ? `Unable to add faculty: ${error.message}` : "Unable to add faculty."
    });
  }
};

exports.updateFaculty = async (req, res) => {
  const { name, department, email, phone, designation, subjects = [] } = req.body;
  try {
    await getDb().execute(
      "UPDATE faculty SET name = ?, department = ?, email = ?, phone = ?, designation = ?, subjects = ? WHERE faculty_id = ?",
      [name, department, email, phone, designation, Array.isArray(subjects) ? subjects.join(", ") : subjects, req.params.id]
    );
    await getDb().execute("UPDATE users SET name = ?, faculty_id = ? WHERE faculty_id = ?", [name, req.params.id, req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to update faculty." });
  }
};

exports.deleteFaculty = async (req, res) => {
  try {
    await getDb().execute("DELETE FROM timetables WHERE faculty_id = ?", [req.params.id]);
    await getDb().execute("DELETE FROM users WHERE faculty_id = ?", [req.params.id]);
    await getDb().execute("DELETE FROM faculty WHERE faculty_id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to delete faculty." });
  }
};

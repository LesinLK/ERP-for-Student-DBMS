const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const path = require("path");
const { initializeDatabase, getDb, repairDefaultAccounts } = require("./db");

const studentRoutes = require("./routes/studentRoutes");
const userRoutes = require("./routes/userRoutes");
const facultyRoutes = require("./routes/facultyRoutes");
const timetableRoutes = require("./routes/timetableRoutes");
const assessmentRoutes = require("./routes/assessmentRoutes");

const app = express();

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

app.use("/api", studentRoutes);
app.use("/api", userRoutes);
app.use("/api", facultyRoutes);
app.use("/api", timetableRoutes);
app.use("/api", assessmentRoutes);

app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    let [rows] = await getDb().execute(
      "SELECT username, role, name, student_id, faculty_id, linked_student_id FROM users WHERE username = ? AND password = ? LIMIT 1",
      [username, password]
    );

    if (!rows.length) {
      res.json({ success: false, message: "Invalid username or password." });
      return;
    }

    let user = rows[0];

    if (["student1", "student2", "parent1", "parent2", "faculty1", "faculty2", "admin", "admin1"].includes(username)) {
      await repairDefaultAccounts();
      [rows] = await getDb().execute(
        "SELECT username, role, name, student_id, faculty_id, linked_student_id FROM users WHERE username = ? AND password = ? LIMIT 1",
        [username, password]
      );
      if (rows.length) {
        user = rows[0];
      }
    }

    res.json({
      success: true,
      user: {
        username: user.username,
        role: user.role,
        name: user.name,
        studentId: user.student_id,
        facultyId: user.faculty_id,
        linkedStudentId: user.linked_student_id
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Login failed." });
  }
});

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await initializeDatabase();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
  }
}

startServer();

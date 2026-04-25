const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "root@123";
const DB_NAME = process.env.DB_NAME || "erp_system";
const DATASET_VERSION = "academic-2026-5day-v5";

const PERIOD_SLOTS = [
  { periodNumber: 1, startTime: "09:00", endTime: "09:50" },
  { periodNumber: 2, startTime: "09:50", endTime: "10:40" },
  { periodNumber: 3, startTime: "10:50", endTime: "11:40" },
  { periodNumber: 4, startTime: "11:40", endTime: "12:30" },
  { periodNumber: 5, startTime: "13:00", endTime: "13:50" },
  { periodNumber: 6, startTime: "13:50", endTime: "14:40" },
  { periodNumber: 7, startTime: "15:10", endTime: "16:00" }
];

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const DEPARTMENT_BLUEPRINTS = [
  {
    code: "CSE",
    semester: 5,
    subjects: ["Data Structures", "DBMS", "Operating Systems", "Computer Networks", "Web Technology", "Software Engineering"]
  },
  {
    code: "ECE",
    semester: 5,
    subjects: ["Digital Signal Processing", "Analog Communication", "Microcontrollers", "VLSI Design", "Control Systems", "Embedded Systems"]
  },
  {
    code: "EEE",
    semester: 5,
    subjects: ["Power Systems", "Electrical Machines", "Power Electronics", "Control Engineering", "Measurements", "Renewable Energy"]
  },
  {
    code: "MECH",
    semester: 5,
    subjects: ["Thermodynamics", "Fluid Mechanics", "Manufacturing Systems", "Machine Design", "Heat Transfer", "Industrial Engineering"]
  },
  {
    code: "MBA",
    semester: 3,
    subjects: ["Financial Management", "Marketing Management", "Human Resource Management", "Business Analytics", "Operations Management", "Organizational Behavior"]
  }
];

const SECTION_NAMES = ["A", "B", "C"];
const EXTRA_FREE_SLOTS = {
  A: new Set(["Monday-7", "Tuesday-4", "Wednesday-2", "Thursday-6"]),
  B: new Set(["Monday-6", "Tuesday-2", "Wednesday-5", "Thursday-3"]),
  C: new Set(["Monday-5", "Tuesday-6", "Wednesday-3", "Thursday-1"])
};
const COMMON_FRIDAY_FREE = new Set(["Friday-6", "Friday-7"]);
const ASSESSMENT_NAMES = ["Internal Assessment 1", "Internal Assessment 2", "Internal Assessment 3", "Internal Assessment 4"];
const FACULTY_NAME_BANK = {
  CSE: ["Dr. Arjun Mehta", "Dr. Nisha Reddy", "Dr. Karthik Iyer", "Dr. Sneha Kulkarni", "Dr. Rohit Menon", "Dr. Pooja Bansal"],
  ECE: ["Dr. Vivek Rao", "Dr. Meera Iyer", "Dr. Anand Pillai", "Dr. Shreya Nair", "Dr. Rohan Deshmukh", "Dr. Kavya Sethi"],
  EEE: ["Dr. Sandeep Verma", "Dr. Neha Joshi", "Dr. Abhishek Sharma", "Dr. Divya Krishnan", "Dr. Gaurav Malhotra", "Dr. Ritu Agarwal"],
  MECH: ["Dr. Manish Tiwari", "Dr. Aditi Prakash", "Dr. Harish Kumar", "Dr. Esha Thomas", "Dr. Nitin Chawla", "Dr. Priyanka Suresh"],
  MBA: ["Dr. Rahul Kapoor", "Dr. Ananya Sen", "Dr. Varun Khanna", "Dr. Ishita Bose", "Dr. Mohit Arora", "Dr. Simran Kaur"]
};
const STUDENT_FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Krish", "Arjun", "Sai", "Ishaan", "Rahul", "Karan", "Rohan",
  "Ananya", "Diya", "Aisha", "Meera", "Sneha", "Kavya", "Priya", "Ira", "Riya", "Nisha",
  "Tanvi", "Saanvi", "Pooja", "Neha", "Shruti", "Lakshya", "Yash", "Dev", "Manav", "Harsh",
  "Aryan", "Nitin", "Mohit", "Varun", "Aman", "Gautam", "Ishita", "Aditi", "Shreya", "Esha",
  "Divya", "Ritu", "Komal", "Nandini", "Tanya", "Aniket", "Sarthak", "Pranav", "Akash", "Nikhil"
];
const STUDENT_LAST_NAMES = [
  "Sharma", "Verma", "Reddy", "Nair", "Patel", "Mehta", "Kapoor", "Iyer", "Joshi", "Kulkarni",
  "Gupta", "Bansal", "Sinha", "Agarwal", "Mishra", "Khanna", "Pillai", "Rao", "Arora", "Chawla",
  "Thomas", "Krishnan", "Malhotra", "Sethi", "Prakash", "Kaur", "Menon", "Deshmukh", "Tiwari", "Bose"
];

let pool;

async function createPool() {
  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    multipleStatements: true
  });
}

function getSectionId(departmentCode, sectionName) {
  return `${departmentCode}-${sectionName}`;
}

function getFacultyId(departmentCode, index) {
  return `FC-${departmentCode}-${String(index + 1).padStart(2, "0")}`;
}

function getStudentId(departmentCode, sectionName, index) {
  return `ST-${departmentCode}-${sectionName}-${String(index + 1).padStart(2, "0")}`;
}

function titleCase(value) {
  return value
    .toLowerCase()
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function createFacultyName(departmentCode, subjectName) {
  const subjectIndex = DEPARTMENT_BLUEPRINTS.find((entry) => entry.code === departmentCode)?.subjects.indexOf(subjectName) || 0;
  return FACULTY_NAME_BANK[departmentCode]?.[subjectIndex] || `Dr. ${titleCase(departmentCode)} Faculty ${subjectIndex + 1}`;
}

function createStudentName(departmentCode, sectionName, studentIndex) {
  const sectionOffset = SECTION_NAMES.indexOf(sectionName) * 10;
  const departmentOffset = DEPARTMENT_BLUEPRINTS.findIndex((entry) => entry.code === departmentCode) * 30;
  const globalIndex = departmentOffset + sectionOffset + studentIndex;
  const firstName = STUDENT_FIRST_NAMES[globalIndex % STUDENT_FIRST_NAMES.length];
  const lastName = STUDENT_LAST_NAMES[Math.floor(globalIndex / STUDENT_FIRST_NAMES.length) % STUDENT_LAST_NAMES.length];
  return `${firstName} ${lastName}`;
}

function buildAcademicDataset() {
  const sections = [];
  const faculty = [];
  const students = [];
  const users = [];
  const sectionSubjects = [];
  const studentAttendance = [];
  const studentAssessments = [];
  const timetables = [];

  users.push({
    username: "admin",
    password: "admin123",
    role: "admin",
    name: "Priya Sharma",
    studentId: null,
    facultyId: null,
    linkedStudentId: null
  });

  DEPARTMENT_BLUEPRINTS.forEach((departmentBlueprint) => {
    const facultyBySubject = departmentBlueprint.subjects.map((subjectName, subjectIndex) => {
      const facultyId = getFacultyId(departmentBlueprint.code, subjectIndex);
      const facultyRecord = {
        facultyId,
        name: createFacultyName(departmentBlueprint.code, subjectName),
        department: departmentBlueprint.code,
        email: `${facultyId.toLowerCase().replace(/[^a-z0-9]/g, "")}@campus.edu`,
        phone: `90000${String(subjectIndex + 1).padStart(5, "0")}`,
        designation: subjectIndex < 2 ? "Professor" : "Associate Professor",
        subjects: [subjectName],
        advisorSection: getSectionId(departmentBlueprint.code, SECTION_NAMES[subjectIndex % SECTION_NAMES.length])
      };

      faculty.push(facultyRecord);
      users.push({
        username: facultyId === "FC-CSE-01" ? "faculty2" : `faculty_${facultyId.toLowerCase().replace(/-/g, "_")}`,
        password: facultyId === "FC-CSE-01" ? "faculty123" : "faculty123",
        role: "faculty",
        name: facultyRecord.name,
        studentId: null,
        facultyId,
        linkedStudentId: null
      });
      return facultyRecord;
    });

    SECTION_NAMES.forEach((sectionName, sectionIndex) => {
      const sectionId = getSectionId(departmentBlueprint.code, sectionName);
      sections.push({
        sectionId,
        department: departmentBlueprint.code,
        sectionName,
        semester: departmentBlueprint.semester,
        roomNumber: `${departmentBlueprint.code}-${sectionName}-101`
      });

      const subjectHours = new Map();

      DAYS.forEach((dayName, dayIndex) => {
        PERIOD_SLOTS.forEach((periodSlot, periodIndex) => {
          const slotKey = `${dayName}-${periodSlot.periodNumber}`;
          const isCommonFree = COMMON_FRIDAY_FREE.has(slotKey);
          const isSectionFree = EXTRA_FREE_SLOTS[sectionName].has(slotKey);

          if (isCommonFree || isSectionFree) {
            timetables.push({
              facultyId: null,
              department: departmentBlueprint.code,
              section: sectionName,
              semester: departmentBlueprint.semester,
              dayName,
              periodNumber: periodSlot.periodNumber,
              startTime: periodSlot.startTime,
              endTime: periodSlot.endTime,
              subjectName: isCommonFree ? "University Wide Free Hour" : "Section Free Hour",
              roomNumber: isCommonFree ? "Common Activity Block" : `${departmentBlueprint.code}-${sectionName}-Lounge`,
              slotType: "free"
            });
            return;
          }

          const subjectIndex = ((dayIndex * PERIOD_SLOTS.length) + periodIndex + (sectionIndex * 2)) % departmentBlueprint.subjects.length;
          const subjectName = departmentBlueprint.subjects[subjectIndex];
          const facultyRecord = facultyBySubject[subjectIndex];
          subjectHours.set(subjectName, (subjectHours.get(subjectName) || 0) + 1);

          timetables.push({
            facultyId: facultyRecord.facultyId,
            department: departmentBlueprint.code,
            section: sectionName,
            semester: departmentBlueprint.semester,
            dayName,
            periodNumber: periodSlot.periodNumber,
            startTime: periodSlot.startTime,
            endTime: periodSlot.endTime,
            subjectName,
            roomNumber: `${departmentBlueprint.code}-${sectionName}-101`,
            slotType: "class"
          });
        });
      });

      departmentBlueprint.subjects.forEach((subjectName, subjectIndex) => {
        sectionSubjects.push({
          sectionId,
          department: departmentBlueprint.code,
          sectionName,
          semester: departmentBlueprint.semester,
          subjectName,
          facultyId: facultyBySubject[subjectIndex].facultyId,
          weeklyHours: subjectHours.get(subjectName) || 0
        });
      });

      for (let studentIndex = 0; studentIndex < 10; studentIndex += 1) {
        const studentId = getStudentId(departmentBlueprint.code, sectionName, studentIndex);
        const studentName = createStudentName(departmentBlueprint.code, sectionName, studentIndex);
        const feesPaid = 55000 + (studentIndex % 5) * 5000;
        const averageMarks = 68 + ((sectionIndex * 5 + studentIndex) % 21);
        const notes = studentIndex === 0 ? "Default linked student for portal access." : `Section ${sectionName} regular student record.`;

        students.push({
          studentId,
          name: studentName,
          department: departmentBlueprint.code,
          section: sectionName,
          semester: departmentBlueprint.semester,
          email: `${studentId.toLowerCase().replace(/-/g, "")}@student.campus.edu`,
          phone: `98${String(sectionIndex + 1).repeat(2)}${String(studentIndex + 1).padStart(6, "0")}`,
          attendance: 0,
          averageMarks,
          feesPaid,
          totalFees: 85000,
          notes
        });

        users.push({
          username: studentId === "ST-CSE-A-01" ? "student2" : `student_${studentId.toLowerCase().replace(/-/g, "_")}`,
          password: studentId === "ST-CSE-A-01" ? "student123" : "student123",
          role: "student",
          name: studentName,
          studentId,
          facultyId: null,
          linkedStudentId: null
        });

        users.push({
          username: studentId === "ST-CSE-A-01" ? "parent2" : `parent_${studentId.toLowerCase().replace(/-/g, "_")}`,
          password: studentId === "ST-CSE-A-01" ? "parent123" : "parent123",
          role: "parent",
          name: `Parent of ${studentName}`,
          studentId: null,
          facultyId: null,
          linkedStudentId: studentId
        });

        departmentBlueprint.subjects.forEach((subjectName, subjectIndex) => {
          const totalClasses = 10;
          const attendedClasses = Math.min(
            totalClasses,
            6 + ((studentIndex + subjectIndex + sectionIndex) % 5)
          );
          studentAttendance.push({
            studentId,
            subjectName,
            attendedClasses,
            totalClasses
          });

          ASSESSMENT_NAMES.forEach((assessmentName, assessmentIndex) => {
            const outOfMarks = 25;
            const scoredMarks = Math.min(
              outOfMarks,
              14 + ((studentIndex + subjectIndex + assessmentIndex + sectionIndex) % 11)
            );

            studentAssessments.push({
              studentId,
              subjectName,
              assessmentName,
              scoredMarks,
              outOfMarks
            });
          });
        });
      }
    });
  });

  const attendanceSummary = new Map();
  studentAttendance.forEach((entry) => {
    const percentage = entry.totalClasses > 0 ? Math.round((entry.attendedClasses / entry.totalClasses) * 100) : 0;
    if (!attendanceSummary.has(entry.studentId)) {
      attendanceSummary.set(entry.studentId, []);
    }
    attendanceSummary.get(entry.studentId).push(percentage);
  });

  students.forEach((student) => {
    const values = attendanceSummary.get(student.studentId) || [];
    student.attendance = values.length
      ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
      : 0;

    const studentMarks = studentAssessments
      .filter((entry) => entry.studentId === student.studentId && entry.outOfMarks > 0)
      .map((entry) => Math.round((entry.scoredMarks / entry.outOfMarks) * 100));

    student.averageMarks = studentMarks.length
      ? Math.round(studentMarks.reduce((sum, value) => sum + value, 0) / studentMarks.length)
      : student.averageMarks;
  });

  return { sections, faculty, students, users, sectionSubjects, studentAttendance, studentAssessments, timetables };
}

async function ensureAppStateTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (
      setting_key VARCHAR(100) PRIMARY KEY,
      setting_value VARCHAR(255) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
}

async function getAppState(key) {
  const [rows] = await pool.execute("SELECT setting_value FROM app_state WHERE setting_key = ?", [key]);
  return rows.length ? rows[0].setting_value : null;
}

async function setAppState(key, value) {
  await pool.execute(
    `INSERT INTO app_state (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [key, value]
  );
}

async function recreateAcademicTables() {
  if (pool) {
    await pool.end();
  }

  const rootConnection = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true
  });

  await rootConnection.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
  await rootConnection.query(`CREATE DATABASE \`${DB_NAME}\``);
  await rootConnection.end();

  await createPool();
  await applySchema();
}

async function applySchema() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  const statements = schemaSql
    .split(/;\s*\n/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await pool.query(statement);
  }
}

async function seedAcademicDataset() {
  const dataset = buildAcademicDataset();

  for (const section of dataset.sections) {
    await pool.execute(
      "INSERT INTO sections (section_id, department, section_name, semester, room_number) VALUES (?, ?, ?, ?, ?)",
      [section.sectionId, section.department, section.sectionName, section.semester, section.roomNumber]
    );
  }

  for (const facultyMember of dataset.faculty) {
    await pool.execute(
      `INSERT INTO faculty
       (faculty_id, name, department, email, phone, designation, subjects, advisor_section)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        facultyMember.facultyId,
        facultyMember.name,
        facultyMember.department,
        facultyMember.email,
        facultyMember.phone,
        facultyMember.designation,
        facultyMember.subjects.join(", "),
        facultyMember.advisorSection
      ]
    );
  }

  for (const student of dataset.students) {
    await pool.execute(
      `INSERT INTO students
       (student_id, name, department, section, semester, email, phone, attendance, average_marks, fees_paid, total_fees, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        student.studentId,
        student.name,
        student.department,
        student.section,
        student.semester,
        student.email,
        student.phone,
        student.attendance,
        student.averageMarks,
        student.feesPaid,
        student.totalFees,
        student.notes
      ]
    );
  }

  for (const user of dataset.users) {
    await pool.execute(
      `INSERT INTO users
       (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [user.username, user.password, user.role, user.name, user.studentId, user.facultyId, user.linkedStudentId]
    );
  }

  for (const subject of dataset.sectionSubjects) {
    await pool.execute(
      `INSERT INTO section_subjects
       (section_id, department, section_name, semester, subject_name, faculty_id, weekly_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        subject.sectionId,
        subject.department,
        subject.sectionName,
        subject.semester,
        subject.subjectName,
        subject.facultyId,
        subject.weeklyHours
      ]
    );
  }

  for (const attendanceEntry of dataset.studentAttendance) {
    await pool.execute(
      `INSERT INTO student_subject_attendance
       (student_id, subject_name, attended_classes, total_classes)
       VALUES (?, ?, ?, ?)`,
      [
        attendanceEntry.studentId,
        attendanceEntry.subjectName,
        attendanceEntry.attendedClasses,
        attendanceEntry.totalClasses
      ]
    );
  }

  for (const assessmentEntry of dataset.studentAssessments) {
    await pool.execute(
      `INSERT INTO student_assessments
       (student_id, subject_name, assessment_name, scored_marks, out_of_marks)
       VALUES (?, ?, ?, ?, ?)`,
      [
        assessmentEntry.studentId,
        assessmentEntry.subjectName,
        assessmentEntry.assessmentName,
        assessmentEntry.scoredMarks,
        assessmentEntry.outOfMarks
      ]
    );
  }

  for (const timetableEntry of dataset.timetables) {
    await pool.execute(
      `INSERT INTO timetables
       (faculty_id, department, section, semester, day_name, period_number, start_time, end_time, subject_name, room_number, slot_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        timetableEntry.facultyId,
        timetableEntry.department,
        timetableEntry.section,
        timetableEntry.semester,
        timetableEntry.dayName,
        timetableEntry.periodNumber,
        timetableEntry.startTime,
        timetableEntry.endTime,
        timetableEntry.subjectName,
        timetableEntry.roomNumber,
        timetableEntry.slotType
      ]
    );
  }
}

async function repairDefaultAccounts() {
  const defaultStudentId = "ST-CSE-A-01";
  const defaultFacultyId = "FC-CSE-01";

  const [studentRows] = await pool.execute(
    "SELECT student_id, name FROM students WHERE student_id = ? LIMIT 1",
    [defaultStudentId]
  );
  const [facultyRows] = await pool.execute(
    "SELECT faculty_id, name FROM faculty WHERE faculty_id = ? LIMIT 1",
    [defaultFacultyId]
  );

  const defaultStudent = studentRows[0];
  const defaultFaculty = facultyRows[0];

  await pool.execute(
    `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
     VALUES ('admin', 'admin123', 'admin', 'Priya Sharma', NULL, NULL, NULL)
     ON DUPLICATE KEY UPDATE
       password = VALUES(password),
       role = VALUES(role),
       name = VALUES(name),
       student_id = VALUES(student_id),
       faculty_id = VALUES(faculty_id),
       linked_student_id = VALUES(linked_student_id)`
  );

  await pool.execute(
    `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
     VALUES ('admin1', '1234', 'admin', 'Priya Sharma', NULL, NULL, NULL)
     ON DUPLICATE KEY UPDATE
       password = VALUES(password),
       role = VALUES(role),
       name = VALUES(name),
       student_id = VALUES(student_id),
       faculty_id = VALUES(faculty_id),
       linked_student_id = VALUES(linked_student_id)`
  );

  if (defaultStudent) {
    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('student2', 'student123', 'student', ?, ?, NULL, NULL)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [defaultStudent.name, defaultStudent.student_id]
    );

    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('parent2', 'parent123', 'parent', ?, NULL, NULL, ?)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [`Parent of ${defaultStudent.name}`, defaultStudent.student_id]
    );

    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('student1', '1234', 'student', ?, ?, NULL, NULL)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [defaultStudent.name, defaultStudent.student_id]
    );

    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('parent1', '1234', 'parent', ?, NULL, NULL, ?)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [`Parent of ${defaultStudent.name}`, defaultStudent.student_id]
    );
  }

  if (defaultFaculty) {
    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('faculty2', 'faculty123', 'faculty', ?, NULL, ?, NULL)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [defaultFaculty.name, defaultFaculty.faculty_id]
    );

    await pool.execute(
      `INSERT INTO users (username, password, role, name, student_id, faculty_id, linked_student_id)
       VALUES ('faculty1', '1234', 'faculty', ?, NULL, ?, NULL)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         role = VALUES(role),
         name = VALUES(name),
         student_id = VALUES(student_id),
         faculty_id = VALUES(faculty_id),
         linked_student_id = VALUES(linked_student_id)`,
      [defaultFaculty.name, defaultFaculty.faculty_id]
    );
  }
}

async function initializeDatabase() {
  const rootConnection = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true
  });

  await rootConnection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await rootConnection.end();

  await createPool();

  await ensureAppStateTable();
  const currentVersion = await getAppState("dataset_version");

  if (currentVersion !== DATASET_VERSION) {
    await recreateAcademicTables();
    await ensureAppStateTable();
    await seedAcademicDataset();
    await setAppState("dataset_version", DATASET_VERSION);
  } else {
    await applySchema();
  }

  await repairDefaultAccounts();

  return pool;
}

function getDb() {
  if (!pool) {
    throw new Error("Database pool has not been initialized.");
  }
  return pool;
}

module.exports = {
  initializeDatabase,
  getDb,
  repairDefaultAccounts
};

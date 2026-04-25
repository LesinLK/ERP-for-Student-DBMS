const { getDb } = require("../db");

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function calculateAttendancePercentage(attendedClasses, totalClasses) {
  if (!totalClasses) {
    return 0;
  }
  return Math.round((attendedClasses / totalClasses) * 100);
}

function mapAttendanceRows(rows) {
  return rows.map((row) => ({
    subjectName: row.subject_name,
    attendedClasses: row.attended_classes,
    totalClasses: row.total_classes,
    attendancePercent: calculateAttendancePercentage(row.attended_classes, row.total_classes)
  }));
}

function mapAssessmentRows(rows) {
  const bySubject = new Map();

  rows.forEach((row) => {
    if (!bySubject.has(row.subject_name)) {
      bySubject.set(row.subject_name, []);
    }

    bySubject.get(row.subject_name).push({
      assessmentName: row.assessment_name,
      scoredMarks: Number(row.scored_marks),
      outOfMarks: Number(row.out_of_marks),
      percentage: Number(row.out_of_marks) > 0
        ? Math.round((Number(row.scored_marks) / Number(row.out_of_marks)) * 100)
        : 0
    });
  });

  return Array.from(bySubject.entries()).map(([subjectName, assessments]) => {
    const validPercentages = assessments
      .filter((entry) => entry.outOfMarks > 0)
      .map((entry) => entry.percentage);

    return {
      subjectName,
      assessments,
      subjectAverage: validPercentages.length
        ? Math.round(validPercentages.reduce((sum, value) => sum + value, 0) / validPercentages.length)
        : 0
    };
  }).sort((left, right) => left.subjectName.localeCompare(right.subjectName));
}

function buildAttendanceLookup(rows) {
  const lookup = new Map();
  rows.forEach((row) => {
    if (!lookup.has(row.student_id)) {
      lookup.set(row.student_id, []);
    }
    lookup.get(row.student_id).push({
      subjectName: row.subject_name,
      attendedClasses: row.attended_classes,
      totalClasses: row.total_classes,
      attendancePercent: calculateAttendancePercentage(row.attended_classes, row.total_classes)
    });
  });
  return lookup;
}

function mapStudentRow(row, attendanceEntries = [], subjectMarks = []) {
  const attendanceAverage = attendanceEntries.length
    ? Math.round(attendanceEntries.reduce((sum, entry) => sum + entry.attendancePercent, 0) / attendanceEntries.length)
    : row.attendance;

  return {
    studentId: row.student_id,
    name: row.name,
    department: row.department,
    section: row.section,
    sectionId: `${row.department}-${row.section}`,
    semester: row.semester,
    email: row.email,
    phone: row.phone,
    attendance: attendanceAverage,
    averageMarks: row.average_marks,
    feesPaid: Number(row.fees_paid),
    totalFees: Number(row.total_fees),
    notes: row.notes,
    subjectAttendance: attendanceEntries,
    subjectMarks
  };
}

async function refreshStudentAttendanceAverage(studentId, connection = getDb()) {
  const [rows] = await connection.execute(
    "SELECT attended_classes, total_classes FROM student_subject_attendance WHERE student_id = ? ORDER BY subject_name",
    [studentId]
  );

  const percentages = rows.map((row) => calculateAttendancePercentage(row.attended_classes, row.total_classes));
  const averageAttendance = percentages.length
    ? Math.round(percentages.reduce((sum, value) => sum + value, 0) / percentages.length)
    : 0;

  await connection.execute("UPDATE students SET attendance = ? WHERE student_id = ?", [averageAttendance, studentId]);
  return averageAttendance;
}

async function createDefaultSubjectAttendance(studentId, sectionId) {
  const [subjectRows] = await getDb().execute(
    "SELECT subject_name FROM section_subjects WHERE section_id = ? ORDER BY subject_name",
    [sectionId]
  );

  for (const subject of subjectRows) {
    await getDb().execute(
      `INSERT INTO student_subject_attendance (student_id, subject_name, attended_classes, total_classes)
       VALUES (?, ?, 0, 0)`,
      [studentId, subject.subject_name]
    );
  }
}

async function syncSubjectAttendanceToAverage(connection, studentId, attendancePercent) {
  const boundedAttendance = Math.max(0, Math.min(100, Math.round(toNumber(attendancePercent))));
  await connection.execute(
    `UPDATE student_subject_attendance
     SET attended_classes = ?, total_classes = 100
     WHERE student_id = ?`,
    [boundedAttendance, studentId]
  );
}

async function generateStudentId(department, section) {
  const [rows] = await getDb().execute(
    "SELECT student_id FROM students WHERE department = ? AND section = ? ORDER BY student_id DESC LIMIT 1",
    [department, section]
  );

  if (!rows.length) {
    return `ST-${department}-${section}-01`;
  }

  const lastId = rows[0].student_id;
  const match = /(\d+)$/.exec(lastId);
  const nextNumber = match ? String(Number(match[1]) + 1).padStart(2, "0") : "01";
  return `ST-${department}-${section}-${nextNumber}`;
}

exports.getStudents = async (req, res) => {
  try {
    const [studentRows, attendanceRows] = await Promise.all([
      getDb().query("SELECT * FROM students ORDER BY department, section, student_id"),
      getDb().query("SELECT * FROM student_subject_attendance ORDER BY student_id, subject_name")
    ]);

    const attendanceLookup = buildAttendanceLookup(attendanceRows[0]);
    const students = studentRows[0].map((row) => mapStudentRow(row, attendanceLookup.get(row.student_id) || [], []));
    res.json(students);
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch students." });
  }
};

exports.getStudentById = async (req, res) => {
  try {
    const [studentRows] = await getDb().execute("SELECT * FROM students WHERE student_id = ?", [req.params.id]);
    if (!studentRows.length) {
      res.status(404).json({ success: false, message: "Student not found." });
      return;
    }

    const [attendanceRows, assessmentRows] = await Promise.all([
      getDb().execute(
        "SELECT * FROM student_subject_attendance WHERE student_id = ? ORDER BY subject_name",
        [req.params.id]
      ),
      getDb().execute(
        `SELECT subject_name, assessment_name, scored_marks, out_of_marks
         FROM student_assessments
         WHERE student_id = ?
         ORDER BY subject_name, assessment_name`,
        [req.params.id]
      )
    ]);

    res.json(
      mapStudentRow(
        studentRows[0],
        mapAttendanceRows(attendanceRows[0]),
        mapAssessmentRows(assessmentRows[0])
      )
    );
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch student record." });
  }
};

exports.addStudent = async (req, res) => {
  const {
    studentId,
    name,
    department,
    section,
    semester,
    email,
    phone,
    attendance = 0,
    averageMarks = 75,
    feesPaid = 0,
    totalFees = 85000,
    notes = ""
  } = req.body;

  if (!name || !department || !section || !semester || !email || !phone) {
    res.status(400).json({ success: false, message: "Please fill all required student fields." });
    return;
  }

  const connection = await getDb().getConnection();
  try {
    await connection.beginTransaction();

    const resolvedStudentId = studentId || await generateStudentId(department, section);
    await connection.execute(
      `INSERT INTO students
       (student_id, name, department, section, semester, email, phone, attendance, average_marks, fees_paid, total_fees, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        resolvedStudentId,
        name,
        department,
        section,
        toNumber(semester),
        email,
        phone,
        toNumber(attendance),
        toNumber(averageMarks, 75),
        toNumber(feesPaid),
        toNumber(totalFees, 85000),
        notes
      ]
    );

    const sectionId = `${department}-${section}`;
    const [subjectRows] = await connection.execute(
      "SELECT subject_name FROM section_subjects WHERE section_id = ? ORDER BY subject_name",
      [sectionId]
    );

    for (const subject of subjectRows) {
      await connection.execute(
        `INSERT INTO student_subject_attendance (student_id, subject_name, attended_classes, total_classes)
         VALUES (?, ?, ?, ?)`,
        [
          resolvedStudentId,
          subject.subject_name,
          Math.max(0, Math.min(100, Math.round(toNumber(attendance)))),
          Math.max(0, Math.min(100, Math.round(toNumber(attendance))))
            ? 100
            : 0
        ]
      );
    }

    await connection.commit();
    res.json({ success: true, studentId: resolvedStudentId });
  } catch (error) {
    await connection.rollback();
    if (error && error.code === "ER_DUP_ENTRY") {
      res.status(400).json({ success: false, message: "A student record with this ID already exists." });
      return;
    }
    res.status(500).json({ success: false, message: "Unable to add student." });
  } finally {
    connection.release();
  }
};

exports.updateStudent = async (req, res) => {
  const {
    name,
    department,
    section,
    semester,
    email,
    phone,
    attendance = 0,
    averageMarks = 75,
    feesPaid = 0,
    totalFees = 85000,
    notes = ""
  } = req.body;

  const connection = await getDb().getConnection();
  try {
    await connection.beginTransaction();

    const [existingRows] = await connection.execute("SELECT department, section FROM students WHERE student_id = ?", [req.params.id]);
    if (!existingRows.length) {
      await connection.rollback();
      res.status(404).json({ success: false, message: "Student record not found." });
      return;
    }

    const [attendanceRows] = await connection.execute(
      "SELECT attended_classes, total_classes FROM student_subject_attendance WHERE student_id = ?",
      [req.params.id]
    );
    const currentAverage = attendanceRows.length
      ? Math.round(
          attendanceRows.reduce(
            (sum, row) => sum + calculateAttendancePercentage(row.attended_classes, row.total_classes),
            0
          ) / attendanceRows.length
        )
      : 0;

    await connection.execute(
      `UPDATE students
       SET name = ?, department = ?, section = ?, semester = ?, email = ?, phone = ?, attendance = ?, average_marks = ?, fees_paid = ?, total_fees = ?, notes = ?
       WHERE student_id = ?`,
      [
        name,
        department,
        section,
        toNumber(semester),
        email,
        phone,
        toNumber(attendance),
        toNumber(averageMarks, 75),
        toNumber(feesPaid),
        toNumber(totalFees, 85000),
        notes,
        req.params.id
      ]
    );

    const existingSectionId = `${existingRows[0].department}-${existingRows[0].section}`;
    const nextSectionId = `${department}-${section}`;

    if (existingSectionId !== nextSectionId) {
      await connection.execute("DELETE FROM student_subject_attendance WHERE student_id = ?", [req.params.id]);
      const [subjectRows] = await connection.execute(
        "SELECT subject_name FROM section_subjects WHERE section_id = ? ORDER BY subject_name",
        [nextSectionId]
      );

      for (const subject of subjectRows) {
        await connection.execute(
          `INSERT INTO student_subject_attendance (student_id, subject_name, attended_classes, total_classes)
           VALUES (?, ?, ?, ?)`,
          [
            req.params.id,
            subject.subject_name,
            Math.max(0, Math.min(100, Math.round(toNumber(attendance)))),
            Math.max(0, Math.min(100, Math.round(toNumber(attendance))))
              ? 100
              : 0
          ]
        );
      }
    } else if (Math.round(toNumber(attendance)) !== currentAverage) {
      await syncSubjectAttendanceToAverage(connection, req.params.id, attendance);
    }

    await connection.execute("UPDATE users SET name = ? WHERE student_id = ? OR linked_student_id = ?", [name, req.params.id, req.params.id]);
    await connection.commit();
    await refreshStudentAttendanceAverage(req.params.id);
    res.json({ success: true });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ success: false, message: "Unable to update student." });
  } finally {
    connection.release();
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    await getDb().execute("DELETE FROM student_subject_attendance WHERE student_id = ?", [req.params.id]);
    await getDb().execute("DELETE FROM users WHERE student_id = ? OR linked_student_id = ?", [req.params.id, req.params.id]);
    await getDb().execute("DELETE FROM students WHERE student_id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to delete student." });
  }
};

exports.payFees = async (req, res) => {
  const amount = toNumber(req.body.amount);
  if (amount <= 0) {
    res.status(400).json({ success: false, message: "Enter a valid payment amount." });
    return;
  }

  try {
    const [rows] = await getDb().execute("SELECT fees_paid, total_fees FROM students WHERE student_id = ?", [req.params.id]);
    if (!rows.length) {
      res.status(404).json({ success: false, message: "Student record not found." });
      return;
    }

    const feesPaid = Number(rows[0].fees_paid);
    const totalFees = Number(rows[0].total_fees);
    if (feesPaid + amount > totalFees) {
      res.status(400).json({ success: false, message: "Payment exceeds the total fee balance." });
      return;
    }

    await getDb().execute("UPDATE students SET fees_paid = fees_paid + ? WHERE student_id = ?", [amount, req.params.id]);
    res.json({ success: true, message: `Payment of ${amount.toFixed(0)} recorded successfully.` });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to record fee payment." });
  }
};

exports.adjustAttendance = async (req, res) => {
  const delta = Number(req.body.delta);
  if (![1, -1].includes(delta)) {
    res.status(400).json({ success: false, message: "Attendance update must be +1 or -1." });
    return;
  }

  try {
    await getDb().execute(
      `UPDATE student_subject_attendance
       SET total_classes = total_classes + 1,
           attended_classes = attended_classes + ?
       WHERE student_id = ?`,
      [delta > 0 ? 1 : 0, req.params.id]
    );

    const averageAttendance = await refreshStudentAttendanceAverage(req.params.id);
    res.json({ success: true, attendance: averageAttendance });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to update attendance." });
  }
};

exports.markSubjectAttendance = async (req, res) => {
  const { subjectName, present, dayName = null, periodNumber = null } = req.body;

  if (!subjectName || typeof present !== "boolean") {
    res.status(400).json({ success: false, message: "Subject name and present/absent status are required." });
    return;
  }

  try {
    const [rows] = await getDb().execute(
      `SELECT id, attended_classes, total_classes
       FROM student_subject_attendance
       WHERE student_id = ? AND subject_name = ?`,
      [req.params.id, subjectName]
    );

    if (!rows.length) {
      res.status(404).json({ success: false, message: "Subject attendance record was not found for this student." });
      return;
    }

    let totalDelta = 1;
    let attendedDelta = present ? 1 : 0;

    if (dayName && Number.isFinite(Number(periodNumber))) {
      const [sessionRows] = await getDb().execute(
        `SELECT attendance_status
         FROM student_session_attendance
         WHERE student_id = ? AND subject_name = ? AND day_name = ? AND period_number = ?`,
        [req.params.id, subjectName, dayName, Number(periodNumber)]
      );

      if (!sessionRows.length) {
        await getDb().execute(
          `INSERT INTO student_session_attendance
           (student_id, subject_name, day_name, period_number, attendance_status)
           VALUES (?, ?, ?, ?, ?)`,
          [req.params.id, subjectName, dayName, Number(periodNumber), present ? "present" : "absent"]
        );
      } else {
        totalDelta = 0;
        const previousStatus = sessionRows[0].attendance_status;
        attendedDelta = previousStatus === "present" && !present
          ? -1
          : previousStatus === "absent" && present
            ? 1
            : 0;

        await getDb().execute(
          `UPDATE student_session_attendance
           SET attendance_status = ?
           WHERE student_id = ? AND subject_name = ? AND day_name = ? AND period_number = ?`,
          [present ? "present" : "absent", req.params.id, subjectName, dayName, Number(periodNumber)]
        );
      }
    }

    await getDb().execute(
      `UPDATE student_subject_attendance
       SET total_classes = GREATEST(0, total_classes + ?),
           attended_classes = GREATEST(0, attended_classes + ?)
       WHERE student_id = ? AND subject_name = ?`,
      [totalDelta, attendedDelta, req.params.id, subjectName]
    );

    const averageAttendance = await refreshStudentAttendanceAverage(req.params.id);
    const [updatedRows] = await getDb().execute(
      "SELECT attended_classes, total_classes FROM student_subject_attendance WHERE student_id = ? AND subject_name = ?",
      [req.params.id, subjectName]
    );

    const updated = updatedRows[0];
    res.json({
      success: true,
      message: `${present ? "Present" : "Absent"} marked for ${subjectName}.`,
      averageAttendance,
      subjectAttendance: {
        subjectName,
        attendedClasses: updated.attended_classes,
        totalClasses: updated.total_classes,
        attendancePercent: calculateAttendancePercentage(updated.attended_classes, updated.total_classes)
      },
      sessionAttendance: dayName && Number.isFinite(Number(periodNumber))
        ? {
            dayName,
            periodNumber: Number(periodNumber),
            attendanceStatus: present ? "present" : "absent"
          }
        : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to mark subject attendance." });
  }
};

exports.getAttendanceSessionStatus = async (req, res) => {
  const {
    facultyId,
    department,
    section,
    semester,
    subjectName,
    dayName,
    periodNumber
  } = req.query;

  if (!facultyId || !department || !section || !semester || !subjectName || !dayName || !Number.isFinite(Number(periodNumber))) {
    res.status(400).json({ success: false, message: "Attendance session details are required." });
    return;
  }

  try {
    const [sessionRows] = await getDb().execute(
      `SELECT submitted_at
       FROM attendance_sessions
       WHERE faculty_id = ? AND department = ? AND section = ? AND semester = ? AND subject_name = ? AND day_name = ? AND period_number = ?`,
      [facultyId, department, section, Number(semester), subjectName, dayName, Number(periodNumber)]
    );

    if (!sessionRows.length) {
      res.json({ success: true, submitted: false, submittedAt: null, entries: [] });
      return;
    }

    const [attendanceRows] = await getDb().execute(
      `SELECT student_id, attendance_status
       FROM student_session_attendance
       WHERE subject_name = ? AND day_name = ? AND period_number = ?
         AND student_id IN (
           SELECT student_id
           FROM students
           WHERE department = ? AND section = ? AND semester = ?
         )`,
      [subjectName, dayName, Number(periodNumber), department, section, Number(semester)]
    );

    res.json({
      success: true,
      submitted: true,
      submittedAt: sessionRows[0].submitted_at,
      entries: attendanceRows.map((row) => ({
        studentId: row.student_id,
        attendanceStatus: row.attendance_status
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to fetch attendance session status." });
  }
};

exports.submitAttendanceSession = async (req, res) => {
  const {
    facultyId,
    department,
    section,
    semester,
    subjectName,
    dayName,
    periodNumber,
    entries
  } = req.body;

  if (!facultyId || !department || !section || !semester || !subjectName || !dayName || !Number.isFinite(Number(periodNumber)) || !Array.isArray(entries)) {
    res.status(400).json({ success: false, message: "Attendance session details and entries are required." });
    return;
  }

  const normalizedPeriod = Number(periodNumber);
  const normalizedSemester = Number(semester);
  const submittedEntries = new Map(
    entries
      .filter((entry) => entry && entry.studentId)
      .map((entry) => [entry.studentId, entry.attendanceStatus === "present" ? "present" : "absent"])
  );

  const connection = await getDb().getConnection();

  try {
    await connection.beginTransaction();

    const [existingSessionRows] = await connection.execute(
      `SELECT id
       FROM attendance_sessions
       WHERE faculty_id = ? AND department = ? AND section = ? AND semester = ? AND subject_name = ? AND day_name = ? AND period_number = ?
       FOR UPDATE`,
      [facultyId, department, section, normalizedSemester, subjectName, dayName, normalizedPeriod]
    );

    if (existingSessionRows.length) {
      await connection.rollback();
      res.status(409).json({ success: false, message: "Attendance for this session has already been submitted and is locked." });
      return;
    }

    const [studentRows] = await connection.execute(
      `SELECT student_id
       FROM students
       WHERE department = ? AND section = ? AND semester = ?
       ORDER BY student_id`,
      [department, section, normalizedSemester]
    );

    if (!studentRows.length) {
      await connection.rollback();
      res.status(404).json({ success: false, message: "No students found for this session." });
      return;
    }

    const [subjectAttendanceRows] = await connection.execute(
      `SELECT student_id
       FROM student_subject_attendance
       WHERE subject_name = ?
         AND student_id IN (
           SELECT student_id
           FROM students
           WHERE department = ? AND section = ? AND semester = ?
         )`,
      [subjectName, department, section, normalizedSemester]
    );

    const availableStudents = new Set(subjectAttendanceRows.map((row) => row.student_id));
    const missingRecord = studentRows.find((row) => !availableStudents.has(row.student_id));

    if (missingRecord) {
      await connection.rollback();
      res.status(400).json({ success: false, message: `Attendance record is missing for ${missingRecord.student_id} in ${subjectName}.` });
      return;
    }

    for (const student of studentRows) {
      const attendanceStatus = submittedEntries.get(student.student_id) || "absent";

      await connection.execute(
        `INSERT INTO student_session_attendance
         (student_id, subject_name, day_name, period_number, attendance_status)
         VALUES (?, ?, ?, ?, ?)`,
        [student.student_id, subjectName, dayName, normalizedPeriod, attendanceStatus]
      );

      await connection.execute(
        `UPDATE student_subject_attendance
         SET total_classes = total_classes + 1,
             attended_classes = attended_classes + ?
         WHERE student_id = ? AND subject_name = ?`,
        [attendanceStatus === "present" ? 1 : 0, student.student_id, subjectName]
      );
    }

    await connection.execute(
      `INSERT INTO attendance_sessions
       (faculty_id, department, section, semester, subject_name, day_name, period_number)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [facultyId, department, section, normalizedSemester, subjectName, dayName, normalizedPeriod]
    );

    for (const student of studentRows) {
      await refreshStudentAttendanceAverage(student.student_id, connection);
    }

    await connection.commit();
    res.json({ success: true, message: "Attendance submitted successfully. This session is now locked." });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ success: false, message: "Unable to submit attendance for this session." });
  } finally {
    connection.release();
  }
};

exports.adjustMarks = async (req, res) => {
  const delta = toNumber(req.body.delta);
  try {
    await getDb().execute(
      "UPDATE students SET average_marks = LEAST(100, GREATEST(0, average_marks + ?)) WHERE student_id = ?",
      [delta, req.params.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to update marks." });
  }
};

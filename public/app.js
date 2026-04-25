const ERP_SESSION_KEY = "erpPortalSession";

const announcements = [
  { id: 1, title: "Mid-Semester Exams", message: "Exams start from April 20. Hall tickets will be released next week.", audience: "all", date: "2026-04-06" },
  { id: 2, title: "Fee Reminder", message: "Pending fee dues should be cleared before April 15.", audience: "student,parent", date: "2026-04-05" },
  { id: 3, title: "Faculty Meeting", message: "Academic audit review meeting is scheduled for Friday at 2 PM.", audience: "faculty,admin", date: "2026-04-04" }
];

function getSession() {
  const raw = sessionStorage.getItem(ERP_SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

function setSession(session) {
  sessionStorage.setItem(ERP_SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  sessionStorage.removeItem(ERP_SESSION_KEY);
}

function getDashboardForRole(role) {
  const routes = {
    admin: "admin_dashboard.html",
    student: "student_dashboard.html",
    faculty: "faculty_dashboard.html",
    parent: "parent_dashboard.html"
  };
  return routes[role] || "index.html";
}

function getRoleLoginPage(role) {
  const pages = {
    admin: "admin_login.html",
    student: "student_login.html",
    faculty: "faculty_login.html",
    parent: "parent_login.html"
  };
  return pages[role] || "index.html";
}

function requireRole(role) {
  const session = getSession();
  if (!session || session.role !== role) {
    window.location.href = role ? getRoleLoginPage(role) : "index.html";
    return null;
  }
  return session;
}

function logout() {
  clearSession();
  window.location.href = "index.html";
}

async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });
  } catch (error) {
    throw new Error("Server is not reachable. Start the ERP server and confirm MySQL is connected.");
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (!response.ok) {
    throw new Error((payload && payload.message) || "Request failed.");
  }

  return payload;
}

async function loginRole(role, username, password) {
  try {
    const result = await apiRequest("/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });

    if (!result.success || result.user.role !== role) {
      return { success: false, message: "Invalid username or password." };
    }

    setSession(result.user);
    return { success: true, redirect: getDashboardForRole(role), user: result.user };
  } catch (error) {
    return { success: false, message: error.message || "Login failed. Check server and MySQL connection." };
  }
}

async function getStudents() {
  return apiRequest("/api/students");
}

async function getStudentById(studentId) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}`);
}

async function addStudentRecord(student) {
  return apiRequest("/api/students", {
    method: "POST",
    body: JSON.stringify(student)
  });
}

async function updateStudentRecord(studentId, updates) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
    method: "PUT",
    body: JSON.stringify(updates)
  });
}

async function deleteStudentRecord(studentId) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}`, {
    method: "DELETE"
  });
}

async function payStudentFees(studentId, amount) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}/payments`, {
    method: "POST",
    body: JSON.stringify({ amount })
  });
}

async function adjustStudentAttendance(studentId, delta) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}/attendance`, {
    method: "POST",
    body: JSON.stringify({ delta })
  });
}

async function markStudentSubjectAttendance(studentId, subjectName, present, sessionInfo = {}) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}/subject-attendance`, {
    method: "POST",
    body: JSON.stringify({ subjectName, present, ...sessionInfo })
  });
}

async function getAttendanceSessionStatus(sessionInfo) {
  const params = new URLSearchParams(sessionInfo);
  return apiRequest(`/api/attendance-sessions/status?${params.toString()}`);
}

async function submitAttendanceSession(payload) {
  return apiRequest("/api/attendance-sessions/submit", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

async function adjustStudentMarks(studentId, delta) {
  return apiRequest(`/api/students/${encodeURIComponent(studentId)}/marks`, {
    method: "POST",
    body: JSON.stringify({ delta })
  });
}

async function createUserRecord(user) {
  return apiRequest("/api/users", {
    method: "POST",
    body: JSON.stringify(user)
  });
}

async function getFaculty() {
  return apiRequest("/api/faculty");
}

async function getFacultyById(facultyId) {
  return apiRequest(`/api/faculty/${encodeURIComponent(facultyId)}`);
}

async function addFacultyRecord(faculty) {
  return apiRequest("/api/faculty", {
    method: "POST",
    body: JSON.stringify(faculty)
  });
}

async function updateFacultyRecord(facultyId, faculty) {
  return apiRequest(`/api/faculty/${encodeURIComponent(facultyId)}`, {
    method: "PUT",
    body: JSON.stringify(faculty)
  });
}

async function deleteFacultyRecord(facultyId) {
  return apiRequest(`/api/faculty/${encodeURIComponent(facultyId)}`, {
    method: "DELETE"
  });
}

async function getTimetableForStudent(studentId) {
  return apiRequest(`/api/timetables?studentId=${encodeURIComponent(studentId)}`);
}

async function getTimetableForFaculty(facultyId) {
  return apiRequest(`/api/timetables?facultyId=${encodeURIComponent(facultyId)}`);
}

async function getAllTimetables() {
  return apiRequest("/api/timetables");
}

async function getAssessments(department, section, subjectName) {
  const params = new URLSearchParams({ department, section, subjectName });
  return apiRequest(`/api/assessments?${params.toString()}`);
}

async function saveAssessments(payload) {
  return apiRequest("/api/assessments", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

function getRoleAnnouncements(role) {
  return announcements.filter((item) => item.audience === "all" || item.audience.split(",").includes(role));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAcademicDayOrder() {
  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
}

function buildWeeklyTimetable(entries, renderCell) {
  const dayOrder = getAcademicDayOrder();
  const periods = Array.from(
    new Map(
      entries
        .slice()
        .sort((left, right) => Number(left.period_number) - Number(right.period_number))
        .map((entry) => [entry.period_number, entry])
    ).values()
  );

  if (!periods.length) {
    return `<div class="empty-state">No timetable has been assigned yet.</div>`;
  }

  const slotLookup = new Map(
    entries.map((entry) => [`${entry.day_name}-${entry.period_number}`, entry])
  );

  return `
    <table>
      <thead>
        <tr>
          <th>Period</th>
          <th>Time</th>
          ${dayOrder.map((dayName) => `<th>${escapeHtml(dayName)}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${periods.map((period) => `
          <tr>
            <td>${period.period_number}</td>
            <td>${escapeHtml(period.start_time)} - ${escapeHtml(period.end_time)}</td>
            ${dayOrder.map((dayName) => `
              <td>
                ${renderCell(slotLookup.get(`${dayName}-${period.period_number}`), dayName, period.period_number)}
              </td>
            `).join("")}
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function buildFacultySessionUrl(entry) {
  const params = new URLSearchParams({
    facultyId: entry.faculty_id,
    department: entry.department,
    section: entry.section,
    semester: entry.semester,
    day: entry.day_name,
    period: entry.period_number,
    subject: entry.subject_name,
    room: entry.room_number,
    startTime: entry.start_time,
    endTime: entry.end_time
  });
  return `faculty_attendance_session.html?${params.toString()}`;
}

function buildFacultyAssessmentUrl(entry) {
  const params = new URLSearchParams({
    facultyId: entry.faculty_id,
    department: entry.department,
    section: entry.section,
    semester: entry.semester,
    subject: entry.subject_name
  });
  return `faculty_assessment_session.html?${params.toString()}`;
}

function generateStudentId(students) {
  const maxNumber = students.reduce((max, student) => {
    const numeric = parseInt(String(student.studentId).replace(/\D/g, ""), 10);
    return Number.isNaN(numeric) ? max : Math.max(max, numeric);
  }, 100);
  return `ST${maxNumber + 1}`;
}

function generateFacultyId(facultyList) {
  const maxNumber = facultyList.reduce((max, faculty) => {
    const numeric = parseInt(String(faculty.facultyId).replace(/\D/g, ""), 10);
    return Number.isNaN(numeric) ? max : Math.max(max, numeric);
  }, 200);
  return `FC${maxNumber + 1}`;
}

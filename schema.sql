CREATE TABLE IF NOT EXISTS sections (
  section_id VARCHAR(20) PRIMARY KEY,
  department VARCHAR(80) NOT NULL,
  section_name VARCHAR(10) NOT NULL,
  semester INT NOT NULL,
  room_number VARCHAR(40) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
  student_id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  department VARCHAR(80) NOT NULL,
  section VARCHAR(10) NOT NULL,
  semester INT NOT NULL,
  email VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  attendance INT NOT NULL DEFAULT 0,
  average_marks INT NOT NULL DEFAULT 75,
  fees_paid DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_fees DECIMAL(10,2) NOT NULL DEFAULT 85000,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS faculty (
  faculty_id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  department VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  designation VARCHAR(120) NOT NULL,
  subjects TEXT,
  advisor_section VARCHAR(20) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL,
  name VARCHAR(120) NOT NULL,
  student_id VARCHAR(20) NULL,
  faculty_id VARCHAR(20) NULL,
  linked_student_id VARCHAR(20) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS section_subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  section_id VARCHAR(20) NOT NULL,
  department VARCHAR(80) NOT NULL,
  section_name VARCHAR(10) NOT NULL,
  semester INT NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  faculty_id VARCHAR(20) NOT NULL,
  weekly_hours INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_section_subject (section_id, subject_name)
);

CREATE TABLE IF NOT EXISTS student_subject_attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(20) NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  attended_classes INT NOT NULL DEFAULT 0,
  total_classes INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_student_subject (student_id, subject_name)
);

CREATE TABLE IF NOT EXISTS student_assessments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(20) NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  assessment_name VARCHAR(40) NOT NULL,
  scored_marks DECIMAL(10,2) NOT NULL DEFAULT 0,
  out_of_marks DECIMAL(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_student_assessment (student_id, subject_name, assessment_name)
);

CREATE TABLE IF NOT EXISTS student_session_attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(20) NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  day_name VARCHAR(20) NOT NULL,
  period_number INT NOT NULL,
  attendance_status VARCHAR(10) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_student_session (student_id, subject_name, day_name, period_number)
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  faculty_id VARCHAR(20) NOT NULL,
  department VARCHAR(80) NOT NULL,
  section VARCHAR(10) NOT NULL,
  semester INT NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  day_name VARCHAR(20) NOT NULL,
  period_number INT NOT NULL,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_attendance_session (faculty_id, department, section, semester, subject_name, day_name, period_number)
);

CREATE TABLE IF NOT EXISTS timetables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  faculty_id VARCHAR(20) NULL,
  department VARCHAR(80) NOT NULL,
  section VARCHAR(10) NOT NULL,
  semester INT NOT NULL,
  day_name VARCHAR(20) NOT NULL,
  period_number INT NOT NULL,
  start_time VARCHAR(20) NOT NULL,
  end_time VARCHAR(20) NOT NULL,
  subject_name VARCHAR(120) NOT NULL,
  room_number VARCHAR(40) NOT NULL,
  slot_type VARCHAR(20) NOT NULL DEFAULT 'class',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

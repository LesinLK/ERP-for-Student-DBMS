const db = require("../db");

exports.addStudent = (student, callback) => {

const sql =
"INSERT INTO students(name,department,semester,email,phone) VALUES(?,?,?,?,?)";

db.query(sql,
[
student.name,
student.department,
student.semester,
student.email,
student.phone
],
callback);

};

exports.getStudents = (callback) => {

const sql = "SELECT * FROM students";

db.query(sql, callback);

};

exports.deleteStudent = (id, callback) => {

const sql = "DELETE FROM students WHERE student_id=?";

db.query(sql,[id],callback);

};
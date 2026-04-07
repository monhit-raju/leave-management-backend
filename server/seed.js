const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'database.sqlite');

// Destroy the current database file to ensure a completely clean slate
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('Cleaned existing database.');
}

const db = new sqlite3.Database(dbPath);

const defaultPassword = 'password123';

function runQuery(query, params = []) {
  return new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      if (err) reject(err);
      else resolve(this.lastID);
    });
  });
}

async function seed() {
  console.log('Seeding Database... Please wait.');
  
  // 1. Create Tables
  await runQuery(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT CHECK( role IN ('Principal', 'HOD', 'Staff', 'Student') ) NOT NULL,
      department TEXT,
      class TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await runQuery(`
    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      leave_type TEXT NOT NULL DEFAULT 'Casual Leave',
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      proof_url TEXT,
      rejection_reason TEXT,
      status TEXT CHECK( status IN ('Pending', 'Approved_Staff', 'Approved_HOD', 'Approved_Principal', 'Rejected') ) NOT NULL DEFAULT 'Pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  const hashedPassword = await bcrypt.hash(defaultPassword, 10);

  // 2. Generate Principal
  console.log('Generating Principal...');
  const principalId = await runQuery(
    'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
    ['Dr. Alice Principal', 'principal@lms.edu', hashedPassword, 'Principal']
  );

  // 3. Generate HODs
  console.log('Generating HODs...');
  const hodCS = await runQuery(
    'INSERT INTO users (name, email, password, role, department) VALUES (?, ?, ?, ?, ?)',
    ['Prof. Alan (HOD CS)', 'hod.cs@lms.edu', hashedPassword, 'HOD', 'Computer Science']
  );
  const hodBA = await runQuery(
    'INSERT INTO users (name, email, password, role, department) VALUES (?, ?, ?, ?, ?)',
    ['Prof. Betty (HOD Business)', 'hod.bus@lms.edu', hashedPassword, 'HOD', 'Business Admin']
  );

  // 4. Generate Staff
  console.log('Generating Staff...');
  const staffCS1 = await runQuery(
    'INSERT INTO users (name, email, password, role, department, class) VALUES (?, ?, ?, ?, ?, ?)',
    ['Mr. Charlie (CS-A)', 'staff.csa@lms.edu', hashedPassword, 'Staff', 'Computer Science', 'CS-A']
  );
  const staffCS2 = await runQuery(
    'INSERT INTO users (name, email, password, role, department, class) VALUES (?, ?, ?, ?, ?, ?)',
    ['Ms. Dana (CS-B)', 'staff.csb@lms.edu', hashedPassword, 'Staff', 'Computer Science', 'CS-B']
  );
  const staffBA1 = await runQuery(
    'INSERT INTO users (name, email, password, role, department, class) VALUES (?, ?, ?, ?, ?, ?)',
    ['Mr. Ethan (BA-1)', 'staff.ba1@lms.edu', hashedPassword, 'Staff', 'Business Admin', 'BA-1']
  );

  // 5. Generate Students
  console.log('Generating Students...');
  const studentIds = [];
  
  const studentConfigs = [
    { name: 'Student CS-A One', email: 's1.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
    { name: 'Student CS-A Two', email: 's2.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
    { name: 'Student CS-A Three', email: 's3.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
    { name: 'Student CS-B One', email: 's1.csb@lms.edu', dept: 'Computer Science', cls: 'CS-B' },
    { name: 'Student CS-B Two', email: 's2.csb@lms.edu', dept: 'Computer Science', cls: 'CS-B' },
    { name: 'Student BA One', email: 's1.ba@lms.edu', dept: 'Business Admin', cls: 'BA-1' },
    { name: 'Student BA Two', email: 's2.ba@lms.edu', dept: 'Business Admin', cls: 'BA-1' },
  ];

  for (let s of studentConfigs) {
    const id = await runQuery(
      'INSERT INTO users (name, email, password, role, department, class) VALUES (?, ?, ?, ?, ?, ?)',
      [s.name, s.email, hashedPassword, 'Student', s.dept, s.cls]
    );
    studentIds.push(id);
  }

  // 6. Generate Dummy Leaves for Analytics
  console.log('Generating Historic Leave Applications...');
  
  const subDays = (days) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  };

  const leaves = [
    { uid: studentIds[0], type: 'Sick Leave', from: subDays(1), to: subDays(0), reason: 'Fever and cold', status: 'Approved_Staff', created: subDays(2) },
    { uid: studentIds[1], type: 'Casual Leave', from: subDays(5), to: subDays(3), reason: 'Family function', status: 'Approved_Principal', created: subDays(7) },
    { uid: studentIds[2], type: 'Official Duty', from: subDays(4), to: subDays(4), reason: 'Hackathon participant', status: 'Pending', created: subDays(1) },
    { uid: studentIds[3], type: 'Sick Leave', from: subDays(10), to: subDays(5), reason: 'Viral Infection', status: 'Approved_HOD', created: subDays(12) },
    { uid: studentIds[4], type: 'Casual Leave', from: subDays(0), to: subDays(-2), reason: 'Personal errads', status: 'Rejected', rej: 'Exceeds quota threshold', created: subDays(1) },
    { uid: studentIds[5], type: 'Sick Leave', from: subDays(20), to: subDays(15), reason: 'Surgery', status: 'Approved_Principal', created: subDays(21) },
    { uid: studentIds[6], type: 'Casual Leave', from: subDays(1), to: subDays(1), reason: 'Train delayed', status: 'Approved_Staff', created: subDays(2) },
  ];

  for (let l of leaves) {
     await runQuery(
      'INSERT INTO leave_requests (user_id, leave_type, from_date, to_date, reason, status, rejection_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [l.uid, l.type, l.from.split('T')[0], l.to.split('T')[0], l.reason, l.status, l.rej || null, l.created]
     );
  }

  console.log('=================================');
  console.log('✅ SEEDING COMPLETE');
  console.log('All Users share the password: ' + defaultPassword);
  console.log('---------------------------------');
  console.log('Try Logging into:');
  console.log('1. principal@lms.edu');
  console.log('2. hod.cs@lms.edu');
  console.log('3. staff.csa@lms.edu');
  console.log('4. s1.csa@lms.edu  (Student)');
  console.log('=================================');

  db.close();
}

seed().catch(err => {
  console.error("Seeding Error:", err);
  db.close();
});

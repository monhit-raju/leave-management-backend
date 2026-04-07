require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const LeaveRequest = require('./models/LeaveRequest');
const Notification = require('./models/Notification');
const LeaveTemplate = require('./models/LeaveTemplate');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://deepakramaswamy13_db_user:Jeemains2023@cluster0.kxqqktu.mongodb.net/leave_management?retryWrites=true&w=majority';
const defaultPassword = 'password123';

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB for seeding');

    // Clear existing data
    await User.deleteMany({});
    await LeaveRequest.deleteMany({});
    await Notification.deleteMany({});
    await LeaveTemplate.deleteMany({});
    console.log('Cleared existing data');

    const hashedPassword = await bcrypt.hash(defaultPassword, 10);

    // 1. Generate Principal
    console.log('Generating Principal...');
    const principal = new User({
      name: 'Dr. Alice Principal',
      email: 'principal@lms.edu',
      password: hashedPassword,
      role: 'Principal'
    });
    await principal.save();

    // 2. Generate HODs
    console.log('Generating HODs...');
    const hodCS = new User({
      name: 'Prof. Alan (HOD CS)',
      email: 'hod.cs@lms.edu',
      password: hashedPassword,
      role: 'HOD',
      department: 'Computer Science'
    });
    await hodCS.save();

    const hodBA = new User({
      name: 'Prof. Betty (HOD Business)',
      email: 'hod.bus@lms.edu',
      password: hashedPassword,
      role: 'HOD',
      department: 'Business Admin'
    });
    await hodBA.save();

    // 3. Generate Staff
    console.log('Generating Staff...');
    const staffCS1 = new User({
      name: 'Mr. Charlie (CS-A)',
      email: 'staff.csa@lms.edu',
      password: hashedPassword,
      role: 'Staff',
      department: 'Computer Science',
      class: 'CS-A'
    });
    await staffCS1.save();

    const staffCS2 = new User({
      name: 'Ms. Dana (CS-B)',
      email: 'staff.csb@lms.edu',
      password: hashedPassword,
      role: 'Staff',
      department: 'Computer Science',
      class: 'CS-B'
    });
    await staffCS2.save();

    const staffBA1 = new User({
      name: 'Mr. Ethan (BA-1)',
      email: 'staff.ba1@lms.edu',
      password: hashedPassword,
      role: 'Staff',
      department: 'Business Admin',
      class: 'BA-1'
    });
    await staffBA1.save();

    // 4. Generate Students
    console.log('Generating Students...');
    const studentConfigs = [
      { name: 'Student CS-A One', email: 's1.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
      { name: 'Student CS-A Two', email: 's2.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
      { name: 'Student CS-A Three', email: 's3.csa@lms.edu', dept: 'Computer Science', cls: 'CS-A' },
      { name: 'Student CS-B One', email: 's1.csb@lms.edu', dept: 'Computer Science', cls: 'CS-B' },
      { name: 'Student CS-B Two', email: 's2.csb@lms.edu', dept: 'Computer Science', cls: 'CS-B' },
      { name: 'Student BA One', email: 's1.ba@lms.edu', dept: 'Business Admin', cls: 'BA-1' },
      { name: 'Student BA Two', email: 's2.ba@lms.edu', dept: 'Business Admin', cls: 'BA-1' },
    ];

    const students = [];
    for (let s of studentConfigs) {
      const student = new User({
        name: s.name,
        email: s.email,
        password: hashedPassword,
        role: 'Student',
        department: s.dept,
        class: s.cls
      });
      await student.save();
      students.push(student);
    }

    // 5. Generate Comprehensive Leave Applications
    console.log('Generating Comprehensive Leave Applications...');
    
    const subDays = (days) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return d.toISOString().split('T')[0];
    };

    const addDays = (days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().split('T')[0];
    };

    // Student Leave Applications (CS-A class)
    const studentLeaves = [
      // Student 1 (s1.csa@lms.edu) - Various stages
      {
        user_id: students[0]._id,
        leave_type: 'Sick Leave',
        from_date: subDays(2),
        to_date: subDays(1),
        reason: 'Fever and flu symptoms',
        status: 'Approved_Principal', // Fully approved
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) // 3 days ago
      },
      {
        user_id: students[0]._id,
        leave_type: 'Personal Leave',
        from_date: addDays(5),
        to_date: addDays(7),
        reason: 'Family wedding ceremony',
        status: 'Pending', // Waiting for staff approval
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000) // 1 day ago
      },
      
      // Student 2 (s2.csa@lms.edu) - Different stages
      {
        user_id: students[1]._id,
        leave_type: 'Medical Leave',
        from_date: subDays(10),
        to_date: subDays(5),
        reason: 'Medical checkup and treatment',
        status: 'Approved_HOD', // Approved by HOD, waiting for Principal
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000) // 12 days ago
      },
      {
        user_id: students[1]._id,
        leave_type: 'Casual Leave',
        from_date: addDays(2),
        to_date: addDays(3),
        reason: 'Personal work',
        status: 'Approved_Staff', // Approved by staff, waiting for HOD
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) // 2 days ago
      },
      
      // Student 3 (s3.csa@lms.edu) - Including rejected
      {
        user_id: students[2]._id,
        leave_type: 'Casual Leave',
        from_date: addDays(1),
        to_date: addDays(4),
        reason: 'Want to go on vacation',
        status: 'Rejected',
        rejection_reason: 'Insufficient reason provided and exceeds casual leave quota',
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000) // 1 day ago
      },
      {
        user_id: students[2]._id,
        leave_type: 'Sick Leave',
        from_date: subDays(7),
        to_date: subDays(6),
        reason: 'Stomach infection',
        status: 'Approved_Principal',
        createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) // 8 days ago
      },

      // Students from CS-B class
      {
        user_id: students[3]._id, // CS-B student 1
        leave_type: 'Emergency Leave',
        from_date: subDays(1),
        to_date: addDays(1),
        reason: 'Family emergency - hospitalization',
        status: 'Approved_Staff',
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: students[4]._id, // CS-B student 2
        leave_type: 'Study Leave',
        from_date: addDays(10),
        to_date: addDays(15),
        reason: 'Preparation for competitive exam',
        status: 'Pending',
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
      },

      // Business Admin students
      {
        user_id: students[5]._id, // BA student 1
        leave_type: 'Internship Leave',
        from_date: addDays(7),
        to_date: addDays(21),
        reason: 'Internship at local company',
        status: 'Approved_HOD',
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: students[6]._id, // BA student 2
        leave_type: 'Personal Leave',
        from_date: subDays(3),
        to_date: subDays(1),
        reason: 'Religious festival celebration',
        status: 'Approved_Principal',
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      }
    ];

    // Staff Leave Applications
    const staffLeaves = [
      {
        user_id: staffCS1._id, // Mr. Charlie (CS-A)
        leave_type: 'Annual Leave',
        from_date: addDays(14),
        to_date: addDays(21),
        reason: 'Annual vacation with family',
        status: 'Pending', // Waiting for HOD approval
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: staffCS1._id,
        leave_type: 'Sick Leave',
        from_date: subDays(5),
        to_date: subDays(3),
        reason: 'Viral fever and recovery',
        status: 'Approved_Principal',
        createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: staffCS2._id, // Ms. Dana (CS-B)
        leave_type: 'Maternity Leave',
        from_date: addDays(30),
        to_date: addDays(120),
        reason: 'Maternity leave for childbirth',
        status: 'Approved_HOD', // Approved by HOD, waiting for Principal
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: staffBA1._id, // Mr. Ethan (BA-1)
        leave_type: 'Conference Leave',
        from_date: addDays(20),
        to_date: addDays(23),
        reason: 'Attending academic conference in Delhi',
        status: 'Rejected',
        rejection_reason: 'Conference dates clash with exam schedule',
        createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000)
      }
    ];

    // HOD Leave Applications
    const hodLeaves = [
      {
        user_id: hodCS._id, // Prof. Alan (HOD CS)
        leave_type: 'Official Duty',
        from_date: addDays(25),
        to_date: addDays(27),
        reason: 'University meeting and curriculum review',
        status: 'Pending', // Waiting for Principal approval
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: hodCS._id,
        leave_type: 'Personal Leave',
        from_date: subDays(15),
        to_date: subDays(10),
        reason: 'Son\'s graduation ceremony',
        status: 'Approved_Principal',
        createdAt: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000)
      },
      {
        user_id: hodBA._id, // Prof. Betty (HOD Business)
        leave_type: 'Medical Leave',
        from_date: addDays(5),
        to_date: addDays(10),
        reason: 'Scheduled surgery and recovery',
        status: 'Approved_Principal',
        createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      }
    ];

    // Combine all leaves
    const allLeaves = [...studentLeaves, ...staffLeaves, ...hodLeaves];

    // Insert all leave requests
    for (let leave of allLeaves) {
      const leaveRequest = new LeaveRequest(leave);
      await leaveRequest.save();
    }

    // 6. Generate Sample Notifications
    console.log('Generating Sample Notifications...');
    
    const sampleNotifications = [
      {
        user_id: students[0]._id,
        title: 'Leave Application Approved',
        message: 'Your sick leave application has been approved by your class teacher',
        type: 'leave_approved',
        read: false
      },
      {
        user_id: students[1]._id,
        title: 'Leave Application Pending',
        message: 'Your medical leave application is pending HOD approval',
        type: 'leave_pending',
        read: false
      },
      {
        user_id: staffCS1._id,
        title: 'New Leave Application',
        message: 'Student John Doe has submitted a leave application for your review',
        type: 'leave_submitted',
        read: true
      },
      {
        user_id: hodCS._id,
        title: 'Leave Application Requires Approval',
        message: 'A staff member has a leave application pending your approval',
        type: 'leave_pending',
        read: false
      }
    ];

    for (let notification of sampleNotifications) {
      const notif = new Notification(notification);
      await notif.save();
    }

    // 7. Generate Sample Leave Templates
    console.log('Generating Sample Leave Templates...');
    
    const sampleTemplates = [
      {
        name: 'Medical Checkup',
        leave_type: 'Medical Leave',
        reason: 'Routine medical checkup and consultation with family doctor',
        duration_days: 1,
        is_public: true,
        created_by: staffCS1._id,
        department: 'Computer Science'
      },
      {
        name: 'Family Emergency',
        leave_type: 'Emergency Leave',
        reason: 'Urgent family matter requiring immediate attention',
        duration_days: 2,
        is_public: true,
        created_by: hodCS._id,
        department: 'Computer Science'
      },
      {
        name: 'Conference Attendance',
        leave_type: 'Official Duty',
        reason: 'Attending academic conference for professional development',
        duration_days: 3,
        is_public: false,
        created_by: staffCS2._id,
        department: 'Computer Science'
      },
      {
        name: 'Personal Work',
        leave_type: 'Personal Leave',
        reason: 'Personal work that cannot be scheduled outside working hours',
        duration_days: 1,
        is_public: true,
        created_by: students[0]._id,
        department: 'Computer Science'
      }
    ];

    for (let template of sampleTemplates) {
      const tmpl = new LeaveTemplate(template);
      await tmpl.save();
    }

    console.log('=================================');
    console.log('✅ SEEDING COMPLETE');
    console.log('All Users share the password: ' + defaultPassword);
    console.log('---------------------------------');
    console.log('🔑 LOGIN CREDENTIALS:');
    console.log('1. Principal: principal@lms.edu');
    console.log('2. HOD CS: hod.cs@lms.edu');
    console.log('3. HOD Business: hod.bus@lms.edu');
    console.log('4. Staff CS-A: staff.csa@lms.edu');
    console.log('5. Staff CS-B: staff.csb@lms.edu');
    console.log('6. Staff BA-1: staff.ba1@lms.edu');
    console.log('7. Student CS-A: s1.csa@lms.edu, s2.csa@lms.edu, s3.csa@lms.edu');
    console.log('8. Student CS-B: s1.csb@lms.edu, s2.csb@lms.edu');
    console.log('9. Student BA-1: s1.ba@lms.edu, s2.ba@lms.edu');
    console.log('---------------------------------');
    console.log('📊 SAMPLE DATA INCLUDES:');
    console.log('• Leave applications at all approval stages');
    console.log('• Pending, Approved_Staff, Approved_HOD, Approved_Principal');
    console.log('• Rejected applications with reasons');
    console.log('• Applications from Students, Staff, and HODs');
    console.log('• Various leave types: Sick, Personal, Medical, Annual, etc.');
    console.log('• Historical and future-dated applications');
    console.log('• Sample notifications for all user types');
    console.log('• Leave templates (public and private)');
    console.log('• Enhanced dashboard with calendar and bulk operations');
    console.log('=================================');

    await mongoose.disconnect();
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
}

seed();
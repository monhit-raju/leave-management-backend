const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// Hierarchical user creation
router.post('/create', authenticate, async (req, res) => {
  try {
    const { name, email, password, department, className } = req.body;
    const { role: currentUserRole, department: currentDept, class: currentClass } = req.user;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    let newUserRole = '';
    let newUserDept = null;
    let newUserClass = null;

    if (currentUserRole === 'Principal') {
      // Principal creates HODs
      newUserRole = 'HOD';
      if (!department) return res.status(400).json({ message: 'Department is required for HOD' });
      newUserDept = department;

    } else if (currentUserRole === 'HOD') {
      // HOD creates Staff
      newUserRole = 'Staff';
      if (!className) return res.status(400).json({ message: 'Class is required for Staff' });
      newUserDept = currentDept; // Inherits HOD's department
      newUserClass = className; 

    } else if (currentUserRole === 'Staff') {
      // Staff creates Students
      newUserRole = 'Student';
      newUserDept = currentDept; // Inherits Staff's department
      newUserClass = currentClass; // Inherits Staff's class

    } else {
      return res.status(403).json({ message: 'Students cannot create accounts' });
    }

    const user = new User({
      name,
      email,
      password: hashedPassword,
      role: newUserRole,
      department: newUserDept,
      class: newUserClass
    });

    await user.save();

    res.status(201).json({ 
      message: `${newUserRole} created successfully`,
      user: { name, email, role: newUserRole, department: newUserDept, class: newUserClass }
    });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;

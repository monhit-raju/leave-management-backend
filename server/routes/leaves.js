const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const LeaveRequest = require('../models/LeaveRequest');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { notifyLeaveStatusChange } = require('./notifications');
const router = express.Router();

// Setup Multer Storage
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    const dir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(dir)){
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: function(req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage: storage });

// 1. apply for leave
router.post('/apply', authenticate, upload.single('proof'), async (req, res) => {
  try {
    if (req.user.role === 'Principal') {
      return res.status(403).json({ message: 'Principals cannot apply for structured leaves here.' });
    }

    const { leave_type, from_date, to_date, reason } = req.body;
    let proof_url = null;
    if (req.file) {
      proof_url = `/uploads/${req.file.filename}`;
    }

    if (!from_date || !to_date || !reason || !leave_type) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const leaveRequest = new LeaveRequest({
      user_id: req.user.id,
      leave_type,
      from_date,
      to_date,
      reason,
      proof_url,
      status: 'Pending'
    });

    await leaveRequest.save();

    // Send notification
    const user = await User.findById(req.user.id);
    await notifyLeaveStatusChange(leaveRequest, 'SUBMIT', user);

    res.status(201).json({ message: 'Leave request submitted successfully' });
  } catch (error) {
    console.error('Apply leave error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// 2. Get leaves based on role
router.get('/', authenticate, async (req, res) => {
  try {
    const { role, id, department, class: userClass } = req.user;
    let query = {};
    let populateOptions = { path: 'user_id', select: 'name email role' };

    if (role === 'Student' || req.query.personal === 'true') {
      // Handles both Student Dashboard and Staff/HOD "My Leaves" Dashboard
      query = { user_id: id };
    } else if (role === 'Staff') {
      // Staff sees Pending leaves specifically from Students in their class
      const students = await User.find({ department, class: userClass, role: 'Student' }).select('_id');
      const studentIds = students.map(s => s._id);
      query = { status: 'Pending', user_id: { $in: studentIds } };
    } else if (role === 'HOD') {
      // HOD sees Student Approved_Staff AND Staff Pending
      const deptUsers = await User.find({ department }).select('_id role');
      const studentIds = deptUsers.filter(u => u.role === 'Student').map(u => u._id);
      const staffIds = deptUsers.filter(u => u.role === 'Staff').map(u => u._id);
      
      query = {
        $or: [
          { status: 'Approved_Staff', user_id: { $in: studentIds } },
          { status: 'Pending', user_id: { $in: staffIds } }
        ]
      };
    } else if (role === 'Principal') {
      // Principal sees HOD Approved globally AND Pending HOD
      const hodIds = await User.find({ role: 'HOD' }).select('_id');
      const studentStaffIds = await User.find({ role: { $in: ['Student', 'Staff'] } }).select('_id');
      
      query = {
        $or: [
          { status: 'Approved_HOD', user_id: { $in: studentStaffIds.map(u => u._id) } },
          { status: 'Pending', user_id: { $in: hodIds.map(u => u._id) } }
        ]
      };
    } else {
      return res.status(403).json({ message: 'Invalid role' });
    }

    const leaves = await LeaveRequest.find(query)
      .populate(populateOptions)
      .sort({ createdAt: -1 });
    
    // Transform data to match frontend expectations
    const transformedLeaves = leaves.map(leave => ({
      ...leave.toObject(),
      student_name: leave.user_id.name,
      student_email: leave.user_id.email,
      applicant_role: leave.user_id.role,
      created_at: leave.createdAt
    }));
    
    res.json(transformedLeaves);
  } catch (error) {
    console.error('Fetch leaves error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// 3. Update leave status (Approve / Reject)
router.patch('/:id/status', authenticate, async (req, res) => {
  try {
    const leaveId = req.params.id;
    const { action, rejection_reason } = req.body; 
    const { role } = req.user;

    if (role === 'Student') {
      return res.status(403).json({ message: 'Students cannot update leave status' });
    }

    const leave = await LeaveRequest.findById(leaveId).populate('user_id', 'role');
    
    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found' });
    }

    if (leave.status === 'Rejected') return res.status(400).json({ message: 'Leave is already rejected' });
    if (leave.status === 'Approved_Principal') return res.status(400).json({ message: 'Leave is already fully approved' });

    let newStatus = '';
    let updatedReasonText = leave.rejection_reason;

    if (action === 'REJECT') {
      newStatus = 'Rejected';
      updatedReasonText = rejection_reason || 'No reason provided';
    } else if (action === 'APPROVE') {
      const applicant = leave.user_id.role;
      
      if (role === 'Staff' && applicant === 'Student' && leave.status === 'Pending') {
        newStatus = 'Approved_Staff';
      } 
      else if (role === 'HOD') {
        if (applicant === 'Student' && leave.status === 'Approved_Staff') newStatus = 'Approved_HOD';
        else if (applicant === 'Staff' && leave.status === 'Pending') newStatus = 'Approved_HOD';
        else return res.status(400).json({ message: 'Cannot approve leave in current state' });
      } 
      else if (role === 'Principal') {
        if ((applicant === 'Student' || applicant === 'Staff') && leave.status === 'Approved_HOD') newStatus = 'Approved_Principal';
        else if (applicant === 'HOD' && leave.status === 'Pending') newStatus = 'Approved_Principal';
        else return res.status(400).json({ message: 'Cannot approve leave in current state' });
      } 
      else {
        return res.status(400).json({ message: 'Unauthorized approval logic' });
      }
    } else {
      return res.status(400).json({ message: 'Invalid action' });
    }

    await LeaveRequest.findByIdAndUpdate(leaveId, { 
      status: newStatus, 
      rejection_reason: updatedReasonText 
    });
    
    // Send notification
    const actionUser = await User.findById(req.user.id);
    await notifyLeaveStatusChange(leave, action, actionUser);
    
    res.json({ message: `Leave ${action.toLowerCase()}ed successfully`, newStatus });
  } catch (error) {
    console.error('Update leave error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// 4. Withdraw leave (Student only self-service)
router.delete('/:id/withdraw', authenticate, async (req, res) => {
  try {
    const leaveId = req.params.id;
    const { role, id: userId } = req.user;

    if (role !== 'Student') {
      return res.status(403).json({ message: 'Only students can withdraw their leaves' });
    }

    const leave = await LeaveRequest.findById(leaveId);
    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found' });
    }

    if (leave.user_id.toString() !== userId) {
      return res.status(403).json({ message: 'Unauthorized to withdraw this leave' });
    }

    if (!leave.status.includes('Pending') && leave.status !== 'Approved_Staff') {
      return res.status(400).json({ message: 'Cannot withdraw an officially processed leave.' });
    }

    await LeaveRequest.findByIdAndDelete(leaveId);
    res.json({ message: 'Leave application withdrawn successfully' });
  } catch (error) {
    console.error('Withdraw leave error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// 5. Get Analytics Data (History Tracker)
router.get('/history', authenticate, async (req, res) => {
  try {
    const { role, department, class: userClass } = req.user;
    if (role === 'Student') return res.status(403).json({ message: 'Forbidden' });

    let query = {};
    
    if (role === 'Staff') {
      const students = await User.find({ department, class: userClass, role: 'Student' }).select('_id');
      const studentIds = students.map(s => s._id);
      query = { status: { $ne: 'Pending' }, user_id: { $in: studentIds } };
    } else if (role === 'HOD') {
      const deptUsers = await User.find({ department }).select('_id role');
      const studentIds = deptUsers.filter(u => u.role === 'Student').map(u => u._id);
      const staffIds = deptUsers.filter(u => u.role === 'Staff').map(u => u._id);
      
      query = {
        $or: [
          { status: { $in: ['Approved_HOD', 'Approved_Principal', 'Rejected'] }, user_id: { $in: studentIds } },
          { status: { $ne: 'Pending' }, user_id: { $in: staffIds } }
        ]
      };
    } else if (role === 'Principal') {
      const hodIds = await User.find({ role: 'HOD' }).select('_id');
      query = {
        $or: [
          { status: { $in: ['Approved_Principal', 'Rejected'] } },
          { status: { $ne: 'Pending' }, user_id: { $in: hodIds.map(u => u._id) } }
        ]
      };
    }

    const history = await LeaveRequest.find(query)
      .populate('user_id', 'name role')
      .sort({ createdAt: -1 });
    
    // Transform data to match frontend expectations
    const transformedHistory = history.map(leave => ({
      ...leave.toObject(),
      student_name: leave.user_id.name,
      applicant_role: leave.user_id.role,
      created_at: leave.createdAt
    }));
    
    res.json(transformedHistory);
  } catch (error) {
    res.status(500).json({ message: 'Internal server error' });
  }
});

// 6. Get Analytics Data
router.get('/analytics', authenticate, async (req, res) => {
  try {
    const { role, department, class: userClass } = req.user;
    const { startDate, endDate } = req.query;
    
    if (role === 'Student') return res.status(403).json({ message: 'Forbidden' });

    let userQuery = {};
    let dateQuery = {};
    
    if (role === 'Staff') {
      userQuery = { department, class: userClass };
    } else if (role === 'HOD') {
      userQuery = { department };
    }

    if (startDate) {
      dateQuery.createdAt = { $gte: new Date(startDate + ' 00:00:00') };
    }
    if (endDate) {
      if (dateQuery.createdAt) {
        dateQuery.createdAt.$lte = new Date(endDate + ' 23:59:59');
      } else {
        dateQuery.createdAt = { $lte: new Date(endDate + ' 23:59:59') };
      }
    }

    // Get users based on role
    const users = await User.find(userQuery).select('_id name department class');
    const userIds = users.map(u => u._id);

    // 1. Overall Metrics
    const totalApps = await LeaveRequest.countDocuments({ user_id: { $in: userIds }, ...dateQuery });
    const totalApproved = await LeaveRequest.countDocuments({ 
      user_id: { $in: userIds }, 
      status: { $regex: /^Approved/ }, 
      ...dateQuery 
    });
    const totalPending = await LeaveRequest.countDocuments({ 
      user_id: { $in: userIds }, 
      status: 'Pending', 
      ...dateQuery 
    });
    const totalRejected = await LeaveRequest.countDocuments({ 
      user_id: { $in: userIds }, 
      status: 'Rejected', 
      ...dateQuery 
    });

    // 2. Chart Data (Grouped)
    let groupByField = 'department';
    if (role === 'HOD') groupByField = 'class';
    if (role === 'Staff') groupByField = 'name';

    const chartData = [];
    if (role === 'Staff') {
      // Group by individual users
      for (const user of users) {
        const count = await LeaveRequest.countDocuments({ 
          user_id: user._id, 
          ...dateQuery 
        });
        chartData.push({ name: user.name, count });
      }
    } else {
      // Group by department or class
      const groupField = role === 'HOD' ? 'class' : 'department';
      const groups = [...new Set(users.map(u => u[groupField]))];
      
      for (const group of groups) {
        const groupUsers = users.filter(u => u[groupField] === group);
        const groupUserIds = groupUsers.map(u => u._id);
        const count = await LeaveRequest.countDocuments({ 
          user_id: { $in: groupUserIds }, 
          ...dateQuery 
        });
        chartData.push({ name: group, count });
      }
    }

    res.json({
      metrics: {
        totalApps: totalApps || 0,
        totalApproved: totalApproved || 0,
        totalPending: totalPending || 0,
        totalRejected: totalRejected || 0
      },
      chartData
    });
  } catch (error) {
    console.error('Analytics Fetch Error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Calendar view - get leaves for a specific month
router.get('/calendar', authenticate, async (req, res) => {
  try {
    const { month, year } = req.query;
    const { role, id, department, class: userClass } = req.user;
    
    if (!month || !year) {
      return res.status(400).json({ message: 'Month and year are required' });
    }

    // Create date range for the month
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    let query = {
      $or: [
        {
          from_date: {
            $gte: startDate.toISOString().split('T')[0],
            $lte: endDate.toISOString().split('T')[0]
          }
        },
        {
          to_date: {
            $gte: startDate.toISOString().split('T')[0],
            $lte: endDate.toISOString().split('T')[0]
          }
        },
        {
          $and: [
            { from_date: { $lte: startDate.toISOString().split('T')[0] } },
            { to_date: { $gte: endDate.toISOString().split('T')[0] } }
          ]
        }
      ]
    };

    // Apply role-based filtering
    if (role === 'Student') {
      query.user_id = id;
    } else if (role === 'Staff') {
      const students = await User.find({ department, class: userClass, role: 'Student' }).select('_id');
      const studentIds = students.map(s => s._id);
      query.user_id = { $in: studentIds };
    } else if (role === 'HOD') {
      const deptUsers = await User.find({ department }).select('_id');
      const userIds = deptUsers.map(u => u._id);
      query.user_id = { $in: userIds };
    }
    // Principal can see all

    const leaves = await LeaveRequest.find(query)
      .populate('user_id', 'name role')
      .sort({ from_date: 1 });

    // Transform data for calendar
    const calendarLeaves = leaves.map(leave => ({
      ...leave.toObject(),
      student_name: leave.user_id.name,
      applicant_name: leave.user_id.name,
      applicant_role: leave.user_id.role
    }));

    res.json(calendarLeaves);
  } catch (error) {
    console.error('Calendar fetch error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Bulk operations for leave applications
router.post('/bulk-action', authenticate, async (req, res) => {
  try {
    const { leave_ids, action, reason } = req.body;
    const { role } = req.user;

    if (role === 'Student') {
      return res.status(403).json({ message: 'Students cannot perform bulk actions' });
    }

    if (!leave_ids || !Array.isArray(leave_ids) || leave_ids.length === 0) {
      return res.status(400).json({ message: 'Leave IDs are required' });
    }

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action' });
    }

    const results = {
      successful: [],
      failed: []
    };

    // Process each leave application
    for (const leaveId of leave_ids) {
      try {
        const leave = await LeaveRequest.findById(leaveId).populate('user_id', 'role');
        
        if (!leave) {
          results.failed.push({ id: leaveId, reason: 'Leave not found' });
          continue;
        }

        // Check authorization (same logic as individual approval)
        const canAct = (
          (role === 'Staff' && leave.status === 'Pending' && leave.user_id.role === 'Student') ||
          (role === 'HOD' && ((leave.status === 'Approved_Staff' && leave.user_id.role === 'Student') || (leave.status === 'Pending' && leave.user_id.role === 'Staff'))) ||
          (role === 'Principal' && ((leave.status === 'Approved_HOD') || (leave.status === 'Pending' && leave.user_id.role === 'HOD')))
        );

        if (!canAct) {
          results.failed.push({ id: leaveId, reason: 'Unauthorized or invalid status' });
          continue;
        }

        let newStatus = '';
        let updatedReasonText = leave.rejection_reason;

        if (action === 'REJECT') {
          newStatus = 'Rejected';
          updatedReasonText = reason || 'Bulk rejection';
        } else if (action === 'APPROVE') {
          const applicant = leave.user_id.role;
          
          if (role === 'Staff' && applicant === 'Student' && leave.status === 'Pending') {
            newStatus = 'Approved_Staff';
          } else if (role === 'HOD') {
            if (applicant === 'Student' && leave.status === 'Approved_Staff') newStatus = 'Approved_HOD';
            else if (applicant === 'Staff' && leave.status === 'Pending') newStatus = 'Approved_HOD';
          } else if (role === 'Principal') {
            if ((applicant === 'Student' || applicant === 'Staff') && leave.status === 'Approved_HOD') newStatus = 'Approved_Principal';
            else if (applicant === 'HOD' && leave.status === 'Pending') newStatus = 'Approved_Principal';
          }
        }

        if (!newStatus) {
          results.failed.push({ id: leaveId, reason: 'Invalid status transition' });
          continue;
        }

        // Update the leave
        await LeaveRequest.findByIdAndUpdate(leaveId, {
          status: newStatus,
          rejection_reason: updatedReasonText
        });

        // Send notification
        const actionUser = await User.findById(req.user.id);
        await notifyLeaveStatusChange(leave, action, actionUser);

        results.successful.push({ id: leaveId, newStatus });
      } catch (error) {
        console.error(`Bulk action error for leave ${leaveId}:`, error);
        results.failed.push({ id: leaveId, reason: 'Processing error' });
      }
    }

    res.json({
      message: `Bulk ${action.toLowerCase()} completed`,
      results,
      summary: {
        total: leave_ids.length,
        successful: results.successful.length,
        failed: results.failed.length
      }
    });
  } catch (error) {
    console.error('Bulk action error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;

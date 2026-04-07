const express = require('express');
const Notification = require('../models/Notification');
const User = require('../models/User');
const LeaveRequest = require('../models/LeaveRequest');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// Get user notifications
router.get('/', authenticate, async (req, res) => {
  try {
    const notifications = await Notification.find({ user_id: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50);
    
    res.json(notifications);
  } catch (error) {
    console.error('Fetch notifications error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Mark notification as read
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    await Notification.findOneAndUpdate(
      { _id: req.params.id, user_id: req.user.id },
      { read: true }
    );
    
    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Mark all notifications as read
router.patch('/mark-all-read', authenticate, async (req, res) => {
  try {
    await Notification.updateMany(
      { user_id: req.user.id, read: false },
      { read: true }
    );
    
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get unread count
router.get('/unread-count', authenticate, async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      user_id: req.user.id,
      read: false
    });
    
    res.json({ count });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Utility function to create notifications (used by other routes)
const createNotification = async (userId, title, message, type, relatedLeaveId = null, metadata = {}) => {
  try {
    const notification = new Notification({
      user_id: userId,
      title,
      message,
      type,
      related_leave_id: relatedLeaveId,
      metadata
    });
    
    await notification.save();
    return notification;
  } catch (error) {
    console.error('Create notification error:', error);
  }
};

// Utility function to notify relevant users about leave status changes
const notifyLeaveStatusChange = async (leaveRequest, action, actionBy) => {
  try {
    const leave = await LeaveRequest.findById(leaveRequest._id).populate('user_id');
    if (!leave) return;

    const applicant = leave.user_id;
    let title, message, type;

    switch (action) {
      case 'APPROVE':
        title = 'Leave Application Approved';
        message = `Your ${leave.leave_type} from ${leave.from_date} to ${leave.to_date} has been approved by ${actionBy.name}`;
        type = 'leave_approved';
        break;
      case 'REJECT':
        title = 'Leave Application Rejected';
        message = `Your ${leave.leave_type} from ${leave.from_date} to ${leave.to_date} has been rejected by ${actionBy.name}`;
        type = 'leave_rejected';
        break;
      case 'SUBMIT':
        title = 'Leave Application Submitted';
        message = `Your ${leave.leave_type} application has been submitted and is pending approval`;
        type = 'leave_submitted';
        break;
    }

    // Notify the applicant
    await createNotification(
      applicant._id,
      title,
      message,
      type,
      leave._id,
      { action, actionBy: actionBy.name, leave_type: leave.leave_type }
    );

    // If approved/rejected, also notify the next approver if needed
    if (action === 'APPROVE' && leave.status !== 'Approved_Principal') {
      let nextApprover = null;
      let nextTitle = 'New Leave Application Requires Approval';
      let nextMessage = `${applicant.name} has a ${leave.leave_type} application pending your approval`;

      if (leave.status === 'Approved_Staff') {
        // Find HOD of the department
        nextApprover = await User.findOne({ 
          role: 'HOD', 
          department: applicant.department 
        });
      } else if (leave.status === 'Approved_HOD') {
        // Find Principal
        nextApprover = await User.findOne({ role: 'Principal' });
      }

      if (nextApprover) {
        await createNotification(
          nextApprover._id,
          nextTitle,
          nextMessage,
          'leave_pending',
          leave._id,
          { applicant: applicant.name, leave_type: leave.leave_type }
        );
      }
    }
  } catch (error) {
    console.error('Notify leave status change error:', error);
  }
};

module.exports = { router, createNotification, notifyLeaveStatusChange };
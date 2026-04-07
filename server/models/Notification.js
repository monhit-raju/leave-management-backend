const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['leave_submitted', 'leave_approved', 'leave_rejected', 'leave_pending', 'system', 'reminder'],
    default: 'system'
  },
  read: {
    type: Boolean,
    default: false
  },
  related_leave_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LeaveRequest',
    default: null
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});

// Index for efficient queries
notificationSchema.index({ user_id: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
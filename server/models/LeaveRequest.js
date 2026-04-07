const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  leave_type: {
    type: String,
    default: 'Casual Leave'
  },
  from_date: {
    type: String,
    required: true
  },
  to_date: {
    type: String,
    required: true
  },
  reason: {
    type: String,
    required: true
  },
  proof_url: {
    type: String,
    default: null
  },
  rejection_reason: {
    type: String,
    default: null
  },
  status: {
    type: String,
    enum: ['Pending', 'Approved_Staff', 'Approved_HOD', 'Approved_Principal', 'Rejected'],
    default: 'Pending'
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
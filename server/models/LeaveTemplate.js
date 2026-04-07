const mongoose = require('mongoose');

const leaveTemplateSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  leave_type: {
    type: String,
    required: true
  },
  reason: {
    type: String,
    required: true
  },
  duration_days: {
    type: Number,
    default: 1
  },
  is_public: {
    type: Boolean,
    default: false
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  department: {
    type: String,
    required: true
  },
  usage_count: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Index for efficient queries
leaveTemplateSchema.index({ created_by: 1, department: 1, is_public: 1 });

module.exports = mongoose.model('LeaveTemplate', leaveTemplateSchema);
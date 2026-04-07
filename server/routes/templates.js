const express = require('express');
const LeaveTemplate = require('../models/LeaveTemplate');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// Get user's templates and public templates from their department
router.get('/', authenticate, async (req, res) => {
  try {
    const templates = await LeaveTemplate.find({
      $or: [
        { created_by: req.user.id }, // User's own templates
        { department: req.user.department, is_public: true } // Public templates in their department
      ]
    })
    .populate('created_by', 'name')
    .sort({ createdAt: -1 });
    
    res.json(templates);
  } catch (error) {
    console.error('Fetch templates error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Create new template
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, leave_type, reason, duration_days, is_public } = req.body;
    
    if (!name || !leave_type || !reason) {
      return res.status(400).json({ message: 'Name, leave type, and reason are required' });
    }

    const template = new LeaveTemplate({
      name,
      leave_type,
      reason,
      duration_days: duration_days || 1,
      is_public: is_public || false,
      created_by: req.user.id,
      department: req.user.department
    });

    await template.save();
    await template.populate('created_by', 'name');
    
    res.status(201).json(template);
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Update template (only by creator)
router.put('/:id', authenticate, async (req, res) => {
  try {
    const template = await LeaveTemplate.findOne({
      _id: req.params.id,
      created_by: req.user.id
    });

    if (!template) {
      return res.status(404).json({ message: 'Template not found or unauthorized' });
    }

    const { name, leave_type, reason, duration_days, is_public } = req.body;
    
    template.name = name || template.name;
    template.leave_type = leave_type || template.leave_type;
    template.reason = reason || template.reason;
    template.duration_days = duration_days || template.duration_days;
    template.is_public = is_public !== undefined ? is_public : template.is_public;

    await template.save();
    await template.populate('created_by', 'name');
    
    res.json(template);
  } catch (error) {
    console.error('Update template error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Delete template (only by creator)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const template = await LeaveTemplate.findOneAndDelete({
      _id: req.params.id,
      created_by: req.user.id
    });

    if (!template) {
      return res.status(404).json({ message: 'Template not found or unauthorized' });
    }
    
    res.json({ message: 'Template deleted successfully' });
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Use template (increment usage count)
router.post('/:id/use', authenticate, async (req, res) => {
  try {
    const template = await LeaveTemplate.findOne({
      _id: req.params.id,
      $or: [
        { created_by: req.user.id },
        { department: req.user.department, is_public: true }
      ]
    });

    if (!template) {
      return res.status(404).json({ message: 'Template not found or unauthorized' });
    }

    // Increment usage count
    template.usage_count += 1;
    await template.save();
    
    res.json({ message: 'Template usage recorded', template });
  } catch (error) {
    console.error('Use template error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get template statistics (for admins)
router.get('/stats', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'Student') {
      return res.status(403).json({ message: 'Access denied' });
    }

    let matchCondition = {};
    
    if (req.user.role === 'Staff') {
      matchCondition = { department: req.user.department };
    } else if (req.user.role === 'HOD') {
      matchCondition = { department: req.user.department };
    }
    // Principal can see all

    const stats = await LeaveTemplate.aggregate([
      { $match: matchCondition },
      {
        $group: {
          _id: null,
          totalTemplates: { $sum: 1 },
          publicTemplates: { $sum: { $cond: ['$is_public', 1, 0] } },
          totalUsage: { $sum: '$usage_count' },
          avgUsage: { $avg: '$usage_count' }
        }
      }
    ]);

    const topTemplates = await LeaveTemplate.find(matchCondition)
      .populate('created_by', 'name')
      .sort({ usage_count: -1 })
      .limit(5);

    res.json({
      stats: stats[0] || { totalTemplates: 0, publicTemplates: 0, totalUsage: 0, avgUsage: 0 },
      topTemplates
    });
  } catch (error) {
    console.error('Get template stats error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;
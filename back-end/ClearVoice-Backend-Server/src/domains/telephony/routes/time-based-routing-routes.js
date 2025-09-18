
import express from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { createClient } from '@supabase/supabase-js';
import TimeBasedRoutingService from '../services/TimeBasedRoutingService.js';
import { authenticateToken, requireAnyPermission, validateOrganizationContext } from '../../../shared/middleware/auth.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

// Create logger object for compatibility
const logger = {
  info: (message, data) => logInfo('TimeBasedRouting', message, data),
  error: (message, data) => logError('TimeBasedRouting', message, data),
  warn: (message, data) => logWarn('TimeBasedRouting', message, data)
};

const router = express.Router();
const timeBasedRoutingService = new TimeBasedRoutingService();

// Initialize Supabase client for direct queries
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

/**
 * Custom validation middleware to handle express-validator errors
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

/**
 * Custom middleware to extract organization ID and ensure user has access
 */
const requireOrganization = [
  validateOrganizationContext(),
  (req, res, next) => {
    // Extract organization ID from various sources
    const organizationId = req.params.orgId || req.params.organizationId || 
                          req.body.organizationId || req.query.organizationId || 
                          req.headers['x-organization-id'] || 
                          req.organizationContext?.organizationId;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization context required'
      });
    }

    // Add organization to request for downstream use
    req.organization = {
      id: organizationId,
      isMasterAdmin: req.organizationContext?.isMasterAdmin || false
    };

    next();
  }
];

// ============================================================================
// SCHEDULE MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/schedules
 * List organization schedules with filtering
 */
router.get('/schedules',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('search').optional().isLength({ min: 1, max: 255 }),
    query('receptionist_id').optional().isUUID(),
    query('active_only').optional().isBoolean(),
    query('schedule_type').optional().isIn(['custom', 'template', 'exception', 'holiday'])
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      
      // Build filters from query parameters
      const filters = {};
      if (req.query.receptionist_id) {
        filters.receptionistConfigId = req.query.receptionist_id;
      }
      if (req.query.active_only !== undefined) {
        filters.isActive = req.query.active_only === 'true';
      }
      if (req.query.schedule_type) {
        filters.scheduleType = req.query.schedule_type;
      }

      // Pagination
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 20;
      const offset = (page - 1) * limit;
      
      filters.limit = limit;
      filters.offset = offset;

      logger.info('Fetching schedules', {
        organizationId,
        filters,
        userId: req.user.id
      });

      const schedules = await timeBasedRoutingService.getSchedules(organizationId, filters);

      // Calculate pagination metadata
      const totalCount = schedules.length === limit ? 'unknown' : schedules.length;
      const hasMore = schedules.length === limit;

      res.json({
        success: true,
        data: schedules,
        pagination: {
          page,
          limit,
          total: totalCount,
          has_more: hasMore
        },
        metadata: {
          organization_id: organizationId,
          generated_at: new Date().toISOString()
        }
      });
    } catch (error) {
      logger.error('Error fetching schedules:', {
        error: error.message,
        organizationId: req.organization?.id,
        userId: req.user?.id
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedules',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules
 * Create new schedule
 */
router.post('/schedules',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    body('schedule_name').isLength({ min: 1, max: 255 }).withMessage('Schedule name is required and must be 1-255 characters'),
    body('receptionist_config_id').isUUID().withMessage('Valid receptionist config ID is required'),
    body('schedule_type').optional().isIn(['custom', 'template', 'exception', 'holiday']),
    body('template_id').optional().isUUID(),
    body('priority').optional().isInt({ min: 1, max: 10 }),
    body('is_active').optional().isBoolean(),
    body('description').optional().isLength({ max: 1000 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const userId = req.user.id;

      const scheduleData = {
        scheduleName: req.body.schedule_name,
        receptionistConfigId: req.body.receptionist_config_id,
        scheduleType: req.body.schedule_type || 'custom',
        templateId: req.body.template_id || null,
        priority: req.body.priority || 5,
        isActive: req.body.is_active !== undefined ? req.body.is_active : true,
        description: req.body.description || null,
        metadata: req.body.metadata || {}
      };

      logger.info('Creating new schedule', {
        organizationId,
        scheduleName: scheduleData.scheduleName,
        userId
      });

      const result = await timeBasedRoutingService.createSchedule(organizationId, scheduleData, userId);

      res.status(201).json({
        success: true,
        data: result.schedule,
        message: 'Schedule created successfully'
      });
    } catch (error) {
      logger.error('Error creating schedule:', {
        error: error.message,
        organizationId: req.organization?.id,
        userId: req.user?.id
      });

      // Handle specific validation errors
      if (error.message.includes('unique constraint') || error.message.includes('duplicate')) {
        return res.status(409).json({
          success: false,
          error: 'Schedule name already exists for this receptionist',
          details: error.message
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create schedule',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/schedules/:id
 * Get specific schedule with details
 */
router.get('/schedules/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    param('id').isUUID().withMessage('Valid schedule ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Fetching schedule details', {
        scheduleId,
        organizationId,
        userId: req.user.id
      });

      const schedule = await timeBasedRoutingService.getScheduleById(scheduleId, organizationId);

      if (!schedule) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.json({
        success: true,
        data: schedule
      });
    } catch (error) {
      logger.error('Error fetching schedule:', {
        error: error.message,
        scheduleId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedule',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/schedules/:id
 * Update existing schedule
 */
router.put('/schedules/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid schedule ID is required'),
    body('schedule_name').optional().isLength({ min: 1, max: 255 }),
    body('schedule_type').optional().isIn(['custom', 'template', 'exception', 'holiday']),
    body('priority').optional().isInt({ min: 1, max: 10 }),
    body('is_active').optional().isBoolean(),
    body('description').optional().isLength({ max: 1000 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.id;
      const organizationId = req.organization.id;
      const userId = req.user.id;

      // Build update data from body
      const updateData = {};
      if (req.body.schedule_name !== undefined) updateData.schedule_name = req.body.schedule_name;
      if (req.body.schedule_type !== undefined) updateData.schedule_type = req.body.schedule_type;
      if (req.body.priority !== undefined) updateData.priority = req.body.priority;
      if (req.body.is_active !== undefined) updateData.is_active = req.body.is_active;
      if (req.body.description !== undefined) updateData.description = req.body.description;
      if (req.body.metadata !== undefined) updateData.metadata = req.body.metadata;

      logger.info('Updating schedule', {
        scheduleId,
        organizationId,
        changes: Object.keys(updateData),
        userId
      });

      const result = await timeBasedRoutingService.updateSchedule(scheduleId, updateData, organizationId, userId);

      res.json({
        success: true,
        data: result.schedule,
        message: 'Schedule updated successfully'
      });
    } catch (error) {
      logger.error('Error updating schedule:', {
        error: error.message,
        scheduleId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to update schedule',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/schedules/:id
 * Delete schedule
 */
router.delete('/schedules/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid schedule ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Deleting schedule', {
        scheduleId,
        organizationId,
        userId: req.user.id
      });

      const success = await timeBasedRoutingService.deleteSchedule(scheduleId, organizationId);

      if (success) {
        res.json({
          success: true,
          message: 'Schedule deleted successfully'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }
    } catch (error) {
      logger.error('Error deleting schedule:', {
        error: error.message,
        scheduleId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to delete schedule',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/:id/validate
 * Validate schedule for conflicts
 */
router.post('/schedules/:id/validate',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    param('id').isUUID().withMessage('Valid schedule ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Validating schedule for conflicts', {
        scheduleId,
        organizationId,
        userId: req.user.id
      });

      const validation = await timeBasedRoutingService.validateSchedule(scheduleId, organizationId);

      res.json({
        success: true,
        data: validation
      });
    } catch (error) {
      logger.error('Error validating schedule:', {
        error: error.message,
        scheduleId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to validate schedule',
        details: error.message
      });
    }
  }
);

// ============================================================================
// TIME PERIOD MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/schedules/:scheduleId/periods
 * List time periods for schedule
 */
router.get('/schedules/:scheduleId/periods',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    param('scheduleId').isUUID().withMessage('Valid schedule ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.scheduleId;
      const organizationId = req.organization.id;

      logger.info('Fetching time periods for schedule', {
        scheduleId,
        organizationId,
        userId: req.user.id
      });

      // Get schedule with time periods
      const schedule = await timeBasedRoutingService.getScheduleById(scheduleId, organizationId);

      if (!schedule) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.json({
        success: true,
        data: schedule.time_periods || [],
        metadata: {
          schedule_id: scheduleId,
          schedule_name: schedule.schedule_name
        }
      });
    } catch (error) {
      logger.error('Error fetching time periods:', {
        error: error.message,
        scheduleId: req.params.scheduleId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch time periods',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/:scheduleId/periods
 * Add time period to schedule
 */
router.post('/schedules/:scheduleId/periods',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('scheduleId').isUUID().withMessage('Valid schedule ID is required'),
    body('days_of_week').isArray().withMessage('Days of week must be an array')
      .custom((value) => {
        if (!Array.isArray(value) || value.length === 0) {
          throw new Error('Days of week must be a non-empty array');
        }
        if (!value.every(day => Number.isInteger(day) && day >= 1 && day <= 7)) {
          throw new Error('Days of week must contain integers between 1 (Monday) and 7 (Sunday)');
        }
        return true;
      }),
    body('start_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/).withMessage('Start time must be in HH:MM:SS format'),
    body('end_time').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/).withMessage('End time must be in HH:MM:SS format'),
    body('timezone').optional().isLength({ min: 1, max: 100 }),
    body('action_type').isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']).withMessage('Invalid action type'),
    body('action_config').optional().isObject(),
    body('fallback_action_type').optional().isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']),
    body('fallback_action_config').optional().isObject(),
    body('effective_start_date').optional().isISO8601(),
    body('effective_end_date').optional().isISO8601(),
    body('excluded_dates').optional().isArray()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.scheduleId;
      const organizationId = req.organization.id;

      const periodData = {
        daysOfWeek: req.body.days_of_week,
        startTime: req.body.start_time,
        endTime: req.body.end_time,
        timezone: req.body.timezone || 'America/New_York',
        actionType: req.body.action_type,
        actionConfig: req.body.action_config || {},
        fallbackActionType: req.body.fallback_action_type || null,
        fallbackActionConfig: req.body.fallback_action_config || {},
        effectiveStartDate: req.body.effective_start_date || null,
        effectiveEndDate: req.body.effective_end_date || null,
        excludedDates: req.body.excluded_dates || null
      };

      logger.info('Creating time period', {
        scheduleId,
        organizationId,
        periodData: {
          daysOfWeek: periodData.daysOfWeek,
          timeRange: `${periodData.startTime}-${periodData.endTime}`,
          actionType: periodData.actionType
        },
        userId: req.user.id
      });

      const result = await timeBasedRoutingService.createTimePeriod(scheduleId, periodData, organizationId);

      res.status(201).json({
        success: true,
        data: result.timePeriod,
        message: 'Time period created successfully'
      });
    } catch (error) {
      logger.error('Error creating time period:', {
        error: error.message,
        scheduleId: req.params.scheduleId,
        organizationId: req.organization?.id
      });

      if (error.message.includes('conflicts')) {
        return res.status(409).json({
          success: false,
          error: 'Time period conflicts with existing periods',
          details: error.message
        });
      }

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create time period',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/periods/:id
 * Get specific time period
 */
router.get('/periods/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    param('id').isUUID().withMessage('Valid period ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const periodId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Fetching time period details', {
        periodId,
        organizationId,
        userId: req.user.id
      });

      const { data: period, error } = await supabase
        .from('schedule_time_periods')
        .select(`
          *,
          receptionist_schedules!inner (
            id,
            schedule_name,
            receptionist_config_id
          )
        `)
        .eq('id', periodId)
        .eq('organization_id', organizationId)
        .single();

      if (error || !period) {
        return res.status(404).json({
          success: false,
          error: 'Time period not found'
        });
      }

      res.json({
        success: true,
        data: period
      });
    } catch (error) {
      logger.error('Error fetching time period:', {
        error: error.message,
        periodId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch time period',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/periods/:id
 * Update time period
 */
router.put('/periods/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid period ID is required'),
    body('days_of_week').optional().isArray()
      .custom((value) => {
        if (value && (!Array.isArray(value) || value.length === 0)) {
          throw new Error('Days of week must be a non-empty array');
        }
        if (value && !value.every(day => Number.isInteger(day) && day >= 1 && day <= 7)) {
          throw new Error('Days of week must contain integers between 1 (Monday) and 7 (Sunday)');
        }
        return true;
      }),
    body('start_time').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/),
    body('end_time').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/),
    body('timezone').optional().isLength({ min: 1, max: 100 }),
    body('action_type').optional().isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']),
    body('action_config').optional().isObject(),
    body('fallback_action_type').optional().isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']),
    body('fallback_action_config').optional().isObject(),
    body('effective_start_date').optional().isISO8601(),
    body('effective_end_date').optional().isISO8601(),
    body('excluded_dates').optional().isArray()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const periodId = req.params.id;
      const organizationId = req.organization.id;

      // Build update data from body
      const updateData = {};
      if (req.body.days_of_week !== undefined) updateData.days_of_week = req.body.days_of_week;
      if (req.body.start_time !== undefined) updateData.start_time = req.body.start_time;
      if (req.body.end_time !== undefined) updateData.end_time = req.body.end_time;
      if (req.body.timezone !== undefined) updateData.timezone = req.body.timezone;
      if (req.body.action_type !== undefined) updateData.action_type = req.body.action_type;
      if (req.body.action_config !== undefined) updateData.action_config = req.body.action_config;
      if (req.body.fallback_action_type !== undefined) updateData.fallback_action_type = req.body.fallback_action_type;
      if (req.body.fallback_action_config !== undefined) updateData.fallback_action_config = req.body.fallback_action_config;
      if (req.body.effective_start_date !== undefined) updateData.effective_start_date = req.body.effective_start_date;
      if (req.body.effective_end_date !== undefined) updateData.effective_end_date = req.body.effective_end_date;
      if (req.body.excluded_dates !== undefined) updateData.excluded_dates = req.body.excluded_dates;

      logger.info('Updating time period', {
        periodId,
        organizationId,
        changes: Object.keys(updateData),
        userId: req.user.id
      });

      const result = await timeBasedRoutingService.updateTimePeriod(periodId, updateData, organizationId);

      res.json({
        success: true,
        data: result.timePeriod,
        message: 'Time period updated successfully'
      });
    } catch (error) {
      logger.error('Error updating time period:', {
        error: error.message,
        periodId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Time period not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to update time period',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/periods/:id
 * Delete time period
 */
router.delete('/periods/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid period ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const periodId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Deleting time period', {
        periodId,
        organizationId,
        userId: req.user.id
      });

      const success = await timeBasedRoutingService.deleteTimePeriod(periodId, organizationId);

      if (success) {
        res.json({
          success: true,
          message: 'Time period deleted successfully'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Time period not found'
        });
      }
    } catch (error) {
      logger.error('Error deleting time period:', {
        error: error.message,
        periodId: req.params.id,
        organizationId: req.organization?.id
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Time period not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to delete time period',
        details: error.message
      });
    }
  }
);

// ============================================================================
// TEMPLATE MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/schedule-templates
 * List available templates
 */
router.get('/schedule-templates',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  async (req, res) => {
    try {
      const organizationId = req.organization.id;

      logger.info('Fetching schedule templates', {
        organizationId,
        userId: req.user.id
      });

      const templates = await timeBasedRoutingService.getScheduleTemplates(organizationId);

      res.json({
        success: true,
        data: templates
      });
    } catch (error) {
      logger.error('Error fetching schedule templates:', {
        error: error.message,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedule templates',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/from-template
 * Create schedule from template
 */
router.post('/schedules/from-template',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    body('receptionist_config_id').isUUID().withMessage('Valid receptionist config ID is required'),
    body('template_slug').isLength({ min: 1, max: 100 }).withMessage('Template slug is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const userId = req.user.id;
      const { receptionist_config_id, template_slug } = req.body;

      logger.info('Creating schedule from template', {
        organizationId,
        receptionistConfigId: receptionist_config_id,
        templateSlug: template_slug,
        userId
      });

      const result = await timeBasedRoutingService.createScheduleFromTemplate(
        organizationId,
        receptionist_config_id,
        template_slug,
        userId
      );

      res.status(201).json({
        success: true,
        data: result.schedule,
        message: 'Schedule created from template successfully'
      });
    } catch (error) {
      logger.error('Error creating schedule from template:', {
        error: error.message,
        organizationId: req.organization?.id,
        templateSlug: req.body?.template_slug
      });

      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: 'Template not found'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create schedule from template',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedule-templates
 * Create organization template
 */
router.post('/schedule-templates',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    body('template_name').isLength({ min: 1, max: 255 }).withMessage('Template name is required'),
    body('template_slug').matches(/^[a-z0-9_]+$/).withMessage('Template slug must contain only lowercase letters, numbers, and underscores'),
    body('category').optional().isIn(['system', 'industry', 'custom']),
    body('description').optional().isLength({ max: 1000 }),
    body('industry_type').optional().isLength({ max: 100 }),
    body('default_periods').isArray().withMessage('Default periods must be an array'),
    body('metadata').optional().isObject()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const userId = req.user.id;

      const templateData = {
        template_name: req.body.template_name,
        template_slug: req.body.template_slug,
        category: req.body.category || 'custom',
        description: req.body.description || null,
        industry_type: req.body.industry_type || null,
        default_periods: req.body.default_periods,
        metadata: req.body.metadata || {},
        organization_id: organizationId,
        is_system_template: false,
        created_by: userId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      logger.info('Creating organization template', {
        organizationId,
        templateName: templateData.template_name,
        templateSlug: templateData.template_slug,
        userId
      });

      const { data: template, error } = await supabase
        .from('schedule_templates')
        .insert(templateData)
        .select()
        .single();

      if (error) {
        if (error.code === '23505') { // Unique constraint violation
          return res.status(409).json({
            success: false,
            error: 'Template slug already exists for this organization'
          });
        }
        throw new Error(`Database error: ${error.message}`);
      }

      res.status(201).json({
        success: true,
        data: template,
        message: 'Template created successfully'
      });
    } catch (error) {
      logger.error('Error creating template:', {
        error: error.message,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to create template',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/schedule-templates/:id
 * Update organization template
 */
router.put('/schedule-templates/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid template ID is required'),
    body('template_name').optional().isLength({ min: 1, max: 255 }),
    body('description').optional().isLength({ max: 1000 }),
    body('industry_type').optional().isLength({ max: 100 }),
    body('default_periods').optional().isArray(),
    body('metadata').optional().isObject()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const templateId = req.params.id;
      const organizationId = req.organization.id;

      // Build update data from body
      const updateData = {};
      if (req.body.template_name !== undefined) updateData.template_name = req.body.template_name;
      if (req.body.description !== undefined) updateData.description = req.body.description;
      if (req.body.industry_type !== undefined) updateData.industry_type = req.body.industry_type;
      if (req.body.default_periods !== undefined) updateData.default_periods = req.body.default_periods;
      if (req.body.metadata !== undefined) updateData.metadata = req.body.metadata;
      updateData.updated_at = new Date().toISOString();

      logger.info('Updating template', {
        templateId,
        organizationId,
        changes: Object.keys(updateData),
        userId: req.user.id
      });

      const { data: template, error } = await supabase
        .from('schedule_templates')
        .update(updateData)
        .eq('id', templateId)
        .eq('organization_id', organizationId)
        .eq('is_system_template', false) // Only allow updating organization templates
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') { // No rows returned
          return res.status(404).json({
            success: false,
            error: 'Template not found or not editable'
          });
        }
        throw new Error(`Database error: ${error.message}`);
      }

      res.json({
        success: true,
        data: template,
        message: 'Template updated successfully'
      });
    } catch (error) {
      logger.error('Error updating template:', {
        error: error.message,
        templateId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to update template',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/schedule-templates/:id
 * Delete organization template
 */
router.delete('/schedule-templates/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid template ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const templateId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Deleting template', {
        templateId,
        organizationId,
        userId: req.user.id
      });

      const { error } = await supabase
        .from('schedule_templates')
        .delete()
        .eq('id', templateId)
        .eq('organization_id', organizationId)
        .eq('is_system_template', false); // Only allow deleting organization templates

      if (error) {
        if (error.code === 'PGRST116') { // No rows affected
          return res.status(404).json({
            success: false,
            error: 'Template not found or not deletable'
          });
        }
        throw new Error(`Database error: ${error.message}`);
      }

      res.json({
        success: true,
        message: 'Template deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting template:', {
        error: error.message,
        templateId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to delete template',
        details: error.message
      });
    }
  }
);

// ============================================================================
// EXCEPTION MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/schedule-exceptions
 * List schedule exceptions (holidays)
 */
router.get('/schedule-exceptions',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    query('receptionist_id').optional().isUUID(),
    query('exception_type').optional().isIn(['holiday', 'closure', 'special_hours', 'emergency']),
    query('active_only').optional().isBoolean(),
    query('start_date').optional().isISO8601(),
    query('end_date').optional().isISO8601(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;

      // Build filters from query parameters
      const filters = {};
      if (req.query.receptionist_id) {
        filters.receptionistConfigId = req.query.receptionist_id;
      }
      if (req.query.exception_type) {
        filters.exceptionType = req.query.exception_type;
      }
      if (req.query.active_only !== undefined) {
        filters.isActive = req.query.active_only === 'true';
      }
      if (req.query.start_date) {
        filters.startDate = req.query.start_date;
      }
      if (req.query.end_date) {
        filters.endDate = req.query.end_date;
      }

      logger.info('Fetching schedule exceptions', {
        organizationId,
        filters,
        userId: req.user.id
      });

      const exceptions = await timeBasedRoutingService.getScheduleExceptions(organizationId, filters);

      // Handle pagination if requested
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 50;
      
      let paginatedExceptions = exceptions;
      let pagination = null;
      
      if (req.query.page || req.query.limit) {
        const offset = (page - 1) * limit;
        paginatedExceptions = exceptions.slice(offset, offset + limit);
        pagination = {
          page,
          limit,
          total: exceptions.length,
          has_more: offset + limit < exceptions.length
        };
      }

      res.json({
        success: true,
        data: paginatedExceptions,
        pagination,
        metadata: {
          organization_id: organizationId,
          generated_at: new Date().toISOString()
        }
      });
    } catch (error) {
      logger.error('Error fetching schedule exceptions:', {
        error: error.message,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedule exceptions',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedule-exceptions
 * Create schedule exception
 */
router.post('/schedule-exceptions',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    body('exception_name').isLength({ min: 1, max: 255 }).withMessage('Exception name is required'),
    body('exception_type').isIn(['holiday', 'closure', 'special_hours', 'emergency']).withMessage('Invalid exception type'),
    body('exception_date').isISO8601().withMessage('Valid exception date is required'),
    body('receptionist_config_id').optional().isUUID(),
    body('action_type').isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']).withMessage('Invalid action type'),
    body('action_config').optional().isObject(),
    body('is_recurring').optional().isBoolean(),
    body('priority').optional().isInt({ min: 1, max: 10 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const userId = req.user.id;

      const exceptionData = {
        exceptionName: req.body.exception_name,
        exceptionType: req.body.exception_type,
        exceptionDate: req.body.exception_date,
        receptionistConfigId: req.body.receptionist_config_id || null,
        actionType: req.body.action_type,
        actionConfig: req.body.action_config || {},
        isRecurring: req.body.is_recurring || false,
        priority: req.body.priority || 1
      };

      logger.info('Creating schedule exception', {
        organizationId,
        exceptionName: exceptionData.exceptionName,
        exceptionDate: exceptionData.exceptionDate,
        userId
      });

      const result = await timeBasedRoutingService.createScheduleException(organizationId, exceptionData, userId);

      res.status(201).json({
        success: true,
        data: result.exception,
        message: 'Schedule exception created successfully'
      });
    } catch (error) {
      logger.error('Error creating schedule exception:', {
        error: error.message,
        organizationId: req.organization?.id
      });

      if (error.message.includes('unique constraint') || error.message.includes('duplicate')) {
        return res.status(409).json({
          success: false,
          error: 'Exception already exists for this date and organization/receptionist',
          details: error.message
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create schedule exception',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/schedule-exceptions/:id
 * Update schedule exception
 */
router.put('/schedule-exceptions/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid exception ID is required'),
    body('exception_name').optional().isLength({ min: 1, max: 255 }),
    body('exception_type').optional().isIn(['holiday', 'closure', 'special_hours', 'emergency']),
    body('exception_date').optional().isISO8601(),
    body('action_type').optional().isIn(['ai_receptionist', 'direct_transfer', 'voicemail', 'message_hangup', 'message_transfer', 'ring_forward', 'queue_hold', 'conditional']),
    body('action_config').optional().isObject(),
    body('is_recurring').optional().isBoolean(),
    body('priority').optional().isInt({ min: 1, max: 10 }),
    body('is_active').optional().isBoolean()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const exceptionId = req.params.id;
      const organizationId = req.organization.id;

      // Build update data from body
      const updateData = {};
      if (req.body.exception_name !== undefined) updateData.exception_name = req.body.exception_name;
      if (req.body.exception_type !== undefined) updateData.exception_type = req.body.exception_type;
      if (req.body.exception_date !== undefined) updateData.exception_date = req.body.exception_date;
      if (req.body.action_type !== undefined) updateData.action_type = req.body.action_type;
      if (req.body.action_config !== undefined) updateData.action_config = req.body.action_config;
      if (req.body.is_recurring !== undefined) updateData.is_recurring = req.body.is_recurring;
      if (req.body.priority !== undefined) updateData.priority = req.body.priority;
      if (req.body.is_active !== undefined) updateData.is_active = req.body.is_active;
      updateData.updated_at = new Date().toISOString();

      logger.info('Updating schedule exception', {
        exceptionId,
        organizationId,
        changes: Object.keys(updateData),
        userId: req.user.id
      });

      const { data: exception, error } = await supabase
        .from('schedule_exceptions')
        .update(updateData)
        .eq('id', exceptionId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') { // No rows returned
          return res.status(404).json({
            success: false,
            error: 'Schedule exception not found'
          });
        }
        throw new Error(`Database error: ${error.message}`);
      }

      res.json({
        success: true,
        data: exception,
        message: 'Schedule exception updated successfully'
      });
    } catch (error) {
      logger.error('Error updating schedule exception:', {
        error: error.message,
        exceptionId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to update schedule exception',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/schedule-exceptions/:id
 * Delete schedule exception
 */
router.delete('/schedule-exceptions/:id',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    param('id').isUUID().withMessage('Valid exception ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const exceptionId = req.params.id;
      const organizationId = req.organization.id;

      logger.info('Deleting schedule exception', {
        exceptionId,
        organizationId,
        userId: req.user.id
      });

      const { error } = await supabase
        .from('schedule_exceptions')
        .delete()
        .eq('id', exceptionId)
        .eq('organization_id', organizationId);

      if (error) {
        if (error.code === 'PGRST116') { // No rows affected
          return res.status(404).json({
            success: false,
            error: 'Schedule exception not found'
          });
        }
        throw new Error(`Database error: ${error.message}`);
      }

      res.json({
        success: true,
        message: 'Schedule exception deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting schedule exception:', {
        error: error.message,
        exceptionId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to delete schedule exception',
        details: error.message
      });
    }
  }
);

// ============================================================================
// ANALYTICS & TESTING ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/schedules/analytics
 * Get schedule analytics and performance
 */
router.get('/schedules/analytics',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view', 'reports.view']),
  [
    query('start_date').optional().isISO8601(),
    query('end_date').optional().isISO8601(),
    query('receptionist_id').optional().isUUID()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;

      const dateRange = {};
      if (req.query.start_date) dateRange.startDate = req.query.start_date;
      if (req.query.end_date) dateRange.endDate = req.query.end_date;

      logger.info('Fetching schedule analytics', {
        organizationId,
        dateRange,
        userId: req.user.id
      });

      const analytics = await timeBasedRoutingService.getScheduleAnalytics(organizationId, dateRange);

      // If receptionist filter is applied, filter the results
      if (req.query.receptionist_id) {
        // Get additional analytics specific to receptionist
        const { data: receptionistAnalytics, error } = await supabase
          .from('routing_decision_log')
          .select('action_taken, count(*), avg(decision_time_ms)')
          .eq('organization_id', organizationId)
          .eq('receptionist_config_id', req.query.receptionist_id)
          .gte('decision_timestamp', dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
          .lte('decision_timestamp', dateRange.endDate || new Date().toISOString());

        if (!error) {
          analytics.receptionist_specific = receptionistAnalytics;
        }
      }

      res.json({
        success: true,
        data: analytics
      });
    } catch (error) {
      logger.error('Error fetching schedule analytics:', {
        error: error.message,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedule analytics',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/preview
 * Preview routing decision for test time
 */
router.post('/schedules/preview',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    body('receptionist_config_id').isUUID().withMessage('Valid receptionist config ID is required'),
    body('test_time').isISO8601().withMessage('Valid test time is required'),
    body('caller_info').optional().isObject()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const { receptionist_config_id, test_time, caller_info = {} } = req.body;

      logger.info('Previewing routing decision', {
        organizationId,
        receptionistConfigId: receptionist_config_id,
        testTime: test_time,
        userId: req.user.id
      });

      const testDate = new Date(test_time);
      const preview = await timeBasedRoutingService.previewRouting(
        receptionist_config_id,
        testDate,
        caller_info
      );

      res.json({
        success: true,
        data: preview
      });
    } catch (error) {
      logger.error('Error previewing routing:', {
        error: error.message,
        organizationId: req.organization?.id,
        receptionistConfigId: req.body?.receptionist_config_id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to preview routing decision',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/schedules/:id/usage
 * Get schedule usage statistics
 */
router.get('/schedules/:id/usage',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  [
    param('id').isUUID().withMessage('Valid schedule ID is required'),
    query('start_date').optional().isISO8601(),
    query('end_date').optional().isISO8601()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const scheduleId = req.params.id;
      const organizationId = req.organization.id;

      // Verify schedule ownership
      const schedule = await timeBasedRoutingService.getScheduleById(scheduleId, organizationId);
      if (!schedule) {
        return res.status(404).json({
          success: false,
          error: 'Schedule not found'
        });
      }

      const startDate = req.query.start_date || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = req.query.end_date || new Date().toISOString();

      logger.info('Fetching schedule usage statistics', {
        scheduleId,
        organizationId,
        dateRange: { startDate, endDate },
        userId: req.user.id
      });

      // Get usage statistics from routing decision log
      const { data: usage, error } = await supabase
        .from('routing_decision_log')
        .select(`
          action_taken,
          fallback_used,
          decision_time_ms,
          decision_timestamp,
          caller_phone_number
        `)
        .eq('organization_id', organizationId)
        .eq('matched_schedule_id', scheduleId)
        .gte('decision_timestamp', startDate)
        .lte('decision_timestamp', endDate)
        .order('decision_timestamp', { ascending: false });

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      // Calculate statistics
      const totalUsage = usage.length;
      const actionBreakdown = {};
      const fallbackCount = usage.filter(u => u.fallback_used).length;
      const avgDecisionTime = usage.length > 0 ? 
        usage.reduce((sum, u) => sum + (u.decision_time_ms || 0), 0) / usage.length : 0;

      // Count actions
      usage.forEach(u => {
        actionBreakdown[u.action_taken] = (actionBreakdown[u.action_taken] || 0) + 1;
      });

      const statistics = {
        schedule_id: scheduleId,
        schedule_name: schedule.schedule_name,
        total_usage: totalUsage,
        fallback_usage: fallbackCount,
        fallback_percentage: totalUsage > 0 ? (fallbackCount / totalUsage * 100).toFixed(2) : 0,
        avg_decision_time_ms: Math.round(avgDecisionTime),
        action_breakdown: actionBreakdown,
        date_range: { start_date: startDate, end_date: endDate },
        generated_at: new Date().toISOString()
      };

      res.json({
        success: true,
        data: statistics
      });
    } catch (error) {
      logger.error('Error fetching schedule usage:', {
        error: error.message,
        scheduleId: req.params.id,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch schedule usage statistics',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/bulk-operations
 * Bulk schedule operations
 */
router.post('/schedules/bulk-operations',
  authenticateToken,
  requireOrganization,
  requireAnyPermission(['receptionist.manage']),
  [
    body('operation').isIn(['activate', 'deactivate', 'delete', 'update_priority']).withMessage('Invalid operation'),
    body('schedule_ids').isArray().withMessage('Schedule IDs must be an array')
      .custom((value) => {
        if (!Array.isArray(value) || value.length === 0) {
          throw new Error('Schedule IDs must be a non-empty array');
        }
        if (!value.every(id => typeof id === 'string')) {
          throw new Error('All schedule IDs must be strings');
        }
        return true;
      }),
    body('parameters').optional().isObject()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const { operation, schedule_ids, parameters = {} } = req.body;
      const userId = req.user.id;

      logger.info('Performing bulk schedule operation', {
        organizationId,
        operation,
        scheduleCount: schedule_ids.length,
        userId
      });

      const results = [];
      const errors = [];

      for (const scheduleId of schedule_ids) {
        try {
          let result;
          
          switch (operation) {
            case 'activate':
              result = await timeBasedRoutingService.updateSchedule(
                scheduleId, 
                { is_active: true }, 
                organizationId, 
                userId
              );
              results.push({ schedule_id: scheduleId, status: 'activated', data: result.schedule });
              break;

            case 'deactivate':
              result = await timeBasedRoutingService.updateSchedule(
                scheduleId, 
                { is_active: false }, 
                organizationId, 
                userId
              );
              results.push({ schedule_id: scheduleId, status: 'deactivated', data: result.schedule });
              break;

            case 'delete':
              await timeBasedRoutingService.deleteSchedule(scheduleId, organizationId);
              results.push({ schedule_id: scheduleId, status: 'deleted' });
              break;

            case 'update_priority':
              if (!parameters.priority || parameters.priority < 1 || parameters.priority > 10) {
                throw new Error('Valid priority (1-10) required for update_priority operation');
              }
              result = await timeBasedRoutingService.updateSchedule(
                scheduleId,
                { priority: parameters.priority },
                organizationId,
                userId
              );
              results.push({ schedule_id: scheduleId, status: 'priority_updated', data: result.schedule });
              break;

            default:
              throw new Error(`Unsupported operation: ${operation}`);
          }
        } catch (scheduleError) {
          errors.push({
            schedule_id: scheduleId,
            error: scheduleError.message
          });
        }
      }

      const response = {
        success: errors.length === 0,
        data: {
          operation,
          results,
          errors,
          summary: {
            total_processed: schedule_ids.length,
            successful: results.length,
            failed: errors.length
          }
        }
      };

      if (errors.length > 0) {
        response.message = `Bulk operation completed with ${errors.length} errors`;
      } else {
        response.message = 'Bulk operation completed successfully';
      }

      const statusCode = errors.length === schedule_ids.length ? 500 : 
                        errors.length > 0 ? 207 : 200; // 207 = Multi-Status

      res.status(statusCode).json(response);
    } catch (error) {
      logger.error('Error performing bulk operation:', {
        error: error.message,
        organizationId: req.organization?.id,
        operation: req.body?.operation
      });

      res.status(500).json({
        success: false,
        error: 'Failed to perform bulk operation',
        details: error.message
      });
    }
  }
);

// ============================================================================
// HEALTH CHECK AND SYSTEM STATUS
// ============================================================================

/**
 * GET /api/v1/schedules/health
 * Health check for time-based routing system
 */
router.get('/schedules/health',
  authenticateToken,
  requireAnyPermission(['receptionist.manage', 'receptionist.view']),
  async (req, res) => {
    try {
      const health = await timeBasedRoutingService.healthCheck();
      
      res.json({
        success: true,
        data: health
      });
    } catch (error) {
      logger.error('Error checking time-based routing health:', {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: 'Health check failed',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/schedules/cache-stats
 * Get cache statistics (admin only)
 */
router.get('/schedules/cache-stats',
  authenticateToken,
  requireAnyPermission(['system.admin']),
  async (req, res) => {
    try {
      const stats = timeBasedRoutingService.getCacheStats();
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('Error getting cache stats:', {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: 'Failed to get cache statistics',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/schedules/clear-cache
 * Clear routing cache (admin only)
 */
router.post('/schedules/clear-cache',
  authenticateToken,
  requireAnyPermission(['system.admin']),
  async (req, res) => {
    try {
      const result = timeBasedRoutingService.clearCache();
      
      logger.info('Routing cache cleared', {
        clearedItems: result.cleared,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: result,
        message: 'Cache cleared successfully'
      });
    } catch (error) {
      logger.error('Error clearing cache:', {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: 'Failed to clear cache',
        details: error.message
      });
    }
  }
);

export default router;
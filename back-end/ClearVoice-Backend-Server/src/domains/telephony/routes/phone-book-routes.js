import express from 'express';
import { body, param, query, validationResult } from 'express-validator';
import PhoneBookService from '../services/PhoneBookService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requireOrganization, validateOrganizationAccess } from '../../../shared/middleware/organization.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import {
  phoneBookLog,
  phoneBookDetailLog,
  phoneBookErrorLog,
  phoneBookPerfLog
} from '../../../shared/logging-config.js';
import multer from 'multer';
import csv from 'csv-parser';
import { Readable } from 'stream';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client with service role key to bypass RLS
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Create logger object for compatibility
const logger = {
  info: (message, data) => logInfo('PhoneBookRoutes', message, data),
  error: (message, data) => logError('PhoneBookRoutes', message, data),
  warn: (message, data) => logWarn('PhoneBookRoutes', message, data)
};

const router = express.Router();
const phoneBookService = PhoneBookService;

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['text/csv', 'application/json', 'text/plain'];
    if (allowedTypes.includes(file.mimetype) || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only CSV and JSON files are allowed.'));
    }
  }
});

// ============================================================================
// CATEGORY MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/categories
 * Get all categories for a receptionist
 */
router.get('/receptionists/:receptionistId/phone-book/categories',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required')
  ],
  validateRequest,
  async (req, res) => {
    const startTime = Date.now();
    try {
      const receptionistAgentId = req.params.receptionistId;
      const organizationId = req.organization.id;

      phoneBookLog('Fetching phone book categories via API', {
        receptionistAgentId,
        organizationId,
        userId: req.user.id,
        endpoint: 'GET /categories'
      });

      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      
      const { data: receptionistConfig, error: configError } = await supabase
        .from('receptionist_configs')
        .select('id')
        .eq('agent_id', receptionistAgentId)
        .eq('organization_id', organizationId)
        .single();

      if (configError || !receptionistConfig) {
        logger.error('Error fetching receptionist config:', {
          error: configError?.message,
          receptionistAgentId,
          organizationId
        });
        return res.status(404).json({
          success: false,
          error: 'Receptionist configuration not found'
        });
      }

      const receptionistConfigId = receptionistConfig.id;

      const result = await phoneBookService.getCategories(organizationId, receptionistConfigId);
      const duration = Date.now() - startTime;

      if (!result.success) {
        throw new Error(result.error || 'Failed to get categories');
      }

      phoneBookPerfLog('GET_CATEGORIES', duration, {
        receptionistAgentId,
        receptionistConfigId,
        organizationId,
        categoriesReturned: result.data?.length || 0
      });

      res.json({
        success: true,
        data: result.data || []
      });
    } catch (error) {
      const duration = Date.now() - startTime;
      phoneBookErrorLog('GET_CATEGORIES', error, {
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id,
        userId: req.user?.id,
        duration
      });

      logger.error('Error fetching phone book categories:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch phone book categories',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/telephony/receptionists/:receptionistId/phone-book/categories
 * Create a new category for a receptionist
 */
router.post('/receptionists/:receptionistId/phone-book/categories',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    body('name').isLength({ min: 1, max: 100 }).withMessage('Category name is required and must be 1-100 characters'),
    body('description').optional().isLength({ max: 500 }).withMessage('Description must be 500 characters or less'),
    body('color').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Color must be a valid hex color'),
    body('is_system_category').optional().isBoolean().withMessage('is_system_category must be a boolean')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      const categoryData = {
        name: req.body.name,
        description: req.body.description || null,
        color: req.body.color || '#6B7280',
        isSystemCategory: req.body.is_system_category || false
      };

      logger.info('Creating phone book category', {
        receptionistId,
        organizationId,
        categoryName: categoryData.name,
        userId: req.user.id
      });

      const result = await phoneBookService.createCategory(organizationId, receptionistId, categoryData);

      res.status(201).json({
        success: true,
        data: result.category,
        message: 'Category created successfully'
      });
    } catch (error) {
      logger.error('Error creating phone book category:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      if (error.message.includes('already exists')) {
        return res.status(409).json({
          success: false,
          error: 'Category with this name already exists',
          details: error.message
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create phone book category',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId
 * Update an existing category
 */
router.put('/receptionists/:receptionistId/phone-book/categories/:categoryId',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    param('categoryId').isUUID().withMessage('Valid category ID is required'),
    body('name').optional().isLength({ min: 1, max: 100 }).withMessage('Category name must be 1-100 characters'),
    body('description').optional().isLength({ max: 500 }).withMessage('Description must be 500 characters or less'),
    body('color').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Color must be a valid hex color')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { receptionistId, categoryId } = req.params;
      const organizationId = req.organization.id;
      const updateData = {};

      if (req.body.name !== undefined) updateData.name = req.body.name;
      if (req.body.description !== undefined) updateData.description = req.body.description;
      if (req.body.color !== undefined) updateData.color = req.body.color;

      logger.info('Updating phone book category', {
        receptionistId,
        categoryId,
        organizationId,
        changes: Object.keys(updateData),
        userId: req.user.id
      });

      const result = await phoneBookService.updateCategory(organizationId, categoryId, updateData);

      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: 'Category not found'
        });
      }

      res.json({
        success: true,
        data: result.category,
        message: 'Category updated successfully'
      });
    } catch (error) {
      logger.error('Error updating phone book category:', {
        error: error.message,
        categoryId: req.params.categoryId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to update phone book category',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId
 * Delete a category
 */
router.delete('/receptionists/:receptionistId/phone-book/categories/:categoryId',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    param('categoryId').isUUID().withMessage('Valid category ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { receptionistId, categoryId } = req.params;
      const organizationId = req.organization.id;

      logger.info('Deleting phone book category', {
        receptionistId,
        categoryId,
        organizationId,
        userId: req.user.id
      });

      const result = await phoneBookService.deleteCategory(organizationId, categoryId);

      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: 'Category not found'
        });
      }

      res.json({
        success: true,
        message: 'Category deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting phone book category:', {
        error: error.message,
        categoryId: req.params.categoryId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to delete phone book category',
        details: error.message
      });
    }
  }
);

// ============================================================================
// ENTRY MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/entries
 * Get all entries for a receptionist with filtering and pagination
 */
router.get('/receptionists/:receptionistId/phone-book/entries',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    query('category_id').optional().isUUID().withMessage('Category ID must be a valid UUID'),
    query('department').optional().isLength({ min: 1, max: 100 }).withMessage('Department must be 1-100 characters'),
    query('search').optional().isLength({ min: 1, max: 255 }).withMessage('Search query must be 1-255 characters'),
    query('is_emergency').optional().isBoolean().withMessage('is_emergency must be a boolean'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('sort_by').optional().isIn(['name', 'department', 'created_at', 'updated_at']).withMessage('Invalid sort field'),
    query('sort_order').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistAgentId = req.params.receptionistId;
      const organizationId = req.organization.id;
      
      const pagination = {
        page: parseInt(req.query.page) || 1,
        limit: req.query.limit ? parseInt(req.query.limit) : null, // No default limit - return all entries if not specified
        sortBy: req.query.sort_by || 'name',
        sortOrder: req.query.sort_order || 'asc'
      };

      logger.info('Fetching phone book entries for receptionist', {
        receptionistAgentId,
        organizationId,
        userId: req.user.id
      });

      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      
      const { data: receptionistConfig, error: configError } = await supabase
        .from('receptionist_configs')
        .select('id')
        .eq('agent_id', receptionistAgentId)
        .eq('organization_id', organizationId)
        .single();

      if (configError || !receptionistConfig) {
        logger.error('Error fetching receptionist config:', {
          error: configError?.message,
          receptionistAgentId,
          organizationId
        });
        return res.status(404).json({
          success: false,
          error: 'Receptionist configuration not found'
        });
      }

      const receptionistConfigId = receptionistConfig.id;
      logger.info('Resolved receptionist config ID:', {
        receptionistAgentId,
        receptionistConfigId,
        organizationId
      });

      const filters = {
        receptionistConfigId: receptionistConfigId,
        categoryId: req.query.category_id,
        searchQuery: req.query.search,
        emergencyOnly: req.query.is_emergency === 'true',
        limit: pagination.limit,
        offset: pagination.limit ? (pagination.page - 1) * pagination.limit : undefined
      };

      const result = await phoneBookService.getEntries(organizationId, filters);

      if (!result.success) {
        throw new Error(result.error || 'Failed to get entries');
      }

      res.json({
        success: true,
        data: result.data || [],
        pagination: {
          page: pagination.page,
          limit: pagination.limit || result.data?.length || 0, // Show actual returned count if no limit
          total: result.total || 0 // Total count from single efficient query
        }
      });
    } catch (error) {
      logger.error('Error fetching phone book entries:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch phone book entries',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/telephony/receptionists/:receptionistId/phone-book/entries
 * Create a new phone book entry
 */
router.post('/receptionists/:receptionistId/phone-book/entries',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    body('name').isLength({ min: 1, max: 255 }).withMessage('Name is required and must be 1-255 characters'),
    body('phone_number').matches(/^\+?[\d\s\-\(\)]+$/).withMessage('Valid phone number is required'),
    body('category_id').isUUID().withMessage('Valid category ID is required'),
    body('department').optional().isLength({ max: 100 }).withMessage('Department must be 100 characters or less'),
    body('email').optional().isEmail().withMessage('Email must be valid'),
    body('notes').optional().isLength({ max: 1000 }).withMessage('Notes must be 1000 characters or less'),
    body('is_emergency').optional().isBoolean().withMessage('is_emergency must be a boolean'),
    body('transfer_mode').optional().isIn(['phone', 'softphone', 'user']).withMessage('Invalid transfer mode'),
    body('extension').optional().isLength({ max: 20 }).withMessage('Extension must be 20 characters or less'),
    body('availability').optional().isObject().withMessage('Availability must be an object')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      
      // First, get receptionist config ID from agent ID
      const { data: receptionistConfig, error: configError } = await supabase
        .from('receptionist_configs')
        .select('id')
        .eq('agent_id', receptionistId)
        .eq('organization_id', organizationId)
        .single();

      if (configError || !receptionistConfig) {
        return res.status(404).json({
          success: false,
          error: 'Receptionist configuration not found'
        });
      }

      const entryData = {
        name: req.body.name,
        phoneNumber: req.body.phone_number,
        categoryId: req.body.category_id,
        receptionistConfigId: receptionistConfig.id,
        department: req.body.department || null,
        email: req.body.email || null,
        notes: req.body.notes || null,
        isEmergency: req.body.is_emergency || false,
        transferMode: req.body.transfer_mode || 'phone',
        extension: req.body.extension || null,
        availability: req.body.availability || null,
        createdBy: req.user.id
      };

      logger.info('Creating phone book entry', {
        receptionistId,
        organizationId,
        entryName: entryData.name,
        userId: req.user.id
      });

      const result = await phoneBookService.createEntry(organizationId, entryData);

      res.status(201).json({
        success: true,
        data: result.entry,
        message: 'Phone book entry created successfully'
      });
    } catch (error) {
      logger.error('Error creating phone book entry:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      if (error.message.includes('already exists')) {
        return res.status(409).json({
          success: false,
          error: 'Phone book entry with this name or number already exists',
          details: error.message
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create phone book entry',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/telephony/receptionists/:receptionistId/phone-book/entries/:entryId
 * Update an existing phone book entry
 */
router.put('/receptionists/:receptionistId/phone-book/entries/:entryId',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    param('entryId').isUUID().withMessage('Valid entry ID is required'),
    body('name').optional().isLength({ min: 1, max: 255 }).withMessage('Name must be 1-255 characters'),
    body('phone_number').optional().matches(/^\+?[\d\s\-\(\)]+$/).withMessage('Valid phone number is required'),
    body('category_id').optional().isUUID().withMessage('Valid category ID is required'),
    body('department').optional().isLength({ max: 100 }).withMessage('Department must be 100 characters or less'),
    body('email').optional().isEmail().withMessage('Email must be valid'),
    body('notes').optional().isLength({ max: 1000 }).withMessage('Notes must be 1000 characters or less'),
    body('is_emergency').optional().isBoolean().withMessage('is_emergency must be a boolean'),
    body('transfer_mode').optional().isIn(['phone', 'softphone', 'user']).withMessage('Invalid transfer mode'),
    body('extension').optional().isLength({ max: 20 }).withMessage('Extension must be 20 characters or less'),
    body('availability').optional().isObject().withMessage('Availability must be an object')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { receptionistId, entryId } = req.params;
      const organizationId = req.organization.id;
      
      const updateData = {};
      if (req.body.name !== undefined) updateData.name = req.body.name;
      if (req.body.phone_number !== undefined) updateData.phoneNumber = req.body.phone_number;
      if (req.body.category_id !== undefined) updateData.categoryId = req.body.category_id;
      if (req.body.department !== undefined) updateData.department = req.body.department;
      if (req.body.email !== undefined) updateData.email = req.body.email;
      if (req.body.notes !== undefined) updateData.notes = req.body.notes;
      if (req.body.is_emergency !== undefined) updateData.isEmergency = req.body.is_emergency;
      if (req.body.transfer_mode !== undefined) updateData.transferMode = req.body.transfer_mode;
      if (req.body.extension !== undefined) updateData.extension = req.body.extension;
      if (req.body.availability !== undefined) updateData.availability = req.body.availability;

      logger.info('Updating phone book entry', {
        receptionistId,
        entryId,
        organizationId,
        changes: Object.keys(updateData),
        userId: req.user.id
      });

      const result = await phoneBookService.updateEntry(entryId, updateData, organizationId);

      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: 'Phone book entry not found'
        });
      }

      res.json({
        success: true,
        data: result.entry,
        message: 'Phone book entry updated successfully'
      });
    } catch (error) {
      logger.error('Error updating phone book entry:', {
        error: error.message,
        entryId: req.params.entryId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to update phone book entry',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/telephony/receptionists/:receptionistId/phone-book/entries/:entryId
 * Delete a phone book entry
 */
router.delete('/receptionists/:receptionistId/phone-book/entries/:entryId',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    param('entryId').isUUID().withMessage('Valid entry ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { receptionistId, entryId } = req.params;
      const organizationId = req.organization.id;

      logger.info('Deleting phone book entry', {
        receptionistId,
        entryId,
        organizationId,
        userId: req.user.id
      });

      const result = await phoneBookService.deleteEntry(organizationId, entryId);

      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: 'Phone book entry not found'
        });
      }

      res.json({
        success: true,
        message: 'Phone book entry deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting phone book entry:', {
        error: error.message,
        entryId: req.params.entryId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to delete phone book entry',
        details: error.message
      });
    }
  }
);

// ============================================================================
// SEARCH & LOOKUP ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/search
 * Search phone book entries
 */
router.get('/receptionists/:receptionistId/phone-book/search',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    query('q').isLength({ min: 1, max: 255 }).withMessage('Search query is required and must be 1-255 characters'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      const query = req.query.q;
      const limit = parseInt(req.query.limit) || 10;

      logger.info('Searching phone book entries', {
        receptionistId,
        organizationId,
        query,
        limit,
        userId: req.user.id
      });

      const result = await phoneBookService.searchEntries(organizationId, receptionistId, query, { limit });

      res.json({
        success: true,
        data: result.entries,
        metadata: {
          query,
          total_results: result.entries.length,
          max_score: result.entries.length > 0 ? result.entries[0].score : 0
        }
      });
    } catch (error) {
      logger.error('Error searching phone book entries:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to search phone book entries',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/emergency-contacts
 * Get emergency contacts
 */
router.get('/receptionists/:receptionistId/phone-book/emergency-contacts',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;

      logger.info('Fetching emergency contacts', {
        receptionistId,
        organizationId,
        userId: req.user.id
      });

      const result = await phoneBookService.getEmergencyContacts(organizationId, receptionistId);

      res.json({
        success: true,
        data: result.entries
      });
    } catch (error) {
      logger.error('Error fetching emergency contacts:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch emergency contacts',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/department-contacts/:department
 * Get contacts by department
 */
router.get('/receptionists/:receptionistId/phone-book/department-contacts/:department',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    param('department').isLength({ min: 1, max: 100 }).withMessage('Department name is required and must be 1-100 characters')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const department = req.params.department;
      const organizationId = req.organization.id;

      logger.info('Fetching department contacts', {
        receptionistId,
        department,
        organizationId,
        userId: req.user.id
      });

      const result = await phoneBookService.getDepartmentContacts(organizationId, receptionistId, department);

      res.json({
        success: true,
        data: result.entries,
        metadata: {
          department,
          total_contacts: result.entries.length
        }
      });
    } catch (error) {
      logger.error('Error fetching department contacts:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        department: req.params.department,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch department contacts',
        details: error.message
      });
    }
  }
);

// ============================================================================
// BULK OPERATIONS ENDPOINTS
// ============================================================================

/**
 * POST /api/v1/telephony/receptionists/:receptionistId/phone-book/import
 * Bulk import phone book entries from CSV or JSON
 */
router.post('/receptionists/:receptionistId/phone-book/import',
  authenticateToken,
  requireOrganization,
  upload.single('file'),
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    body('format').optional().isIn(['csv', 'json']).withMessage('Format must be csv or json'),
    body('update_existing').optional().isBoolean().withMessage('update_existing must be a boolean')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      const updateExisting = req.body.update_existing === 'true';

      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: 'File is required'
        });
      }

      logger.info('Importing phone book entries', {
        receptionistId,
        organizationId,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        updateExisting,
        userId: req.user.id
      });

      // Parse file content
      let entries = [];
      const fileContent = req.file.buffer.toString('utf8');

      if (req.file.mimetype === 'application/json' || req.file.originalname.endsWith('.json')) {
        entries = JSON.parse(fileContent);
      } else {
        // Parse CSV
        const stream = Readable.from([fileContent]);
        entries = await new Promise((resolve, reject) => {
          const results = [];
          stream
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', () => resolve(results))
            .on('error', reject);
        });
      }

      const result = await phoneBookService.bulkImportEntries(
        organizationId,
        receptionistId,
        entries,
        updateExisting
      );

      res.json({
        success: true,
        data: result,
        message: `Successfully imported ${result.successful} entries`
      });
    } catch (error) {
      logger.error('Error importing phone book entries:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      if (error.message.includes('Invalid file format') || error.message.includes('JSON')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid file format or content',
          details: error.message
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to import phone book entries',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/export
 * Export phone book entries to CSV or JSON
 */
router.get('/receptionists/:receptionistId/phone-book/export',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    query('format').optional().isIn(['csv', 'json']).withMessage('Format must be csv or json'),
    query('category_id').optional().isUUID().withMessage('Category ID must be a valid UUID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      const format = req.query.format || 'csv';
      const categoryId = req.query.category_id || null;

      logger.info('Exporting phone book entries', {
        receptionistId,
        organizationId,
        format,
        categoryId,
        userId: req.user.id
      });

      const result = await phoneBookService.exportEntries(organizationId, receptionistId, format, categoryId);

      const timestamp = new Date().toISOString().split('T')[0];
      const filename = `phone-book-${receptionistId}-${timestamp}.${format}`;

      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', format === 'json' ? 'application/json' : 'text/csv');

      res.send(result.data);
    } catch (error) {
      logger.error('Error exporting phone book entries:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to export phone book entries',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/telephony/receptionists/:receptionistId/phone-book/validate-import
 * Validate import file without actually importing
 */
router.post('/receptionists/:receptionistId/phone-book/validate-import',
  authenticateToken,
  requireOrganization,
  upload.single('file'),
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;

      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: 'File is required'
        });
      }

      logger.info('Validating import file', {
        receptionistId,
        organizationId,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        userId: req.user.id
      });

      // Parse file content
      let entries = [];
      const fileContent = req.file.buffer.toString('utf8');

      if (req.file.mimetype === 'application/json' || req.file.originalname.endsWith('.json')) {
        entries = JSON.parse(fileContent);
      } else {
        // Parse CSV
        const stream = Readable.from([fileContent]);
        entries = await new Promise((resolve, reject) => {
          const results = [];
          stream
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', () => resolve(results))
            .on('error', reject);
        });
      }

      // Validate entries structure
      const validation = {
        total_entries: entries.length,
        valid_entries: 0,
        invalid_entries: 0,
        errors: [],
        preview: entries.slice(0, 5) // Show first 5 entries as preview
      };

      entries.forEach((entry, index) => {
        try {
          if (!entry.name || !entry.phone_number) {
            validation.errors.push({
              row: index + 1,
              error: 'Missing required fields (name or phone_number)'
            });
            validation.invalid_entries++;
          } else {
            validation.valid_entries++;
          }
        } catch (error) {
          validation.errors.push({
            row: index + 1,
            error: error.message
          });
          validation.invalid_entries++;
        }
      });

      res.json({
        success: true,
        data: validation
      });
    } catch (error) {
      logger.error('Error validating import file:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(400).json({
        success: false,
        error: 'Invalid file format or content',
        details: error.message
      });
    }
  }
);

// ============================================================================
// ANALYTICS ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/analytics
 * Get phone book usage analytics
 */
router.get('/receptionists/:receptionistId/phone-book/analytics',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    query('start_date').optional().isISO8601().withMessage('Start date must be valid ISO date'),
    query('end_date').optional().isISO8601().withMessage('End date must be valid ISO date')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      
      const dateRange = {};
      if (req.query.start_date) dateRange.startDate = req.query.start_date;
      if (req.query.end_date) dateRange.endDate = req.query.end_date;

      logger.info('Fetching phone book analytics', {
        receptionistId,
        organizationId,
        dateRange,
        userId: req.user.id
      });

      const result = await phoneBookService.getTransferAnalytics(organizationId, receptionistId, dateRange);

      res.json({
        success: true,
        data: result.analytics
      });
    } catch (error) {
      logger.error('Error fetching phone book analytics:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch phone book analytics',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/phone-book/popular-entries
 * Get most popular phone book entries
 */
router.get('/receptionists/:receptionistId/phone-book/popular-entries',
  authenticateToken,
  requireOrganization,
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
    query('days').optional().isInt({ min: 1, max: 365 }).withMessage('Days must be between 1 and 365')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const receptionistId = req.params.receptionistId;
      const organizationId = req.organization.id;
      const limit = parseInt(req.query.limit) || 10;
      const days = parseInt(req.query.days) || 30;

      logger.info('Fetching popular phone book entries', {
        receptionistId,
        organizationId,
        limit,
        days,
        userId: req.user.id
      });

      const result = await phoneBookService.getPopularEntries(organizationId, receptionistId, limit, days);

      res.json({
        success: true,
        data: result.entries,
        metadata: {
          period_days: days,
          total_entries: result.entries.length
        }
      });
    } catch (error) {
      logger.error('Error fetching popular phone book entries:', {
        error: error.message,
        receptionistId: req.params.receptionistId,
        organizationId: req.organization?.id
      });

      res.status(500).json({
        success: false,
        error: 'Failed to fetch popular phone book entries',
        details: error.message
      });
    }
  }
);

export default router;
import { createClient } from '@supabase/supabase-js';
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';

/**
 * TimeBasedRoutingService
 * 
 * Core service for handling time-of-day routing decisions and schedule management.
 * Integrates with PostgreSQL functions created in migration 034 to provide 
 * organization-scoped routing capabilities with comprehensive error handling 
 * and performance monitoring.
 */
class TimeBasedRoutingService {
  constructor() {
    // Initialize Supabase client with service role key
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );
    
    // Simple in-memory cache for frequently accessed schedules
    this.cache = new Map();
    this.cacheTimeout = 5 * 60 * 1000; // 5 minutes cache timeout
    
    debugLog('TimeBasedRoutingService initialized');
  }

  /**
   * Main routing decision engine
   * Determines the routing action for a given receptionist and caller at the current time
   * 
   * @param {string} receptionistConfigId - UUID of the receptionist config
   * @param {Object} callerInfo - Information about the caller
   * @param {string} callerInfo.phoneNumber - Caller's phone number
   * @param {string} callerInfo.timezone - Caller's timezone (optional)
   * @param {Date} testTime - Optional time for testing (defaults to current time)
   * @returns {Promise<Object>} Routing action configuration
   */
  async getRoutingAction(receptionistConfigId, callerInfo = {}, testTime = null) {
    const startTime = Date.now();
    const currentTime = testTime || new Date();
    
    try {
      debugLog('Getting routing action', {
        receptionistConfigId,
        callerPhone: callerInfo.phoneNumber,
        currentTime: currentTime.toISOString(),
        isTest: !!testTime
      });

      // Get organization ID from receptionist config
      const { data: receptionistData, error: receptionistError } = await this.supabase
        .from('receptionist_configs')
        .select('organization_id')
        .eq('id', receptionistConfigId)
        .single();

      if (receptionistError || !receptionistData) {
        throw new Error(`Receptionist config not found: ${receptionistConfigId}`);
      }

      const organizationId = receptionistData.organization_id;

      // Call the PostgreSQL function to get routing action
      const { data, error } = await this.supabase.rpc('get_routing_action', {
        p_organization_id: organizationId,
        p_receptionist_config_id: receptionistConfigId,
        p_call_timestamp: currentTime.toISOString(),
        p_caller_number: callerInfo.phoneNumber || null
      });

      if (error) {
        debugLog('Database error in getRoutingAction', {
          error: error.message,
          receptionistConfigId,
          organizationId
        });
        throw new Error(`Failed to get routing action: ${error.message}`);
      }

      // If no routing action found, return default fallback
      if (!data) {
        debugLog('No routing action found, using fallback', {
          receptionistConfigId,
          organizationId
        });
        
        return {
          actionType: 'ai_receptionist',
          actionConfig: {},
          source: 'system_fallback',
          matched_at: new Date().toISOString(),
          is_fallback: true
        };
      }

      // Log the routing decision for analytics
      await this._logRoutingDecision(
        organizationId, 
        receptionistConfigId, 
        data, 
        currentTime, 
        callerInfo,
        Date.now() - startTime
      );

      const executionTime = Date.now() - startTime;
      debugLog('Routing action determined', {
        receptionistConfigId,
        action: data.actionType,
        source: data.source,
        executionTime
      });

      return data;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error in getRoutingAction:', {
        error: error.message,
        receptionistConfigId,
        executionTime
      });

      // Return fallback action on error
      return {
        actionType: 'ai_receptionist',
        actionConfig: {},
        source: 'error_fallback',
        matched_at: new Date().toISOString(),
        is_fallback: true,
        error: error.message
      };
    }
  }

  /**
   * Create a new routing schedule
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {Object} scheduleData - Schedule configuration data
   * @param {string} scheduleData.scheduleName - Schedule name
   * @param {string} scheduleData.receptionistConfigId - Associated receptionist config ID
   * @param {string} scheduleData.scheduleType - Type of schedule ('custom', 'template', etc.)
   * @param {string} scheduleData.templateId - Template ID if using template
   * @param {number} scheduleData.priority - Schedule priority (1-10)
   * @param {boolean} scheduleData.isActive - Whether schedule is active
   * @param {string} scheduleData.description - Schedule description
   * @param {string} createdBy - User ID creating the schedule
   * @returns {Promise<Object>} Created schedule with ID
   */
  async createSchedule(organizationId, scheduleData, createdBy = null) {
    const startTime = Date.now();
    
    try {
      debugLog('Creating new schedule', {
        organizationId,
        scheduleName: scheduleData.scheduleName,
        receptionistConfigId: scheduleData.receptionistConfigId
      });

      // Validate required fields
      this._validateScheduleData(scheduleData);

      // Verify organization access
      await this._verifyOrganizationAccess(organizationId);

      // Verify receptionist belongs to organization
      await this._verifyReceptionistOwnership(scheduleData.receptionistConfigId, organizationId);

      // Create schedule
      const { data, error } = await this.supabase
        .from('receptionist_schedules')
        .insert({
          organization_id: organizationId,
          receptionist_config_id: scheduleData.receptionistConfigId,
          schedule_name: scheduleData.scheduleName,
          schedule_type: scheduleData.scheduleType || 'custom',
          template_id: scheduleData.templateId || null,
          priority: scheduleData.priority || 5,
          is_active: scheduleData.isActive !== undefined ? scheduleData.isActive : true,
          description: scheduleData.description || null,
          metadata: scheduleData.metadata || {},
          created_by: createdBy,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) {
        console.error('Database error creating schedule:', {
          error: error.message,
          organizationId,
          scheduleData
        });
        throw new Error(`Failed to create schedule: ${error.message}`);
      }

      // Clear cache for this organization
      this._clearOrganizationCache(organizationId);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule created successfully', {
        scheduleId: data.id,
        organizationId,
        executionTime
      });

      return {
        success: true,
        schedule: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error creating schedule:', {
        error: error.message,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Update an existing routing schedule
   * 
   * @param {string} scheduleId - UUID of the schedule to update
   * @param {Object} scheduleData - Updated schedule data
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @param {string} updatedBy - User ID updating the schedule
   * @returns {Promise<Object>} Updated schedule
   */
  async updateSchedule(scheduleId, scheduleData, organizationId, updatedBy = null) {
    const startTime = Date.now();
    
    try {
      debugLog('Updating schedule', {
        scheduleId,
        organizationId,
        changes: Object.keys(scheduleData)
      });

      // Validate the schedule belongs to the organization
      await this._verifyScheduleOwnership(scheduleId, organizationId);

      // Validate schedule data
      this._validateScheduleData(scheduleData, true); // partial validation for updates

      const updateData = {
        ...scheduleData,
        updated_at: new Date().toISOString()
      };

      if (updatedBy) {
        updateData.updated_by = updatedBy;
      }

      const { data, error } = await this.supabase
        .from('receptionist_schedules')
        .update(updateData)
        .eq('id', scheduleId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        console.error('Database error updating schedule:', {
          error: error.message,
          scheduleId,
          organizationId
        });
        throw new Error(`Failed to update schedule: ${error.message}`);
      }

      // Clear cache
      this._clearOrganizationCache(organizationId);
      this._clearScheduleCache(scheduleId);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule updated successfully', {
        scheduleId,
        organizationId,
        executionTime
      });

      return {
        success: true,
        schedule: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error updating schedule:', {
        error: error.message,
        scheduleId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Delete a routing schedule
   * 
   * @param {string} scheduleId - UUID of the schedule to delete
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<boolean>} Success status
   */
  async deleteSchedule(scheduleId, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Deleting schedule', {
        scheduleId,
        organizationId
      });

      // Verify ownership
      await this._verifyScheduleOwnership(scheduleId, organizationId);

      // Delete schedule (cascade will handle time periods)
      const { error } = await this.supabase
        .from('receptionist_schedules')
        .delete()
        .eq('id', scheduleId)
        .eq('organization_id', organizationId);

      if (error) {
        console.error('Database error deleting schedule:', {
          error: error.message,
          scheduleId,
          organizationId
        });
        throw new Error(`Failed to delete schedule: ${error.message}`);
      }

      // Clear cache
      this._clearOrganizationCache(organizationId);
      this._clearScheduleCache(scheduleId);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule deleted successfully', {
        scheduleId,
        organizationId,
        executionTime
      });

      return true;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error deleting schedule:', {
        error: error.message,
        scheduleId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Get all schedules for an organization with optional filtering
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {Object} filters - Optional filters
   * @param {boolean} filters.isActive - Filter by active status
   * @param {string} filters.receptionistConfigId - Filter by receptionist
   * @param {string} filters.scheduleType - Filter by schedule type
   * @param {number} filters.limit - Limit number of results
   * @param {number} filters.offset - Offset for pagination
   * @returns {Promise<Array>} Array of schedules
   */
  async getSchedules(organizationId, filters = {}) {
    const startTime = Date.now();
    
    try {
      debugLog('Getting schedules', {
        organizationId,
        filters
      });

      // Check cache first
      const cacheKey = `schedules_${organizationId}_${JSON.stringify(filters)}`;
      const cached = this._getFromCache(cacheKey);
      if (cached) {
        debugLog('Returning cached schedules', { organizationId });
        return cached;
      }

      let query = this.supabase
        .from('receptionist_schedules')
        .select(`
          *,
          time_periods:schedule_time_periods(*),
          receptionist_configs (
            id,
            receptionist_name,
            phone_number_id
          )
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      // Apply filters
      if (filters.isActive !== undefined) {
        query = query.eq('is_active', filters.isActive);
      }
      
      if (filters.receptionistConfigId) {
        query = query.eq('receptionist_config_id', filters.receptionistConfigId);
      }

      if (filters.scheduleType) {
        query = query.eq('schedule_type', filters.scheduleType);
      }

      if (filters.limit) {
        const offset = filters.offset || 0;
        query = query.range(offset, offset + filters.limit - 1);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Database error getting schedules:', {
          error: error.message,
          organizationId,
          filters
        });
        throw new Error(`Failed to get schedules: ${error.message}`);
      }

      // Cache the results
      this._setCache(cacheKey, data);

      const executionTime = Date.now() - startTime;
      debugLog('Schedules retrieved successfully', {
        organizationId,
        count: data.length,
        executionTime
      });

      return data || [];

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error getting schedules:', {
        error: error.message,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Get a specific schedule by ID
   * 
   * @param {string} scheduleId - UUID of the schedule
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<Object>} Schedule with time periods and exceptions
   */
  async getScheduleById(scheduleId, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Getting schedule by ID', {
        scheduleId,
        organizationId
      });

      // Check cache first
      const cacheKey = `schedule_${scheduleId}`;
      const cached = this._getFromCache(cacheKey);
      if (cached) {
        debugLog('Returning cached schedule', { scheduleId });
        return cached;
      }

      const { data, error } = await this.supabase
        .from('receptionist_schedules')
        .select(`
          *,
          time_periods:schedule_time_periods(*),
          exceptions:schedule_exceptions(*),
          receptionist_configs (
            id,
            receptionist_name,
            phone_number_id
          )
        `)
        .eq('id', scheduleId)
        .eq('organization_id', organizationId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          debugLog('Schedule not found', { scheduleId, organizationId });
          throw new Error('Schedule not found');
        }
        
        console.error('Database error getting schedule:', {
          error: error.message,
          scheduleId,
          organizationId
        });
        throw new Error(`Failed to get schedule: ${error.message}`);
      }

      // Cache the result
      this._setCache(cacheKey, data);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule retrieved successfully', {
        scheduleId,
        organizationId,
        executionTime
      });

      return data;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error getting schedule by ID:', {
        error: error.message,
        scheduleId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Create a time period for a schedule
   * 
   * @param {string} scheduleId - UUID of the parent schedule
   * @param {Object} periodData - Time period configuration
   * @param {Array} periodData.daysOfWeek - Days of week (1=Monday, 7=Sunday)
   * @param {string} periodData.startTime - Start time (HH:MM format)
   * @param {string} periodData.endTime - End time (HH:MM format)
   * @param {string} periodData.timezone - Timezone for this period
   * @param {string} periodData.actionType - Routing action type
   * @param {Object} periodData.actionConfig - Action-specific config
   * @param {string} periodData.fallbackActionType - Fallback action type
   * @param {Object} periodData.fallbackActionConfig - Fallback action config
   * @param {Date} periodData.effectiveStartDate - When period starts being active
   * @param {Date} periodData.effectiveEndDate - When period stops being active
   * @param {Array} periodData.excludedDates - Dates to exclude from this period
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<Object>} Created time period
   */
  async createTimePeriod(scheduleId, periodData, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Creating time period', {
        scheduleId,
        organizationId,
        daysOfWeek: periodData.daysOfWeek,
        timeRange: `${periodData.startTime}-${periodData.endTime}`
      });

      // Verify schedule ownership
      await this._verifyScheduleOwnership(scheduleId, organizationId);

      // Validate period data
      this._validateTimePeriodData(periodData);

      // Check for conflicts before creating
      const conflicts = await this._checkTimePeriodConflicts(scheduleId, periodData);
      if (conflicts.length > 0) {
        debugLog('Time period conflicts detected', {
          scheduleId,
          conflicts: conflicts.length
        });
        throw new Error(`Time period conflicts with existing periods: ${conflicts.map(c => c.id).join(', ')}`);
      }

      const { data, error } = await this.supabase
        .from('schedule_time_periods')
        .insert({
          organization_id: organizationId,
          schedule_id: scheduleId,
          days_of_week: periodData.daysOfWeek,
          start_time: periodData.startTime,
          end_time: periodData.endTime,
          timezone: periodData.timezone || 'America/New_York',
          effective_start_date: periodData.effectiveStartDate || null,
          effective_end_date: periodData.effectiveEndDate || null,
          excluded_dates: periodData.excludedDates || null,
          action_type: periodData.actionType,
          action_config: periodData.actionConfig || {},
          fallback_action_type: periodData.fallbackActionType || null,
          fallback_action_config: periodData.fallbackActionConfig || {},
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) {
        console.error('Database error creating time period:', {
          error: error.message,
          scheduleId,
          periodData
        });
        throw new Error(`Failed to create time period: ${error.message}`);
      }

      // Clear cache
      this._clearScheduleCache(scheduleId);

      const executionTime = Date.now() - startTime;
      debugLog('Time period created successfully', {
        periodId: data.id,
        scheduleId,
        executionTime
      });

      return {
        success: true,
        timePeriod: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error creating time period:', {
        error: error.message,
        scheduleId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Update a time period
   * 
   * @param {string} periodId - UUID of the time period
   * @param {Object} periodData - Updated period data
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<Object>} Updated time period
   */
  async updateTimePeriod(periodId, periodData, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Updating time period', {
        periodId,
        organizationId,
        changes: Object.keys(periodData)
      });

      // Verify ownership through schedule
      await this._verifyTimePeriodOwnership(periodId, organizationId);

      // Validate period data
      this._validateTimePeriodData(periodData, true); // partial validation

      const { data, error } = await this.supabase
        .from('schedule_time_periods')
        .update({
          ...periodData,
          updated_at: new Date().toISOString()
        })
        .eq('id', periodId)
        .select()
        .single();

      if (error) {
        console.error('Database error updating time period:', {
          error: error.message,
          periodId,
          organizationId
        });
        throw new Error(`Failed to update time period: ${error.message}`);
      }

      // Clear relevant caches
      this._clearScheduleCache(data.schedule_id);

      const executionTime = Date.now() - startTime;
      debugLog('Time period updated successfully', {
        periodId,
        scheduleId: data.schedule_id,
        executionTime
      });

      return {
        success: true,
        timePeriod: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error updating time period:', {
        error: error.message,
        periodId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Delete a time period
   * 
   * @param {string} periodId - UUID of the time period
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<boolean>} Success status
   */
  async deleteTimePeriod(periodId, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Deleting time period', {
        periodId,
        organizationId
      });

      // Get the period to verify ownership and get schedule_id
      const { data: period, error: getError } = await this.supabase
        .from('schedule_time_periods')
        .select('schedule_id, organization_id')
        .eq('id', periodId)
        .single();

      if (getError || !period || period.organization_id !== organizationId) {
        debugLog('Time period not found or access denied', {
          periodId,
          organizationId
        });
        throw new Error('Time period not found or access denied');
      }

      const { error } = await this.supabase
        .from('schedule_time_periods')
        .delete()
        .eq('id', periodId);

      if (error) {
        console.error('Database error deleting time period:', {
          error: error.message,
          periodId,
          organizationId
        });
        throw new Error(`Failed to delete time period: ${error.message}`);
      }

      // Clear cache
      this._clearScheduleCache(period.schedule_id);

      const executionTime = Date.now() - startTime;
      debugLog('Time period deleted successfully', {
        periodId,
        scheduleId: period.schedule_id,
        executionTime
      });

      return true;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error deleting time period:', {
        error: error.message,
        periodId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Validate a schedule for conflicts and consistency
   * 
   * @param {string} scheduleId - UUID of the schedule to validate
   * @param {string} organizationId - UUID of the organization (for authorization)
   * @returns {Promise<Object>} Validation results with conflicts and warnings
   */
  async validateSchedule(scheduleId, organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Validating schedule', {
        scheduleId,
        organizationId
      });

      // Verify ownership
      await this._verifyScheduleOwnership(scheduleId, organizationId);

      // Get schedule with time periods
      const schedule = await this.getScheduleById(scheduleId, organizationId);
      
      // Build periods array for validation function
      const periods = schedule.time_periods.map(period => ({
        days_of_week: period.days_of_week,
        start_time: period.start_time,
        end_time: period.end_time,
        action_type: period.action_type
      }));

      // Use the PostgreSQL validation function
      const { data, error } = await this.supabase.rpc('validate_schedule_conflicts', {
        p_organization_id: organizationId,
        p_receptionist_config_id: schedule.receptionist_config_id,
        p_new_periods: JSON.stringify(periods)
      });

      if (error) {
        console.error('Database error validating schedule:', {
          error: error.message,
          scheduleId,
          organizationId
        });
        throw new Error(`Failed to validate schedule: ${error.message}`);
      }

      const validationResult = data[0] || { has_conflicts: false, conflict_details: [] };

      const executionTime = Date.now() - startTime;
      debugLog('Schedule validation completed', {
        scheduleId,
        hasConflicts: validationResult.has_conflicts,
        executionTime
      });

      return {
        isValid: !validationResult.has_conflicts,
        conflicts: validationResult.conflict_details || [],
        schedule_id: scheduleId
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error validating schedule:', {
        error: error.message,
        scheduleId,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Get analytics data for schedules within a date range
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {Object} dateRange - Date range for analytics
   * @param {string} dateRange.startDate - Start date (ISO string)
   * @param {string} dateRange.endDate - End date (ISO string)
   * @returns {Promise<Object>} Analytics data
   */
  async getScheduleAnalytics(organizationId, dateRange = {}) {
    const startTime = Date.now();
    
    try {
      debugLog('Getting schedule analytics', {
        organizationId,
        dateRange
      });

      // Default to last 30 days if no range provided
      const startDate = dateRange.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const endDate = dateRange.endDate || new Date().toISOString().split('T')[0];

      // Use the PostgreSQL analytics function
      const { data, error } = await this.supabase.rpc('get_schedule_analytics', {
        p_organization_id: organizationId,
        p_start_date: startDate,
        p_end_date: endDate
      });

      if (error) {
        console.error('Database error getting analytics:', {
          error: error.message,
          organizationId,
          dateRange
        });
        throw new Error(`Failed to get analytics: ${error.message}`);
      }

      const executionTime = Date.now() - startTime;
      debugLog('Analytics retrieved successfully', {
        organizationId,
        recordsReturned: data.length,
        executionTime
      });

      return {
        analytics: data || [],
        dateRange: { startDate, endDate },
        organization_id: organizationId,
        generated_at: new Date().toISOString()
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error getting analytics:', {
        error: error.message,
        organizationId,
        dateRange,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Preview routing decision for testing purposes
   * 
   * @param {string} receptionistConfigId - UUID of the receptionist config
   * @param {Date} testTime - Time to test routing for
   * @param {Object} callerInfo - Caller information for testing
   * @returns {Promise<Object>} Preview of routing decision
   */
  async previewRouting(receptionistConfigId, testTime, callerInfo = {}) {
    const startTime = Date.now();
    
    try {
      debugLog('Previewing routing', {
        receptionistConfigId,
        testTime: testTime.toISOString(),
        callerInfo
      });

      // Get routing action without logging the decision
      const routingAction = await this.getRoutingAction(receptionistConfigId, callerInfo, testTime);

      // Get additional context for preview
      const { data: receptionistData } = await this.supabase
        .from('receptionist_configs')
        .select(`
          id,
          organization_id,
          receptionist_name,
          timezone,
          after_hours_action
        `)
        .eq('id', receptionistConfigId)
        .single();

      const executionTime = Date.now() - startTime;
      debugLog('Routing preview completed', {
        receptionistConfigId,
        action: routingAction.actionType,
        executionTime
      });

      return {
        ...routingAction,
        receptionist_context: receptionistData || {},
        test_time: testTime.toISOString(),
        preview_generated_at: new Date().toISOString(),
        execution_time_ms: executionTime
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error previewing routing:', {
        error: error.message,
        receptionistConfigId,
        testTime: testTime.toISOString(),
        executionTime
      });
      throw error;
    }
  }

  /**
   * Create a schedule from template
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {string} receptionistConfigId - UUID of the receptionist config
   * @param {string} templateSlug - Template slug to use
   * @param {string} createdBy - User ID creating the schedule
   * @returns {Promise<Object>} Created schedule
   */
  async createScheduleFromTemplate(organizationId, receptionistConfigId, templateSlug, createdBy = null) {
    const startTime = Date.now();
    
    try {
      debugLog('Creating schedule from template', {
        organizationId,
        receptionistConfigId,
        templateSlug
      });

      // Use the PostgreSQL function to create default schedule
      const { data, error } = await this.supabase.rpc('create_default_schedule', {
        p_organization_id: organizationId,
        p_receptionist_config_id: receptionistConfigId,
        p_template_slug: templateSlug,
        p_created_by: createdBy
      });

      if (error) {
        console.error('Database error creating schedule from template:', {
          error: error.message,
          organizationId,
          templateSlug
        });
        throw new Error(`Failed to create schedule from template: ${error.message}`);
      }

      // Clear cache
      this._clearOrganizationCache(organizationId);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule created from template successfully', {
        scheduleId: data,
        templateSlug,
        executionTime
      });

      // Get the full schedule data to return
      const schedule = await this.getScheduleById(data, organizationId);

      return {
        success: true,
        schedule,
        schedule_id: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error creating schedule from template:', {
        error: error.message,
        organizationId,
        templateSlug,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Get available schedule templates
   * 
   * @param {string} organizationId - UUID of the organization
   * @returns {Promise<Array>} Available templates
   */
  async getScheduleTemplates(organizationId) {
    const startTime = Date.now();
    
    try {
      debugLog('Getting schedule templates', { organizationId });

      const { data, error } = await this.supabase
        .from('schedule_templates')
        .select('*')
        .or(`is_system_template.eq.true,organization_id.eq.${organizationId}`)
        .order('is_system_template', { ascending: false })
        .order('template_name');

      if (error) {
        console.error('Database error getting templates:', {
          error: error.message,
          organizationId
        });
        throw new Error(`Failed to get templates: ${error.message}`);
      }

      const executionTime = Date.now() - startTime;
      debugLog('Templates retrieved successfully', {
        organizationId,
        count: data.length,
        executionTime
      });

      return data || [];

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error getting templates:', {
        error: error.message,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  // Private helper methods

  /**
   * Log routing decision for analytics
   * @private
   */
  async _logRoutingDecision(organizationId, receptionistConfigId, routingAction, timestamp, callerInfo, responseTimeMs) {
    try {
      // Insert into routing analytics (non-blocking)
      await this.supabase
        .from('routing_decision_log')
        .insert({
          organization_id: organizationId,
          receptionist_config_id: receptionistConfigId,
          matched_schedule_id: routingAction.scheduleId || null,
          matched_period_id: routingAction.periodId || null,
          matched_exception_id: routingAction.exceptionId || null,
          decision_timestamp: timestamp.toISOString(),
          decision_reason: routingAction.source || 'unknown',
          action_taken: routingAction.actionType,
          action_config_used: routingAction.actionConfig || {},
          fallback_used: routingAction.is_fallback || false,
          decision_time_ms: responseTimeMs,
          caller_phone_number: callerInfo.phoneNumber || null,
          caller_timezone: callerInfo.timezone || null,
          created_at: new Date().toISOString()
        });
    } catch (error) {
      // Non-critical error - log but don't throw
      debugLog('Failed to log routing decision', {
        error: error.message,
        receptionistConfigId,
        routingAction
      });
    }
  }

  /**
   * Validate schedule data
   * @private
   */
  _validateScheduleData(scheduleData, isPartial = false) {
    const required = ['scheduleName', 'receptionistConfigId'];
    
    if (!isPartial) {
      for (const field of required) {
        if (!scheduleData[field]) {
          throw new Error(`Missing required field: ${field}`);
        }
      }
    }

    if (scheduleData.scheduleName && (scheduleData.scheduleName.length < 1 || scheduleData.scheduleName.length > 255)) {
      throw new Error('Schedule name must be between 1 and 255 characters');
    }

    if (scheduleData.priority !== undefined) {
      if (scheduleData.priority < 1 || scheduleData.priority > 10) {
        throw new Error('Priority must be between 1 and 10');
      }
    }

    if (scheduleData.scheduleType && !['custom', 'template', 'exception', 'holiday'].includes(scheduleData.scheduleType)) {
      throw new Error('Invalid schedule type');
    }
  }

  /**
   * Validate time period data
   * @private
   */
  _validateTimePeriodData(periodData, isPartial = false) {
    const required = ['daysOfWeek', 'startTime', 'endTime', 'actionType'];
    
    if (!isPartial) {
      for (const field of required) {
        if (periodData[field] === undefined || periodData[field] === null) {
          throw new Error(`Missing required field: ${field}`);
        }
      }
    }

    if (periodData.daysOfWeek !== undefined) {
      if (!Array.isArray(periodData.daysOfWeek) || periodData.daysOfWeek.length === 0) {
        throw new Error('daysOfWeek must be a non-empty array');
      }
      
      const validDays = periodData.daysOfWeek.every(day => day >= 1 && day <= 7);
      if (!validDays) {
        throw new Error('daysOfWeek must contain values between 1 (Monday) and 7 (Sunday)');
      }
    }

    if (periodData.startTime && !this._isValidTimeFormat(periodData.startTime)) {
      throw new Error('startTime must be in HH:MM:SS format');
    }

    if (periodData.endTime && !this._isValidTimeFormat(periodData.endTime)) {
      throw new Error('endTime must be in HH:MM:SS format');
    }

    if (periodData.actionType && !this._isValidActionType(periodData.actionType)) {
      throw new Error(`Invalid action type: ${periodData.actionType}`);
    }

    if (periodData.fallbackActionType && !this._isValidActionType(periodData.fallbackActionType)) {
      throw new Error(`Invalid fallback action type: ${periodData.fallbackActionType}`);
    }
  }

  /**
   * Check for time period conflicts
   * @private
   */
  async _checkTimePeriodConflicts(scheduleId, periodData) {
    const { data, error } = await this.supabase
      .from('schedule_time_periods')
      .select('*')
      .eq('schedule_id', scheduleId);

    if (error) {
      debugLog('Error checking conflicts', { error: error.message });
      return [];
    }

    return data.filter(period => {
      // Check if days overlap
      const daysOverlap = periodData.daysOfWeek.some(day => period.days_of_week.includes(day));
      if (!daysOverlap) return false;

      // Check if times overlap
      return this._timePeriodsOverlap(
        { start: periodData.startTime, end: periodData.endTime },
        { start: period.start_time, end: period.end_time }
      );
    });
  }

  /**
   * Check if two time periods overlap
   * @private
   */
  _timePeriodsOverlap(period1, period2) {
    const start1 = this._timeToMinutes(period1.start);
    const end1 = this._timeToMinutes(period1.end);
    const start2 = this._timeToMinutes(period2.start);
    const end2 = this._timeToMinutes(period2.end);

    return start1 < end2 && start2 < end1;
  }

  /**
   * Convert time string to minutes since midnight
   * @private
   */
  _timeToMinutes(timeString) {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Verify organization access
   * @private
   */
  async _verifyOrganizationAccess(organizationId) {
    const { data, error } = await this.supabase
      .from('organizations')
      .select('id')
      .eq('id', organizationId)
      .single();

    if (error || !data) {
      throw new Error('Organization not found or access denied');
    }
  }

  /**
   * Verify receptionist belongs to organization
   * @private
   */
  async _verifyReceptionistOwnership(receptionistConfigId, organizationId) {
    const { data, error } = await this.supabase
      .from('receptionist_configs')
      .select('organization_id')
      .eq('id', receptionistConfigId)
      .single();

    if (error || !data || data.organization_id !== organizationId) {
      throw new Error('Receptionist not found or access denied');
    }
  }

  /**
   * Verify schedule ownership
   * @private
   */
  async _verifyScheduleOwnership(scheduleId, organizationId) {
    const { data, error } = await this.supabase
      .from('receptionist_schedules')
      .select('organization_id')
      .eq('id', scheduleId)
      .single();

    if (error || !data || data.organization_id !== organizationId) {
      throw new Error('Schedule not found or access denied');
    }
  }

  /**
   * Verify time period ownership through schedule
   * @private
   */
  async _verifyTimePeriodOwnership(periodId, organizationId) {
    const { data, error } = await this.supabase
      .from('schedule_time_periods')
      .select('organization_id')
      .eq('id', periodId)
      .single();

    if (error || !data || data.organization_id !== organizationId) {
      throw new Error('Time period not found or access denied');
    }
  }

  /**
   * Validate time format (HH:MM:SS)
   * @private
   */
  _isValidTimeFormat(timeString) {
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
    return timeRegex.test(timeString);
  }

  /**
   * Validate action type against migration 034 enum
   * @private
   */
  _isValidActionType(action) {
    const validActions = [
      'ai_receptionist',
      'direct_transfer', 
      'voicemail',
      'message_hangup',
      'message_transfer',
      'ring_forward',
      'queue_hold',
      'conditional'
    ];
    return validActions.includes(action);
  }

  /**
   * Cache management methods
   * @private
   */
  _getFromCache(key) {
    const item = this.cache.get(key);
    if (!item) return null;
    
    if (Date.now() - item.timestamp > this.cacheTimeout) {
      this.cache.delete(key);
      return null;
    }
    
    return item.data;
  }

  _setCache(key, data) {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  _clearScheduleCache(scheduleId) {
    const keysToDelete = [];
    for (const key of this.cache.keys()) {
      if (key.includes(scheduleId)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.cache.delete(key));
  }

  _clearOrganizationCache(organizationId) {
    const keysToDelete = [];
    for (const key of this.cache.keys()) {
      if (key.includes(`schedules_${organizationId}`)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Health check method for monitoring
   */
  async healthCheck() {
    try {
      const { data, error } = await this.supabase
        .from('receptionist_schedules')
        .select('count')
        .limit(1);

      if (error) {
        throw new Error(`Database connectivity failed: ${error.message}`);
      }

      return {
        status: 'healthy',
        database_connected: true,
        cache_size: this.cache.size,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('Health check failed:', { error: error.message });
      return {
        status: 'unhealthy',
        database_connected: false,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Clear all cached data (for maintenance)
   */
  clearCache() {
    const size = this.cache.size;
    this.cache.clear();
    debugLog('Cache cleared', { previousSize: size });
    return { cleared: size };
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    const stats = {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      memory_usage_estimate: this.cache.size * 1024 // rough estimate
    };
    
    debugLog('Cache statistics requested', stats);
    return stats;
  }

  /**
   * Create schedule exception (holiday/special date)
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {Object} exceptionData - Exception configuration
   * @param {string} exceptionData.exceptionName - Name of the exception
   * @param {string} exceptionData.exceptionType - Type of exception
   * @param {string} exceptionData.exceptionDate - Date of exception (YYYY-MM-DD)
   * @param {string} exceptionData.receptionistConfigId - Receptionist config ID (optional, null for org-wide)
   * @param {string} exceptionData.actionType - Override action type
   * @param {Object} exceptionData.actionConfig - Override action config
   * @param {boolean} exceptionData.isRecurring - Whether exception recurs yearly
   * @param {number} exceptionData.priority - Exception priority
   * @param {string} createdBy - User creating the exception
   * @returns {Promise<Object>} Created exception
   */
  async createScheduleException(organizationId, exceptionData, createdBy = null) {
    const startTime = Date.now();
    
    try {
      debugLog('Creating schedule exception', {
        organizationId,
        exceptionName: exceptionData.exceptionName,
        exceptionDate: exceptionData.exceptionDate
      });

      // Validate required fields
      if (!exceptionData.exceptionName || !exceptionData.exceptionDate || !exceptionData.actionType) {
        throw new Error('Missing required fields: exceptionName, exceptionDate, actionType');
      }

      // Verify organization access
      await this._verifyOrganizationAccess(organizationId);

      // Verify receptionist ownership if specified
      if (exceptionData.receptionistConfigId) {
        await this._verifyReceptionistOwnership(exceptionData.receptionistConfigId, organizationId);
      }

      const { data, error } = await this.supabase
        .from('schedule_exceptions')
        .insert({
          organization_id: organizationId,
          receptionist_config_id: exceptionData.receptionistConfigId || null,
          exception_name: exceptionData.exceptionName,
          exception_type: exceptionData.exceptionType || 'holiday',
          exception_date: exceptionData.exceptionDate,
          is_recurring: exceptionData.isRecurring || false,
          recurrence_pattern: exceptionData.isRecurring ? 'yearly' : null,
          action_type: exceptionData.actionType,
          action_config: exceptionData.actionConfig || {},
          priority: exceptionData.priority || 1,
          is_active: true,
          created_by: createdBy,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) {
        console.error('Database error creating exception:', {
          error: error.message,
          organizationId,
          exceptionData
        });
        throw new Error(`Failed to create exception: ${error.message}`);
      }

      // Clear cache
      this._clearOrganizationCache(organizationId);

      const executionTime = Date.now() - startTime;
      debugLog('Schedule exception created successfully', {
        exceptionId: data.id,
        organizationId,
        executionTime
      });

      return {
        success: true,
        exception: data
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error creating schedule exception:', {
        error: error.message,
        organizationId,
        executionTime
      });
      throw error;
    }
  }

  /**
   * Get schedule exceptions for an organization
   * 
   * @param {string} organizationId - UUID of the organization
   * @param {Object} filters - Optional filters
   * @param {string} filters.receptionistConfigId - Filter by receptionist
   * @param {string} filters.exceptionType - Filter by exception type
   * @param {boolean} filters.isActive - Filter by active status
   * @param {string} filters.startDate - Filter exceptions from this date
   * @param {string} filters.endDate - Filter exceptions until this date
   * @returns {Promise<Array>} Array of schedule exceptions
   */
  async getScheduleExceptions(organizationId, filters = {}) {
    const startTime = Date.now();
    
    try {
      debugLog('Getting schedule exceptions', {
        organizationId,
        filters
      });

      let query = this.supabase
        .from('schedule_exceptions')
        .select('*')
        .eq('organization_id', organizationId)
        .order('exception_date', { ascending: true });

      // Apply filters
      if (filters.receptionistConfigId) {
        query = query.eq('receptionist_config_id', filters.receptionistConfigId);
      }

      if (filters.exceptionType) {
        query = query.eq('exception_type', filters.exceptionType);
      }

      if (filters.isActive !== undefined) {
        query = query.eq('is_active', filters.isActive);
      }

      if (filters.startDate) {
        query = query.gte('exception_date', filters.startDate);
      }

      if (filters.endDate) {
        query = query.lte('exception_date', filters.endDate);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Database error getting exceptions:', {
          error: error.message,
          organizationId,
          filters
        });
        throw new Error(`Failed to get exceptions: ${error.message}`);
      }

      const executionTime = Date.now() - startTime;
      debugLog('Schedule exceptions retrieved successfully', {
        organizationId,
        count: data.length,
        executionTime
      });

      return data || [];

    } catch (error) {
      const executionTime = Date.now() - startTime;
      console.error('Error getting schedule exceptions:', {
        error: error.message,
        organizationId,
        executionTime
      });
      throw error;
    }
  }
}

export default TimeBasedRoutingService;
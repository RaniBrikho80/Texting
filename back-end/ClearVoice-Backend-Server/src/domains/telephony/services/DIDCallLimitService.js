import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * DID Call Limit Service - Manages daily call limits for DIDs to prevent spam marking
 * Integrates with the did_daily_call_tracking table and organization settings
 */
class DIDCallLimitService {
    constructor(supabase = null) {
        // Initialize Supabase client
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
        
        // Cache for organization settings
        this.organizationSettingsCache = new Map();
        this.cacheExpiry = 5 * 60 * 1000; // 5 minutes
        
        // Cache for call count checks (shorter expiry for more accurate limits)
        this.callCountCache = new Map();
        this.callCountCacheExpiry = 30 * 1000; // 30 seconds
    }

    /**
     * Get organization DID call limit settings
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Settings object
     */
    async getOrganizationSettings(organizationId) {
        try {
            const cacheKey = organizationId;
            const cached = this.organizationSettingsCache.get(cacheKey);
            
            if (cached && (Date.now() - cached.timestamp) < this.cacheExpiry) {
                return cached.data;
            }

            const { data, error } = await this.supabase
                .from('organizations')
                .select('did_daily_call_limit, did_call_limit_enabled')
                .eq('id', organizationId)
                .single();

            if (error) {
                throw new Error(`Failed to get organization settings: ${error.message}`);
            }

            const settings = {
                dailyCallLimit: data?.did_daily_call_limit || 200,
                limitEnabled: data?.did_call_limit_enabled !== false
            };

            // Cache the result
            this.organizationSettingsCache.set(cacheKey, {
                data: settings,
                timestamp: Date.now()
            });

            return settings;
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get organization settings for ${organizationId}`, error);
            // Return defaults on error
            return {
                dailyCallLimit: 200,
                limitEnabled: true
            };
        }
    }

    /**
     * Check if a DID can make a call today
     * @param {string} phoneNumber - Phone number (DID) or organization ID
     * @param {string} organizationId - Organization ID (optional, for backward compatibility)
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<boolean>} Whether the DID can make a call
     */
    async canDIDMakeCall(phoneNumber, organizationId = null, callDate = null) {
        try {
            // Handle both old signature (organizationId, phoneNumberId) and new signature (phoneNumber, organizationId)
            let didNumber, orgId;
            
            // Detect signature based on parameter formats
            const isPhoneNumberFormat = phoneNumber && (
                phoneNumber.toString().startsWith('+') ||
                phoneNumber.toString().match(/^\d{10,15}$/)
            );
            const isUUIDFormat = (str) => str && str.toString().match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
            
            if (isPhoneNumberFormat && (!organizationId || isUUIDFormat(organizationId))) {
                // New signature: canDIDMakeCall(phoneNumber, organizationId)
                didNumber = phoneNumber;
                
                if (organizationId) {
                    // Organization ID provided
                    orgId = organizationId;
                } else {
                    // No organization ID, need to look it up
                    const { data: phoneData, error: phoneError } = await this.supabase
                        .from('phone_numbers')
                        .select('organization_id')
                        .eq('phone_number', didNumber)
                        .single();
                    
                    if (phoneError || !phoneData) {
                        logError('DIDCallLimitService', `Could not find organization for DID ${didNumber}`);
                        return true; // Allow call on error
                    }
                    
                    orgId = phoneData.organization_id;
                }
            } else if (isUUIDFormat(phoneNumber)) {
                // Old signature: canDIDMakeCall(organizationId, phoneNumberId)
                orgId = phoneNumber;
                const phoneNumberId = organizationId; // Second param is phoneNumberId in old signature
                
                // Get actual phone number from phone_numbers table
                const { data: phoneData, error: phoneError } = await this.supabase
                    .from('phone_numbers')
                    .select('phone_number')
                    .eq('id', phoneNumberId)
                    .single();
                
                if (phoneError || !phoneData) {
                    logError('DIDCallLimitService', `Could not find phone number for ID ${phoneNumberId}`);
                    return true; // Allow call on error
                }
                
                didNumber = phoneData.phone_number;
            } else {
                // Unable to determine signature, log error and allow call
                logError('DIDCallLimitService', `Unable to determine signature for canDIDMakeCall with params: ${phoneNumber}, ${organizationId}`);
                return true;
            }
            
            const date = callDate || new Date().toISOString().split('T')[0];
            
            // Check cache first for call count check
            const cacheKey = `${didNumber}:${date}`;
            const cached = this.callCountCache.get(cacheKey);
            
            if (cached && (Date.now() - cached.timestamp) < this.callCountCacheExpiry) {
                logDebug('DIDCallLimitService', `Using cached result for DID ${didNumber} on ${date}: ${cached.canMakeCall}`);
                return cached.canMakeCall;
            }
            
            logDebug('DIDCallLimitService', `Checking if DID ${didNumber} can make call on ${date}`);

            // Get organization settings
            const settings = await this.getOrganizationSettings(orgId);
            
            if (!settings.limitEnabled) {
                logDebug('DIDCallLimitService', `Call limits disabled for organization ${orgId}`);
                // Cache the result
                this.callCountCache.set(cacheKey, {
                    canMakeCall: true,
                    timestamp: Date.now()
                });
                return true;
            }

            // Get current call count
            const callCount = await this.getDIDCallCount(didNumber, date);
            const canMakeCall = callCount < settings.dailyCallLimit;

            // Cache the result
            this.callCountCache.set(cacheKey, {
                canMakeCall: canMakeCall,
                timestamp: Date.now()
            });

            logDebug('DIDCallLimitService', `DID ${didNumber} call count: ${callCount}/${settings.dailyCallLimit}, can make call: ${canMakeCall}`);
            return canMakeCall;
        } catch (error) {
            logError('DIDCallLimitService', `Failed to check DID call availability for ${phoneNumber}`, error);
            // On error, allow the call
            return true;
        }
    }

    /**
     * Increment the daily call count for a DID
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumberId - Phone number ID
     * @param {string} didNumber - DID number
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<number>} New call count for the day
     */
    async incrementDIDCallCount(organizationId, phoneNumberId, didNumber, callDate = null) {
        try {
            const date = callDate || new Date().toISOString().split('T')[0];
            
            logDebug('DIDCallLimitService', `Incrementing call count for DID ${didNumber} on ${date}`);

            const { data, error } = await this.supabase.rpc('increment_did_daily_calls', {
                p_organization_id: organizationId,
                p_phone_number_id: phoneNumberId,
                p_did_number: didNumber,
                p_call_date: date
            });

            if (error) {
                throw new Error(`Failed to increment DID call count: ${error.message}`);
            }

            const newCount = data;
            logInfo('DIDCallLimitService', `DID ${didNumber} call count incremented to ${newCount} on ${date}`);

            // Clear cache for this DID to ensure fresh data on next check
            const cacheKey = `${didNumber}:${date}`;
            this.callCountCache.delete(cacheKey);

            // Check if approaching limit and warn
            const settings = await this.getOrganizationSettings(organizationId);
            if (settings.limitEnabled && newCount >= settings.dailyCallLimit * 0.9) {
                logWarn('DIDCallLimitService', `DID ${didNumber} approaching daily limit: ${newCount}/${settings.dailyCallLimit}`);
            }

            return newCount;
        } catch (error) {
            logError('DIDCallLimitService', `Failed to increment DID call count for ${didNumber}`, error);
            throw error;
        }
    }

    /**
     * Get available DIDs for making calls (under daily limit)
     * @param {string} organizationId - Organization ID
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<Array>} Array of available DIDs with usage info
     */
    async getAvailableDIDsForCalling(organizationId, callDate = null) {
        try {
            const date = callDate || new Date().toISOString().split('T')[0];
            
            logDebug('DIDCallLimitService', `Getting available DIDs for organization ${organizationId} on ${date}`);

            // Get organization settings for call limits
            const settings = await this.getOrganizationSettings(organizationId);
            
            // Get all active DIDs for the organization
            const { data: allDIDs, error: didsError } = await this.supabase
                .from('phone_numbers')
                .select('id, phone_number, area_code')
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (didsError || !allDIDs || allDIDs.length === 0) {
                logDebug('DIDCallLimitService', `No active DIDs found for organization ${organizationId}`);
                return [];
            }

            // Get current call counts for all DIDs
            const didNumbers = allDIDs.map(did => did.phone_number);
            const { data: callCounts, error: countsError } = await this.supabase
                .from('did_daily_call_tracking')
                .select('did_number, call_count')
                .in('did_number', didNumbers)
                .eq('call_date', date);

            // Create a map of call counts
            const callCountMap = new Map();
            if (!countsError && callCounts) {
                callCounts.forEach(count => {
                    callCountMap.set(count.did_number, count.call_count || 0);
                });
            }

            // Build available DIDs with usage information
            const availableDIDs = allDIDs
                .map(did => {
                    const currentCalls = callCountMap.get(did.phone_number) || 0;
                    const remainingCalls = settings.dailyCallLimit - currentCalls;
                    
                    return {
                        phone_number_id: did.id,
                        did_number: did.phone_number,
                        area_code: did.area_code || did.phone_number.substring(2, 5),
                        current_calls: currentCalls,
                        daily_limit: settings.dailyCallLimit,
                        remaining_calls: remainingCalls
                    };
                })
                .filter(did => did.remaining_calls > 0); // Only DIDs that can still make calls

            logDebug('DIDCallLimitService', `Found ${availableDIDs.length} available DIDs for calling`);
            return availableDIDs;
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get available DIDs for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Get DID call usage statistics
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumberId - Phone number ID (optional)
     * @param {string} startDate - Start date in YYYY-MM-DD format (optional)
     * @param {string} endDate - End date in YYYY-MM-DD format (optional)
     * @returns {Promise<Array>} Array of usage statistics
     */
    async getDIDCallUsageStats(organizationId, phoneNumberId = null, startDate = null, endDate = null) {
        try {
            const start = startDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
            const end = endDate || new Date().toISOString().split('T')[0];

            logDebug('DIDCallLimitService', `Getting DID usage stats for organization ${organizationId} from ${start} to ${end}`);

            const { data, error } = await this.supabase.rpc('get_did_call_usage_stats', {
                p_organization_id: organizationId,
                p_phone_number_id: phoneNumberId,
                p_start_date: start,
                p_end_date: end
            });

            if (error) {
                throw new Error(`Failed to get DID usage stats: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get DID usage stats for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Select the best DID for making a call (least used, under limit)
     * @param {string} organizationId - Organization ID
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<Object|null>} Best DID to use or null if none available
     */
    async selectBestDIDForCall(organizationId, callDate = null) {
        try {
            const availableDIDs = await this.getAvailableDIDsForCalling(organizationId, callDate);
            
            if (!availableDIDs || availableDIDs.length === 0) {
                logWarn('DIDCallLimitService', `No available DIDs for calling in organization ${organizationId}`);
                return null;
            }

            // Sort by current call count (ascending) to use least-used DID first
            const sortedDIDs = availableDIDs.sort((a, b) => a.current_calls - b.current_calls);
            const bestDID = sortedDIDs[0];

            logInfo('DIDCallLimitService', `Selected DID ${bestDID.did_number} for calling (${bestDID.current_calls}/${bestDID.daily_limit} calls today)`);
            
            return {
                phoneNumberId: bestDID.phone_number_id,
                didNumber: bestDID.did_number,
                currentCalls: bestDID.current_calls,
                dailyLimit: bestDID.daily_limit,
                remainingCalls: bestDID.remaining_calls
            };
        } catch (error) {
            logError('DIDCallLimitService', `Failed to select best DID for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * HIGH-PERFORMANCE: Get optimized DID pool for area code with rotation
     * Target: <50ms response time for 3+ calls/second
     * @param {string} organizationId - Organization ID
     * @param {string} targetAreaCode - Target area code
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<Object|null>} Optimized DID selection result
     */
    async selectOptimalDIDForAreaCode(organizationId, targetAreaCode, callDate = null) {
        const startTime = Date.now();
        
        try {
            const date = callDate || new Date().toISOString().split('T')[0];
            
            logDebug('DIDCallLimitService', `🔄 Selecting optimal DID for area code ${targetAreaCode}`);
            
            // Use fallback method which now implements proper rotation
            const result = await this._fallbackDIDSelection(organizationId, targetAreaCode, date);
            
            if (!result) {
                logDebug('DIDCallLimitService', `No optimal DID found for area ${targetAreaCode} in org ${organizationId}`);
                return null;
            }

            const duration = Date.now() - startTime;
            
            logInfo('DIDCallLimitService', `⚡ Optimal DID selected: ${result.didNumber} (${duration}ms, ${result.currentCalls}/${result.dailyLimit} calls)`);
            
            return {
                ...result,
                selectionTime: duration
            };
            
        } catch (error) {
            const duration = Date.now() - startTime;
            logError('DIDCallLimitService', `Optimal DID selection failed (${duration}ms): ${error.message}`);
            
            // Fallback to standard method
            return await this._fallbackDIDSelection(organizationId, targetAreaCode, callDate);
        }
    }

    /**
     * HIGH-PERFORMANCE: Bulk verify multiple DIDs can make calls
     * @param {Array<string>} didNumbers - Array of DID numbers to check
     * @param {string} organizationId - Organization ID
     * @param {string} callDate - Date in YYYY-MM-DD format (optional, defaults to today)
     * @returns {Promise<Array>} Array of available DIDs with usage info
     */
    async bulkCheckDIDsAvailability(didNumbers, organizationId, callDate = null) {
        try {
            const date = callDate || new Date().toISOString().split('T')[0];
            
            // Use bulk RPC for high performance
            const { data, error } = await this.supabase.rpc('bulk_check_did_availability', {
                p_did_numbers: didNumbers,
                p_organization_id: organizationId,
                p_call_date: date
            });

            if (error) {
                logError('DIDCallLimitService', `Bulk availability check failed: ${error.message}`);
                // Fallback to individual checks
                return await this._individualAvailabilityChecks(didNumbers, organizationId, date);
            }

            logDebug('DIDCallLimitService', `Bulk checked ${didNumbers.length} DIDs, ${data?.length || 0} available`);
            return data || [];
            
        } catch (error) {
            logError('DIDCallLimitService', `Bulk availability check error: ${error.message}`);
            // Fallback to individual checks
            return await this._individualAvailabilityChecks(didNumbers, organizationId, callDate);
        }
    }

    /**
     * Fallback DID selection using direct database queries with proper rotation
     * @private
     */
    async _fallbackDIDSelection(organizationId, targetAreaCode, callDate) {
        try {
            const date = callDate || new Date().toISOString().split('T')[0];
            
            // Get organization settings for call limits
            const settings = await this.getOrganizationSettings(organizationId);
            
            // Get all active DIDs for the organization
            const { data: allDIDs, error: didsError } = await this.supabase
                .from('phone_numbers')
                .select('id, phone_number, area_code')
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (didsError || !allDIDs || allDIDs.length === 0) {
                logDebug('DIDCallLimitService', `No active DIDs found for organization ${organizationId}`);
                return null;
            }

            // Get current call counts for all DIDs
            const didNumbers = allDIDs.map(did => did.phone_number);
            const { data: callCounts, error: countsError } = await this.supabase
                .from('did_daily_call_tracking')
                .select('did_number, call_count')
                .in('did_number', didNumbers)
                .eq('call_date', date);

            // Create a map of call counts
            const callCountMap = new Map();
            if (!countsError && callCounts) {
                callCounts.forEach(count => {
                    callCountMap.set(count.did_number, count.call_count || 0);
                });
            }

            // Build available DIDs with usage information
            const availableDIDs = allDIDs
                .map(did => {
                    const currentCalls = callCountMap.get(did.phone_number) || 0;
                    const remainingCalls = settings.dailyCallLimit - currentCalls;
                    
                    return {
                        phoneNumberId: did.id,
                        didNumber: did.phone_number,
                        areaCode: did.area_code || did.phone_number.substring(2, 5),
                        currentCalls: currentCalls,
                        dailyLimit: settings.dailyCallLimit,
                        remainingCalls: remainingCalls,
                        isMatchingAreaCode: (did.area_code || did.phone_number.substring(2, 5)) === targetAreaCode
                    };
                })
                .filter(did => did.remainingCalls > 0); // Only DIDs that can still make calls

            if (availableDIDs.length === 0) {
                logWarn('DIDCallLimitService', `All DIDs at daily limit for organization ${organizationId}`);
                return null;
            }

            // ROTATION STRATEGY: Prefer matching area code, then rotate by least used
            const matchingAreaDIDs = availableDIDs.filter(did => did.isMatchingAreaCode);
            const didsToChooseFrom = matchingAreaDIDs.length > 0 ? matchingAreaDIDs : availableDIDs;
            
            // Sort by current calls (ascending) for proper rotation - least used first
            const sortedDIDs = didsToChooseFrom.sort((a, b) => {
                // Primary sort: current calls (least used first)
                if (a.currentCalls !== b.currentCalls) {
                    return a.currentCalls - b.currentCalls;
                }
                // Secondary sort: phone number for deterministic ordering
                return a.didNumber.localeCompare(b.didNumber);
            });

            const selectedDID = sortedDIDs[0];
            
            logInfo('DIDCallLimitService', `✅ Fallback DID selected: ${selectedDID.didNumber} (${selectedDID.currentCalls}/${selectedDID.dailyLimit} calls, area: ${selectedDID.areaCode})`);
            
            return {
                ...selectedDID,
                selectionTime: 0
            };
            
        } catch (error) {
            logError('DIDCallLimitService', `Fallback DID selection failed: ${error.message}`);
            return null;
        }
    }

    /**
     * Fallback individual availability checks
     * @private
     */
    async _individualAvailabilityChecks(didNumbers, organizationId, callDate) {
        const results = [];
        
        for (const didNumber of didNumbers) {
            try {
                const canCall = await this.canDIDMakeCall(didNumber, organizationId, callDate);
                if (canCall) {
                    const callCount = await this.getDIDCallCount(didNumber, callDate);
                    const settings = await this.getOrganizationSettings(organizationId);
                    
                    results.push({
                        did_number: didNumber,
                        current_calls: callCount,
                        daily_limit: settings.dailyCallLimit,
                        remaining_calls: settings.dailyCallLimit - callCount
                    });
                }
            } catch (error) {
                logWarn('DIDCallLimitService', `Individual check failed for ${didNumber}: ${error.message}`);
            }
        }
        
        return results;
    }

    /**
     * Get DID call count for a specific date
     * @param {string} phoneNumber - Phone number (DID)
     * @param {Date|string} date - Date to check (defaults to today)
     * @returns {Promise<number>} Call count for the date
     */
    async getDIDCallCount(phoneNumber, date = null) {
        try {
            const targetDate = date ? (date instanceof Date ? date : new Date(date)) : new Date();
            const dateStr = targetDate.toISOString().split('T')[0];
            
            const { data, error } = await this.supabase
                .from('did_daily_call_tracking')
                .select('call_count')
                .eq('did_number', phoneNumber)
                .eq('call_date', dateStr)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
                throw new Error(`Failed to get DID call count: ${error.message}`);
            }

            return data?.call_count || 0;
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get call count for DID ${phoneNumber}`, error);
            return 0; // Return 0 on error to be safe
        }
    }

    /**
     * Get organization call limit settings (formatted for API response)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Settings object
     */
    async getOrganizationCallLimitSettings(organizationId) {
        try {
            const settings = await this.getOrganizationSettings(organizationId);
            
            return {
                daily_call_limit: settings.dailyCallLimit,
                call_limit_enabled: settings.limitEnabled,
                organization_id: organizationId
            };
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get call limit settings for ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Update organization call limit settings
     * @param {string} organizationId - Organization ID
     * @param {Object} settings - Settings to update
     * @param {number} settings.daily_call_limit - Daily call limit
     * @param {boolean} settings.call_limit_enabled - Whether call limits are enabled
     * @returns {Promise<Object>} Updated settings
     */
    async updateOrganizationCallLimitSettings(organizationId, settings) {
        try {
            const updateData = {};
            
            if (settings.daily_call_limit !== undefined) {
                updateData.did_daily_call_limit = settings.daily_call_limit;
            }
            
            if (settings.call_limit_enabled !== undefined) {
                updateData.did_call_limit_enabled = settings.call_limit_enabled;
            }

            const { data, error } = await this.supabase
                .from('organizations')
                .update(updateData)
                .eq('id', organizationId)
                .select('did_daily_call_limit, did_call_limit_enabled')
                .single();

            if (error) {
                throw new Error(`Failed to update organization settings: ${error.message}`);
            }

            // Clear cache for this organization
            this.clearCache(organizationId);

            logInfo('DIDCallLimitService', `Updated call limit settings for organization ${organizationId}`, updateData);

            return {
                daily_call_limit: data.did_daily_call_limit,
                call_limit_enabled: data.did_call_limit_enabled,
                organization_id: organizationId
            };
        } catch (error) {
            logError('DIDCallLimitService', `Failed to update call limit settings for ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Get DID call history for an organization
     * @param {string} organizationId - Organization ID
     * @param {number} days - Number of days to look back (default 7)
     * @param {string} phoneNumber - Optional phone number filter
     * @returns {Promise<Array>} Call history data
     */
    async getDIDCallHistory(organizationId, days = 7, phoneNumber = null) {
        try {
            const endDate = new Date();
            const startDate = new Date(endDate.getTime() - (days * 24 * 60 * 60 * 1000));
            
            let query = this.supabase
                .from('did_daily_call_tracking')
                .select(`
                    call_date,
                    did_number,
                    call_count,
                    phone_numbers!inner(
                        organization_id,
                        area_code
                    )
                `)
                .eq('phone_numbers.organization_id', organizationId)
                .gte('call_date', startDate.toISOString().split('T')[0])
                .lte('call_date', endDate.toISOString().split('T')[0])
                .order('call_date', { ascending: false })
                .order('call_count', { ascending: false });

            if (phoneNumber) {
                query = query.eq('did_number', phoneNumber);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error(`Failed to get DID call history: ${error.message}`);
            }

            // Format the response
            const history = (data || []).map(record => ({
                date: record.call_date,
                phone_number: record.did_number,
                area_code: record.phone_numbers?.area_code,
                call_count: record.call_count
            }));

            // Group by date for summary
            const dailySummary = {};
            history.forEach(record => {
                if (!dailySummary[record.date]) {
                    dailySummary[record.date] = {
                        date: record.date,
                        total_calls: 0,
                        active_dids: 0,
                        dids: []
                    };
                }
                dailySummary[record.date].total_calls += record.call_count;
                dailySummary[record.date].active_dids += 1;
                dailySummary[record.date].dids.push({
                    phone_number: record.phone_number,
                    area_code: record.area_code,
                    call_count: record.call_count
                });
            });

            return {
                period: {
                    start_date: startDate.toISOString().split('T')[0],
                    end_date: endDate.toISOString().split('T')[0],
                    days: days
                },
                daily_summary: Object.values(dailySummary),
                detailed_records: history
            };
        } catch (error) {
            logError('DIDCallLimitService', `Failed to get DID call history for ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Clear organization settings cache
     * @param {string} organizationId - Organization ID (optional, clears all if not provided)
     */
    clearCache(organizationId = null) {
        if (organizationId) {
            this.organizationSettingsCache.delete(organizationId);
        } else {
            this.organizationSettingsCache.clear();
        }
        logDebug('DIDCallLimitService', `Cache cleared for organization ${organizationId || 'all'}`);
    }
}

export default DIDCallLimitService;
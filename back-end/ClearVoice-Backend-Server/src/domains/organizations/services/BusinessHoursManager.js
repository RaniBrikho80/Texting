/**
 * Business Hours Manager
 * Manages organization business hours, holidays, and time-based availability
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import moment from 'moment-timezone';

// Validate required environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

class BusinessHoursManager {
    constructor() {
        this.hoursCache = new Map();
        this.cacheExpiry = 300000; // 5 minutes cache
    }

    /**
     * Get business hours configuration for an organization
     * @param {number} organizationId - Organization ID
     * @returns {Object|null} - Business hours configuration
     */
    async getBusinessHours(organizationId) {
        try {
            // Check cache first
            const cacheKey = `hours_${organizationId}`;
            const cached = this.hoursCache.get(cacheKey);
            if (cached && cached.expiry > Date.now()) {
                return cached.data;
            }

            const { data, error } = await supabase
                .from('business_hours')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw error;
            }

            // Cache the result
            if (data) {
                this.hoursCache.set(cacheKey, {
                    data: data,
                    expiry: Date.now() + this.cacheExpiry
                });
            }

            return data;
        } catch (error) {
            logError(`Error getting business hours for org ${organizationId}:`, error);
            return null;
        }
    }

    /**
     * Check if business is currently open
     * @param {number} organizationId - Organization ID
     * @param {Date} [checkTime] - Time to check (defaults to now)
     * @returns {Object} - { isOpen: boolean, message: string, nextChange: Date }
     */
    async isBusinessOpen(organizationId, checkTime = new Date()) {
        try {
            const businessHours = await this.getBusinessHours(organizationId);
            
            if (!businessHours) {
                // No business hours configured - assume always open
                return {
                    isOpen: true,
                    message: "We're available to help you.",
                    nextChange: null
                };
            }

            const timezone = businessHours.timezone || 'America/New_York';
            const localTime = moment(checkTime).tz(timezone);
            const dayOfWeek = localTime.format('dddd').toLowerCase();
            const currentTime = localTime.format('HH:mm');

            // Check if it's a holiday
            const holiday = await this.checkHoliday(organizationId, localTime.toDate());
            if (holiday) {
                return {
                    isOpen: false,
                    message: `We're closed today for ${holiday.name}. We'll be back ${this.getNextOpenTime(businessHours, localTime)}.`,
                    nextChange: this.calculateNextOpenTime(businessHours, localTime),
                    reason: 'holiday',
                    holiday: holiday
                };
            }

            // Get hours for current day
            const todayHours = businessHours.hours[dayOfWeek];
            if (!todayHours || !todayHours.open) {
                return {
                    isOpen: false,
                    message: `We're closed on ${dayOfWeek}s. We'll be back ${this.getNextOpenTime(businessHours, localTime)}.`,
                    nextChange: this.calculateNextOpenTime(businessHours, localTime),
                    reason: 'closed_day'
                };
            }

            // Check if within business hours
            const openTime = todayHours.open_time;
            const closeTime = todayHours.close_time;

            if (currentTime >= openTime && currentTime < closeTime) {
                // Check for lunch break
                if (todayHours.lunch_break && todayHours.lunch_start && todayHours.lunch_end) {
                    if (currentTime >= todayHours.lunch_start && currentTime < todayHours.lunch_end) {
                        return {
                            isOpen: false,
                            message: `We're currently on lunch break. We'll be back at ${todayHours.lunch_end}.`,
                            nextChange: this.parseTimeToDate(todayHours.lunch_end, localTime),
                            reason: 'lunch_break'
                        };
                    }
                }

                // Business is open
                const closeDateTime = this.parseTimeToDate(closeTime, localTime);
                return {
                    isOpen: true,
                    message: `We're open until ${closeTime} ${timezone} today.`,
                    nextChange: closeDateTime,
                    currentTime: currentTime,
                    timezone: timezone
                };
            } else if (currentTime < openTime) {
                // Before opening time
                const openDateTime = this.parseTimeToDate(openTime, localTime);
                return {
                    isOpen: false,
                    message: `We're currently closed. We'll open at ${openTime} ${timezone} today.`,
                    nextChange: openDateTime,
                    reason: 'before_hours'
                };
            } else {
                // After closing time
                return {
                    isOpen: false,
                    message: `We're closed for the day. We'll be back ${this.getNextOpenTime(businessHours, localTime)}.`,
                    nextChange: this.calculateNextOpenTime(businessHours, localTime),
                    reason: 'after_hours'
                };
            }
        } catch (error) {
            logError('Error checking business hours:', error);
            // On error, assume open
            return {
                isOpen: true,
                message: "We're available to help you.",
                nextChange: null,
                error: true
            };
        }
    }

    /**
     * Check if a specific date is a holiday
     * @param {number} organizationId - Organization ID
     * @param {Date} date - Date to check
     * @returns {Object|null} - Holiday info or null
     */
    async checkHoliday(organizationId, date) {
        try {
            const dateStr = moment(date).format('YYYY-MM-DD');
            
            const { data, error } = await supabase
                .from('business_holidays')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('date', dateStr)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw error;
            }

            return data;
        } catch (error) {
            logError('Error checking holiday:', error);
            return null;
        }
    }

    /**
     * Get formatted business hours for display
     * @param {number} organizationId - Organization ID
     * @returns {Object} - Formatted hours by day
     */
    async getFormattedBusinessHours(organizationId) {
        try {
            const businessHours = await this.getBusinessHours(organizationId);
            if (!businessHours) {
                return null;
            }

            const formatted = {};
            const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

            for (const day of daysOfWeek) {
                const dayHours = businessHours.hours[day];
                if (!dayHours || !dayHours.open) {
                    formatted[day] = 'Closed';
                } else {
                    let hours = `${this.formatTime(dayHours.open_time)} - ${this.formatTime(dayHours.close_time)}`;
                    if (dayHours.lunch_break && dayHours.lunch_start && dayHours.lunch_end) {
                        hours += ` (Lunch: ${this.formatTime(dayHours.lunch_start)} - ${this.formatTime(dayHours.lunch_end)})`;
                    }
                    formatted[day] = hours;
                }
            }

            return {
                hours: formatted,
                timezone: businessHours.timezone || 'America/New_York',
                special_message: businessHours.special_message
            };
        } catch (error) {
            logError('Error formatting business hours:', error);
            return null;
        }
    }

    /**
     * Update business hours for an organization
     * @param {number} organizationId - Organization ID
     * @param {Object} hoursData - Business hours data
     * @returns {Object} - Updated business hours
     */
    async updateBusinessHours(organizationId, hoursData) {
        try {
            // Validate hours data
            const validation = this.validateBusinessHours(hoursData);
            if (!validation.isValid) {
                throw new Error(`Invalid business hours: ${validation.errors.join(', ')}`);
            }

            // Check if hours already exist
            const existing = await this.getBusinessHours(organizationId);
            
            let result;
            if (existing) {
                // Update existing
                const { data, error } = await supabase
                    .from('business_hours')
                    .update({
                        hours: hoursData.hours,
                        timezone: hoursData.timezone,
                        special_message: hoursData.special_message,
                        updated_at: new Date().toISOString()
                    })
                    .eq('organization_id', organizationId)
                    .select()
                    .single();

                if (error) throw error;
                result = data;
            } else {
                // Create new
                const { data, error } = await supabase
                    .from('business_hours')
                    .insert({
                        organization_id: organizationId,
                        hours: hoursData.hours,
                        timezone: hoursData.timezone || 'America/New_York',
                        special_message: hoursData.special_message,
                        is_active: true,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    })
                    .select()
                    .single();

                if (error) throw error;
                result = data;
            }

            // Clear cache
            this.clearOrganizationCache(organizationId);

            logInfo(`Updated business hours for organization ${organizationId}`);
            return result;
        } catch (error) {
            logError('Error updating business hours:', error);
            throw error;
        }
    }

    /**
     * Add a holiday for an organization
     * @param {number} organizationId - Organization ID
     * @param {Object} holidayData - Holiday data
     * @returns {Object} - Created holiday
     */
    async addHoliday(organizationId, holidayData) {
        try {
            const { date, name, recurring = false } = holidayData;

            const { data, error } = await supabase
                .from('business_holidays')
                .insert({
                    organization_id: organizationId,
                    date: moment(date).format('YYYY-MM-DD'),
                    name: name,
                    recurring: recurring,
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (error) throw error;

            logInfo(`Added holiday ${name} for organization ${organizationId}`);
            return data;
        } catch (error) {
            logError('Error adding holiday:', error);
            throw error;
        }
    }

    /**
     * Get upcoming holidays for an organization
     * @param {number} organizationId - Organization ID
     * @param {number} days - Number of days ahead to check
     * @returns {Array} - Array of upcoming holidays
     */
    async getUpcomingHolidays(organizationId, days = 30) {
        try {
            const startDate = moment().format('YYYY-MM-DD');
            const endDate = moment().add(days, 'days').format('YYYY-MM-DD');

            const { data, error } = await supabase
                .from('business_holidays')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('date', startDate)
                .lte('date', endDate)
                .order('date', { ascending: true });

            if (error) throw error;

            return data || [];
        } catch (error) {
            logError('Error getting upcoming holidays:', error);
            return [];
        }
    }

    /**
     * Validate business hours data
     * @param {Object} hoursData - Hours data to validate
     * @returns {Object} - Validation result
     */
    validateBusinessHours(hoursData) {
        const errors = [];

        if (!hoursData.hours || typeof hoursData.hours !== 'object') {
            errors.push('Hours object is required');
            return { isValid: false, errors };
        }

        const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

        for (const day of daysOfWeek) {
            const dayHours = hoursData.hours[day];
            if (dayHours && dayHours.open) {
                if (!dayHours.open_time || !timeRegex.test(dayHours.open_time)) {
                    errors.push(`Invalid open time for ${day}`);
                }
                if (!dayHours.close_time || !timeRegex.test(dayHours.close_time)) {
                    errors.push(`Invalid close time for ${day}`);
                }
                if (dayHours.lunch_break) {
                    if (!dayHours.lunch_start || !timeRegex.test(dayHours.lunch_start)) {
                        errors.push(`Invalid lunch start time for ${day}`);
                    }
                    if (!dayHours.lunch_end || !timeRegex.test(dayHours.lunch_end)) {
                        errors.push(`Invalid lunch end time for ${day}`);
                    }
                }
            }
        }

        if (hoursData.timezone && !moment.tz.names().includes(hoursData.timezone)) {
            errors.push('Invalid timezone');
        }

        return {
            isValid: errors.length === 0,
            errors: errors
        };
    }

    /**
     * Helper: Format time for display
     * @param {string} time - Time in HH:mm format
     * @returns {string} - Formatted time
     */
    formatTime(time) {
        return moment(time, 'HH:mm').format('h:mm A');
    }

    /**
     * Helper: Parse time string to date
     * @param {string} timeStr - Time string (HH:mm)
     * @param {moment} baseDate - Base date
     * @returns {Date} - Date object
     */
    parseTimeToDate(timeStr, baseDate) {
        const [hours, minutes] = timeStr.split(':');
        return baseDate.clone()
            .hours(parseInt(hours))
            .minutes(parseInt(minutes))
            .seconds(0)
            .toDate();
    }

    /**
     * Helper: Get next open time description
     * @param {Object} businessHours - Business hours config
     * @param {moment} currentTime - Current time
     * @returns {string} - Description of next open time
     */
    getNextOpenTime(businessHours, currentTime) {
        const nextOpen = this.calculateNextOpenTime(businessHours, currentTime);
        if (!nextOpen) {
            return "soon";
        }

        const nextOpenMoment = moment(nextOpen);
        const daysDiff = nextOpenMoment.diff(currentTime, 'days');

        if (daysDiff === 0) {
            return `today at ${nextOpenMoment.format('h:mm A')}`;
        } else if (daysDiff === 1) {
            return `tomorrow at ${nextOpenMoment.format('h:mm A')}`;
        } else {
            return `on ${nextOpenMoment.format('dddd')} at ${nextOpenMoment.format('h:mm A')}`;
        }
    }

    /**
     * Helper: Calculate next open time
     * @param {Object} businessHours - Business hours config
     * @param {moment} currentTime - Current time
     * @returns {Date|null} - Next open time
     */
    calculateNextOpenTime(businessHours, currentTime) {
        const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        let checkTime = currentTime.clone();

        // Check up to 7 days ahead
        for (let i = 0; i < 7; i++) {
            checkTime.add(i === 0 ? 0 : 1, 'day');
            checkTime.hours(0).minutes(0).seconds(0);
            
            const dayName = daysOfWeek[checkTime.day()];
            const dayHours = businessHours.hours[dayName];

            if (dayHours && dayHours.open) {
                const openTime = this.parseTimeToDate(dayHours.open_time, checkTime);
                
                // If this is today and we haven't passed opening time yet
                if (i === 0 && moment(openTime).isAfter(currentTime)) {
                    return openTime;
                }
                // If this is a future day
                else if (i > 0) {
                    return openTime;
                }
            }
        }

        return null;
    }

    /**
     * Clear cache for an organization
     * @param {number} organizationId - Organization ID
     */
    clearOrganizationCache(organizationId) {
        const cacheKey = `hours_${organizationId}`;
        this.hoursCache.delete(cacheKey);
        logInfo(`Cleared business hours cache for organization ${organizationId}`);
    }

    /**
     * Clear entire cache
     */
    clearCache() {
        this.hoursCache.clear();
        logInfo('Business hours cache cleared');
    }
}

// Export singleton instance
const businessHoursManager = new BusinessHoursManager();
export default businessHoursManager;
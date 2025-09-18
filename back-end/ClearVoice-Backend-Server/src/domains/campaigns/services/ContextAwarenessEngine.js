import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * Context Awareness Engine - Provides comprehensive context for AI receptionists
 * Handles time, business, call, location, seasonal, and organization awareness
 */
class ContextAwarenessEngine {
    constructor() {
        // Initialize Supabase client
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

        // Cache for receptionist configs to avoid repeated DB calls
        this.configCache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes

        // US Federal Holidays (basic set)
        this.federalHolidays = {
            '2025': [
                { date: '2025-01-01', name: 'New Year\'s Day' },
                { date: '2025-01-20', name: 'Martin Luther King Jr. Day' },
                { date: '2025-02-17', name: 'Presidents\' Day' },
                { date: '2025-05-26', name: 'Memorial Day' },
                { date: '2025-06-19', name: 'Juneteenth' },
                { date: '2025-07-04', name: 'Independence Day' },
                { date: '2025-09-01', name: 'Labor Day' },
                { date: '2025-10-13', name: 'Columbus Day' },
                { date: '2025-11-11', name: 'Veterans Day' },
                { date: '2025-11-27', name: 'Thanksgiving Day' },
                { date: '2025-12-25', name: 'Christmas Day' }
            ],
            '2026': [
                { date: '2026-01-01', name: 'New Year\'s Day' },
                { date: '2026-01-19', name: 'Martin Luther King Jr. Day' },
                { date: '2026-02-16', name: 'Presidents\' Day' },
                { date: '2026-05-25', name: 'Memorial Day' },
                { date: '2026-06-19', name: 'Juneteenth' },
                { date: '2026-07-04', name: 'Independence Day' },
                { date: '2026-09-07', name: 'Labor Day' },
                { date: '2026-10-12', name: 'Columbus Day' },
                { date: '2026-11-11', name: 'Veterans Day' },
                { date: '2026-11-26', name: 'Thanksgiving Day' },
                { date: '2026-12-25', name: 'Christmas Day' }
            ]
        };

        // Extensible context providers
        this.contextProviders = new Map();
        this.registerDefaultProviders();
    }

    /**
     * Register default context providers
     */
    registerDefaultProviders() {
        // Time provider
        this.contextProviders.set('time', async (params) => this.getTimeContext(params));
        
        // Business provider
        this.contextProviders.set('business', async (params) => this.getBusinessContext(params));
        
        // Call provider
        this.contextProviders.set('call', async (params) => this.getCallContext(params));
        
        // Organization provider
        this.contextProviders.set('organization', async (params) => this.getOrganizationContext(params));
        
        // Season provider
        this.contextProviders.set('seasonal', async (params) => this.getSeasonalContext(params));
        
        // Location provider
        this.contextProviders.set('location', async (params) => this.getLocationContext(params));
    }

    /**
     * Register a custom context provider
     * @param {string} name - Provider name
     * @param {Function} provider - Provider function that returns context data
     */
    registerContextProvider(name, provider) {
        logInfo(`[ContextAwarenessEngine] Registering custom context provider: ${name}`);
        this.contextProviders.set(name, provider);
    }

    /**
     * Get comprehensive context for the AI receptionist
     * @param {Object} params - Parameters including agentId, callId, etc.
     * @returns {Promise<Object>} Comprehensive context object
     */
    async getCurrentContext(params = {}) {
        try {
            logDebug('[ContextAwarenessEngine] Getting current context', params);

            const context = {
                timestamp: new Date().toISOString(),
                providers: {}
            };

            // Execute all context providers in parallel
            const providerPromises = Array.from(this.contextProviders.entries()).map(
                async ([name, provider]) => {
                    try {
                        context.providers[name] = await provider(params);
                    } catch (error) {
                        logError(`[ContextAwarenessEngine] Error in provider ${name}:`, error);
                        context.providers[name] = { error: error.message };
                    }
                }
            );

            await Promise.all(providerPromises);

            // Add summary context
            context.summary = this.generateContextSummary(context.providers);

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting current context:', error);
            throw error;
        }
    }

    /**
     * Get time-related context
     * @param {Object} params - Parameters including timezone
     * @returns {Promise<Object>} Time context
     */
    async getTimeContext(params = {}) {
        try {
            const config = await this.getReceptionistConfig(params.agentId);
            const timezone = params.timezone || config?.timezone || 'America/New_York';
            
            // Get current time in specified timezone
            const now = new Date();
            const localTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
            
            const context = {
                utc: now.toISOString(),
                local: localTime.toISOString(),
                timezone: timezone,
                date: localTime.toISOString().split('T')[0],
                time: localTime.toTimeString().split(' ')[0],
                dayOfWeek: localTime.toLocaleDateString('en-US', { weekday: 'long' }),
                dayOfWeekShort: localTime.toLocaleDateString('en-US', { weekday: 'short' }),
                month: localTime.toLocaleDateString('en-US', { month: 'long' }),
                year: localTime.getFullYear(),
                hour: localTime.getHours(),
                minute: localTime.getMinutes(),
                period: this.getTimeOfDayPeriod(localTime.getHours()),
                isWeekend: localTime.getDay() === 0 || localTime.getDay() === 6,
                isWeekday: localTime.getDay() > 0 && localTime.getDay() < 6
            };

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting time context:', error);
            throw error;
        }
    }

    /**
     * Get business-related context
     * @param {Object} params - Parameters including agentId
     * @returns {Promise<Object>} Business context
     */
    async getBusinessContext(params = {}) {
        try {
            const config = await this.getReceptionistConfig(params.agentId);
            const timeContext = await this.getTimeContext(params);
            
            const isOpen = await this.isBusinessHours(params.agentId);
            const nextBusinessDay = await this.getNextBusinessDay(params.agentId);
            const currentHoliday = this.getCurrentHoliday(timeContext.date);
            
            const context = {
                isOpen: isOpen,
                businessHours: config?.business_hours || {},
                afterHoursAction: config?.after_hours_action || 'voicemail',
                nextBusinessDay: nextBusinessDay,
                isHoliday: currentHoliday !== null,
                holiday: currentHoliday,
                businessName: config?.business_name || 'the business',
                industryType: config?.industry_type || 'general'
            };

            // Add time until next opening/closing
            if (isOpen) {
                context.closingTime = this.getClosingTime(config?.business_hours, timeContext);
                context.timeUntilClose = this.getTimeUntil(context.closingTime, timeContext);
            } else {
                context.openingTime = this.getNextOpeningTime(config?.business_hours, timeContext);
                context.timeUntilOpen = this.getTimeUntil(context.openingTime, timeContext);
            }

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting business context:', error);
            throw error;
        }
    }

    /**
     * Get call-related context
     * @param {Object} params - Parameters including callId
     * @returns {Promise<Object>} Call context
     */
    async getCallContext(params = {}) {
        try {
            const context = {
                callId: params.callId,
                callStartTime: params.callStartTime,
                duration: params.callStartTime ? 
                    Math.floor((Date.now() - new Date(params.callStartTime).getTime()) / 1000) : 0,
                callerNumber: params.callerNumber,
                isFirstTimeCalller: true, // Default, would check call history
                previousInteractions: 0 // Default, would check call history
            };

            // If we have a caller number, check for previous interactions
            if (params.callerNumber && params.agentId) {
                const previousCalls = await this.getPreviousInteractions(
                    params.callerNumber,
                    params.agentId
                );
                context.isFirstTimeCalller = previousCalls.length === 0;
                context.previousInteractions = previousCalls.length;
                context.lastCallDate = previousCalls[0]?.created_at || null;
            }

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting call context:', error);
            throw error;
        }
    }

    /**
     * Get organization-related context
     * @param {Object} params - Parameters including organizationId
     * @returns {Promise<Object>} Organization context
     */
    async getOrganizationContext(params = {}) {
        try {
            const config = await this.getReceptionistConfig(params.agentId);
            
            const context = {
                organizationId: params.organizationId || config?.organization_id,
                businessName: config?.business_name || 'the organization',
                industryType: config?.industry_type || 'general',
                receptionistName: config?.receptionist_name || 'the receptionist',
                voicePersona: config?.voice_persona || 'professional and friendly',
                formalityLevel: config?.formality_level || 5,
                smallTalkMode: config?.small_talk_mode || 'balanced',
                complianceSettings: config?.compliance_settings || {},
                emergencyKeywords: config?.emergency_keywords || [],
                emergencyTransferNumber: config?.emergency_transfer_number
            };

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting organization context:', error);
            throw error;
        }
    }

    /**
     * Get seasonal context
     * @param {Object} params - Parameters
     * @returns {Promise<Object>} Seasonal context
     */
    async getSeasonalContext(params = {}) {
        try {
            const timeContext = await this.getTimeContext(params);
            const month = new Date(timeContext.local).getMonth();
            
            let season;
            if (month >= 2 && month <= 4) season = 'spring';
            else if (month >= 5 && month <= 7) season = 'summer';
            else if (month >= 8 && month <= 10) season = 'fall';
            else season = 'winter';

            const context = {
                currentSeason: season,
                seasonalEvents: this.getSeasonalEvents(month),
                upcomingHolidays: this.getUpcomingHolidays(timeContext.date)
            };

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting seasonal context:', error);
            throw error;
        }
    }

    /**
     * Get location context
     * @param {Object} params - Parameters
     * @returns {Promise<Object>} Location context
     */
    async getLocationContext(params = {}) {
        try {
            const config = await this.getReceptionistConfig(params.agentId);
            const timezone = params.timezone || config?.timezone || 'America/New_York';
            
            // Map timezone to general location
            const timezoneLocations = {
                'America/New_York': { region: 'Eastern US', state: 'NY' },
                'America/Chicago': { region: 'Central US', state: 'IL' },
                'America/Denver': { region: 'Mountain US', state: 'CO' },
                'America/Los_Angeles': { region: 'Pacific US', state: 'CA' },
                'America/Phoenix': { region: 'Mountain US', state: 'AZ' },
                'America/Anchorage': { region: 'Alaska', state: 'AK' },
                'Pacific/Honolulu': { region: 'Hawaii', state: 'HI' }
            };

            const location = timezoneLocations[timezone] || { region: 'Unknown', state: 'Unknown' };

            const context = {
                timezone: timezone,
                region: location.region,
                state: location.state,
                country: 'United States' // Default for now
            };

            return context;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting location context:', error);
            throw error;
        }
    }

    /**
     * Check if currently in business hours
     * @param {string} agentId - Agent ID
     * @returns {Promise<boolean>} True if in business hours
     */
    async isBusinessHours(agentId) {
        try {
            const config = await this.getReceptionistConfig(agentId);
            if (!config || !config.business_hours) {
                return true; // Default to open if no hours configured
            }

            const timeContext = await this.getTimeContext({ agentId });
            const dayOfWeek = timeContext.dayOfWeekShort.toLowerCase();
            const currentHour = timeContext.hour;
            const currentMinute = timeContext.minute;
            const currentTimeMinutes = currentHour * 60 + currentMinute;

            const todayHours = config.business_hours[dayOfWeek];
            if (!todayHours || !todayHours.enabled) {
                return false;
            }

            // Check if current time is within open hours
            const openTime = this.timeToMinutes(todayHours.open);
            const closeTime = this.timeToMinutes(todayHours.close);

            return currentTimeMinutes >= openTime && currentTimeMinutes < closeTime;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error checking business hours:', error);
            return true; // Default to open on error
        }
    }

    /**
     * Get next business day
     * @param {string} agentId - Agent ID
     * @returns {Promise<Object>} Next business day information
     */
    async getNextBusinessDay(agentId) {
        try {
            const config = await this.getReceptionistConfig(agentId);
            const timeContext = await this.getTimeContext({ agentId });
            
            let nextDate = new Date(timeContext.local);
            let daysChecked = 0;
            const maxDaysToCheck = 14; // Prevent infinite loop

            while (daysChecked < maxDaysToCheck) {
                nextDate.setDate(nextDate.getDate() + 1);
                daysChecked++;

                const dayOfWeek = nextDate.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
                const dateStr = nextDate.toISOString().split('T')[0];
                
                // Check if it's a holiday
                if (this.getCurrentHoliday(dateStr)) {
                    continue;
                }

                // Check if business is open this day
                const dayHours = config?.business_hours?.[dayOfWeek];
                if (dayHours && dayHours.enabled) {
                    return {
                        date: dateStr,
                        dayOfWeek: nextDate.toLocaleDateString('en-US', { weekday: 'long' }),
                        openTime: dayHours.open,
                        closeTime: dayHours.close,
                        daysAway: daysChecked
                    };
                }
            }

            return null; // No business day found in next 2 weeks
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting next business day:', error);
            throw error;
        }
    }

    /**
     * Get time of day period
     * @param {number} hour - Hour (0-23)
     * @returns {string} Period name
     */
    getTimeOfDayPeriod(hour) {
        if (hour >= 5 && hour < 12) return 'morning';
        if (hour >= 12 && hour < 17) return 'afternoon';
        if (hour >= 17 && hour < 21) return 'evening';
        return 'night';
    }

    /**
     * Get receptionist config with caching
     * @param {string} agentId - Agent ID
     * @returns {Promise<Object>} Receptionist config
     */
    async getReceptionistConfig(agentId) {
        if (!agentId) return null;

        // Check cache
        const cached = this.configCache.get(agentId);
        if (cached && cached.timestamp > Date.now() - this.cacheTimeout) {
            return cached.data;
        }

        try {
            const { data, error } = await this.supabase
                .from('receptionist_configs')
                .select('*')
                .eq('agent_id', agentId)
                .single();

            if (error) {
                logError('[ContextAwarenessEngine] Error fetching receptionist config:', error);
                return null;
            }

            // Update cache
            this.configCache.set(agentId, {
                data: data,
                timestamp: Date.now()
            });

            return data;
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting receptionist config:', error);
            return null;
        }
    }

    /**
     * Get previous interactions for a caller
     * @param {string} callerNumber - Caller phone number
     * @param {string} agentId - Agent ID
     * @returns {Promise<Array>} Previous call records
     */
    async getPreviousInteractions(callerNumber, agentId) {
        try {
            const { data, error } = await this.supabase
                .from('calls')
                .select('id, created_at, duration, status')
                .eq('from_number', callerNumber)
                .eq('agent_id', agentId)
                .order('created_at', { ascending: false })
                .limit(10);

            if (error) {
                logError('[ContextAwarenessEngine] Error fetching previous interactions:', error);
                return [];
            }

            return data || [];
        } catch (error) {
            logError('[ContextAwarenessEngine] Error getting previous interactions:', error);
            return [];
        }
    }

    /**
     * Generate a summary of the context
     * @param {Object} providers - All provider contexts
     * @returns {Object} Summary context
     */
    generateContextSummary(providers) {
        const summary = {
            greeting: this.generateContextualGreeting(providers),
            keyFacts: [],
            recommendations: []
        };

        // Add key facts
        if (providers.business?.isOpen === false) {
            summary.keyFacts.push('Business is currently closed');
            if (providers.business?.nextBusinessDay) {
                summary.keyFacts.push(`Next open: ${providers.business.nextBusinessDay.dayOfWeek}`);
            }
        }

        if (providers.business?.isHoliday) {
            summary.keyFacts.push(`Today is ${providers.business.holiday.name}`);
        }

        if (providers.call?.isFirstTimeCalller === false) {
            summary.keyFacts.push('Returning caller');
        }

        // Add recommendations
        if (providers.time?.period === 'night' || providers.business?.isOpen === false) {
            summary.recommendations.push('Consider offering callback or voicemail options');
        }

        if (providers.seasonal?.currentSeason === 'winter') {
            summary.recommendations.push('Be aware of potential weather-related concerns');
        }

        return summary;
    }

    /**
     * Generate contextual greeting suggestion
     * @param {Object} providers - All provider contexts
     * @returns {string} Greeting suggestion
     */
    generateContextualGreeting(providers) {
        const time = providers.time;
        const business = providers.business;
        const org = providers.organization;

        let greeting = `Good ${time?.period || 'day'}`;
        
        if (business?.isHoliday) {
            greeting += ` and happy ${business.holiday.name}`;
        }

        greeting += `, thank you for calling ${org?.businessName || 'us'}`;

        if (business?.isOpen === false) {
            greeting += '. We are currently closed';
            if (business?.nextBusinessDay) {
                greeting += ` and will reopen ${business.nextBusinessDay.dayOfWeek} at ${business.nextBusinessDay.openTime}`;
            }
        }

        return greeting;
    }

    /**
     * Get current holiday if any
     * @param {string} date - Date in YYYY-MM-DD format
     * @returns {Object|null} Holiday object or null
     */
    getCurrentHoliday(date) {
        const year = date.split('-')[0];
        const holidays = this.federalHolidays[year] || [];
        
        return holidays.find(h => h.date === date) || null;
    }

    /**
     * Get upcoming holidays
     * @param {string} date - Date in YYYY-MM-DD format
     * @returns {Array} Upcoming holidays
     */
    getUpcomingHolidays(date) {
        const year = date.split('-')[0];
        const holidays = this.federalHolidays[year] || [];
        
        return holidays
            .filter(h => h.date > date)
            .slice(0, 3); // Next 3 holidays
    }

    /**
     * Get seasonal events for a month
     * @param {number} month - Month (0-11)
     * @returns {Array} Seasonal events
     */
    getSeasonalEvents(month) {
        const events = {
            0: ['New Year', 'Winter season'],
            1: ['Valentine\'s Day approaching'],
            2: ['Spring season beginning'],
            3: ['Easter season'],
            4: ['Mother\'s Day'],
            5: ['Father\'s Day', 'Summer season beginning'],
            6: ['Independence Day', 'Summer vacation season'],
            7: ['Back to school season'],
            8: ['Labor Day', 'Fall season beginning'],
            9: ['Halloween'],
            10: ['Thanksgiving', 'Black Friday'],
            11: ['Holiday season', 'Christmas', 'Winter season beginning']
        };

        return events[month] || [];
    }

    /**
     * Convert time string to minutes
     * @param {string} timeStr - Time in HH:MM format
     * @returns {number} Minutes since midnight
     */
    timeToMinutes(timeStr) {
        if (!timeStr) return 0;
        const [hours, minutes] = timeStr.split(':').map(Number);
        return hours * 60 + minutes;
    }

    /**
     * Get closing time for today
     * @param {Object} businessHours - Business hours configuration
     * @param {Object} timeContext - Time context
     * @returns {string|null} Closing time
     */
    getClosingTime(businessHours, timeContext) {
        if (!businessHours) return null;
        
        const dayOfWeek = timeContext.dayOfWeekShort.toLowerCase();
        const todayHours = businessHours[dayOfWeek];
        
        return todayHours?.enabled ? todayHours.close : null;
    }

    /**
     * Get next opening time
     * @param {Object} businessHours - Business hours configuration
     * @param {Object} timeContext - Time context
     * @returns {string|null} Next opening time
     */
    getNextOpeningTime(businessHours, timeContext) {
        if (!businessHours) return null;
        
        // Check remaining days of the week
        const daysOfWeek = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
        const currentDayIndex = daysOfWeek.indexOf(timeContext.dayOfWeekShort.toLowerCase());
        
        for (let i = 1; i <= 7; i++) {
            const nextDayIndex = (currentDayIndex + i) % 7;
            const nextDay = daysOfWeek[nextDayIndex];
            const dayHours = businessHours[nextDay];
            
            if (dayHours?.enabled) {
                return dayHours.open;
            }
        }
        
        return null;
    }

    /**
     * Get time until a specific time
     * @param {string} targetTime - Target time in HH:MM format
     * @param {Object} timeContext - Time context
     * @returns {string} Human-readable time until
     */
    getTimeUntil(targetTime, timeContext) {
        if (!targetTime) return 'unknown';
        
        const currentMinutes = timeContext.hour * 60 + timeContext.minute;
        const targetMinutes = this.timeToMinutes(targetTime);
        
        let diffMinutes = targetMinutes - currentMinutes;
        if (diffMinutes < 0) {
            diffMinutes += 24 * 60; // Add a day if target is tomorrow
        }
        
        const hours = Math.floor(diffMinutes / 60);
        const minutes = diffMinutes % 60;
        
        if (hours > 0 && minutes > 0) {
            return `${hours} hours and ${minutes} minutes`;
        } else if (hours > 0) {
            return `${hours} hour${hours > 1 ? 's' : ''}`;
        } else {
            return `${minutes} minute${minutes > 1 ? 's' : ''}`;
        }
    }
}

export default ContextAwarenessEngine;
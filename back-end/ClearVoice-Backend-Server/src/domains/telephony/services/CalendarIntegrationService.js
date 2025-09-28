// CalendarIntegrationService.js
// Enhances existing AI Scheduler with external calendar platform integration
// Supports Google Calendar, Outlook, and Calendly
// Core Purpose: Avoid scheduling conflicts and optionally sync AI-scheduled calls to external calendars

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

// Initialize Supabase client
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for CalendarIntegrationService');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

class CalendarIntegrationService {
    constructor() {
        this.supportedPlatforms = ['google', 'outlook', 'calendly'];
    }

    /**
     * Check if a proposed AI call time conflicts with existing calendar events
     * This is the primary integration point with the existing AI scheduler
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} scheduledUtc - Proposed call time in UTC ISO format
     * @param {number} durationMinutes - Expected call duration (default 30 min)
     * @returns {Object} { hasConflict: boolean, conflicts: Array, suggestedTimes: Array }
     */
    async checkSchedulingConflicts(organizationId, scheduledUtc, durationMinutes = 30) {
        try {
            logDebug('CALENDAR_INTEGRATION', `Checking conflicts for org ${organizationId} at ${scheduledUtc}`);

            // Get all active calendar integrations for this organization
            const { data: integrations, error: intError } = await supabase
                .from('calendar_integrations')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('sync_enabled', true);

            if (intError) {
                logError('CALENDAR_INTEGRATION', 'Error fetching integrations:', intError);
                return { hasConflict: false, conflicts: [], suggestedTimes: [] };
            }

            if (!integrations || integrations.length === 0) {
                logDebug('CALENDAR_INTEGRATION', `No calendar integrations found for org ${organizationId}`);
                return { hasConflict: false, conflicts: [], suggestedTimes: [] };
            }

            const proposedStart = new Date(scheduledUtc);
            const proposedEnd = new Date(proposedStart.getTime() + (durationMinutes * 60 * 1000));

            // Check for conflicts with existing calendar events
            const conflicts = [];
            for (const integration of integrations) {
                const { data: events, error: eventError } = await supabase
                    .from('calendar_events')
                    .select('*')
                    .eq('integration_id', integration.id)
                    .eq('status', 'confirmed')
                    .gte('end_time', proposedStart.toISOString())
                    .lte('start_time', proposedEnd.toISOString());

                if (eventError) {
                    logError('CALENDAR_INTEGRATION', `Error checking events for integration ${integration.id}:`, eventError);
                    continue;
                }

                if (events && events.length > 0) {
                    conflicts.push(...events.map(event => ({
                        platform: integration.platform,
                        eventId: event.external_event_id,
                        title: event.title,
                        startTime: event.start_time,
                        endTime: event.end_time,
                        calendarName: integration.display_name
                    })));
                }
            }

            const hasConflict = conflicts.length > 0;

            // If there are conflicts, suggest alternative times
            let suggestedTimes = [];
            if (hasConflict) {
                suggestedTimes = await this.findAlternativeSlots(organizationId, proposedStart, durationMinutes, 3);
            }

            logInfo('CALENDAR_INTEGRATION', `Conflict check for org ${organizationId}: ${hasConflict ? 'CONFLICTS FOUND' : 'NO CONFLICTS'}`);

            return {
                hasConflict,
                conflicts,
                suggestedTimes,
                checkedIntegrations: integrations.length
            };

        } catch (error) {
            logError('CALENDAR_INTEGRATION', 'Error in checkSchedulingConflicts:', error);
            // Return safe default - don't block AI scheduling due to calendar errors
            return { hasConflict: false, conflicts: [], suggestedTimes: [] };
        }
    }

    /**
     * Find alternative time slots that don't conflict with existing calendar events
     * 
     * @param {string} organizationId - Organization ID
     * @param {Date} preferredTime - Original preferred time
     * @param {number} durationMinutes - Call duration in minutes
     * @param {number} maxSuggestions - Maximum number of alternative times to suggest
     * @returns {Array} Array of alternative time slots
     */
    async findAlternativeSlots(organizationId, preferredTime, durationMinutes, maxSuggestions = 3) {
        try {
            const suggestions = [];
            const searchRange = 7; // Search within 7 days
            const timeSlots = []; // Business hours: 9 AM to 5 PM in 30-minute increments

            // Generate business hour time slots for the next 7 days
            for (let day = 0; day < searchRange; day++) {
                const currentDay = new Date(preferredTime);
                currentDay.setDate(currentDay.getDate() + day);
                
                // Skip weekends (assuming business context)
                if (currentDay.getDay() === 0 || currentDay.getDay() === 6) continue;

                for (let hour = 9; hour <= 17; hour++) {
                    for (let minute = 0; minute < 60; minute += 30) {
                        const slotStart = new Date(currentDay);
                        slotStart.setHours(hour, minute, 0, 0);
                        
                        // Skip slots in the past
                        if (slotStart <= new Date()) continue;

                        timeSlots.push(slotStart);
                    }
                }
            }

            // Check each time slot for conflicts
            for (const slot of timeSlots) {
                if (suggestions.length >= maxSuggestions) break;

                const conflictCheck = await this.checkSchedulingConflicts(
                    organizationId, 
                    slot.toISOString(), 
                    durationMinutes
                );

                if (!conflictCheck.hasConflict) {
                    suggestions.push({
                        suggestedTime: slot.toISOString(),
                        dayOfWeek: slot.toLocaleDateString('en-US', { weekday: 'long' }),
                        timeDisplay: slot.toLocaleTimeString('en-US', { 
                            hour: 'numeric', 
                            minute: '2-digit',
                            hour12: true 
                        })
                    });
                }
            }

            logDebug('CALENDAR_INTEGRATION', `Found ${suggestions.length} alternative time slots`);
            return suggestions;

        } catch (error) {
            logError('CALENDAR_INTEGRATION', 'Error finding alternative slots:', error);
            return [];
        }
    }

    /**
     * Optionally sync an AI-scheduled call to external calendars
     * This enhances the existing AI scheduler by making calls visible in external calendars
     * 
     * @param {Object} aiScheduledCall - AI scheduler record from ai_scheduler table
     * @param {Array} targetPlatforms - Which platforms to sync to (optional, defaults to all enabled)
     * @returns {Object} Sync results
     */
    async syncAICallToExternalCalendars(aiScheduledCall, targetPlatforms = null) {
        try {
            logInfo('CALENDAR_INTEGRATION', `Syncing AI call ${aiScheduledCall.scheduler_id} to external calendars`);

            // Get enabled integrations for this organization
            let query = supabase
                .from('calendar_integrations')
                .select('*')
                .eq('organization_id', aiScheduledCall.organization_id)
                .eq('sync_enabled', true)
                .in('sync_direction', ['outbound', 'bidirectional']);

            if (targetPlatforms && targetPlatforms.length > 0) {
                query = query.in('platform', targetPlatforms);
            }

            const { data: integrations, error: intError } = await query;

            if (intError) {
                logError('CALENDAR_INTEGRATION', 'Error fetching integrations for sync:', intError);
                return { success: false, error: intError.message };
            }

            if (!integrations || integrations.length === 0) {
                logDebug('CALENDAR_INTEGRATION', `No outbound sync integrations found for org ${aiScheduledCall.organization_id}`);
                return { success: true, syncedPlatforms: [], message: 'No outbound sync integrations configured' };
            }

            const syncResults = [];

            // Create calendar event for each integration
            for (const integration of integrations) {
                try {
                    // Prepare event data
                    const eventData = {
                        title: `AI Follow-up Call: ${aiScheduledCall.lead_name}`,
                        description: `Automated follow-up call scheduled by AI.\n\nPurpose: ${aiScheduledCall.purpose_of_call}\n\nLead: ${aiScheduledCall.lead_name}\nPhone: ${aiScheduledCall.lead_phone}\nNotes: ${aiScheduledCall.notes || 'None'}`,
                        start_time: aiScheduledCall.scheduled_utc,
                        end_time: new Date(new Date(aiScheduledCall.scheduled_utc).getTime() + (30 * 60 * 1000)).toISOString(), // 30 min default
                        attendees: aiScheduledCall.lead_email ? [{ email: aiScheduledCall.lead_email, name: aiScheduledCall.lead_name }] : [],
                        location: `Phone call to ${aiScheduledCall.lead_phone}`
                    };

                    // This would call platform-specific sync methods
                    // For now, we'll record the intent and implement the actual platform APIs later
                    const syncResult = await this.syncToExternalPlatform(integration, eventData, aiScheduledCall.scheduler_id);
                    syncResults.push({
                        platform: integration.platform,
                        success: syncResult.success,
                        eventId: syncResult.eventId,
                        error: syncResult.error
                    });

                } catch (error) {
                    logError('CALENDAR_INTEGRATION', `Error syncing to ${integration.platform}:`, error);
                    syncResults.push({
                        platform: integration.platform,
                        success: false,
                        error: error.message
                    });
                }
            }

            const successCount = syncResults.filter(r => r.success).length;
            logInfo('CALENDAR_INTEGRATION', `AI call sync completed: ${successCount}/${syncResults.length} platforms successful`);

            return {
                success: successCount > 0,
                syncedPlatforms: syncResults.filter(r => r.success).map(r => r.platform),
                results: syncResults
            };

        } catch (error) {
            logError('CALENDAR_INTEGRATION', 'Error in syncAICallToExternalCalendars:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Placeholder for platform-specific sync implementation
     * This will be implemented with actual Google Calendar, Outlook, and Calendly APIs
     */
    async syncToExternalPlatform(integration, eventData, aiSchedulerId) {
        // For now, just record the sync intent in our database
        try {
            const { data: calEvent, error: eventError } = await supabase
                .from('calendar_events')
                .insert([{
                    integration_id: integration.id,
                    organization_id: integration.organization_id,
                    external_event_id: `ai_sync_${aiSchedulerId}_${integration.platform}`,
                    platform: integration.platform,
                    title: eventData.title,
                    description: eventData.description,
                    start_time: eventData.start_time,
                    end_time: eventData.end_time,
                    attendees: eventData.attendees,
                    ai_scheduler_id: aiSchedulerId,
                    sync_status: 'pending' // Will be 'synced' once actual platform APIs are implemented
                }])
                .select()
                .single();

            if (eventError) {
                throw new Error(`Database insert failed: ${eventError.message}`);
            }

            logDebug('CALENDAR_INTEGRATION', `Recorded sync intent for AI call ${aiSchedulerId} to ${integration.platform}`);

            return {
                success: true,
                eventId: calEvent.external_event_id,
                message: 'Sync intent recorded (platform APIs to be implemented)'
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get calendar integration status for an organization
     */
    async getIntegrationStatus(organizationId) {
        try {
            const { data: integrations, error } = await supabase
                .from('calendar_integrations')
                .select('platform, display_name, email, sync_enabled, last_sync_at')
                .eq('organization_id', organizationId);

            if (error) {
                throw error;
            }

            return {
                success: true,
                integrations: integrations || [],
                totalIntegrations: integrations?.length || 0,
                enabledIntegrations: integrations?.filter(i => i.sync_enabled)?.length || 0
            };

        } catch (error) {
            logError('CALENDAR_INTEGRATION', 'Error getting integration status:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Enhanced AI scheduler validation - checks calendar conflicts before confirming schedule
     * This integrates with the existing AI scheduler workflow
     */
    async validateAIScheduleWithCalendar(organizationId, scheduledUtc, leadName, durationMinutes = 30) {
        try {
            const conflictCheck = await this.checkSchedulingConflicts(organizationId, scheduledUtc, durationMinutes);
            
            if (conflictCheck.hasConflict) {
                logWarn('CALENDAR_INTEGRATION', `Calendar conflicts detected for AI call to ${leadName} at ${scheduledUtc}`);
                
                // Create conflict record for tracking
                const { error: conflictError } = await supabase
                    .from('calendar_conflicts')
                    .insert([{
                        organization_id: organizationId,
                        ai_scheduler_id: null, // Will be filled in by AI scheduler
                        integration_id: conflictCheck.conflicts[0]?.integrationId || null,
                        conflict_type: 'time_overlap',
                        conflict_description: `Proposed AI call to ${leadName} conflicts with existing calendar events`,
                        conflicting_events: conflictCheck.conflicts,
                        resolution_status: 'pending'
                    }]);

                if (conflictError) {
                    logError('CALENDAR_INTEGRATION', 'Error recording conflict:', conflictError);
                }
            }

            return {
                valid: !conflictCheck.hasConflict,
                conflicts: conflictCheck.conflicts,
                suggestedTimes: conflictCheck.suggestedTimes,
                message: conflictCheck.hasConflict 
                    ? `Scheduling conflict detected with ${conflictCheck.conflicts.length} calendar event(s)`
                    : 'No calendar conflicts detected'
            };

        } catch (error) {
            logError('CALENDAR_INTEGRATION', 'Error in validateAIScheduleWithCalendar:', error);
            // Don't block AI scheduling due to calendar validation errors
            return { valid: true, conflicts: [], suggestedTimes: [], message: 'Calendar validation unavailable' };
        }
    }
}

export default new CalendarIntegrationService();
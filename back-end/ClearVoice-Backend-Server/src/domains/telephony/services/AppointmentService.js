// AppointmentService.js
// Unified appointment management for calendar-synced appointments
// Handles inbound receptionist bookings, outbound AI callbacks, and manual entries
// Integrates with CalendarIntegrationService for external calendar sync
// IMPORTANT: This is SEPARATE from scheduler-processor.js which handles automated call triggers

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import calendarService from './CalendarIntegrationService.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for AppointmentService');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

class AppointmentService {
    constructor() {
        this.calendarService = calendarService;
        this.validSources = ['inbound_receptionist', 'outbound_ai_callback', 'manual'];
        this.validFulfillmentModes = ['ai_auto_call', 'human_manual', 'human_live_transfer'];
        this.validStatuses = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show', 'rescheduled'];
    }

    /**
     * Check available appointment slots for a receptionist or organization
     * Considers: availability rules, existing appointments, and external calendar conflicts
     * 
     * @param {Object} params - Query parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.receptionistConfigId - Optional receptionist config ID
     * @param {string} params.date - Date to check (YYYY-MM-DD)
     * @param {number} params.durationMinutes - Appointment duration (default 30)
     * @returns {Object} Available slots and any conflicts
     */
    async checkAvailability({ organizationId, receptionistConfigId, date, durationMinutes = 30 }) {
        try {
            logDebug('APPOINTMENT_SERVICE', `Checking availability for org ${organizationId} on ${date}`);

            const targetDate = new Date(date);
            const dayOfWeek = targetDate.getDay();

            // Get availability rules for this receptionist or organization
            let rulesQuery = supabase
                .from('receptionist_availability_rules')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (receptionistConfigId) {
                rulesQuery = rulesQuery.eq('receptionist_config_id', receptionistConfigId);
            }

            const { data: rules, error: rulesError } = await rulesQuery;

            if (rulesError) {
                logError('APPOINTMENT_SERVICE', 'Error fetching availability rules:', rulesError);
                throw new Error('Failed to fetch availability rules');
            }

            // If no rules exist, use default business hours (9 AM - 5 PM, weekdays)
            let availableSlots = [];
            
            if (!rules || rules.length === 0) {
                // Default availability: 9 AM - 5 PM, Mon-Fri
                if (dayOfWeek >= 1 && dayOfWeek <= 5) {
                    availableSlots = this.generateTimeSlots(targetDate, '09:00', '17:00', durationMinutes, 0);
                }
            } else {
                // Process weekly rules for this day
                const weeklyRules = rules.filter(r => r.rule_type === 'weekly' && r.day_of_week === dayOfWeek);
                
                // Check for blocked dates
                const blockedDates = rules.filter(r => 
                    r.rule_type === 'blocked_date' && 
                    r.specific_date === date
                );

                if (blockedDates.length > 0) {
                    logDebug('APPOINTMENT_SERVICE', `Date ${date} is blocked`);
                    return { 
                        available: false, 
                        slots: [], 
                        reason: 'This date is not available for appointments' 
                    };
                }

                // Generate slots from weekly rules
                for (const rule of weeklyRules) {
                    const slots = this.generateTimeSlots(
                        targetDate,
                        rule.start_time,
                        rule.end_time,
                        rule.slot_duration_minutes || durationMinutes,
                        rule.buffer_between_slots_minutes || 0
                    );
                    availableSlots.push(...slots);
                }

                // Check for specific date rules (override weekly)
                const specificDateRules = rules.filter(r => 
                    r.rule_type === 'specific_date' && 
                    r.specific_date === date
                );

                if (specificDateRules.length > 0) {
                    availableSlots = [];
                    for (const rule of specificDateRules) {
                        const slots = this.generateTimeSlots(
                            targetDate,
                            rule.start_time,
                            rule.end_time,
                            rule.slot_duration_minutes || durationMinutes,
                            rule.buffer_between_slots_minutes || 0
                        );
                        availableSlots.push(...slots);
                    }
                }
            }

            // Remove slots that are already booked
            const { data: existingAppointments, error: apptError } = await supabase
                .from('appointments')
                .select('appointment_datetime, duration_minutes')
                .eq('organization_id', organizationId)
                .gte('appointment_datetime', `${date}T00:00:00Z`)
                .lt('appointment_datetime', `${date}T23:59:59Z`)
                .in('status', ['pending', 'confirmed']);

            if (!apptError && existingAppointments) {
                availableSlots = availableSlots.filter(slot => {
                    const slotStart = new Date(slot.datetime);
                    const slotEnd = new Date(slotStart.getTime() + durationMinutes * 60 * 1000);

                    return !existingAppointments.some(appt => {
                        const apptStart = new Date(appt.appointment_datetime);
                        const apptEnd = new Date(apptStart.getTime() + (appt.duration_minutes || 30) * 60 * 1000);
                        return slotStart < apptEnd && slotEnd > apptStart;
                    });
                });
            }

            // Check external calendar conflicts via CalendarIntegrationService
            const slotsWithConflictCheck = [];
            for (const slot of availableSlots) {
                const conflictCheck = await this.calendarService.checkSchedulingConflicts(
                    organizationId,
                    slot.datetime,
                    durationMinutes
                );

                if (!conflictCheck.hasConflict) {
                    slotsWithConflictCheck.push({
                        ...slot,
                        externalCalendarClear: true
                    });
                }
            }

            // Filter out past times
            const now = new Date();
            const futureSlots = slotsWithConflictCheck.filter(slot => new Date(slot.datetime) > now);

            logInfo('APPOINTMENT_SERVICE', `Found ${futureSlots.length} available slots for ${date}`);

            return {
                available: futureSlots.length > 0,
                slots: futureSlots,
                date,
                durationMinutes,
                totalSlots: futureSlots.length
            };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error checking availability:', error);
            throw error;
        }
    }

    /**
     * Generate time slots between start and end times
     */
    generateTimeSlots(date, startTime, endTime, durationMinutes, bufferMinutes) {
        const slots = [];
        const [startHour, startMin] = startTime.split(':').map(Number);
        const [endHour, endMin] = endTime.split(':').map(Number);

        const startDate = new Date(date);
        startDate.setHours(startHour, startMin, 0, 0);

        const endDate = new Date(date);
        endDate.setHours(endHour, endMin, 0, 0);

        let current = new Date(startDate);
        const slotStep = durationMinutes + bufferMinutes;

        while (current.getTime() + durationMinutes * 60 * 1000 <= endDate.getTime()) {
            slots.push({
                datetime: current.toISOString(),
                displayTime: current.toLocaleTimeString('en-US', { 
                    hour: 'numeric', 
                    minute: '2-digit',
                    hour12: true 
                })
            });
            current = new Date(current.getTime() + slotStep * 60 * 1000);
        }

        return slots;
    }

    /**
     * Create a new appointment
     * If fulfillment_mode is 'ai_auto_call', also creates an ai_scheduler entry
     * 
     * @param {Object} appointmentData - Appointment details
     * @returns {Object} Created appointment with any linked records
     */
    async createAppointment(appointmentData) {
        try {
            const {
                organizationId,
                source,
                fulfillmentMode = 'human_manual',
                receptionistConfigId,
                campaignId,
                sourceCallId,
                appointmentDatetime,
                durationMinutes = 30,
                timezone = 'America/New_York',
                contactName,
                contactPhone,
                contactEmail,
                purpose,
                notes,
                transferToName,
                transferToPhone,
                createdBy,
                syncToCalendar = true
            } = appointmentData;

            // Validate required fields
            if (!organizationId) throw new Error('organizationId is required');
            if (!contactName) throw new Error('contactName is required');
            if (!appointmentDatetime) throw new Error('appointmentDatetime is required');
            if (!this.validSources.includes(source)) {
                throw new Error(`Invalid source. Must be one of: ${this.validSources.join(', ')}`);
            }
            if (!this.validFulfillmentModes.includes(fulfillmentMode)) {
                throw new Error(`Invalid fulfillmentMode. Must be one of: ${this.validFulfillmentModes.join(', ')}`);
            }

            logInfo('APPOINTMENT_SERVICE', `Creating ${source} appointment for ${contactName} at ${appointmentDatetime}`);

            // Check for conflicts before booking
            const appointmentDate = new Date(appointmentDatetime).toISOString().split('T')[0];
            const availability = await this.checkAvailability({
                organizationId,
                receptionistConfigId,
                date: appointmentDate,
                durationMinutes
            });

            // Verify the requested time is available
            const requestedTime = new Date(appointmentDatetime).toISOString();
            const slotAvailable = availability.slots.some(slot => 
                new Date(slot.datetime).toISOString() === requestedTime
            );

            if (!slotAvailable && availability.slots.length > 0) {
                logWarn('APPOINTMENT_SERVICE', `Requested time ${appointmentDatetime} is not available`);
                return {
                    success: false,
                    error: 'Requested time is not available',
                    suggestedSlots: availability.slots.slice(0, 5)
                };
            }

            let aiSchedulerId = null;

            // If fulfillment_mode is ai_auto_call, create an ai_scheduler entry
            if (fulfillmentMode === 'ai_auto_call') {
                const { data: schedulerEntry, error: schedulerError } = await supabase
                    .from('ai_scheduler')
                    .insert([{
                        lead_name: contactName,
                        lead_phone: contactPhone,
                        lead_email: contactEmail,
                        notes: notes,
                        scheduled_utc: appointmentDatetime,
                        timezone: timezone,
                        purpose_of_call: purpose || 'Scheduled callback from AI appointment booking',
                        status: 'scheduled',
                        organization_id: organizationId
                    }])
                    .select()
                    .single();

                if (schedulerError) {
                    logError('APPOINTMENT_SERVICE', 'Failed to create ai_scheduler entry:', schedulerError);
                    throw new Error('Failed to create automated call schedule');
                }

                aiSchedulerId = schedulerEntry.scheduler_id;
                logInfo('APPOINTMENT_SERVICE', `Created ai_scheduler entry ${aiSchedulerId} for auto-call`);
            }

            // Create the appointment
            const { data: appointment, error: appointmentError } = await supabase
                .from('appointments')
                .insert([{
                    organization_id: organizationId,
                    source,
                    fulfillment_mode: fulfillmentMode,
                    ai_scheduler_id: aiSchedulerId,
                    receptionist_config_id: receptionistConfigId,
                    campaign_id: campaignId,
                    source_call_id: sourceCallId,
                    appointment_datetime: appointmentDatetime,
                    duration_minutes: durationMinutes,
                    timezone,
                    contact_name: contactName,
                    contact_phone: contactPhone,
                    contact_email: contactEmail,
                    purpose,
                    notes,
                    transfer_to_name: transferToName,
                    transfer_to_phone: transferToPhone,
                    status: 'confirmed',
                    calendar_sync_status: syncToCalendar ? 'pending' : 'not_configured',
                    created_by: createdBy
                }])
                .select()
                .single();

            if (appointmentError) {
                logError('APPOINTMENT_SERVICE', 'Failed to create appointment:', appointmentError);
                // Rollback ai_scheduler entry if appointment creation fails
                if (aiSchedulerId) {
                    await supabase.from('ai_scheduler').delete().eq('scheduler_id', aiSchedulerId);
                }
                throw new Error('Failed to create appointment');
            }

            logInfo('APPOINTMENT_SERVICE', `Created appointment ${appointment.id}`);

            // Sync to external calendar if enabled
            if (syncToCalendar) {
                this.syncAppointmentToCalendar(appointment).catch(syncError => {
                    logError('APPOINTMENT_SERVICE', `Calendar sync error for ${appointment.id}:`, syncError);
                });
            }

            return {
                success: true,
                appointment,
                aiSchedulerId,
                message: fulfillmentMode === 'ai_auto_call' 
                    ? 'Appointment created with automated callback scheduled'
                    : 'Appointment created successfully'
            };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error creating appointment:', error);
            throw error;
        }
    }

    /**
     * Update an existing appointment
     * Keeps ai_scheduler and external calendar in sync
     */
    async updateAppointment(appointmentId, updateData, organizationId) {
        try {
            logInfo('APPOINTMENT_SERVICE', `Updating appointment ${appointmentId}`);

            // Fetch existing appointment
            const { data: existing, error: fetchError } = await supabase
                .from('appointments')
                .select('*')
                .eq('id', appointmentId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError || !existing) {
                throw new Error('Appointment not found');
            }

            // Prepare update fields
            const updateFields = {};
            const allowedFields = [
                'appointment_datetime', 'duration_minutes', 'timezone',
                'contact_name', 'contact_phone', 'contact_email',
                'purpose', 'notes', 'status', 'transfer_to_name', 'transfer_to_phone'
            ];

            for (const field of allowedFields) {
                if (updateData[field] !== undefined) {
                    updateFields[field] = updateData[field];
                }
            }

            // Update appointment
            const { data: updated, error: updateError } = await supabase
                .from('appointments')
                .update(updateFields)
                .eq('id', appointmentId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (updateError) {
                throw new Error('Failed to update appointment');
            }

            // If datetime changed and has linked ai_scheduler, update it too
            if (updateData.appointment_datetime && existing.ai_scheduler_id) {
                await supabase
                    .from('ai_scheduler')
                    .update({ 
                        scheduled_utc: updateData.appointment_datetime,
                        lead_name: updateData.contact_name || existing.contact_name,
                        lead_phone: updateData.contact_phone || existing.contact_phone,
                        lead_email: updateData.contact_email || existing.contact_email
                    })
                    .eq('scheduler_id', existing.ai_scheduler_id);

                logInfo('APPOINTMENT_SERVICE', `Updated linked ai_scheduler ${existing.ai_scheduler_id}`);
            }

            // Trigger calendar resync
            if (existing.calendar_integration_id) {
                this.syncAppointmentToCalendar(updated).catch(syncError => {
                    logError('APPOINTMENT_SERVICE', `Calendar resync error for ${appointmentId}:`, syncError);
                });
            }

            logInfo('APPOINTMENT_SERVICE', `Successfully updated appointment ${appointmentId}`);

            return {
                success: true,
                appointment: updated
            };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error updating appointment:', error);
            throw error;
        }
    }

    /**
     * Cancel an appointment
     * Cancels linked ai_scheduler entry and removes from external calendar
     */
    async cancelAppointment(appointmentId, organizationId, reason = null) {
        try {
            logInfo('APPOINTMENT_SERVICE', `Cancelling appointment ${appointmentId}`);

            // Fetch existing appointment
            const { data: existing, error: fetchError } = await supabase
                .from('appointments')
                .select('*')
                .eq('id', appointmentId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError || !existing) {
                throw new Error('Appointment not found');
            }

            // Update appointment status
            const { data: cancelled, error: cancelError } = await supabase
                .from('appointments')
                .update({ 
                    status: 'cancelled',
                    notes: reason ? `${existing.notes || ''}\n\nCancellation reason: ${reason}`.trim() : existing.notes
                })
                .eq('id', appointmentId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (cancelError) {
                throw new Error('Failed to cancel appointment');
            }

            // Cancel linked ai_scheduler entry if exists
            if (existing.ai_scheduler_id) {
                await supabase
                    .from('ai_scheduler')
                    .update({ status: 'cancelled' })
                    .eq('scheduler_id', existing.ai_scheduler_id);

                logInfo('APPOINTMENT_SERVICE', `Cancelled linked ai_scheduler ${existing.ai_scheduler_id}`);
            }

            // Remove from external calendar if synced
            if (existing.external_calendar_event_id && existing.calendar_integration_id) {
                // TODO: Implement calendar event deletion via CalendarIntegrationService
                logDebug('APPOINTMENT_SERVICE', `External calendar event ${existing.external_calendar_event_id} should be deleted`);
            }

            logInfo('APPOINTMENT_SERVICE', `Successfully cancelled appointment ${appointmentId}`);

            return {
                success: true,
                appointment: cancelled
            };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error cancelling appointment:', error);
            throw error;
        }
    }

    /**
     * Get appointments for an organization
     */
    async getAppointments({ organizationId, startDate, endDate, status, source, receptionistConfigId, limit = 50 }) {
        try {
            let query = supabase
                .from('appointments')
                .select('*')
                .eq('organization_id', organizationId)
                .order('appointment_datetime', { ascending: true })
                .limit(limit);

            if (startDate) {
                query = query.gte('appointment_datetime', startDate);
            }
            if (endDate) {
                query = query.lte('appointment_datetime', endDate);
            }
            if (status) {
                query = query.eq('status', status);
            }
            if (source) {
                query = query.eq('source', source);
            }
            if (receptionistConfigId) {
                query = query.eq('receptionist_config_id', receptionistConfigId);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error('Failed to fetch appointments');
            }

            return {
                success: true,
                appointments: data,
                count: data.length
            };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error fetching appointments:', error);
            throw error;
        }
    }

    /**
     * Get a single appointment by ID
     */
    async getAppointment(appointmentId, organizationId) {
        try {
            const { data, error } = await supabase
                .from('appointments')
                .select('*')
                .eq('id', appointmentId)
                .eq('organization_id', organizationId)
                .single();

            if (error || !data) {
                return { success: false, error: 'Appointment not found' };
            }

            return { success: true, appointment: data };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error fetching appointment:', error);
            throw error;
        }
    }

    /**
     * Sync appointment to external calendar
     */
    async syncAppointmentToCalendar(appointment) {
        try {
            logDebug('APPOINTMENT_SERVICE', `Syncing appointment ${appointment.id} to external calendar`);

            // Get active calendar integrations for this organization
            const { data: integrations, error: intError } = await supabase
                .from('calendar_integrations')
                .select('*')
                .eq('organization_id', appointment.organization_id)
                .eq('sync_enabled', true)
                .in('sync_direction', ['outbound', 'bidirectional']);

            if (intError || !integrations || integrations.length === 0) {
                await supabase
                    .from('appointments')
                    .update({ calendar_sync_status: 'not_configured' })
                    .eq('id', appointment.id);
                
                logDebug('APPOINTMENT_SERVICE', 'No calendar integrations configured for sync');
                return { success: true, message: 'No calendar integrations configured' };
            }

            // Use first available integration
            const integration = integrations[0];

            // Prepare event data
            const eventData = {
                title: `Appointment: ${appointment.contact_name}`,
                description: `${appointment.purpose || 'Scheduled appointment'}\n\nContact: ${appointment.contact_name}\nPhone: ${appointment.contact_phone || 'N/A'}\nEmail: ${appointment.contact_email || 'N/A'}\n\nNotes: ${appointment.notes || 'None'}`,
                start_time: appointment.appointment_datetime,
                end_time: new Date(new Date(appointment.appointment_datetime).getTime() + (appointment.duration_minutes * 60 * 1000)).toISOString(),
                attendees: appointment.contact_email ? [{ email: appointment.contact_email, name: appointment.contact_name }] : []
            };

            // Sync using CalendarIntegrationService
            const syncResult = await this.calendarService.syncToExternalPlatform(integration, eventData, appointment.id);

            // Update appointment with sync status
            await supabase
                .from('appointments')
                .update({
                    calendar_integration_id: integration.id,
                    external_calendar_event_id: syncResult.eventId,
                    calendar_sync_status: syncResult.success ? 'synced' : 'failed',
                    calendar_sync_error: syncResult.error,
                    last_synced_at: new Date().toISOString()
                })
                .eq('id', appointment.id);

            logInfo('APPOINTMENT_SERVICE', `Calendar sync ${syncResult.success ? 'successful' : 'failed'} for appointment ${appointment.id}`);

            return syncResult;

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error syncing to calendar:', error);
            
            await supabase
                .from('appointments')
                .update({
                    calendar_sync_status: 'failed',
                    calendar_sync_error: error.message
                })
                .eq('id', appointment.id);

            return { success: false, error: error.message };
        }
    }

    /**
     * Get availability rules for a receptionist
     */
    async getAvailabilityRules(organizationId, receptionistConfigId = null) {
        try {
            let query = supabase
                .from('receptionist_availability_rules')
                .select('*')
                .eq('organization_id', organizationId)
                .order('day_of_week', { ascending: true });

            if (receptionistConfigId) {
                query = query.eq('receptionist_config_id', receptionistConfigId);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error('Failed to fetch availability rules');
            }

            return { success: true, rules: data };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error fetching availability rules:', error);
            throw error;
        }
    }

    /**
     * Create or update availability rules
     */
    async upsertAvailabilityRule(ruleData) {
        try {
            const { id, organizationId, receptionistConfigId, ...ruleFields } = ruleData;

            if (id) {
                // Update existing rule
                const { data, error } = await supabase
                    .from('receptionist_availability_rules')
                    .update(ruleFields)
                    .eq('id', id)
                    .eq('organization_id', organizationId)
                    .select()
                    .single();

                if (error) throw error;
                return { success: true, rule: data };
            } else {
                // Create new rule
                const { data, error } = await supabase
                    .from('receptionist_availability_rules')
                    .insert([{
                        organization_id: organizationId,
                        receptionist_config_id: receptionistConfigId,
                        ...ruleFields
                    }])
                    .select()
                    .single();

                if (error) throw error;
                return { success: true, rule: data };
            }

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error upserting availability rule:', error);
            throw error;
        }
    }

    /**
     * Delete an availability rule
     */
    async deleteAvailabilityRule(ruleId, organizationId) {
        try {
            const { error } = await supabase
                .from('receptionist_availability_rules')
                .delete()
                .eq('id', ruleId)
                .eq('organization_id', organizationId);

            if (error) throw error;

            return { success: true };

        } catch (error) {
            logError('APPOINTMENT_SERVICE', 'Error deleting availability rule:', error);
            throw error;
        }
    }
}

export default new AppointmentService();
export { AppointmentService };

// appointment-routes.js
// API endpoints for the unified Appointments System
// Handles inbound receptionist bookings, outbound AI callbacks, and manual entries
// Endpoints: /api/v1/appointments

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, optionalAuth } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import AppointmentService from '../services/AppointmentService.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const router = express.Router();

// Supabase client for call lookups
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

/**
 * Verify user has access to the specified organization
 * Master admins have access to all organizations
 * Regular users must be members of the organization
 */
async function verifyOrganizationAccess(req, organizationId) {
    if (!req.user) {
        return { allowed: false, reason: 'Authentication required' };
    }
    
    // Master admins have access to all organizations
    if (req.user.system_role === 'master_admin' || 
        (req.user.system_roles && req.user.system_roles.includes('master_admin'))) {
        return { allowed: true };
    }
    
    // Check if user is a member of this organization
    const { data: membership, error } = await supabase
        .from('organization_members')
        .select('id, role')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId)
        .single();
    
    if (error || !membership) {
        return { allowed: false, reason: 'Not a member of this organization' };
    }
    
    return { allowed: true, role: membership.role };
}

/**
 * Look up call context from Ultravox call ID
 * Returns organization_id, receptionist_config_id, campaign_id, caller info, and organization timezone
 */
async function getCallContext(ultravoxCallId) {
    if (!ultravoxCallId) return null;
    
    try {
        const { data: call, error } = await supabase
            .from('calls')
            .select('call_id, organization_id, receptionist_config_id, campaign_id, caller_number, from_number')
            .eq('ultravox_call_id', ultravoxCallId)
            .single();
        
        if (error || !call) {
            logDebug('APPOINTMENT_ROUTES', `Could not find call for ultravoxCallId: ${ultravoxCallId}`);
            return null;
        }
        
        // Fetch organization timezone for proper appointment scheduling
        let timezone = 'America/New_York'; // Default timezone
        if (call.organization_id) {
            const { data: org } = await supabase
                .from('organizations')
                .select('timezone')
                .eq('id', call.organization_id)
                .single();
            
            if (org?.timezone) {
                timezone = org.timezone;
            }
        }
        
        return {
            callId: call.call_id,
            organizationId: call.organization_id,
            receptionistConfigId: call.receptionist_config_id,
            campaignId: call.campaign_id,
            callerPhone: call.caller_number || call.from_number,
            timezone
        };
    } catch (err) {
        logError('APPOINTMENT_ROUTES', 'Error looking up call context:', err);
        return null;
    }
}

// --- GET /api/v1/appointments/availability ---
// Check available appointment slots for a date
router.get('/availability', authenticateToken, async (req, res) => {
    try {
        const { organization_id, receptionist_config_id, date, duration_minutes } = req.query;

        if (!organization_id || !date) {
            return res.status(400).json({ 
                error: 'organization_id and date are required',
                example: '?organization_id=uuid&date=2026-01-15&duration_minutes=30'
            });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const availability = await AppointmentService.checkAvailability({
            organizationId: organization_id,
            receptionistConfigId: receptionist_config_id,
            date,
            durationMinutes: parseInt(duration_minutes) || 30
        });

        res.json(availability);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error checking availability:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/appointments ---
// List appointments for an organization
router.get('/', authenticateToken, async (req, res) => {
    try {
        const { 
            organization_id, 
            start_date, 
            end_date, 
            status, 
            source, 
            receptionist_config_id,
            limit 
        } = req.query;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.getAppointments({
            organizationId: organization_id,
            startDate: start_date,
            endDate: end_date,
            status,
            source,
            receptionistConfigId: receptionist_config_id,
            limit: parseInt(limit) || 50
        });

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error fetching appointments:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/appointments/:id ---
// Get a single appointment
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organization_id } = req.query;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.getAppointment(id, organization_id);

        if (!result.success) {
            return res.status(404).json(result);
        }

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error fetching appointment:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- POST /api/v1/appointments ---
// Create a new appointment
router.post('/', authenticateToken, async (req, res) => {
    try {
        const {
            organization_id,
            source,
            fulfillment_mode,
            receptionist_config_id,
            campaign_id,
            source_call_id,
            appointment_datetime,
            duration_minutes,
            timezone,
            contact_name,
            contact_phone,
            contact_email,
            purpose,
            notes,
            transfer_to_name,
            transfer_to_phone,
            sync_to_calendar
        } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }
        if (!contact_name) {
            return res.status(400).json({ error: 'contact_name is required' });
        }
        if (!appointment_datetime) {
            return res.status(400).json({ error: 'appointment_datetime is required' });
        }
        if (!source) {
            return res.status(400).json({ error: 'source is required (inbound_receptionist, outbound_ai_callback, or manual)' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.createAppointment({
            organizationId: organization_id,
            source,
            fulfillmentMode: fulfillment_mode || 'human_manual',
            receptionistConfigId: receptionist_config_id,
            campaignId: campaign_id,
            sourceCallId: source_call_id,
            appointmentDatetime: appointment_datetime,
            durationMinutes: duration_minutes || 30,
            timezone: timezone || 'America/New_York',
            contactName: contact_name,
            contactPhone: contact_phone,
            contactEmail: contact_email,
            purpose,
            notes,
            transferToName: transfer_to_name,
            transferToPhone: transfer_to_phone,
            createdBy: req.user?.id,
            syncToCalendar: sync_to_calendar !== false
        });

        if (!result.success) {
            return res.status(409).json(result); // 409 Conflict for unavailable slot
        }

        res.status(201).json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error creating appointment:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- PUT /api/v1/appointments/:id ---
// Update an appointment
router.put('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organization_id, ...updateData } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.updateAppointment(id, updateData, organization_id);

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error updating appointment:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- DELETE /api/v1/appointments/:id ---
// Cancel an appointment
router.delete('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organization_id, reason } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.cancelAppointment(id, organization_id, reason);

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error cancelling appointment:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// AVAILABILITY RULES ENDPOINTS
// ============================================

// --- GET /api/v1/appointments/rules ---
// Get availability rules for an organization or receptionist
router.get('/rules', authenticateToken, async (req, res) => {
    try {
        const { organization_id, receptionist_config_id } = req.query;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.getAvailabilityRules(organization_id, receptionist_config_id);

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error fetching availability rules:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- POST /api/v1/appointments/rules ---
// Create or update an availability rule
router.post('/rules', authenticateToken, async (req, res) => {
    try {
        const {
            id,
            organization_id,
            receptionist_config_id,
            rule_type,
            day_of_week,
            start_time,
            end_time,
            specific_date,
            slot_duration_minutes,
            buffer_between_slots_minutes,
            max_advance_days,
            min_notice_hours,
            timezone,
            is_active
        } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }
        if (!receptionist_config_id) {
            return res.status(400).json({ error: 'receptionist_config_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.upsertAvailabilityRule({
            id,
            organizationId: organization_id,
            receptionistConfigId: receptionist_config_id,
            rule_type: rule_type || 'weekly',
            day_of_week,
            start_time,
            end_time,
            specific_date,
            slot_duration_minutes: slot_duration_minutes || 30,
            buffer_between_slots_minutes: buffer_between_slots_minutes || 0,
            max_advance_days: max_advance_days || 30,
            min_notice_hours: min_notice_hours || 1,
            timezone: timezone || 'America/New_York',
            is_active: is_active !== false
        });

        res.status(id ? 200 : 201).json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error upserting availability rule:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- DELETE /api/v1/appointments/rules/:id ---
// Delete an availability rule
router.delete('/rules/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organization_id } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Verify organization access
        const access = await verifyOrganizationAccess(req, organization_id);
        if (!access.allowed) {
            return res.status(403).json({ error: access.reason });
        }

        const result = await AppointmentService.deleteAvailabilityRule(id, organization_id);

        res.json(result);

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error deleting availability rule:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// ULTRAVOX TOOL ENDPOINT (for AI booking)
// ============================================

// --- POST /api/v1/appointments/ultravox/book ---
// Endpoint called by Ultravox AppointmentBookingTool
// SECURITY: Only trusts call context from database lookup via ultravoxCallId
// Client-supplied organization_id is ignored to prevent cross-tenant attacks
router.post('/ultravox/book', optionalAuth, async (req, res) => {
    try {
        const {
            ultravoxCallId,
            source,
            fulfillment_mode,
            appointment_datetime,
            duration_minutes,
            contact_name,
            contact_phone,
            contact_email,
            purpose,
            notes
        } = req.body;

        // SECURITY: Ultravox endpoints MUST use call context from database
        // Client-supplied org/receptionist/campaign IDs are NOT trusted
        if (!ultravoxCallId) {
            logError('APPOINTMENT_ROUTES', 'Ultravox booking attempt without ultravoxCallId');
            return res.status(400).json({ 
                success: false,
                error: 'ultravoxCallId is required for Ultravox endpoints',
                speech: 'I apologize, but I encountered a technical issue. Let me transfer you to someone who can help.'
            });
        }

        // Look up call context from database - this is the ONLY source of truth
        const callContext = await getCallContext(ultravoxCallId);
        if (!callContext || !callContext.organizationId) {
            logError('APPOINTMENT_ROUTES', `Could not find call context for ultravoxCallId: ${ultravoxCallId}`);
            return res.status(400).json({ 
                success: false,
                error: 'Could not find active call context',
                speech: 'I apologize, but I encountered a technical issue. Let me transfer you to someone who can help.'
            });
        }

        // Use ONLY values from call context (database-verified)
        const orgId = callContext.organizationId;
        const receptionistId = callContext.receptionistConfigId;
        const campId = callContext.campaignId;
        const callIdResolved = callContext.callId;
        const callerPhone = contact_phone || callContext.callerPhone;
        const orgTimezone = callContext.timezone || 'America/New_York';

        logInfo('APPOINTMENT_ROUTES', `Ultravox booking request for org ${orgId} (verified from call context, timezone: ${orgTimezone})`);
        logDebug('APPOINTMENT_ROUTES', `Call context: receptionist=${receptionistId}, campaign=${campId}`);

        if (!appointment_datetime) {
            return res.status(400).json({ 
                success: false,
                error: 'appointment_datetime is required',
                speech: 'I need a date and time for the appointment. What day and time works best for you?'
            });
        }

        if (!contact_name) {
            return res.status(400).json({ 
                success: false,
                error: 'contact_name is required',
                speech: 'May I have your name for the appointment?'
            });
        }

        // Determine source based on context
        const resolvedSource = source || (receptionistId ? 'inbound_receptionist' : (campId ? 'outbound_ai_callback' : 'manual'));

        const result = await AppointmentService.createAppointment({
            organizationId: orgId,
            source: resolvedSource,
            fulfillmentMode: fulfillment_mode || 'human_manual',
            receptionistConfigId: receptionistId,
            campaignId: campId,
            sourceCallId: callIdResolved,
            appointmentDatetime: appointment_datetime,
            durationMinutes: duration_minutes || 30,
            timezone: orgTimezone,
            contactName: contact_name,
            contactPhone: callerPhone,
            contactEmail: contact_email,
            purpose,
            notes,
            syncToCalendar: true
        });

        if (!result.success) {
            // Return suggested times if slot is unavailable
            return res.status(409).json({
                success: false,
                error: result.error,
                suggestedSlots: result.suggestedSlots,
                speech: `I'm sorry, that time is not available. I have openings at ${result.suggestedSlots?.slice(0, 3).map(s => s.displayTime).join(', ') || 'other times'}. Would any of those work for you?`
            });
        }

        // Format confirmation speech
        const appointmentDate = new Date(appointment_datetime);
        const dateStr = appointmentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = appointmentDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

        res.status(201).json({
            success: true,
            appointment: result.appointment,
            aiSchedulerId: result.aiSchedulerId,
            speech: `I've scheduled your appointment for ${dateStr} at ${timeStr}. You'll receive a confirmation shortly. Is there anything else I can help you with?`
        });

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error in Ultravox booking:', error);
        res.status(500).json({ 
            success: false,
            error: error.message,
            speech: 'I apologize, but I encountered an issue scheduling your appointment. Let me connect you with someone who can assist.'
        });
    }
});

// --- GET /api/v1/appointments/ultravox/availability ---
// Endpoint for Ultravox to check availability
// SECURITY: Only trusts call context from database lookup via ultravoxCallId
router.get('/ultravox/availability', optionalAuth, async (req, res) => {
    try {
        const { ultravoxCallId, date, duration_minutes } = req.query;

        // SECURITY: Ultravox endpoints MUST use call context from database
        if (!ultravoxCallId) {
            logError('APPOINTMENT_ROUTES', 'Ultravox availability attempt without ultravoxCallId');
            return res.status(400).json({ 
                success: false,
                error: 'ultravoxCallId is required for Ultravox endpoints',
                speech: 'What date were you looking at for the appointment?'
            });
        }

        // Look up call context from database - this is the ONLY source of truth
        const callContext = await getCallContext(ultravoxCallId);
        if (!callContext || !callContext.organizationId) {
            logError('APPOINTMENT_ROUTES', `Could not find call context for ultravoxCallId: ${ultravoxCallId}`);
            return res.status(400).json({ 
                success: false,
                error: 'Could not find active call context',
                speech: 'What date were you looking at for the appointment?'
            });
        }

        const orgId = callContext.organizationId;
        const receptionistId = callContext.receptionistConfigId;

        if (!date) {
            return res.status(400).json({ 
                success: false,
                error: 'date is required',
                speech: 'What date were you looking at for the appointment?'
            });
        }

        const availability = await AppointmentService.checkAvailability({
            organizationId: orgId,
            receptionistConfigId: receptionistId,
            date,
            durationMinutes: parseInt(duration_minutes) || 30
        });

        if (!availability.available) {
            return res.json({
                success: false,
                available: false,
                speech: `I'm sorry, we don't have any availability on that date. Would you like to try a different day?`
            });
        }

        // Format available times for speech
        const times = availability.slots.slice(0, 5).map(s => s.displayTime).join(', ');

        res.json({
            success: true,
            ...availability,
            speech: `I have openings at ${times}. Which time works best for you?`
        });

    } catch (error) {
        logError('APPOINTMENT_ROUTES', 'Error in Ultravox availability check:', error);
        res.status(500).json({ 
            success: false,
            error: error.message,
            speech: 'Let me check our availability. One moment please.'
        });
    }
});

export default router;

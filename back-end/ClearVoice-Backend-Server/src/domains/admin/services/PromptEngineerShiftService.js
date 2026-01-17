import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

// Default working hours configuration
const DEFAULT_WORKING_HOURS = {
    timezone: 'America/New_York',
    start_hour: 10,  // 10 AM
    start_minute: 0,
    end_hour: 17,    // 5 PM
    end_minute: 0,
    days_of_week: [1, 2, 3, 4, 5], // Monday-Friday
    max_snooze_minutes: 240 // 4 hours max
};

class PromptEngineerShiftService {
    constructor(supabase = null) {
        if (!supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(supabaseUrl, serviceRoleKey, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        } else {
            this.supabase = supabase;
        }
    }

    async getAllPromptEngineers() {
        try {
            const { data: promptEngineers, error } = await this.supabase
                .from('users')
                .select(`
                    id,
                    email,
                    full_name,
                    system_role,
                    created_at
                `)
                .in('system_role', ['prompt_engineer', 'master_admin']);

            if (error) {
                throw new Error(`Failed to fetch prompt engineers: ${error.message}`);
            }

            const userIds = promptEngineers.map(pe => pe.id);
            
            const { data: shifts, error: shiftError } = await this.supabase
                .from('prompt_engineer_shifts')
                .select('*')
                .in('user_id', userIds);

            if (shiftError && !shiftError.message.includes('does not exist')) {
                logError('PromptEngineerShiftService', `Failed to fetch shifts: ${shiftError.message}`);
            }

            const shiftMap = {};
            (shifts || []).forEach(shift => {
                shiftMap[shift.user_id] = shift;
            });

            const enrichedEngineers = promptEngineers.map(pe => ({
                ...pe,
                is_on_shift: shiftMap[pe.id]?.is_on_shift || false,
                shift_started_at: shiftMap[pe.id]?.shift_started_at || null,
                shift_ended_at: shiftMap[pe.id]?.shift_ended_at || null,
                shift_updated_at: shiftMap[pe.id]?.updated_at || null
            }));

            return enrichedEngineers;
        } catch (error) {
            logError('PromptEngineerShiftService', `Error fetching prompt engineers: ${error.message}`);
            throw error;
        }
    }

    async getOnShiftEngineers() {
        try {
            const { data: shifts, error } = await this.supabase
                .from('prompt_engineer_shifts')
                .select(`
                    user_id,
                    is_on_shift,
                    shift_started_at
                `)
                .eq('is_on_shift', true);

            if (error) {
                if (error.message.includes('does not exist')) {
                    logDebug('PromptEngineerShiftService', 'Shifts table does not exist yet');
                    return [];
                }
                throw new Error(`Failed to fetch on-shift engineers: ${error.message}`);
            }

            if (!shifts || shifts.length === 0) {
                return [];
            }

            const userIds = shifts.map(s => s.user_id);
            const { data: users, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .in('id', userIds);

            if (userError) {
                throw new Error(`Failed to fetch user details: ${userError.message}`);
            }

            return users.map(user => ({
                ...user,
                is_on_shift: true,
                shift_started_at: shifts.find(s => s.user_id === user.id)?.shift_started_at
            }));
        } catch (error) {
            logError('PromptEngineerShiftService', `Error fetching on-shift engineers: ${error.message}`);
            throw error;
        }
    }

    async setShiftStatus(userId, isOnShift, performedBy) {
        try {
            logInfo('PromptEngineerShiftService', `Setting shift status for user ${userId} to ${isOnShift}`);

            const { data: existingShift, error: fetchError } = await this.supabase
                .from('prompt_engineer_shifts')
                .select('*')
                .eq('user_id', userId)
                .single();

            const now = new Date().toISOString();
            let result;

            if (existingShift) {
                const updateData = {
                    is_on_shift: isOnShift,
                    updated_by: performedBy,
                    updated_at: now
                };

                if (isOnShift) {
                    updateData.shift_started_at = now;
                    updateData.shift_ended_at = null;
                } else {
                    updateData.shift_ended_at = now;
                    updateData.shift_started_at = null;
                }

                const { data, error } = await this.supabase
                    .from('prompt_engineer_shifts')
                    .update(updateData)
                    .eq('user_id', userId)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to update shift status: ${error.message}`);
                }
                result = data;
            } else {
                const insertData = {
                    user_id: userId,
                    is_on_shift: isOnShift,
                    updated_by: performedBy,
                    shift_started_at: isOnShift ? now : null,
                    shift_ended_at: isOnShift ? null : now
                };

                const { data, error } = await this.supabase
                    .from('prompt_engineer_shifts')
                    .insert(insertData)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to create shift record: ${error.message}`);
                }
                result = data;
            }

            await this.createAuditLog({
                user_id: userId,
                action: isOnShift ? 'shift_started' : 'shift_ended',
                performed_by: performedBy
            });

            logInfo('PromptEngineerShiftService', `Shift status updated for user ${userId}`);
            return result;
        } catch (error) {
            logError('PromptEngineerShiftService', `Error setting shift status: ${error.message}`);
            throw error;
        }
    }

    async getNextAvailableEngineer() {
        try {
            let onShiftEngineers = [];
            
            try {
                onShiftEngineers = await this.getOnShiftEngineers();
            } catch (shiftError) {
                logDebug('PromptEngineerShiftService', `Shift lookup failed: ${shiftError.message}, using default`);
            }

            if (onShiftEngineers.length === 0) {
                logDebug('PromptEngineerShiftService', 'No engineers on shift, falling back to default');
                return await this.getDefaultEngineer();
            }

            const longestOnShift = onShiftEngineers.sort((a, b) => {
                const aStart = new Date(a.shift_started_at || 0);
                const bStart = new Date(b.shift_started_at || 0);
                return aStart - bStart;
            })[0];

            return {
                id: longestOnShift.id,
                email: longestOnShift.email,
                full_name: longestOnShift.full_name
            };
        } catch (error) {
            logError('PromptEngineerShiftService', `Error getting next available engineer: ${error.message}`);
            return await this.getDefaultEngineer();
        }
    }

    async getDefaultEngineer() {
        try {
            const { data: defaultEngineer, error } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('email', 'zoomvoice@clearvoice.ai')
                .single();

            if (!error && defaultEngineer) {
                return {
                    id: defaultEngineer.id,
                    email: defaultEngineer.email,
                    full_name: defaultEngineer.full_name
                };
            }
            
            logDebug('PromptEngineerShiftService', 'Default engineer (zoomvoice@clearvoice.ai) not found, trying any prompt_engineer');
            
            const { data: promptEng, error: peError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('system_role', 'prompt_engineer')
                .limit(1)
                .single();

            if (!peError && promptEng) {
                return {
                    id: promptEng.id,
                    email: promptEng.email,
                    full_name: promptEng.full_name
                };
            }
            
            logDebug('PromptEngineerShiftService', 'No prompt_engineer found, trying any master_admin');
            
            const { data: masterAdmin, error: maError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('system_role', 'master_admin')
                .limit(1)
                .single();

            if (!maError && masterAdmin) {
                return {
                    id: masterAdmin.id,
                    email: masterAdmin.email,
                    full_name: masterAdmin.full_name
                };
            }
            
            logError('PromptEngineerShiftService', 'No default engineer, prompt_engineer, or master_admin found');
            return null;
        } catch (error) {
            logError('PromptEngineerShiftService', `Error getting default engineer: ${error.message}`);
            return null;
        }
    }

    async createAuditLog(logData) {
        try {
            const { error } = await this.supabase
                .from('prompt_engineer_shift_audit')
                .insert({
                    user_id: logData.user_id,
                    action: logData.action,
                    performed_by: logData.performed_by,
                    notes: logData.notes || null
                });

            if (error) {
                logError('PromptEngineerShiftService', `Failed to create audit log: ${error.message}`);
            }
        } catch (error) {
            logError('PromptEngineerShiftService', `Error creating audit log: ${error.message}`);
        }
    }

    async getShiftHistory(userId = null, limit = 50) {
        try {
            let query = this.supabase
                .from('prompt_engineer_shift_audit')
                .select(`
                    *,
                    users!prompt_engineer_shift_audit_user_id_fkey(email, full_name),
                    performer:users!prompt_engineer_shift_audit_performed_by_fkey(email, full_name)
                `)
                .order('created_at', { ascending: false })
                .limit(limit);

            if (userId) {
                query = query.eq('user_id', userId);
            }

            const { data, error } = await query;

            if (error) {
                if (error.message.includes('does not exist')) {
                    return [];
                }
                throw new Error(`Failed to fetch shift history: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('PromptEngineerShiftService', `Error fetching shift history: ${error.message}`);
            throw error;
        }
    }

    // ==================== WORKING HOURS CONFIGURATION ====================

    async getWorkingHoursConfig() {
        try {
            const { data, error } = await this.supabase
                .from('prompt_engineering_settings')
                .select('*')
                .eq('setting_key', 'working_hours')
                .single();

            if (error) {
                if (error.code === 'PGRST116' || error.message.includes('does not exist')) {
                    logDebug('PromptEngineerShiftService', 'Settings table not found, using defaults');
                    return DEFAULT_WORKING_HOURS;
                }
                throw error;
            }

            return data?.setting_value || DEFAULT_WORKING_HOURS;
        } catch (error) {
            logDebug('PromptEngineerShiftService', `Error fetching working hours, using defaults: ${error.message}`);
            return DEFAULT_WORKING_HOURS;
        }
    }

    async updateWorkingHoursConfig(config, updatedBy) {
        try {
            logInfo('PromptEngineerShiftService', `Updating working hours config by ${updatedBy}`);

            const validatedConfig = {
                timezone: config.timezone || DEFAULT_WORKING_HOURS.timezone,
                start_hour: Math.max(0, Math.min(23, parseInt(config.start_hour) || DEFAULT_WORKING_HOURS.start_hour)),
                start_minute: Math.max(0, Math.min(59, parseInt(config.start_minute) || 0)),
                end_hour: Math.max(0, Math.min(23, parseInt(config.end_hour) || DEFAULT_WORKING_HOURS.end_hour)),
                end_minute: Math.max(0, Math.min(59, parseInt(config.end_minute) || 0)),
                days_of_week: Array.isArray(config.days_of_week) ? config.days_of_week : DEFAULT_WORKING_HOURS.days_of_week,
                max_snooze_minutes: Math.max(15, Math.min(480, parseInt(config.max_snooze_minutes) || 240))
            };

            const { data, error } = await this.supabase
                .from('prompt_engineering_settings')
                .upsert({
                    setting_key: 'working_hours',
                    setting_value: validatedConfig,
                    updated_by: updatedBy,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'setting_key' })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update working hours: ${error.message}`);
            }

            logInfo('PromptEngineerShiftService', 'Working hours config updated successfully');
            return data?.setting_value || validatedConfig;
        } catch (error) {
            logError('PromptEngineerShiftService', `Error updating working hours: ${error.message}`);
            throw error;
        }
    }

    isWithinWorkingHours(config = null) {
        const settings = config || DEFAULT_WORKING_HOURS;
        
        try {
            const now = new Date();
            const formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: settings.timezone,
                hour: 'numeric',
                minute: 'numeric',
                hour12: false,
                weekday: 'short'
            });
            
            const parts = formatter.formatToParts(now);
            const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0');
            const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0');
            const weekday = parts.find(p => p.type === 'weekday')?.value;
            
            const dayMap = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };
            const dayOfWeek = dayMap[weekday] ?? new Date().getDay();
            
            if (!settings.days_of_week.includes(dayOfWeek)) {
                return false;
            }
            
            const currentMinutes = hour * 60 + minute;
            const startMinutes = settings.start_hour * 60 + (settings.start_minute || 0);
            const endMinutes = settings.end_hour * 60 + (settings.end_minute || 0);
            
            return currentMinutes >= startMinutes && currentMinutes < endMinutes;
        } catch (error) {
            logError('PromptEngineerShiftService', `Error checking working hours: ${error.message}`);
            return true;
        }
    }

    // ==================== SNOOZE FUNCTIONALITY ====================

    async snoozeWorkItem(itemType, itemId, durationMinutes, snoozedBy, reason = null) {
        try {
            const config = await this.getWorkingHoursConfig();
            const maxSnooze = config.max_snooze_minutes || 240;
            
            const cappedDuration = Math.min(durationMinutes, maxSnooze);
            const snoozeUntil = new Date(Date.now() + cappedDuration * 60 * 1000);

            logInfo('PromptEngineerShiftService', 
                `Snoozing ${itemType} ${itemId} for ${cappedDuration} minutes until ${snoozeUntil.toISOString()}`);

            const { data, error } = await this.supabase
                .from('work_item_snoozes')
                .upsert({
                    item_type: itemType,
                    item_id: itemId,
                    snooze_until: snoozeUntil.toISOString(),
                    snoozed_by: snoozedBy,
                    reason: reason,
                    created_at: new Date().toISOString()
                }, { onConflict: 'item_type,item_id' })
                .select()
                .single();

            if (error) {
                if (error.message.includes('does not exist')) {
                    logDebug('PromptEngineerShiftService', 'Snooze table not found, returning mock success');
                    return { 
                        item_type: itemType, 
                        item_id: itemId, 
                        snooze_until: snoozeUntil.toISOString(),
                        duration_minutes: cappedDuration 
                    };
                }
                throw new Error(`Failed to snooze item: ${error.message}`);
            }

            return { ...data, duration_minutes: cappedDuration };
        } catch (error) {
            logError('PromptEngineerShiftService', `Error snoozing work item: ${error.message}`);
            throw error;
        }
    }

    async unsnoozeWorkItem(itemType, itemId) {
        try {
            const { error } = await this.supabase
                .from('work_item_snoozes')
                .delete()
                .eq('item_type', itemType)
                .eq('item_id', itemId);

            if (error && !error.message.includes('does not exist')) {
                throw new Error(`Failed to unsnooze item: ${error.message}`);
            }

            logInfo('PromptEngineerShiftService', `Unsnoozed ${itemType} ${itemId}`);
            return { success: true };
        } catch (error) {
            logError('PromptEngineerShiftService', `Error unsnoozing work item: ${error.message}`);
            throw error;
        }
    }

    async getSnoozedItems() {
        try {
            const now = new Date().toISOString();
            
            const { data, error } = await this.supabase
                .from('work_item_snoozes')
                .select('*')
                .gt('snooze_until', now);

            if (error) {
                if (error.message.includes('does not exist')) {
                    return [];
                }
                throw error;
            }

            return data || [];
        } catch (error) {
            logDebug('PromptEngineerShiftService', `Error fetching snoozed items: ${error.message}`);
            return [];
        }
    }

    async isItemSnoozed(itemType, itemId) {
        try {
            const now = new Date().toISOString();
            
            const { data, error } = await this.supabase
                .from('work_item_snoozes')
                .select('snooze_until')
                .eq('item_type', itemType)
                .eq('item_id', itemId)
                .gt('snooze_until', now)
                .maybeSingle();

            if (error) {
                if (error.message.includes('does not exist')) {
                    return false;
                }
                throw error;
            }

            return !!data;
        } catch (error) {
            return false;
        }
    }
}

export default new PromptEngineerShiftService();
export { PromptEngineerShiftService, DEFAULT_WORKING_HOURS };

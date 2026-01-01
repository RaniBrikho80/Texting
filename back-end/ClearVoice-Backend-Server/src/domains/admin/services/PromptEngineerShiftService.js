import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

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
}

export default new PromptEngineerShiftService();
export { PromptEngineerShiftService };

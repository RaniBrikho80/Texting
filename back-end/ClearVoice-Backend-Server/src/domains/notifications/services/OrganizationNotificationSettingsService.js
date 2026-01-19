import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

const ALERT_TYPES = [
    { type: 'low_balance', displayName: 'Low Balance Alert', description: 'Get notified when account balance drops below threshold', hasThreshold: true, defaultThreshold: 50.00, thresholdUnit: 'dollars' },
    { type: 'potential_deal', displayName: 'Potential Deal Alert', description: 'Get notified when AI detects high-value deals', hasThreshold: false },
    { type: 'call_transfer', displayName: 'Call Transfer Alert', description: 'Get notified when calls are transferred', hasThreshold: false },
    { type: 'campaign_milestones', displayName: 'Campaign Progress Milestones', description: 'Get notified at campaign completion milestones', hasMilestones: true, defaultMilestones: [25, 50, 75, 90, 100], thresholdUnit: 'percent' },
    { type: 'campaign_started', displayName: 'Campaign Started', description: 'Get notified when a campaign starts', hasThreshold: false },
    { type: 'card_charge_failed', displayName: 'Card Charge Failed', description: 'Get notified when a payment charge fails', hasThreshold: false },
    { type: 'card_data_missing', displayName: 'Missing/Invalid Card Data', description: 'Get notified when card data is missing or invalid', hasThreshold: false },
    { type: 'receptionist_live', displayName: 'Receptionist Goes Live', description: 'Get notified when a receptionist is activated', hasThreshold: false },
    { type: 'end_of_day_deals', displayName: 'End of Day Deals Summary', description: 'Daily summary of potential deals with AI-ranked top performers sent at end of business hours', hasThreshold: false, isScheduled: true }
];

class OrganizationNotificationSettingsService {
    constructor() {
        this.supabase = null;
    }

    _getSupabaseClient() {
        if (!this.supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(supabaseUrl, serviceRoleKey, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        }
        return this.supabase;
    }

    getAlertTypes() {
        return ALERT_TYPES;
    }

    async _getOrganizationAdminRole(organizationId) {
        try {
            // Check for both 'organization_admin' and 'org_admin' slugs as organizations may use either
            const { data: roles, error } = await this._getSupabaseClient()
                .from('roles')
                .select('id, name, slug')
                .eq('organization_id', organizationId)
                .in('slug', ['organization_admin', 'org_admin'])
                .limit(1);

            if (error) {
                logWarn('OrgNotificationSettings', 'Error fetching organization_admin role', { organizationId, error: error.message });
                return null;
            }

            // Return the first matching role, or null if none found
            return roles?.[0] || null;
        } catch (error) {
            logWarn('OrgNotificationSettings', 'Failed to fetch organization_admin role', { organizationId, error: error.message });
            return null;
        }
    }

    async _initializeDefaultSettings(organizationId) {
        try {
            logInfo('OrgNotificationSettings', 'Initializing default settings for organization', { organizationId });

            const orgAdminRole = await this._getOrganizationAdminRole(organizationId);

            const settingsToInsert = ALERT_TYPES.map(alertType => ({
                organization_id: organizationId,
                alert_type: alertType.type,
                is_enabled: true,
                delivery_method: 'both',
                threshold_value: alertType.defaultThreshold || null,
                threshold_unit: alertType.thresholdUnit || null,
                milestones: alertType.hasMilestones ? alertType.defaultMilestones : null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }));

            const { data: insertedSettings, error: insertError } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .insert(settingsToInsert)
                .select();

            if (insertError) {
                logError('OrgNotificationSettings', 'Failed to insert default settings', { organizationId, error: insertError.message });
                throw insertError;
            }

            if (orgAdminRole && insertedSettings?.length > 0) {
                const recipientsToInsert = insertedSettings.map(setting => ({
                    notification_setting_id: setting.id,
                    recipient_type: 'role',
                    role_id: orgAdminRole.id,
                    created_at: new Date().toISOString()
                }));

                const { error: recipientError } = await this._getSupabaseClient()
                    .from('notification_recipients')
                    .insert(recipientsToInsert);

                if (recipientError) {
                    logWarn('OrgNotificationSettings', 'Failed to add default recipients', { organizationId, error: recipientError.message });
                } else {
                    logInfo('OrgNotificationSettings', 'Added Organization Admin as default recipient for all alerts', { organizationId, roleId: orgAdminRole.id });
                }
            } else if (!orgAdminRole) {
                logWarn('OrgNotificationSettings', 'Organization Admin role not found - no default recipients added', { organizationId });
            }

            logInfo('OrgNotificationSettings', 'Default settings initialized', { organizationId, settingsCount: insertedSettings?.length });
            return insertedSettings;

        } catch (error) {
            logError('OrgNotificationSettings', 'Error initializing default settings', { organizationId, error: error.message });
            throw error;
        }
    }

    async getSettings(organizationId) {
        try {
            logDebug('OrgNotificationSettings', 'Fetching settings', { organizationId });

            let { data: settings, error } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .select(`
                    *,
                    notification_recipients (
                        id,
                        recipient_type,
                        user_id,
                        role_id,
                        created_at,
                        roles (
                            id,
                            name,
                            slug
                        )
                    )
                `)
                .eq('organization_id', organizationId);

            if (error) {
                logError('OrgNotificationSettings', 'Failed to fetch settings', { organizationId, error: error.message });
                throw new Error(`Failed to fetch notification settings: ${error.message}`);
            }

            if (!settings || settings.length === 0) {
                await this._initializeDefaultSettings(organizationId);

                const { data: newSettings, error: refetchError } = await this._getSupabaseClient()
                    .from('organization_notification_settings')
                    .select(`
                        *,
                        notification_recipients (
                            id,
                            recipient_type,
                            user_id,
                            role_id,
                            created_at,
                            roles (
                                id,
                                name,
                                slug
                            )
                        )
                    `)
                    .eq('organization_id', organizationId);

                if (refetchError) {
                    logError('OrgNotificationSettings', 'Failed to refetch settings after initialization', { organizationId, error: refetchError.message });
                    throw new Error(`Failed to fetch notification settings: ${refetchError.message}`);
                }

                settings = newSettings;
            }

            const settingsMap = {};
            (settings || []).forEach(setting => {
                const recipients = (setting.notification_recipients || []).map(recipient => ({
                    id: recipient.id,
                    recipientType: recipient.recipient_type,
                    userId: recipient.user_id,
                    roleId: recipient.role_id,
                    createdAt: recipient.created_at,
                    role: recipient.roles || null
                }));

                settingsMap[setting.alert_type] = {
                    id: setting.id,
                    alertType: setting.alert_type,
                    isEnabled: setting.is_enabled,
                    deliveryMethod: setting.delivery_method,
                    thresholdValue: setting.threshold_value,
                    thresholdUnit: setting.threshold_unit,
                    milestones: setting.milestones || null,
                    customMessage: setting.custom_message,
                    cooldownMinutes: setting.cooldown_minutes,
                    recipients: recipients,
                    createdAt: setting.created_at,
                    updatedAt: setting.updated_at
                };
            });

            const result = ALERT_TYPES.map(alertType => ({
                ...alertType,
                ...(settingsMap[alertType.type] || {
                    isEnabled: true,
                    deliveryMethod: 'both',
                    thresholdValue: alertType.defaultThreshold || null,
                    thresholdUnit: alertType.thresholdUnit || null,
                    milestones: alertType.hasMilestones ? alertType.defaultMilestones : null,
                    recipients: []
                })
            }));

            return { success: true, settings: result };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error fetching settings', { organizationId, error: error.message });
            throw error;
        }
    }

    _validateAndSanitizeMilestones(milestones) {
        if (!milestones || !Array.isArray(milestones)) {
            return [25, 50, 75, 90, 100];
        }

        const sanitized = milestones
            .map(m => parseInt(m, 10))
            .filter(m => !isNaN(m) && m >= 1 && m <= 100)
            .filter((m, i, arr) => arr.indexOf(m) === i)
            .sort((a, b) => a - b);

        return sanitized.length > 0 ? sanitized : [25, 50, 75, 90, 100];
    }

    async updateSetting(organizationId, alertType, updates, userId = null) {
        try {
            logInfo('OrgNotificationSettings', 'Updating setting', { organizationId, alertType, updates });

            const { data: existing, error: fetchError } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('alert_type', alertType)
                .single();

            let sanitizedMilestones = updates.milestones;
            if (alertType === 'campaign_milestones' && updates.milestones !== undefined) {
                sanitizedMilestones = this._validateAndSanitizeMilestones(updates.milestones);
            }

            const updateData = {
                is_enabled: updates.isEnabled,
                delivery_method: updates.deliveryMethod,
                threshold_value: updates.thresholdValue,
                threshold_unit: updates.thresholdUnit,
                milestones: sanitizedMilestones,
                custom_message: updates.customMessage,
                cooldown_minutes: updates.cooldownMinutes,
                updated_at: new Date().toISOString()
            };

            Object.keys(updateData).forEach(key => {
                if (updateData[key] === undefined) delete updateData[key];
            });

            let result;
            if (existing?.id) {
                const { data, error } = await this._getSupabaseClient()
                    .from('organization_notification_settings')
                    .update(updateData)
                    .eq('id', existing.id)
                    .select()
                    .single();

                if (error) throw error;
                result = data;
            } else {
                const { data, error } = await this._getSupabaseClient()
                    .from('organization_notification_settings')
                    .insert({
                        organization_id: organizationId,
                        alert_type: alertType,
                        created_by: userId,
                        ...updateData
                    })
                    .select()
                    .single();

                if (error) throw error;
                result = data;
            }

            logInfo('OrgNotificationSettings', 'Setting updated', { settingId: result.id, alertType });
            return { success: true, setting: result };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error updating setting', { organizationId, alertType, error: error.message });
            throw error;
        }
    }

    async addRecipient(settingId, recipientType, recipientId, createdBy = null) {
        try {
            logInfo('OrgNotificationSettings', 'Adding recipient', { settingId, recipientType, recipientId });

            const insertData = {
                notification_setting_id: settingId,
                recipient_type: recipientType,
                created_by: createdBy
            };

            if (recipientType === 'user') {
                insertData.user_id = recipientId;
            } else if (recipientType === 'role') {
                insertData.role_id = recipientId;
            } else {
                throw new Error('Invalid recipient type. Must be "user" or "role".');
            }

            const { data, error } = await this._getSupabaseClient()
                .from('notification_recipients')
                .insert(insertData)
                .select()
                .single();

            if (error) {
                if (error.code === '23505') {
                    throw new Error('This recipient is already assigned to this notification.');
                }
                throw error;
            }

            logInfo('OrgNotificationSettings', 'Recipient added', { recipientId: data.id });
            return { success: true, recipient: data };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error adding recipient', { settingId, error: error.message });
            throw error;
        }
    }

    async removeRecipient(recipientId) {
        try {
            logInfo('OrgNotificationSettings', 'Removing recipient', { recipientId });

            const { error } = await this._getSupabaseClient()
                .from('notification_recipients')
                .delete()
                .eq('id', recipientId);

            if (error) throw error;

            logInfo('OrgNotificationSettings', 'Recipient removed', { recipientId });
            return { success: true };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error removing recipient', { recipientId, error: error.message });
            throw error;
        }
    }

    async getRecipients(settingId) {
        try {
            const { data, error } = await this._getSupabaseClient()
                .from('notification_recipients')
                .select(`
                    id,
                    recipient_type,
                    user_id,
                    role_id,
                    created_at
                `)
                .eq('notification_setting_id', settingId);

            if (error) throw error;

            return { success: true, recipients: data || [] };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error fetching recipients', { settingId, error: error.message });
            throw error;
        }
    }

    async getRecipientsWithDetails(settingId, organizationId) {
        try {
            const { data: recipients, error: recipientsError } = await this._getSupabaseClient()
                .from('notification_recipients')
                .select('*')
                .eq('notification_setting_id', settingId);

            if (recipientsError) throw recipientsError;

            const userIds = recipients.filter(r => r.recipient_type === 'user').map(r => r.user_id);
            const roleIds = recipients.filter(r => r.recipient_type === 'role').map(r => r.role_id);

            let users = [];
            let roles = [];

            if (userIds.length > 0) {
                const { data: userData, error: userError } = await this._getSupabaseClient()
                    .from('users')
                    .select('id, email, full_name, username')
                    .in('id', userIds);
                
                if (!userError) users = userData || [];
            }

            if (roleIds.length > 0) {
                const { data: roleData, error: roleError } = await this._getSupabaseClient()
                    .from('roles')
                    .select('id, name, slug')
                    .in('id', roleIds);
                
                if (!roleError) roles = roleData || [];
            }

            const usersMap = Object.fromEntries(users.map(u => [u.id, u]));
            const rolesMap = Object.fromEntries(roles.map(r => [r.id, r]));

            const enrichedRecipients = recipients.map(r => ({
                id: r.id,
                recipientType: r.recipient_type,
                userId: r.user_id,
                roleId: r.role_id,
                createdAt: r.created_at,
                user: r.user_id ? usersMap[r.user_id] : null,
                role: r.role_id ? rolesMap[r.role_id] : null
            }));

            return { success: true, recipients: enrichedRecipients };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error fetching recipients with details', { settingId, error: error.message });
            throw error;
        }
    }

    async getOrganizationUsersAndRoles(organizationId) {
        try {
            const { data: userRoles, error: userRolesError } = await this._getSupabaseClient()
                .from('user_roles')
                .select(`
                    user_id,
                    role_id,
                    roles (id, name, slug)
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (userRolesError) throw userRolesError;

            const userIds = [...new Set(userRoles.map(ur => ur.user_id))];

            const { data: users, error: usersError } = await this._getSupabaseClient()
                .from('users')
                .select('id, email, full_name, username')
                .in('id', userIds);

            if (usersError) throw usersError;

            const uniqueRoles = [];
            const seenRoleIds = new Set();
            userRoles.forEach(ur => {
                if (ur.roles && !seenRoleIds.has(ur.roles.id)) {
                    seenRoleIds.add(ur.roles.id);
                    uniqueRoles.push(ur.roles);
                }
            });

            return {
                success: true,
                users: users || [],
                roles: uniqueRoles
            };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error fetching org users and roles', { organizationId, error: error.message });
            throw error;
        }
    }

    async initializeSettingsForOrganization(organizationId, createdBy = null) {
        try {
            logInfo('OrgNotificationSettings', 'Initializing settings for organization', { organizationId });

            const insertData = ALERT_TYPES.map(alertType => ({
                organization_id: organizationId,
                alert_type: alertType.type,
                is_enabled: false,
                delivery_method: 'both',
                threshold_value: alertType.defaultThreshold || null,
                threshold_unit: alertType.thresholdUnit || null,
                created_by: createdBy
            }));

            const { data, error } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .upsert(insertData, { onConflict: 'organization_id,alert_type' })
                .select();

            if (error) throw error;

            logInfo('OrgNotificationSettings', 'Settings initialized', { organizationId, count: data.length });
            return { success: true, settings: data };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error initializing settings', { organizationId, error: error.message });
            throw error;
        }
    }

    /**
     * Backfill default Organization Admin recipients for all organizations
     * This adds the organization_admin role as a recipient for all alert types
     * where no recipients are currently configured
     */
    async backfillDefaultRecipients() {
        try {
            logInfo('OrgNotificationSettings', 'Starting backfill of default recipients for all organizations');

            // Get all organizations
            const { data: organizations, error: orgsError } = await this._getSupabaseClient()
                .from('organizations')
                .select('id, name')
                .eq('status', 'active');

            if (orgsError) throw orgsError;

            const results = {
                totalOrganizations: organizations?.length || 0,
                processed: 0,
                updated: 0,
                skipped: 0,
                errors: []
            };

            for (const org of organizations || []) {
                try {
                    const orgResult = await this._backfillRecipientsForOrganization(org.id);
                    results.processed++;
                    
                    if (orgResult.updated > 0) {
                        results.updated++;
                        logInfo('OrgNotificationSettings', `Backfilled ${orgResult.updated} settings for org`, { 
                            organizationId: org.id, 
                            organizationName: org.name 
                        });
                    } else {
                        results.skipped++;
                    }
                } catch (orgError) {
                    results.errors.push({ organizationId: org.id, error: orgError.message });
                    logError('OrgNotificationSettings', 'Error backfilling org', { organizationId: org.id, error: orgError.message });
                }
            }

            logInfo('OrgNotificationSettings', 'Backfill completed', results);
            return { success: true, results };

        } catch (error) {
            logError('OrgNotificationSettings', 'Error during backfill', { error: error.message });
            throw error;
        }
    }

    async _backfillRecipientsForOrganization(organizationId) {
        const result = { updated: 0, skipped: 0 };

        // Get the organization_admin role
        const orgAdminRole = await this._getOrganizationAdminRole(organizationId);
        if (!orgAdminRole) {
            logDebug('OrgNotificationSettings', 'No organization_admin role found for org', { organizationId });
            return result;
        }

        // Get all notification settings for this organization
        const { data: settings, error: settingsError } = await this._getSupabaseClient()
            .from('organization_notification_settings')
            .select(`
                id,
                alert_type,
                notification_recipients (id)
            `)
            .eq('organization_id', organizationId);

        if (settingsError) throw settingsError;

        // If no settings exist, initialize them first
        if (!settings || settings.length === 0) {
            await this._initializeDefaultSettings(organizationId);
            return { updated: ALERT_TYPES.length, skipped: 0 };
        }

        // For each setting without recipients, add the org admin role
        for (const setting of settings) {
            if (!setting.notification_recipients || setting.notification_recipients.length === 0) {
                // Check if org admin recipient already exists (shouldn't, but be safe)
                const { data: existingRecipient } = await this._getSupabaseClient()
                    .from('notification_recipients')
                    .select('id')
                    .eq('notification_setting_id', setting.id)
                    .eq('recipient_type', 'role')
                    .eq('role_id', orgAdminRole.id)
                    .single();

                if (!existingRecipient) {
                    const { error: insertError } = await this._getSupabaseClient()
                        .from('notification_recipients')
                        .insert({
                            notification_setting_id: setting.id,
                            recipient_type: 'role',
                            role_id: orgAdminRole.id,
                            created_at: new Date().toISOString()
                        });

                    if (insertError) {
                        logWarn('OrgNotificationSettings', 'Failed to add default recipient', { 
                            settingId: setting.id, 
                            alertType: setting.alert_type,
                            error: insertError.message 
                        });
                    } else {
                        result.updated++;
                    }
                } else {
                    result.skipped++;
                }
            } else {
                result.skipped++;
            }
        }

        return result;
    }
}

export const organizationNotificationSettingsService = new OrganizationNotificationSettingsService();
export default OrganizationNotificationSettingsService;

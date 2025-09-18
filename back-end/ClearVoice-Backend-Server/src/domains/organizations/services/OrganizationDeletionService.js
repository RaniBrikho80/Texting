import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { decrypt } from '../../../shared/encryption.js';

/**
 * Organization Deletion Service - Handles comprehensive organization deletion
 * including all related data and Twilio resources
 */
class OrganizationDeletionService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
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
        
        // Initialize master Twilio client
        this.masterTwilioClient = twilio(
            process.env.TWILIO_MASTER_ACCOUNT_SID,
            process.env.TWILIO_MASTER_AUTH_TOKEN
        );
    }

    /**
     * Main deletion method - orchestrates the entire deletion process
     * @param {string} organizationId - Organization ID to delete
     * @param {Object} options - Deletion options
     * @param {string} options.mode - 'soft' or 'hard' deletion
     * @param {boolean} options.force - Skip safety checks
     * @param {string} options.deletedBy - User ID performing the deletion
     * @returns {Promise<Object>} Deletion results
     */
    async deleteOrganization(organizationId, options = {}) {
        const { mode = 'soft', force = false, deletedBy } = options;
        
        console.log(`[OrganizationDeletionService] Starting ${mode} deletion of organization ${organizationId}`);
        
        const results = {
            organizationId,
            mode,
            timestamp: new Date().toISOString(),
            deletedBy,
            steps: {},
            errors: [],
            success: false
        };

        try {
            // 1. Fetch organization details
            const { data: organization, error: fetchError } = await this.supabase
                .from('organizations')
                .select('*')
                .eq('id', organizationId)
                .single();

            if (fetchError || !organization) {
                throw new Error(`Organization not found: ${organizationId}`);
            }

            results.organizationName = organization.name;
            results.steps.fetchOrganization = { success: true };

            // 2. Safety checks (unless force is true)
            if (!force) {
                const safetyCheck = await this.performSafetyChecks(organizationId);
                if (!safetyCheck.safe) {
                    throw new Error(`Safety check failed: ${safetyCheck.reason}`);
                }
                results.steps.safetyChecks = { success: true, details: safetyCheck };
            }

            // 3. Clean up Twilio resources
            if (organization.twilio_account_sid) {
                const twilioCleanup = await this.cleanupTwilioResources(organization);
                results.steps.twilioCleanup = twilioCleanup;
            }

            // 4. Clean up database resources based on mode
            if (mode === 'hard') {
                const dbCleanup = await this.performHardDeleteDatabase(organizationId);
                results.steps.databaseCleanup = dbCleanup;
            } else {
                const softDelete = await this.performSoftDelete(organizationId);
                results.steps.softDelete = softDelete;
            }

            // 5. Log the deletion
            await this.logDeletion(organizationId, deletedBy, mode, results);

            results.success = true;
            console.log(`[OrganizationDeletionService] Successfully completed ${mode} deletion of organization ${organizationId}`);

        } catch (error) {
            console.error(`[OrganizationDeletionService] Error during deletion:`, error);
            results.errors.push({
                stage: 'main',
                error: error.message,
                stack: error.stack
            });
        }

        return results;
    }

    /**
     * Perform safety checks before deletion
     */
    async performSafetyChecks(organizationId) {
        const checks = {
            safe: true,
            reason: null,
            details: {}
        };

        try {
            // Check for active campaigns
            const { data: activeCampaigns, error: campaignError } = await this.supabase
                .from('campaigns')
                .select('id, name, status')
                .eq('organization_id', organizationId)
                .in('status', ['active', 'running', 'scheduled']);

            if (activeCampaigns && activeCampaigns.length > 0) {
                checks.safe = false;
                checks.reason = `Organization has ${activeCampaigns.length} active campaigns`;
                checks.details.activeCampaigns = activeCampaigns;
            }

            // Check for active calls
            const { data: activeCalls, error: callError } = await this.supabase
                .from('campaign_calls')
                .select('id, status')
                .eq('organization_id', organizationId)
                .in('status', ['initiated', 'ringing', 'in-progress']);

            if (activeCalls && activeCalls.length > 0) {
                checks.safe = false;
                checks.reason = `Organization has ${activeCalls.length} active calls`;
                checks.details.activeCalls = activeCalls.length;
            }

        } catch (error) {
            console.error('[OrganizationDeletionService] Error during safety checks:', error);
            checks.safe = false;
            checks.reason = `Safety check error: ${error.message}`;
        }

        return checks;
    }

    /**
     * Clean up all Twilio resources for the organization
     */
    async cleanupTwilioResources(organization) {
        const results = {
            success: false,
            details: {},
            errors: []
        };

        try {
            // Decrypt auth token if needed
            let authToken = organization.twilio_auth_token;
            if (authToken && authToken.includes(':')) {
                authToken = decrypt(authToken);
            }

            // Create subaccount client
            const subaccountClient = twilio(organization.twilio_account_sid, authToken);

            // 1. Release all phone numbers
            try {
                const phoneNumbers = await subaccountClient.incomingPhoneNumbers.list();
                results.details.phoneNumbersFound = phoneNumbers.length;
                
                for (const phoneNumber of phoneNumbers) {
                    try {
                        await phoneNumber.remove();
                        console.log(`[OrganizationDeletionService] Released phone number ${phoneNumber.phoneNumber}`);
                    } catch (error) {
                        console.error(`[OrganizationDeletionService] Failed to release ${phoneNumber.phoneNumber}:`, error.message);
                        results.errors.push({
                            type: 'phone_number_release',
                            number: phoneNumber.phoneNumber,
                            error: error.message
                        });
                    }
                }
                results.details.phoneNumbersReleased = phoneNumbers.length - results.errors.filter(e => e.type === 'phone_number_release').length;
            } catch (error) {
                console.error('[OrganizationDeletionService] Error listing phone numbers:', error.message);
                results.errors.push({
                    type: 'phone_number_list',
                    error: error.message
                });
            }

            // 2. Delete TwiML applications
            if (organization.twiml_app_sid) {
                try {
                    await subaccountClient.applications(organization.twiml_app_sid).remove();
                    results.details.twimlAppDeleted = true;
                    console.log(`[OrganizationDeletionService] Deleted TwiML app ${organization.twiml_app_sid}`);
                } catch (error) {
                    console.error('[OrganizationDeletionService] Error deleting TwiML app:', error.message);
                    results.errors.push({
                        type: 'twiml_app_deletion',
                        error: error.message
                    });
                }
            }

            // 3. Delete API keys
            if (organization.twilio_api_key) {
                try {
                    await subaccountClient.keys(organization.twilio_api_key).remove();
                    results.details.apiKeyDeleted = true;
                    console.log(`[OrganizationDeletionService] Deleted API key ${organization.twilio_api_key}`);
                } catch (error) {
                    console.error('[OrganizationDeletionService] Error deleting API key:', error.message);
                    results.errors.push({
                        type: 'api_key_deletion',
                        error: error.message
                    });
                }
            }

            // 4. Close the subaccount
            try {
                const account = await this.masterTwilioClient.api.v2010.accounts(organization.twilio_account_sid).fetch();
                if (account.status !== 'closed' && account.status !== 'suspended') {
                    await this.masterTwilioClient.api.v2010.accounts(organization.twilio_account_sid).update({ status: 'closed' });
                    results.details.subaccountClosed = true;
                    console.log(`[OrganizationDeletionService] Closed Twilio subaccount ${organization.twilio_account_sid}`);
                } else {
                    results.details.subaccountStatus = account.status;
                }
            } catch (error) {
                console.error('[OrganizationDeletionService] Error closing subaccount:', error.message);
                results.errors.push({
                    type: 'subaccount_closure',
                    error: error.message
                });
            }

            results.success = results.errors.length === 0;

        } catch (error) {
            console.error('[OrganizationDeletionService] Critical error in Twilio cleanup:', error);
            results.errors.push({
                type: 'critical',
                error: error.message
            });
        }

        return results;
    }

    /**
     * Perform soft delete - just update status
     */
    async performSoftDelete(organizationId) {
        const results = {
            success: false,
            details: {}
        };

        try {
            const { data, error } = await this.supabase
                .from('organizations')
                .update({ 
                    status: 'deleted',
                    updated_at: new Date().toISOString()
                })
                .eq('id', organizationId)
                .select()
                .single();

            if (error) throw error;

            results.success = true;
            results.details = data;

        } catch (error) {
            console.error('[OrganizationDeletionService] Error in soft delete:', error);
            results.error = error.message;
        }

        return results;
    }

    /**
     * Perform hard delete - remove all related data
     */
    async performHardDeleteDatabase(organizationId) {
        const results = {
            success: false,
            details: {},
            deletedCounts: {}
        };

        // Define tables to clean up in order (respecting foreign key constraints)
        const tablesToClean = [
            // First, delete dependent records
            { table: 'campaign_calls', field: 'organization_id' },
            { table: 'campaign_lead_assignments', field: 'organization_id' },
            { table: 'campaigns', field: 'organization_id' },
            { table: 'softphone_extensions', field: 'organization_id' },
            { table: 'organization_prompts', field: 'organization_id' },
            { table: 'phone_numbers', field: 'organization_id' },
            { table: 'organization_balances', field: 'organization_id' },
            { table: 'user_roles', field: 'organization_id' },
            { table: 'roles', field: 'organization_id' },
            { table: 'audit_logs', field: 'organization_id' },
            // Additional tables as needed
        ];

        try {
            // Delete from each table
            for (const { table, field } of tablesToClean) {
                try {
                    const { data, error, count } = await this.supabase
                        .from(table)
                        .delete()
                        .eq(field, organizationId)
                        .select('id', { count: 'exact', head: true });

                    if (error) {
                        console.error(`[OrganizationDeletionService] Error deleting from ${table}:`, error);
                        results.details[table] = { error: error.message };
                    } else {
                        results.deletedCounts[table] = count || 0;
                        console.log(`[OrganizationDeletionService] Deleted ${count || 0} records from ${table}`);
                    }
                } catch (error) {
                    console.error(`[OrganizationDeletionService] Critical error with ${table}:`, error);
                    results.details[table] = { error: error.message };
                }
            }

            // Finally, delete the organization itself
            const { error: orgError } = await this.supabase
                .from('organizations')
                .delete()
                .eq('id', organizationId);

            if (orgError) {
                throw new Error(`Failed to delete organization record: ${orgError.message}`);
            }

            results.success = true;
            results.deletedCounts.organization = 1;

        } catch (error) {
            console.error('[OrganizationDeletionService] Error in hard delete:', error);
            results.error = error.message;
        }

        return results;
    }

    /**
     * Log the deletion for audit purposes
     */
    async logDeletion(organizationId, deletedBy, mode, results) {
        try {
            const { error } = await this.supabase
                .from('audit_logs')
                .insert({
                    organization_id: mode === 'hard' ? null : organizationId, // null if hard deleted
                    user_id: deletedBy,
                    action: `organization_${mode}_delete`,
                    resource_type: 'organization',
                    resource_id: organizationId,
                    details: {
                        mode,
                        results: results,
                        timestamp: new Date().toISOString()
                    }
                });

            if (error) {
                console.error('[OrganizationDeletionService] Error logging deletion:', error);
            }
        } catch (error) {
            console.error('[OrganizationDeletionService] Critical error logging deletion:', error);
        }
    }

    /**
     * Export organization data before deletion (for archive mode)
     */
    async exportOrganizationData(organizationId) {
        const exportData = {
            timestamp: new Date().toISOString(),
            organizationId,
            data: {}
        };

        const tablesToExport = [
            'organizations',
            'phone_numbers',
            'campaigns',
            'campaign_calls',
            'organization_prompts',
            'softphone_extensions',
            'user_roles',
            'roles'
        ];

        for (const table of tablesToExport) {
            try {
                const { data, error } = await this.supabase
                    .from(table)
                    .select('*')
                    .eq(table === 'organizations' ? 'id' : 'organization_id', organizationId);

                if (!error && data) {
                    exportData.data[table] = data;
                }
            } catch (error) {
                console.error(`[OrganizationDeletionService] Error exporting ${table}:`, error);
            }
        }

        return exportData;
    }
}

export default OrganizationDeletionService;
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import { getCampaignSuccessMetrics } from '../../../../tools/analysis/campaign-transcript-analyzer.js';
import { BillingService } from '../../billing/services/BillingService.js';
import { removeCampaignFromQueue } from './autodialer.js';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';
import { validatePhoneNumberOrThrow } from '../../../../utils/phoneValidation.js';
import { organizationAlertService } from '../../notifications/services/OrganizationAlertService.js';

/**
 * Campaign Service - Main business logic for campaign management
 * Handles CRUD operations and campaign lifecycle management
 */
class CampaignService {
    constructor(supabase = null) {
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
        
        // Initialize billing service for balance checks
        this.billingService = new BillingService();
        
        // Cache for campaign data
        this.campaignCache = new Map();
        
        // Cache for campaign progress to improve performance for frequent polling
        this.progressCache = new Map();
        this.progressCacheExpiry = 60000; // 60 second cache for progress data - reduce DB load during analytics viewing
        
        // Minimum balance required to start a campaign (in dollars)
        this.minimumCampaignBalance = 10.00; // $10 minimum to cover initial calls
    }

    /**
     * Invalidate progress cache for a campaign
     * Call this when campaign data changes (new calls, lead updates, etc.)
     */
    invalidateProgressCache(organizationId, campaignId) {
        const cacheKey = `${organizationId}-${campaignId}`;
        this.progressCache.delete(cacheKey);
        logDebug('CampaignService', `Invalidated progress cache for campaign ${campaignId}`);
    }

    /**
     * Get the minimum balance required to start a campaign
     * @returns {number} Minimum balance in dollars
     */
    getMinimumCampaignBalance() {
        return this.minimumCampaignBalance;
    }

    /**
     * Set the minimum balance required to start a campaign
     * @param {number} amount - Minimum balance in dollars
     */
    setMinimumCampaignBalance(amount) {
        if (amount < 0) {
            throw new Error('Minimum campaign balance cannot be negative');
        }
        this.minimumCampaignBalance = amount;
        logInfo('CampaignService', `Minimum campaign balance updated to $${amount.toFixed(2)}`);
    }

    /**
     * Create a new campaign
     * @param {string} organizationId - Organization ID
     * @param {Object} campaignData - Campaign configuration
     * @param {string} userId - User creating the campaign
     * @returns {Promise<Object>} Created campaign
     */
    async createCampaign(organizationId, campaignData, userId = null) {
        try {
            logInfo('CampaignService', `Creating campaign for organization ${organizationId}`, { campaignData });

            // Validate required fields
            if (!campaignData.name) {
                throw new Error('Campaign name is required');
            }

            // Validate and process dial_rate if provided
            let validatedDialRate = 1; // Default to 1 CPS
            if (campaignData.dial_rate !== undefined) {
                const dialRate = Math.round(parseFloat(campaignData.dial_rate));
                if (isNaN(dialRate) || dialRate < 1 || dialRate > 100) {
                    throw new Error('dial_rate must be an integer between 1 and 100');
                }
                
                // Get organization's CPS limit
                const { data: orgData, error: orgError } = await this.supabase
                    .from('organizations')
                    .select('twilio_cps_limit')
                    .eq('id', organizationId)
                    .single();
                
                if (orgError) {
                    logError('CampaignService', `Failed to fetch org CPS limit: ${orgError.message}`);
                    throw new Error('Failed to validate dial rate against organization limits');
                }
                
                const cpsLimit = orgData?.twilio_cps_limit || 1;
                
                // Get current CPS usage from active campaigns
                const { data: activeCampaigns, error: campaignsError } = await this.supabase
                    .from('campaigns')
                    .select('id, dial_rate')
                    .eq('organization_id', organizationId)
                    .eq('status', 'active');
                
                if (campaignsError) {
                    logError('CampaignService', `Failed to fetch active campaigns: ${campaignsError.message}`);
                    throw new Error('Failed to validate dial rate against current usage');
                }
                
                const usedCps = (activeCampaigns || []).reduce((sum, c) => sum + (parseFloat(c.dial_rate) || 0), 0);
                const availableCps = Math.max(cpsLimit - usedCps, 0);
                
                if (dialRate > availableCps) {
                    throw new Error(`Requested dial rate (${dialRate} CPS) exceeds available budget (${availableCps.toFixed(2)} CPS). Total org limit is ${cpsLimit} CPS.`);
                }
                
                validatedDialRate = dialRate;
                logInfo('CampaignService', `Dial rate validated: ${dialRate} CPS (available: ${availableCps}, limit: ${cpsLimit})`);
            }

            // Check if creating from library agent
            const isLibraryAgent = !!campaignData.library_agent_id;
            let libraryAgent = null;

            if (isLibraryAgent) {
                // Fetch library agent configuration
                const { data: agentData, error: agentError } = await this.supabase
                    .from('campaign_agent_library')
                    .select('*')
                    .eq('id', campaignData.library_agent_id)
                    .eq('organization_id', organizationId)
                    .single();

                if (agentError || !agentData) {
                    throw new Error('Library agent not found');
                }

                libraryAgent = agentData;
                logInfo('CampaignService', `Using library agent: ${libraryAgent.name}`);
            }

            // Prepare campaign data with defaults
            const campaign = {
                organization_id: organizationId,
                name: campaignData.name,
                description: campaignData.description || null,
                status: 'draft',
                max_attempts: campaignData.max_attempts || 3,
                attempt_spacing_minutes: campaignData.attempt_spacing_minutes || 60,
                dialing_window_start: campaignData.dialing_window_start || '09:00:00',
                dialing_window_end: campaignData.dialing_window_end || '17:00:00',
                dialing_window_timezone: campaignData.dialing_window_timezone || 'America/New_York',
                auto_flag_non_responsive: campaignData.auto_flag_non_responsive !== false,
                auto_flag_attempts_threshold: campaignData.auto_flag_attempts_threshold || 3,
                max_concurrent_calls: campaignData.max_concurrent_calls || null,
                transfer_mode: campaignData.transfer_mode || 'softphone',
                transfer_phone_number: campaignData.transfer_phone_number || campaignData.transfer_number || null,
                warm_transfer_enabled: campaignData.warm_transfer_enabled === true,
                caller_id_mode: campaignData.caller_id_mode || 'lojiq_number',
                scheduled_launch_date: campaignData.scheduled_launch_date || null,
                auto_start_enabled: campaignData.auto_start_enabled || false,
                voice_config: campaignData.voice_config || (libraryAgent ? libraryAgent.voice_config : null),
                created_by: userId,
                dial_rate: validatedDialRate,
                intake_session_id: campaignData.intake_session_id || null
            };

            // If using library agent, set campaign to ready-for-testing state
            if (isLibraryAgent) {
                campaign.campaign_agent_id = campaignData.library_agent_id; // Track which library agent was used
                campaign.agent_configured = true;
                campaign.configuration_status = 'published';
                campaign.configuration_completed_at = new Date().toISOString();
                campaign.assigned_prompt_engineer_id = libraryAgent.created_by || userId;
                campaign.assigned_at = new Date().toISOString();
                campaign.enable_amd = libraryAgent.enable_amd !== undefined ? libraryAgent.enable_amd : true;
            }

            // Validate transfer configuration
            if (campaign.transfer_mode === 'phone' && !campaign.transfer_phone_number) {
                throw new Error('Transfer phone number is required when transfer mode is set to phone');
            }
            
            // Validate and normalize transfer phone number to E.164 format
            if (campaign.transfer_phone_number) {
                try {
                    // Validate and normalize to E.164 format
                    campaign.transfer_phone_number = validatePhoneNumberOrThrow(
                        campaign.transfer_phone_number,
                        'Transfer phone number'
                    );
                    logInfo('CampaignService', `Transfer phone number validated and normalized to E.164: ${campaign.transfer_phone_number}`);
                } catch (validationError) {
                    throw new Error(`Invalid transfer phone number: ${validationError.message}. Must be in E.164 format (+[country code][number], e.g., +14155552671)`);
                }
            }

            const { data, error} = await this.supabase
                .from('campaigns')
                .insert(campaign)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to create campaign: ${error.message}`);
            }

            // If using library agent, create prompt from library configuration
            if (isLibraryAgent && libraryAgent) {
                try {
                    const promptData = {
                        organization_id: organizationId,
                        prompt_name: `campaign_${data.id}`,
                        prompt_content: libraryAgent.prompt,
                        prompt_type: 'outbound',
                        agent_type: libraryAgent.industry || 'sales',
                        template_variables: {
                            campaign_name: data.name
                        },
                        is_active: true
                    };

                    const { data: promptResult, error: promptError } = await this.supabase
                        .from('organization_prompts')
                        .insert(promptData)
                        .select('id')
                        .single();

                    if (promptError) {
                        logError('CampaignService', `Failed to create prompt for library agent campaign: ${promptError.message}`);
                        // Continue anyway - prompt can be created later
                    } else if (promptResult) {
                        // Update campaign with prompt_id reference
                        const { error: updateError } = await this.supabase
                            .from('campaigns')
                            .update({ prompt_id: promptResult.id })
                            .eq('id', data.id);

                        if (updateError) {
                            logError('CampaignService', `Failed to link prompt to campaign: ${updateError.message}`);
                        } else {
                            data.prompt_id = promptResult.id;
                            logInfo('CampaignService', `Created prompt and linked to campaign ${data.id}`);
                        }
                    }
                } catch (promptError) {
                    logError('CampaignService', `Error creating prompt from library agent:`, promptError);
                    // Continue anyway - prompt can be created later
                }
            }

            // Clear cache
            this._clearCampaignCache(organizationId);

            logInfo('CampaignService', `Campaign created successfully: ${data.id}${isLibraryAgent ? ' (from library agent)' : ''}`);
            return data;
        } catch (error) {
            logError('CampaignService', `Failed to create campaign for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Get campaign by ID
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Campaign data
     */
    async getCampaign(organizationId, campaignId) {
        try {
            const cacheKey = `${organizationId}-${campaignId}`;
            
            // Check cache first
            if (this.campaignCache.has(cacheKey)) {
                return this.campaignCache.get(cacheKey);
            }

            const { data, error } = await this.supabase
                .from('campaigns')
                .select(`
                    *,
                    created_by_user:users!campaigns_created_by_fkey(id, email, full_name)
                `)
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .single();

            if (error) {
                throw new Error(`Failed to get campaign: ${error.message}`);
            }

            if (!data) {
                throw new Error('Campaign not found');
            }

            // Cache the result
            this.campaignCache.set(cacheKey, data);

            return data;
        } catch (error) {
            logError('CampaignService', `Failed to get campaign ${campaignId} for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * List campaigns for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} List of campaigns
     */
    async listCampaigns(organizationId, filters = {}) {
        try {
            let query = this.supabase
                .from('campaigns')
                .select('*')
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.status) {
                query = query.eq('status', filters.status);
            }
            if (filters.configuration_status) {
                query = query.eq('configuration_status', filters.configuration_status);
            }
            if (filters.search) {
                query = query.or(`name.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
            }

            const { data, error } = await query.order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to list campaigns: ${error.message}`);
            }

            const campaigns = data || [];

            // Sort campaigns by status priority (active first), then by created_at DESC
            // Status priority: active (0) > scheduled (1) > paused (2) > other (3)
            campaigns.sort((a, b) => {
                const statusPriority = {
                    'active': 0,
                    'scheduled': 1,
                    'paused': 2,
                    'completed': 3,
                    'draft': 4
                };
                
                const priorityA = statusPriority[a.status] ?? 5;
                const priorityB = statusPriority[b.status] ?? 5;
                
                // First sort by status priority
                if (priorityA !== priorityB) {
                    return priorityA - priorityB;
                }
                
                // Then sort by created_at DESC (newest first within same status)
                const dateA = new Date(a.created_at);
                const dateB = new Date(b.created_at);
                return dateB - dateA;
            });

            return campaigns;
        } catch (error) {
            logError('CampaignService', `Failed to list campaigns for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Cancel in-flight Twilio calls for a campaign
     * @param {string} campaignId - Campaign ID
     * @param {string} campaignName - Campaign name for logging
     * @param {string} organizationId - Organization ID to get correct Twilio client
     * @returns {Promise<Object>} Cancellation results
     * @private
     */
    async _cancelInFlightCalls(campaignId, campaignName, organizationId) {
        try {
            logInfo('CampaignService', `🛑 Cancelling in-flight Twilio calls for paused campaign: ${campaignName} (${campaignId})`);

            // Get organization-specific Twilio client (critical for organizations with their own subaccounts)
            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                logError('CampaignService', `Cannot cancel calls - failed to get Twilio client for organization ${organizationId}`);
                return { cancelled: 0, errors: 1, skipped: 0 };
            }

            // Query all active calls for this campaign
            const { data: activeCalls, error: queryError } = await this.supabase
                .from('calls')
                .select('call_sid, status, lead_id')
                .eq('campaign_id', campaignId)
                .in('status', ['queued', 'ringing', 'in-progress']);

            if (queryError) {
                logError('CampaignService', `Error querying active calls for campaign ${campaignId}:`, queryError);
                return { cancelled: 0, errors: 1, skipped: 0 };
            }

            if (!activeCalls || activeCalls.length === 0) {
                logInfo('CampaignService', `✅ No active calls to cancel for campaign ${campaignName}`);
                return { cancelled: 0, errors: 0, skipped: 0 };
            }

            logInfo('CampaignService', `Found ${activeCalls.length} active calls for campaign ${campaignName}:`, {
                queued: activeCalls.filter(c => c.status === 'queued').length,
                ringing: activeCalls.filter(c => c.status === 'ringing').length,
                inProgress: activeCalls.filter(c => c.status === 'in-progress').length
            });

            const results = {
                cancelled: 0,
                errors: 0,
                skipped: 0
            };

            // Cancel calls that are queued or ringing (can't cancel in-progress calls mid-conversation)
            const cancellableCalls = activeCalls.filter(call => 
                call.status === 'queued' || call.status === 'ringing'
            );

            for (const call of cancellableCalls) {
                try {
                    logInfo('CampaignService', `Cancelling Twilio call ${call.call_sid} (status: ${call.status})`);
                    
                    await twilioClient.calls(call.call_sid)
                        .update({ status: 'canceled' });
                    
                    results.cancelled++;
                    logInfo('CampaignService', `✅ Cancelled call ${call.call_sid}`);
                } catch (twilioError) {
                    results.errors++;
                    logError('CampaignService', `❌ Failed to cancel call ${call.call_sid}:`, {
                        error: twilioError.message,
                        code: twilioError.code,
                        status: twilioError.status,
                        organization_id: organizationId,
                        campaign_id: campaignId,
                        note: 'Check if this organization uses its own Twilio subaccount'
                    });
                }
            }

            // Count in-progress calls as skipped (can't cancel mid-conversation)
            results.skipped = activeCalls.filter(c => c.status === 'in-progress').length;
            if (results.skipped > 0) {
                logInfo('CampaignService', `⏭️ Skipped ${results.skipped} in-progress calls (will complete naturally)`);
            }

            logInfo('CampaignService', `🎯 Call cancellation complete for campaign ${campaignName}:`, results);
            return results;
        } catch (error) {
            logError('CampaignService', `Error cancelling in-flight calls for campaign ${campaignId}:`, error);
            return { cancelled: 0, errors: 1, skipped: 0 };
        }
    }

    /**
     * Update campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {Object} updates - Fields to update
     * @returns {Promise<Object>} Updated campaign
     */
    async updateCampaign(organizationId, campaignId, updates) {
        try {
            logInfo('CampaignService', `Updating campaign ${campaignId}`, { updates });

            // Check if status is being changed to 'paused'
            const isPausing = updates.status === 'paused';
            let campaignName = null;

            if (isPausing) {
                // Get campaign name for logging
                const existingCampaign = await this.getCampaign(organizationId, campaignId);
                campaignName = existingCampaign?.name || 'Unknown Campaign';
            }

            // Remove fields that shouldn't be updated directly
            const allowedUpdates = { ...updates };
            delete allowedUpdates.id;
            delete allowedUpdates.organization_id;
            delete allowedUpdates.created_at;
            delete allowedUpdates.created_by;

            const { data, error } = await this.supabase
                .from('campaigns')
                .update(allowedUpdates)
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update campaign: ${error.message}`);
            }

            if (!data) {
                throw new Error('Campaign not found');
            }

            // If campaign was paused, cancel in-flight Twilio calls
            if (isPausing) {
                logInfo('CampaignService', `Campaign "${campaignName}" paused - cancelling in-flight calls...`);
                const cancelResults = await this._cancelInFlightCalls(campaignId, campaignName, organizationId);
                logInfo('CampaignService', `In-flight call cancellation results:`, cancelResults);
            }

            // Clear cache
            this._clearCampaignCache(organizationId, campaignId);

            logInfo('CampaignService', `Campaign updated successfully: ${campaignId}`);
            return data;
        } catch (error) {
            logError('CampaignService', `Failed to update campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Delete campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<boolean>} Success status
     */
    async deleteCampaign(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Deleting campaign ${campaignId}`);

            // Check if campaign can be deleted (not active)
            const campaign = await this.getCampaign(organizationId, campaignId);
            if (campaign.status === 'active') {
                throw new Error('Cannot delete active campaign. Please pause or complete it first.');
            }

            // Clean up related temp_call_details records first
            const { error: tempCallDetailsError } = await this.supabase
                .from('temp_call_details')
                .delete()
                .eq('campaign_id', campaignId);

            if (tempCallDetailsError) {
                logError('CampaignService', `Failed to delete temp_call_details for campaign ${campaignId}`, tempCallDetailsError);
            }

            // Delete the campaign
            const { error } = await this.supabase
                .from('campaigns')
                .delete()
                .eq('id', campaignId)
                .eq('organization_id', organizationId);

            if (error) {
                throw new Error(`Failed to delete campaign: ${error.message}`);
            }

            // Clear cache
            this._clearCampaignCache(organizationId, campaignId);

            logInfo('CampaignService', `Campaign deleted successfully: ${campaignId}`);
            return true;
        } catch (error) {
            logError('CampaignService', `Failed to delete campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Check if organization has sufficient balance to start a campaign
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} True if sufficient balance, throws error if not
     * @private
     */
    async _checkMinimumBalance(organizationId) {
        try {
            // Validate organization ID format
            if (!organizationId || typeof organizationId !== 'string') {
                throw new Error('Invalid organization ID provided');
            }
            
            // Check if it looks like a UUID (basic validation)
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(organizationId)) {
                throw new Error('Organization ID must be a valid UUID format');
            }
            
            const balance = await this.billingService.getOrganizationBalance(organizationId);
            
            if (balance.balance < this.minimumCampaignBalance) {
                throw new Error(
                    `Insufficient balance to start campaign. Minimum required: $${this.minimumCampaignBalance.toFixed(2)}, ` +
                    `current balance: $${balance.balance.toFixed(2)}. Please add funds to your account.`
                );
            }
            
            logDebug('CampaignService',
                `Balance check passed for organization ${organizationId}: $${balance.balance.toFixed(2)} >= $${this.minimumCampaignBalance.toFixed(2)}`
            );
            
            return true;
        } catch (error) {
            if (error.message.includes('Insufficient balance') ||
                error.message.includes('Invalid organization ID') ||
                error.message.includes('Organization ID must be')) {
                throw error; // Re-throw validation and balance-specific errors
            }
            
            // Handle database-specific errors
            if (error.message.includes('invalid input syntax for type uuid')) {
                throw new Error('Invalid organization ID format provided');
            }
            
            logError('CampaignService', `Failed to check balance for organization ${organizationId}`, error);
            throw new Error(`Unable to verify account balance. Please try again or contact support.`);
        }
    }

    /**
     * Launch campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Updated campaign
     */
    async launchCampaign(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Launching campaign ${campaignId}`);

            // Check minimum balance requirement before launching
            await this._checkMinimumBalance(organizationId);

            const updates = {
                status: 'active',
                launched_at: new Date().toISOString(),
                paused_at: null,
                completed_at: null,
                cancelled_at: null
            };

            const campaign = await this.updateCampaign(organizationId, campaignId, updates);
            
            // Send campaign started alert
            try {
                await organizationAlertService.sendAlert(organizationId, 'campaign_started', {
                    campaignId,
                    campaignName: campaign.name || 'Untitled Campaign'
                });
            } catch (alertError) {
                logWarn('CampaignService', `Failed to send campaign started alert: ${alertError.message}`);
            }
            
            logInfo('CampaignService', `Campaign launched successfully: ${campaignId}`);
            return campaign;
        } catch (error) {
            logError('CampaignService', `Failed to launch campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Pause campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Updated campaign
     */
    async pauseCampaign(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Pausing campaign ${campaignId}`);

            const updates = {
                status: 'paused',
                paused_at: new Date().toISOString()
            };

            const campaign = await this.updateCampaign(organizationId, campaignId, updates);
            
            // Clear any queued leads from the autodialer to prevent continued dialing
            try {
                const removedCount = removeCampaignFromQueue(organizationId, campaignId);
                logInfo('CampaignService', `Removed ${removedCount} queued leads from autodialer for paused campaign ${campaignId}`);
            } catch (queueError) {
                logError('CampaignService', `Error clearing autodialer queue for campaign ${campaignId}:`, queueError);
                // Don't fail the pause if queue cleanup fails
            }
            
            logInfo('CampaignService', `Campaign paused successfully: ${campaignId}`);
            return campaign;
        } catch (error) {
            logError('CampaignService', `Failed to pause campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Resume campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Updated campaign
     */
    async resumeCampaign(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Resuming campaign ${campaignId}`);

            // Check minimum balance requirement before resuming
            await this._checkMinimumBalance(organizationId);

            const updates = {
                status: 'active',
                paused_at: null
            };

            const campaign = await this.updateCampaign(organizationId, campaignId, updates);
            
            logInfo('CampaignService', `Campaign resumed successfully: ${campaignId}`);
            return campaign;
        } catch (error) {
            logError('CampaignService', `Failed to resume campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Complete campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Updated campaign
     */
    async completeCampaign(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Completing campaign ${campaignId}`);

            const updates = {
                status: 'completed',
                completed_at: new Date().toISOString()
            };

            const campaign = await this.updateCampaign(organizationId, campaignId, updates);
            
            // Clear any queued leads from the autodialer to prevent continued dialing
            try {
                const removedCount = removeCampaignFromQueue(organizationId, campaignId);
                logInfo('CampaignService', `Removed ${removedCount} queued leads from autodialer for completed campaign ${campaignId}`);
            } catch (queueError) {
                logError('CampaignService', `Error clearing autodialer queue for campaign ${campaignId}:`, queueError);
                // Don't fail the completion if queue cleanup fails
            }
            
            // Send campaign completed alert
            try {
                await organizationAlertService.sendAlert(organizationId, 'campaign_completed', {
                    campaignId,
                    campaignName: campaign.name || 'Untitled Campaign',
                    totalCalls: campaign.total_calls || 0
                });
            } catch (alertError) {
                logWarn('CampaignService', `Failed to send campaign completed alert: ${alertError.message}`);
            }
            
            logInfo('CampaignService', `Campaign completed successfully: ${campaignId}`);
            return campaign;
        } catch (error) {
            logError('CampaignService', `Failed to complete campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Get campaign analytics
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {Object} filters - Date filters
     * @returns {Promise<Array>} Analytics data
     */
    async getCampaignAnalytics(organizationId, campaignId, filters = {}) {
        try {
            let query = this.supabase
                .from('campaign_analytics')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId);

            if (filters.startDate) {
                query = query.gte('date', filters.startDate);
            }
            if (filters.endDate) {
                query = query.lte('date', filters.endDate);
            }

            const { data, error } = await query.order('date', { ascending: true });

            if (error) {
                throw new Error(`Failed to get campaign analytics: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('CampaignService', `Failed to get analytics for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Get comprehensive campaign analytics including success rates and progress
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {Object} filters - Date filters
     * @returns {Promise<Object>} Comprehensive analytics data
     */
    async getCampaignAnalyticsWithSuccessRate(organizationId, campaignId, filters = {}) {
        try {
            logInfo('CampaignService', `Getting comprehensive analytics for campaign ${campaignId}`);

            // PERFORMANCE OPTIMIZATION: Run all queries in parallel using Promise.all
            const [
                basicAnalytics,
                progress,
                successMetrics,
                potentialDealsResult,
                callOutcomesResult
            ] = await Promise.all([
                // Query 1: Basic analytics
                this.getCampaignAnalytics(organizationId, campaignId, filters),
                
                // Query 2: Campaign progress (cached)
                this.getCampaignProgress(organizationId, campaignId),
                
                // Query 3: Success metrics
                getCampaignSuccessMetrics(organizationId, campaignId, filters),
                
                // Query 4: Potential deals count
                this.supabase
                    .from('potential_deals')
                    .select('id', { count: 'exact' })
                    .eq('organization_id', organizationId)
                    .eq('campaign_id', campaignId)
                    .then(({ count, error }) => {
                        if (error) {
                            logWarn('CampaignService', `Failed to get potential deals count: ${error.message}`);
                            return 0;
                        }
                        return count || 0;
                    })
                    .catch(error => {
                        logWarn('CampaignService', `Error getting potential deals: ${error.message}`);
                        return 0;
                    }),
                
                // Query 5: Call outcomes using SQL aggregation (much faster than fetching all records)
                // Falls back to fetching all records if RPC function doesn't exist yet
                this.supabase.rpc('get_campaign_call_outcomes', {
                    p_organization_id: organizationId,
                    p_campaign_id: campaignId
                })
                .then(async ({ data, error }) => {
                    if (error) {
                        // RPC doesn't exist yet - fall back to old method
                        logWarn('CampaignService', `RPC not available, falling back to fetch all calls: ${error.message}`);
                        const fallbackResult = await this.supabase
                            .from('calls')
                            .select('status, answered_by')
                            .eq('organization_id', organizationId)
                            .eq('campaign_id', campaignId);
                        
                        if (fallbackResult.error) {
                            logWarn('CampaignService', `Fallback query failed: ${fallbackResult.error.message}`);
                            return null;
                        }
                        
                        // Transform to match RPC output format
                        const aggregated = {};
                        (fallbackResult.data || []).forEach(call => {
                            const key = `${call.status}-${call.answered_by}`;
                            if (!aggregated[key]) {
                                aggregated[key] = {
                                    status: call.status,
                                    answered_by: call.answered_by,
                                    count: 0
                                };
                            }
                            aggregated[key].count++;
                        });
                        
                        return Object.values(aggregated);
                    }
                    return data;
                })
                .catch(async (error) => {
                    // RPC doesn't exist yet - fall back to old method
                    logWarn('CampaignService', `RPC error, falling back to fetch all calls: ${error.message}`);
                    try {
                        const fallbackResult = await this.supabase
                            .from('calls')
                            .select('status, answered_by')
                            .eq('organization_id', organizationId)
                            .eq('campaign_id', campaignId);
                        
                        if (fallbackResult.error) {
                            logWarn('CampaignService', `Fallback query failed: ${fallbackResult.error.message}`);
                            return null;
                        }
                        
                        // Transform to match RPC output format
                        const aggregated = {};
                        (fallbackResult.data || []).forEach(call => {
                            const key = `${call.status}-${call.answered_by}`;
                            if (!aggregated[key]) {
                                aggregated[key] = {
                                    status: call.status,
                                    answered_by: call.answered_by,
                                    count: 0
                                };
                            }
                            aggregated[key].count++;
                        });
                        
                        return Object.values(aggregated);
                    } catch (fallbackError) {
                        logWarn('CampaignService', `Fallback failed: ${fallbackError.message}`);
                        return null;
                    }
                })
            ]);

            // Calculate AI Success: potential deals + successful transfers
            const potentialDealsCount = potentialDealsResult;
            const transfersCompleted = progress?.transfersCompleted ?? 0;
            const aiSuccessCount = potentialDealsCount + transfersCompleted;

            // Process call outcomes from SQL aggregation or fallback to default
            let callOutcomes = {
                aiVerifiedSuccess: aiSuccessCount,
                humanConnected: 0,
                voicemailMachine: 0,
                noAnswer: 0,
                busy: 0,
                failed: 0
            };

            let totalCallsFromOutcomes = 0;
            let connectedCalls = 0;

            if (callOutcomesResult && Array.isArray(callOutcomesResult)) {
                // Process aggregated results from database
                callOutcomesResult.forEach(outcome => {
                    const count = parseInt(outcome.count) || 0;
                    totalCallsFromOutcomes += count;

                    const answeredBy = outcome.answered_by?.toLowerCase();
                    const status = outcome.status?.toLowerCase();

                    // Check for voicemail/machine detection first (highest priority)
                    if (answeredBy === 'machine_start' ||
                        answeredBy === 'machine_end_beep' ||
                        answeredBy === 'machine_end_silence' ||
                        status === 'voicemail') {
                        callOutcomes.voicemailMachine += count;
                    }
                    // Human answered (connected call) - strict check for AMD confirmation
                    else if (answeredBy === 'human') {
                        callOutcomes.humanConnected += count;
                        connectedCalls += count;
                    }
                    // No answer
                    else if (answeredBy === 'no_answer' || status === 'no-answer') {
                        callOutcomes.noAnswer += count;
                    }
                    // Busy
                    else if (answeredBy === 'busy' || status === 'busy') {
                        callOutcomes.busy += count;
                    }
                    // Failed calls
                    else if (status === 'failed') {
                        callOutcomes.failed += count;
                    }
                    // Default to failed for anything else
                    else {
                        callOutcomes.failed += count;
                    }
                });
            }

            // Calculate connection rate
            const connectionRate = totalCallsFromOutcomes > 0 ? (connectedCalls / totalCallsFromOutcomes) * 100 : 0;

            // Create augmented progress object with new metrics
            const augmentedProgress = {
                ...progress,
                potentialDeals: potentialDealsCount,
                connectionRate: Math.round(connectionRate * 100) / 100
            };

            // Combine all analytics
            const comprehensiveAnalytics = {
                basicAnalytics,
                progress: augmentedProgress,
                successRate: {
                    totalAnalyzed: successMetrics.totalAnalyzed,
                    successfulCalls: successMetrics.successfulCalls,
                    failedCalls: successMetrics.failedCalls,
                    successRate: successMetrics.successRate,
                    averageConfidence: successMetrics.averageConfidence
                },
                callOutcomes
            };

            logDebug('CampaignService', `Comprehensive analytics retrieved for campaign ${campaignId}`, comprehensiveAnalytics);
            return comprehensiveAnalytics;
        } catch (error) {
            logError('CampaignService', `Failed to get comprehensive analytics for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Get campaign progress metrics
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Progress metrics
     */
    async getCampaignProgress(organizationId, campaignId) {
        try {
            // Check cache first
            const cacheKey = `${organizationId}-${campaignId}`;
            const cached = this.progressCache.get(cacheKey);
            
            if (cached && (Date.now() - cached.timestamp) < this.progressCacheExpiry) {
                // Using cached progress - no need to log this frequently
                return cached.data;
            }

            // Get total leads count
            const { data: totalLeadsData, error: totalError, count: totalLeadsCount } = await this.supabase
                .from('leads')
                .select('id', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId);

            if (totalError) {
                throw new Error(`Failed to get total leads count: ${totalError.message}`);
            }

            const totalLeads = totalLeadsCount || 0;

            // Get campaign max_attempts setting
            const { data: campaignData } = await this.supabase
                .from('campaigns')
                .select('max_attempts')
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .single();
            
            const maxAttempts = campaignData?.max_attempts || 3;

            // Get leads that are TRULY complete (no more attempts will be made)
            // A lead is complete when:
            // 1. Status = 'contacted' (successfully reached) OR
            // 2. Status = 'do_not_call' (blocked from calling) OR
            // 3. Status indicates terminal error (error_no_did, error_call_limit_exceeded) OR
            // 4. campaign_attempts >= max_attempts (exhausted all retries)
            const { count: completedLeadsCount, error: completedError } = await this.supabase
                .from('leads')
                .select('id', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .or(`status.eq.contacted,status.eq.do_not_call,status.eq.error_no_did,status.eq.error_call_limit_exceeded,campaign_attempts.gte.${maxAttempts}`);

            if (completedError) {
                throw new Error(`Failed to get completed leads count: ${completedError.message}`);
            }

            const leadsCompleted = completedLeadsCount || 0;

            // Get attempted leads count (leads with at least one call attempt - for "in progress" tracking)
            const { count: attemptedLeadsCount, error: attemptedError } = await this.supabase
                .from('leads')
                .select('id', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .gt('campaign_attempts', 0);

            if (attemptedError) {
                throw new Error(`Failed to get attempted leads count: ${attemptedError.message}`);
            }

            const leadsAttempted = attemptedLeadsCount || 0;
            // Leads in progress = attempted but not yet complete (clamp to 0 in case leads marked done before any attempt)
            const leadsInProgress = Math.max(0, leadsAttempted - leadsCompleted);
            // Leads remaining = total - completed (those still needing work)
            const leadsRemaining = Math.max(0, totalLeads - leadsCompleted);
            // Progress bar shows percentage of COMPLETED leads (not just attempted)
            const completionPercentage = totalLeads > 0 ? (leadsCompleted / totalLeads) * 100 : 0;

            // Get call count first - use direct campaign_id filter instead of expensive join
            const { data: callCountData, error: callCountError, count: totalCallsCount } = await this.supabase
                .from('calls')
                .select('id', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId);

            if (callCountError) {
                throw new Error(`Failed to get calls count: ${callCountError.message}`);
            }

            const totalCalls = totalCallsCount || 0;

            // Get call duration data (with pagination if needed)
            let totalCallDuration = 0;
            if (totalCalls > 0) {
                const BATCH_SIZE = 1000;
                let offset = 0;
                let hasMore = true;

                while (hasMore) {
                    const { data: callsBatch, error: callsBatchError } = await this.supabase
                        .from('calls')
                        .select('duration')
                        .eq('organization_id', organizationId)
                        .eq('campaign_id', campaignId)
                        .range(offset, offset + BATCH_SIZE - 1);

                    if (callsBatchError) {
                        throw new Error(`Failed to get calls duration batch: ${callsBatchError.message}`);
                    }

                    if (callsBatch && callsBatch.length > 0) {
                        totalCallDuration += callsBatch.reduce((sum, call) => sum + (call.duration || 0), 0);
                        offset += BATCH_SIZE;
                        
                        if (callsBatch.length < BATCH_SIZE) {
                            hasMore = false;
                        }
                    } else {
                        hasMore = false;
                    }
                }
            }

            const averageCallDuration = totalCalls > 0 ? totalCallDuration / totalCalls : 0;

            // Get intent identified count (NEW KPI)
            const { count: intentIdentifiedCount, error: intentError } = await this.supabase
                .from('calls')
                .select('id', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .eq('intent_identified', true);

            if (intentError) {
                logWarn('CampaignService', `Failed to get intent count: ${intentError.message}`);
            }

            const intentIdentified = intentIdentifiedCount || 0;

            // Get transfers completed count (NEW KPI)
            // Note: call_transfers doesn't have campaign_id, so we need to join through calls table
            let transfersCompleted = 0;
            try {
                // Get all call_sids for this campaign with pagination to handle large campaigns
                const BATCH_SIZE = 1000;
                let offset = 0;
                let hasMore = true;
                const allCallSids = [];

                while (hasMore) {
                    const { data: campaignCalls, error: callsError } = await this.supabase
                        .from('calls')
                        .select('call_sid')
                        .eq('organization_id', organizationId)
                        .eq('campaign_id', campaignId)
                        .not('call_sid', 'is', null)
                        .range(offset, offset + BATCH_SIZE - 1);

                    if (callsError) {
                        throw callsError;
                    }

                    if (campaignCalls && campaignCalls.length > 0) {
                        allCallSids.push(...campaignCalls.map(c => c.call_sid));
                        offset += BATCH_SIZE;
                        
                        if (campaignCalls.length < BATCH_SIZE) {
                            hasMore = false;
                        }
                    } else {
                        hasMore = false;
                    }
                }

                if (allCallSids.length > 0) {
                    // Query call_transfers in chunks to avoid hitting query size limits
                    // Note: Supabase .in() filter has a limit of ~400-500 items
                    const CHUNK_SIZE = 300;
                    let totalTransfers = 0;

                    for (let i = 0; i < allCallSids.length; i += CHUNK_SIZE) {
                        const chunk = allCallSids.slice(i, i + CHUNK_SIZE);
                        
                        const { count: chunkCount, error: transfersError } = await this.supabase
                            .from('call_transfers')
                            .select('id', { count: 'exact' })
                            .eq('organization_id', organizationId)
                            .in('call_sid', chunk); // Count all transfer attempts regardless of status

                        if (transfersError) {
                            throw transfersError;
                        }

                        totalTransfers += chunkCount || 0;
                    }

                    transfersCompleted = totalTransfers;
                }
            } catch (error) {
                logWarn('CampaignService', `Failed to get transfers count: ${error.message}`);
            }

            const result = {
                totalLeads,
                leadsCompleted, // Truly finished leads (contacted, DNC, exhausted attempts)
                leadsInProgress, // Leads currently being retried
                leadsAttempted, // Total leads that have been called at least once
                leadsRemaining, // Leads still to process (totalLeads - leadsCompleted)
                completionPercentage: Math.round(completionPercentage * 100) / 100, // Based on leadsCompleted
                maxAttempts, // Campaign's retry limit for context
                totalCalls,
                averageCallDuration: Math.round(averageCallDuration * 100) / 100,
                intentIdentified, // NEW KPI: Calls where AI detected intent to visit/do business
                transfersCompleted // NEW KPI: Successful transfers
            };

            // Cache the result for performance
            this.progressCache.set(cacheKey, {
                data: result,
                timestamp: Date.now()
            });

            return result;
        } catch (error) {
            logError('CampaignService', `Failed to get campaign progress for ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Update campaign analytics with success rate data
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {string} date - Date in YYYY-MM-DD format
     * @returns {Promise<boolean>} Success status
     */
    async updateCampaignAnalyticsWithSuccessRate(organizationId, campaignId, date = null) {
        try {
            const analyticsDate = date || new Date().toISOString().split('T')[0];
            
            logInfo('CampaignService', `Updating campaign analytics with success rate for ${campaignId} on ${analyticsDate}`);

            // Get success metrics for the specific date
            const filters = {
                startDate: `${analyticsDate}T00:00:00Z`,
                endDate: `${analyticsDate}T23:59:59Z`
            };
            
            const successMetrics = await getCampaignSuccessMetrics(organizationId, campaignId, filters);
            const progress = await this.getCampaignProgress(organizationId, campaignId);

            // Update or insert analytics record
            const { error } = await this.supabase
                .from('campaign_analytics')
                .upsert({
                    organization_id: organizationId,
                    campaign_id: campaignId,
                    date: analyticsDate,
                    calls_analyzed: successMetrics.totalAnalyzed,
                    calls_successful: successMetrics.successfulCalls,
                    success_rate: successMetrics.successRate,
                    average_success_confidence: successMetrics.averageConfidence,
                    total_leads: progress.totalLeads,
                    leads_attempted: progress.leadsAttempted,
                    leads_remaining: progress.leadsRemaining,
                    completion_percentage: progress.completionPercentage,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'organization_id,campaign_id,date'
                });

            if (error) {
                throw new Error(`Failed to update campaign analytics: ${error.message}`);
            }

            logInfo('CampaignService', `Campaign analytics updated successfully for ${campaignId} on ${analyticsDate}`);
            return true;
        } catch (error) {
            logError('CampaignService', `Failed to update campaign analytics with success rate for ${campaignId}`, error);
            throw error;
        }
    }

    // Private helper methods

    /**
     * Clear campaign cache
     * @private
     */
    _clearCampaignCache(organizationId, campaignId = null) {
        if (campaignId) {
            const cacheKey = `${organizationId}-${campaignId}`;
            this.campaignCache.delete(cacheKey);
        } else {
            // Clear all cache entries for this organization
            for (const key of this.campaignCache.keys()) {
                if (key.startsWith(`${organizationId}-`)) {
                    this.campaignCache.delete(key);
                }
            }
        }
    }

    /**
     * Get all leads for a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Array>} Campaign leads
     */
    async getCampaignLeads(organizationId, campaignId) {
        try {
            logInfo('CampaignService', `Getting leads for campaign ${campaignId}`);

            // Verify campaign exists and belongs to organization
            await this.getCampaign(organizationId, campaignId);

            // Implement pagination to fetch all leads (Supabase has 1000 row limit per query)
            const BATCH_SIZE = 1000;
            let allLeads = [];
            let offset = 0;
            let hasMore = true;

            while (hasMore) {
                const { data: batch, error } = await this.supabase
                    .from('leads')
                    .select('*')
                    .eq('organization_id', organizationId)
                    .eq('campaign_id', campaignId)
                    .order('created_at', { ascending: false })
                    .range(offset, offset + BATCH_SIZE - 1);

                if (error) {
                    throw new Error(`Failed to fetch campaign leads batch: ${error.message}`);
                }

                if (batch && batch.length > 0) {
                    allLeads = allLeads.concat(batch);
                    offset += BATCH_SIZE;
                    
                    // If we got less than BATCH_SIZE, we've reached the end
                    if (batch.length < BATCH_SIZE) {
                        hasMore = false;
                    }
                } else {
                    hasMore = false;
                }
            }

            logDebug('CampaignService', `Found ${allLeads.length} leads for campaign ${campaignId} (fetched in ${Math.ceil(allLeads.length / BATCH_SIZE)} batches)`);
            return allLeads;
        } catch (error) {
            logError('CampaignService', `Failed to get leads for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Suspend all active campaigns for an organization due to payment failure
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Result with suspended campaign count
     */
    async suspendAllCampaigns(organizationId) {
        try {
            logInfo('CampaignService', `Suspending all campaigns for organization ${organizationId}`);

            // Get all active campaigns for this organization
            const { data: activeCampaigns, error: fetchError } = await this.supabase
                .from('campaigns')
                .select('id, name, status')
                .eq('organization_id', organizationId)
                .eq('status', 'active');

            if (fetchError) {
                throw new Error(`Failed to fetch active campaigns: ${fetchError.message}`);
            }

            const campaignCount = activeCampaigns?.length || 0;

            if (campaignCount === 0) {
                logInfo('CampaignService', `No active campaigns to suspend for organization ${organizationId}`);
                return {
                    success: true,
                    suspendedCount: 0,
                    message: 'No active campaigns to suspend'
                };
            }

            // Update all active campaigns to suspended status
            const { error: updateError } = await this.supabase
                .from('campaigns')
                .update({
                    status: 'suspended',
                    suspended_at: new Date().toISOString(),
                    suspension_reason: 'payment_failure'
                })
                .eq('organization_id', organizationId)
                .eq('status', 'active');

            if (updateError) {
                throw new Error(`Failed to suspend campaigns: ${updateError.message}`);
            }

            // Update organization to mark campaigns as suspended
            const { error: orgUpdateError } = await this.supabase
                .from('organizations')
                .update({
                    campaigns_suspended: true
                })
                .eq('id', organizationId);

            if (orgUpdateError) {
                throw new Error(`Failed to update organization suspension status: ${orgUpdateError.message}`);
            }

            // Stop the autodialer for this organization
            try {
                const { clearQueueForOrganization } = await import('./autodialer.js');
                await clearQueueForOrganization(organizationId);
                logInfo('CampaignService', `Autodialer queue cleared for organization ${organizationId}`);
            } catch (autodialerError) {
                logError('CampaignService', 'Failed to clear autodialer queue', autodialerError);
                // Don't fail the entire operation if autodialer clear fails
            }

            logInfo('CampaignService', `Successfully suspended ${campaignCount} campaigns for organization ${organizationId}`);

            return {
                success: true,
                suspendedCount: campaignCount,
                campaignIds: activeCampaigns.map(c => c.id),
                message: `Suspended ${campaignCount} campaign(s) due to payment failure`
            };

        } catch (error) {
            logError('CampaignService', `Failed to suspend campaigns for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Resume all suspended campaigns for an organization after payment resolved
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Result with resumed campaign count
     */
    async resumeAllCampaigns(organizationId) {
        try {
            logInfo('CampaignService', `Resuming all suspended campaigns for organization ${organizationId}`);

            // Get all suspended campaigns for this organization
            const { data: suspendedCampaigns, error: fetchError } = await this.supabase
                .from('campaigns')
                .select('id, name, status, suspension_reason')
                .eq('organization_id', organizationId)
                .eq('status', 'suspended');

            if (fetchError) {
                throw new Error(`Failed to fetch suspended campaigns: ${fetchError.message}`);
            }

            const campaignCount = suspendedCampaigns?.length || 0;

            if (campaignCount === 0) {
                logInfo('CampaignService', `No suspended campaigns to resume for organization ${organizationId}`);
                return {
                    success: true,
                    resumedCount: 0,
                    message: 'No suspended campaigns to resume'
                };
            }

            // Check minimum balance requirement before resuming
            await this._checkMinimumBalance(organizationId);

            // Update all suspended campaigns to active status
            const { error: updateError } = await this.supabase
                .from('campaigns')
                .update({
                    status: 'active',
                    suspended_at: null,
                    suspension_reason: null
                })
                .eq('organization_id', organizationId)
                .eq('status', 'suspended');

            if (updateError) {
                throw new Error(`Failed to resume campaigns: ${updateError.message}`);
            }

            // Update organization to mark campaigns as no longer suspended
            const { error: orgUpdateError } = await this.supabase
                .from('organizations')
                .update({
                    campaigns_suspended: false
                })
                .eq('id', organizationId);

            if (orgUpdateError) {
                throw new Error(`Failed to update organization suspension status: ${orgUpdateError.message}`);
            }

            // Restart the autodialer for this organization
            try {
                const { default: autodialer } = await import('./autodialer.js');
                await autodialer.start(organizationId);
                logInfo('CampaignService', `Autodialer restarted for organization ${organizationId}`);
            } catch (autodialerError) {
                logError('CampaignService', 'Failed to restart autodialer', autodialerError);
                // Don't fail the entire operation if autodialer restart fails
            }

            logInfo('CampaignService', `Successfully resumed ${campaignCount} campaigns for organization ${organizationId}`);

            return {
                success: true,
                resumedCount: campaignCount,
                campaignIds: suspendedCampaigns.map(c => c.id),
                message: `Resumed ${campaignCount} campaign(s) after payment resolution`
            };

        } catch (error) {
            logError('CampaignService', `Failed to resume campaigns for organization ${organizationId}`, error);
            throw error;
        }
    }
}

export default CampaignService;
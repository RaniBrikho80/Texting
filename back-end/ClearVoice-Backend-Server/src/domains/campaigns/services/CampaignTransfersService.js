import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import CallRecordingService from '../../telephony/services/CallRecordingService.js';

/**
 * Service for managing campaign transfer history
 * Provides comprehensive transfer tracking for campaign calls
 */
class CampaignTransfersService {
    constructor() {
        this.supabaseUrl = process.env.SUPABASE_URL;
        this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!this.supabaseUrl || !this.supabaseServiceKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(this.supabaseUrl, this.supabaseServiceKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });
        
        this.recordingService = new CallRecordingService();
    }

    /**
     * Get all transfers for a specific campaign
     * @param {string} organizationId - Organization UUID
     * @param {string} campaignId - Campaign UUID
     * @param {Object} options - Query options (pagination, filters, sorting)
     * @returns {Promise<Object>} - Paginated transfer list with call details
     */
    async getCampaignTransfers(organizationId, campaignId, options = {}) {
        try {
            const {
                page = 1,
                pageSize = 50,
                startDate,
                endDate,
                transferStatus,
                transferMode,
                sortBy = 'transfer_timestamp',
                sortOrder = 'desc'
            } = options;

            const offset = (page - 1) * pageSize;

            logDebug('CampaignTransfersService', `Getting transfers for campaign ${campaignId}`, {
                page,
                pageSize,
                filters: { transferStatus, transferMode, startDate, endDate }
            });

            // Step 1: Get ALL call_sids for this campaign using pagination
            // Supabase has a default 1000 row limit, so we paginate to get all calls
            const CALLS_PAGE_SIZE = 1000;
            let allCallSids = [];
            let callsOffset = 0;
            let hasMoreCalls = true;
            
            while (hasMoreCalls) {
                let campaignCallsQuery = this.supabase
                    .from('calls')
                    .select('call_sid')
                    .eq('organization_id', organizationId)
                    .eq('campaign_id', campaignId)
                    .not('call_sid', 'is', null);
                
                // Apply user-provided date filters to reduce dataset size
                if (startDate) {
                    campaignCallsQuery = campaignCallsQuery.gte('created_at', startDate);
                }
                if (endDate) {
                    campaignCallsQuery = campaignCallsQuery.lte('created_at', endDate);
                }
                
                // Paginate through calls table
                campaignCallsQuery = campaignCallsQuery
                    .order('created_at', { ascending: false })
                    .range(callsOffset, callsOffset + CALLS_PAGE_SIZE - 1);

                const { data: campaignCalls, error: callsError } = await campaignCallsQuery;

                if (callsError) {
                    logError('CampaignTransfersService', 'Error fetching campaign calls:', callsError);
                    throw callsError;
                }

                if (!campaignCalls || campaignCalls.length === 0) {
                    hasMoreCalls = false;
                } else {
                    const batchSids = campaignCalls.map(c => c.call_sid);
                    allCallSids.push(...batchSids);
                    callsOffset += CALLS_PAGE_SIZE;
                    
                    // If we got fewer than the page size, we've reached the end
                    if (campaignCalls.length < CALLS_PAGE_SIZE) {
                        hasMoreCalls = false;
                    }
                }
            }
            
            if (allCallSids.length === 0) {
                return {
                    transfers: [],
                    pagination: {
                        page,
                        pageSize,
                        total: 0,
                        totalPages: 0
                    }
                };
            }

            const callSids = allCallSids;
            
            logDebug('CampaignTransfersService', `Found ${callSids.length} call_sids for campaign ${campaignId}`);

            // Step 2: Query call_transfers - batch if too many call_sids
            // Supabase has a limit on IN clause size, so batch if needed
            const BATCH_SIZE = 200; // Safe batch size for Supabase IN clause
            let allTransfers = [];
            let totalCount = 0;

            if (callSids.length <= BATCH_SIZE) {
                // Single query if small enough
                const result = await this._queryTransfers(organizationId, callSids, {
                    startDate, endDate, transferStatus, transferMode, sortBy, sortOrder,
                    offset, pageSize
                });
                allTransfers = result.transfers;
                totalCount = result.count;
            } else {
                // Batch query for large campaigns
                // First, get all transfers without pagination to count
                const allTransferResults = [];
                
                for (let i = 0; i < callSids.length; i += BATCH_SIZE) {
                    const batchSids = callSids.slice(i, i + BATCH_SIZE);
                    const result = await this._queryTransfersBatch(organizationId, batchSids, {
                        startDate, endDate, transferStatus, transferMode
                    });
                    allTransferResults.push(...result);
                }
                
                // Sort all results
                allTransferResults.sort((a, b) => {
                    const aVal = a[sortBy];
                    const bVal = b[sortBy];
                    if (sortOrder === 'asc') {
                        return aVal > bVal ? 1 : -1;
                    }
                    return aVal < bVal ? 1 : -1;
                });
                
                totalCount = allTransferResults.length;
                allTransfers = allTransferResults.slice(offset, offset + pageSize);
            }

            // Step 3: Enrich transfers with call details
            const enrichedTransfers = await this.enrichTransfersWithCallData(allTransfers);

            const totalPages = Math.ceil(totalCount / pageSize);

            return {
                transfers: enrichedTransfers,
                pagination: {
                    page,
                    pageSize,
                    total: totalCount,
                    totalPages
                }
            };

        } catch (error) {
            logError('CampaignTransfersService', 'Error in getCampaignTransfers:', error);
            throw error;
        }
    }
    
    /**
     * Query transfers with pagination (for small datasets)
     */
    async _queryTransfers(organizationId, callSids, options) {
        const { startDate, endDate, transferStatus, transferMode, sortBy, sortOrder, offset, pageSize } = options;
        
        let query = this.supabase
            .from('call_transfers')
            .select(`
                id,
                call_sid,
                agent_id,
                transfer_timestamp,
                transfer_status,
                transfer_notes,
                transfer_type,
                disposition,
                organization_id,
                lead_id,
                transfer_duration,
                from_number,
                to_number,
                lead_data
            `, { count: 'exact' })
            .eq('organization_id', organizationId)
            .in('call_sid', callSids);

        if (startDate) query = query.gte('transfer_timestamp', startDate);
        if (endDate) query = query.lte('transfer_timestamp', endDate);
        if (transferStatus) query = query.eq('transfer_status', transferStatus);
        if (transferMode) query = query.eq('transfer_type', transferMode);

        query = query
            .order(sortBy, { ascending: sortOrder === 'asc' })
            .range(offset, offset + pageSize - 1);

        const { data: transfers, count, error } = await query;

        if (error) {
            logError('CampaignTransfersService', 'Error in _queryTransfers:', error);
            throw error;
        }

        return { transfers: transfers || [], count: count || 0 };
    }
    
    /**
     * Query transfers batch (for large datasets, no pagination)
     */
    async _queryTransfersBatch(organizationId, callSids, options) {
        const { startDate, endDate, transferStatus, transferMode } = options;
        
        let query = this.supabase
            .from('call_transfers')
            .select(`
                id,
                call_sid,
                agent_id,
                transfer_timestamp,
                transfer_status,
                transfer_notes,
                transfer_type,
                disposition,
                organization_id,
                lead_id,
                transfer_duration,
                from_number,
                to_number,
                lead_data
            `)
            .eq('organization_id', organizationId)
            .in('call_sid', callSids);

        if (startDate) query = query.gte('transfer_timestamp', startDate);
        if (endDate) query = query.lte('transfer_timestamp', endDate);
        if (transferStatus) query = query.eq('transfer_status', transferStatus);
        if (transferMode) query = query.eq('transfer_type', transferMode);

        const { data: transfers, error } = await query;

        if (error) {
            logError('CampaignTransfersService', 'Error in _queryTransfersBatch:', error);
            throw error;
        }

        return transfers || [];
    }

    /**
     * Enrich transfer records with associated call data
     * @param {Array} transfers - Transfer records
     * @returns {Promise<Array>} - Enriched transfer records
     */
    async enrichTransfersWithCallData(transfers) {
        if (!transfers || transfers.length === 0) return [];

        try {
            const callSids = transfers.map(t => t.call_sid).filter(Boolean);
            
            if (callSids.length === 0) return transfers;

            // Fetch all related calls in one query
            const { data: calls, error: callsError } = await this.supabase
                .from('calls')
                .select(`
                    id,
                    call_sid,
                    to_number,
                    duration,
                    status,
                    summary,
                    transcript,
                    recording_url,
                    campaign_id,
                    lead_id,
                    ultravox_call_id,
                    campaigns(id, name),
                    leads(id, full_name, phone_number)
                `)
                .in('call_sid', callSids);

            if (callsError) {
                logWarn('CampaignTransfersService', 'Error fetching call details:', callsError);
                return transfers; // Return transfers without enrichment if error
            }

            // Create a map for quick lookup
            const callsMap = new Map(calls.map(c => [c.call_sid, c]));

            // Enrich each transfer
            return transfers.map(transfer => {
                const call = callsMap.get(transfer.call_sid);
                
                return {
                    ...transfer,
                    // Map database field names to frontend expected names
                    from_phone: transfer.from_number || null,
                    to_phone: transfer.to_number || null,
                    transfer_mode: transfer.transfer_type || null,
                    transfer_number: transfer.to_number || null,
                    // Add call ID for CallDetailsDrawer
                    call_id: call?.id || null,
                    // Add call details
                    call_duration: call?.duration || null,
                    call_status: call?.status || null,
                    call_summary: call?.summary || null,
                    call_transcript: call?.transcript || null,
                    call_recording_url: call?.recording_url || null,
                    ultravox_call_id: call?.ultravox_call_id || null,
                    // Add campaign details
                    campaign_name: call?.campaigns?.name || null,
                    // Add lead details
                    lead_name: call?.leads?.full_name || null,
                    lead_phone: call?.leads?.phone_number || null
                };
            });

        } catch (error) {
            logError('CampaignTransfersService', 'Error enriching transfers:', error);
            return transfers; // Return original transfers if enrichment fails
        }
    }

    /**
     * Get detailed information for a specific transfer
     * @param {string} organizationId - Organization UUID
     * @param {string} transferId - Transfer UUID
     * @returns {Promise<Object>} - Detailed transfer information
     */
    async getTransferDetails(organizationId, transferId) {
        try {
            logDebug('CampaignTransfersService', `Getting transfer details for ${transferId}`);

            // Get transfer record
            const { data: transfer, error: transferError } = await this.supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            if (transferError) {
                logError('CampaignTransfersService', 'Error fetching transfer:', transferError);
                throw transferError;
            }

            if (!transfer) {
                throw new Error('Transfer not found');
            }

            // Get associated call details
            const { data: call, error: callError } = await this.supabase
                .from('calls')
                .select(`
                    *,
                    campaigns(id, name, description),
                    leads(id, full_name, phone_number, email_address)
                `)
                .eq('call_sid', transfer.call_sid)
                .single();

            if (callError) {
                logWarn('CampaignTransfersService', 'Error fetching call details:', callError);
            }

            // Combine transfer and call data with field mapping for frontend
            return {
                ...transfer,
                // Map database field names to frontend expected names
                from_phone: transfer.from_number || null,
                to_phone: transfer.to_number || null,
                transfer_mode: transfer.transfer_type || null,
                transfer_number: transfer.to_number || null,
                call_details: call || null
            };

        } catch (error) {
            logError('CampaignTransfersService', 'Error in getTransferDetails:', error);
            throw error;
        }
    }

    /**
     * Get transfer statistics for a campaign
     * @param {string} organizationId - Organization UUID
     * @param {string} campaignId - Campaign UUID
     * @returns {Promise<Object>} - Transfer statistics
     */
    async getCampaignTransferStats(organizationId, campaignId) {
        try {
            // Get all call_sids for this campaign
            const { data: campaignCalls, error: callsError } = await this.supabase
                .from('calls')
                .select('call_sid')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .not('call_sid', 'is', null);

            if (callsError) throw callsError;

            if (!campaignCalls || campaignCalls.length === 0) {
                return {
                    total: 0,
                    completed: 0,
                    failed: 0,
                    initiated: 0
                };
            }

            const callSids = campaignCalls.map(c => c.call_sid);

            // Get transfer stats
            const { data: transfers, error: transfersError } = await this.supabase
                .from('call_transfers')
                .select('transfer_status')
                .eq('organization_id', organizationId)
                .in('call_sid', callSids);

            if (transfersError) throw transfersError;

            const stats = {
                total: transfers.length,
                completed: transfers.filter(t => t.transfer_status === 'completed').length,
                failed: transfers.filter(t => t.transfer_status === 'failed').length,
                initiated: transfers.filter(t => t.transfer_status === 'initiated').length
            };

            return stats;

        } catch (error) {
            logError('CampaignTransfersService', 'Error in getCampaignTransferStats:', error);
            throw error;
        }
    }
}

export default CampaignTransfersService;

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

            // OPTIMIZED APPROACH: Use RPC function or direct query with campaign_id on call_transfers
            // First, check if call_transfers has campaign_id column (preferred) or use join via calls table
            
            // Try the efficient approach: query call_transfers directly with a subquery for call_sids
            // This leverages database-side filtering and pagination instead of fetching everything
            
            // Step 1: Get total count first (single query with subquery)
            const countResult = await this._getTransferCountForCampaign(organizationId, campaignId, {
                startDate, endDate, transferStatus, transferMode
            });
            
            if (countResult === 0) {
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

            // Step 2: Get paginated transfers using database-side pagination
            const transfers = await this._getPaginatedTransfersForCampaign(organizationId, campaignId, {
                startDate, endDate, transferStatus, transferMode, sortBy, sortOrder,
                offset, pageSize
            });

            // Step 3: Enrich transfers with call details (only for the page we need)
            const enrichedTransfers = await this.enrichTransfersWithCallData(transfers);

            const totalPages = Math.ceil(countResult / pageSize);

            logDebug('CampaignTransfersService', `Returning ${enrichedTransfers.length} transfers (page ${page}/${totalPages}, total: ${countResult})`);

            return {
                transfers: enrichedTransfers,
                pagination: {
                    page,
                    pageSize,
                    total: countResult,
                    totalPages
                }
            };

        } catch (error) {
            logError('CampaignTransfersService', 'Error in getCampaignTransfers:', error);
            throw error;
        }
    }
    
    /**
     * Get count of transfers for a campaign using efficient subquery
     */
    async _getTransferCountForCampaign(organizationId, campaignId, options) {
        const { startDate, endDate, transferStatus, transferMode } = options;
        
        try {
            // Use RPC to get count efficiently with a subquery
            // This avoids fetching all call_sids into memory
            const { data, error } = await this.supabase.rpc('count_campaign_transfers', {
                p_organization_id: organizationId,
                p_campaign_id: campaignId,
                p_start_date: startDate || null,
                p_end_date: endDate || null,
                p_transfer_status: transferStatus || null,
                p_transfer_mode: transferMode || null
            });
            
            if (!error && data !== null) {
                return data;
            }
            
            // Fallback: If RPC doesn't exist, use a limited call_sid fetch approach
            // Get call_sids in a single query (limited to reasonable size for count)
            logDebug('CampaignTransfersService', 'RPC not available, using fallback count method');
            return await this._fallbackGetTransferCount(organizationId, campaignId, options);
            
        } catch (err) {
            logDebug('CampaignTransfersService', 'RPC count failed, using fallback:', err.message);
            return await this._fallbackGetTransferCount(organizationId, campaignId, options);
        }
    }
    
    /**
     * Fallback count method when RPC is not available
     * Fetches all call_sids and counts matching transfers
     */
    async _fallbackGetTransferCount(organizationId, campaignId, options) {
        const { startDate, endDate, transferStatus, transferMode } = options;
        
        // Paginate through ALL call_sids for this campaign to ensure correct count
        const CALLS_PAGE_SIZE = 1000;
        let allCallSids = [];
        let offset = 0;
        let hasMore = true;
        
        while (hasMore) {
            const { data: calls, error: callsError } = await this.supabase
                .from('calls')
                .select('call_sid')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .not('call_sid', 'is', null)
                .order('created_at', { ascending: false })
                .range(offset, offset + CALLS_PAGE_SIZE - 1);
            
            if (callsError || !calls || calls.length === 0) {
                hasMore = false;
            } else {
                allCallSids.push(...calls.map(c => c.call_sid));
                offset += CALLS_PAGE_SIZE;
                if (calls.length < CALLS_PAGE_SIZE) {
                    hasMore = false;
                }
            }
        }
        
        if (allCallSids.length === 0) {
            return 0;
        }
        
        logDebug('CampaignTransfersService', `Counting transfers for ${allCallSids.length} call_sids`);
        
        // Count transfers in batches using head: true for efficiency
        const BATCH_SIZE = 500;
        let totalCount = 0;
        
        for (let i = 0; i < allCallSids.length; i += BATCH_SIZE) {
            const batchSids = allCallSids.slice(i, i + BATCH_SIZE);
            
            let query = this.supabase
                .from('call_transfers')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .in('call_sid', batchSids);
            
            if (startDate) query = query.gte('transfer_timestamp', startDate);
            if (endDate) query = query.lte('transfer_timestamp', endDate);
            if (transferStatus) query = query.eq('transfer_status', transferStatus);
            if (transferMode) query = query.eq('transfer_type', transferMode);
            
            const { count, error } = await query;
            
            if (!error && count !== null) {
                totalCount += count;
            }
        }
        
        return totalCount;
    }
    
    /**
     * Get paginated transfers for a campaign using efficient database-side pagination
     */
    async _getPaginatedTransfersForCampaign(organizationId, campaignId, options) {
        const { startDate, endDate, transferStatus, transferMode, sortBy, sortOrder, offset, pageSize } = options;
        
        try {
            // Try RPC first for best performance
            const { data, error } = await this.supabase.rpc('get_campaign_transfers_paginated', {
                p_organization_id: organizationId,
                p_campaign_id: campaignId,
                p_start_date: startDate || null,
                p_end_date: endDate || null,
                p_transfer_status: transferStatus || null,
                p_transfer_mode: transferMode || null,
                p_sort_by: sortBy,
                p_sort_order: sortOrder,
                p_offset: offset,
                p_limit: pageSize
            });
            
            if (!error && data) {
                return data;
            }
            
            // Fallback to optimized query approach
            logDebug('CampaignTransfersService', 'RPC not available, using fallback pagination');
            return await this._fallbackGetPaginatedTransfers(organizationId, campaignId, options);
            
        } catch (err) {
            logDebug('CampaignTransfersService', 'RPC pagination failed, using fallback:', err.message);
            return await this._fallbackGetPaginatedTransfers(organizationId, campaignId, options);
        }
    }
    
    /**
     * Fallback pagination when RPC is not available
     * Fetches all transfers for the campaign and paginates in memory
     * Note: For very large campaigns (>10k transfers), consider using date filters
     */
    async _fallbackGetPaginatedTransfers(organizationId, campaignId, options) {
        const { startDate, endDate, transferStatus, transferMode, sortBy, sortOrder, offset, pageSize } = options;
        
        // Paginate through ALL call_sids for this campaign to ensure correct pagination
        const CALLS_PAGE_SIZE = 1000;
        let allCallSids = [];
        let callsOffset = 0;
        let hasMoreCalls = true;
        
        while (hasMoreCalls) {
            const { data: calls, error: callsError } = await this.supabase
                .from('calls')
                .select('call_sid')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .not('call_sid', 'is', null)
                .order('created_at', { ascending: false })
                .range(callsOffset, callsOffset + CALLS_PAGE_SIZE - 1);
            
            if (callsError || !calls || calls.length === 0) {
                hasMoreCalls = false;
            } else {
                allCallSids.push(...calls.map(c => c.call_sid));
                callsOffset += CALLS_PAGE_SIZE;
                if (calls.length < CALLS_PAGE_SIZE) {
                    hasMoreCalls = false;
                }
            }
        }
        
        if (allCallSids.length === 0) {
            return [];
        }
        
        logDebug('CampaignTransfersService', `Fetching transfers for ${allCallSids.length} call_sids`);
        
        // Fetch ALL transfers for these call_sids with controlled concurrency
        const BATCH_SIZE = 500;
        const CONCURRENCY_LIMIT = 5; // Limit parallel requests to prevent overwhelming Supabase
        let allTransfers = [];
        
        // Create batch groups
        const batches = [];
        for (let i = 0; i < allCallSids.length; i += BATCH_SIZE) {
            batches.push(allCallSids.slice(i, i + BATCH_SIZE));
        }
        
        // Process batches with controlled concurrency
        for (let i = 0; i < batches.length; i += CONCURRENCY_LIMIT) {
            const batchGroup = batches.slice(i, i + CONCURRENCY_LIMIT);
            
            const batchPromises = batchGroup.map(async (batchSids) => {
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
                    .in('call_sid', batchSids);
                
                if (startDate) query = query.gte('transfer_timestamp', startDate);
                if (endDate) query = query.lte('transfer_timestamp', endDate);
                if (transferStatus) query = query.eq('transfer_status', transferStatus);
                if (transferMode) query = query.eq('transfer_type', transferMode);
                
                const { data: transfers, error } = await query;
                return (!error && transfers) ? transfers : [];
            });
            
            const results = await Promise.all(batchPromises);
            allTransfers.push(...results.flat());
        }
        
        logDebug('CampaignTransfersService', `Retrieved ${allTransfers.length} total transfers, applying sort and pagination`);
        
        // Sort all transfers
        allTransfers.sort((a, b) => {
            const aVal = a[sortBy];
            const bVal = b[sortBy];
            if (aVal === null || aVal === undefined) return 1;
            if (bVal === null || bVal === undefined) return -1;
            if (sortOrder === 'asc') {
                return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
            }
            return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
        });
        
        // Apply pagination
        return allTransfers.slice(offset, offset + pageSize);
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

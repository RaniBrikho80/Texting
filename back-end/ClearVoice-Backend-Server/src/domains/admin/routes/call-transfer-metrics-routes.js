import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';

const router = express.Router();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

router.get('/', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const {
            organization_id,
            campaign_id,
            start_date,
            end_date,
            page = 1,
            page_size = 20,
            sort_by = 'transfer_timestamp',
            sort_order = 'desc',
            has_recording
        } = req.query;

        const pageNum = parseInt(page, 10);
        const pageSizeNum = Math.min(parseInt(page_size, 10), 100);
        const offset = (pageNum - 1) * pageSizeNum;

        let query = supabase
            .from('call_transfers')
            .select(`
                id,
                call_sid,
                from_number,
                to_number,
                transfer_number,
                transfer_type,
                transfer_timestamp,
                transfer_status,
                transfer_notes,
                disposition,
                organization_id,
                lead_id,
                campaign_id,
                transfer_recording_url,
                transfer_recording_duration,
                transfer_recording_sid,
                transfer_recording_captured_at
            `, { count: 'exact' });

        if (organization_id) {
            query = query.eq('organization_id', organization_id);
        }

        if (campaign_id) {
            query = query.eq('campaign_id', campaign_id);
        }

        query = query.not('campaign_id', 'is', null);

        if (start_date) {
            query = query.gte('transfer_timestamp', start_date);
        }

        if (end_date) {
            query = query.lte('transfer_timestamp', end_date);
        }

        if (has_recording === 'true') {
            query = query.not('transfer_recording_url', 'is', null);
        } else if (has_recording === 'false') {
            query = query.is('transfer_recording_url', null);
        }

        query = query.order(sort_by, { ascending: sort_order === 'asc' });
        query = query.range(offset, offset + pageSizeNum - 1);

        const { data: transfers, count, error } = await query;

        if (error) {
            logError('CallTransferMetrics', 'Error fetching transfer metrics', {
                error: error.message
            });
            return res.status(500).json({ error: 'Failed to fetch transfer metrics' });
        }

        const orgIds = [...new Set(transfers.map(t => t.organization_id).filter(Boolean))];
        const campaignIds = [...new Set(transfers.map(t => t.campaign_id).filter(Boolean))];

        let orgsMap = {};
        let campaignsMap = {};

        if (orgIds.length > 0) {
            const { data: orgs } = await supabase
                .from('organizations')
                .select('id, name')
                .in('id', orgIds);
            
            if (orgs) {
                orgsMap = orgs.reduce((acc, org) => {
                    acc[org.id] = org.name;
                    return acc;
                }, {});
            }
        }

        if (campaignIds.length > 0) {
            const { data: campaigns } = await supabase
                .from('campaigns')
                .select('id, name')
                .in('id', campaignIds);
            
            if (campaigns) {
                campaignsMap = campaigns.reduce((acc, campaign) => {
                    acc[campaign.id] = campaign.name;
                    return acc;
                }, {});
            }
        }

        const callSids = transfers.map(t => t.call_sid).filter(Boolean);
        let callsMap = {};
        
        if (callSids.length > 0) {
            const { data: calls } = await supabase
                .from('calls')
                .select('call_sid, recording_url, duration, ultravox_call_id, call_summary')
                .in('call_sid', callSids);
            
            if (calls) {
                callsMap = calls.reduce((acc, call) => {
                    acc[call.call_sid] = call;
                    return acc;
                }, {});
            }
        }

        const enrichedTransfers = transfers.map(transfer => {
            const callData = callsMap[transfer.call_sid] || {};
            return {
                ...transfer,
                organization_name: orgsMap[transfer.organization_id] || 'Unknown',
                campaign_name: campaignsMap[transfer.campaign_id] || 'Unknown',
                ai_recording_url: callData.recording_url || null,
                ai_recording_duration: callData.duration || null,
                ai_summary: callData.call_summary || null,
                ultravox_call_id: callData.ultravox_call_id || null,
                has_dual_recordings: !!(callData.recording_url && transfer.transfer_recording_url)
            };
        });

        logInfo('CallTransferMetrics', 'Fetched transfer metrics', {
            count: transfers.length,
            totalCount: count,
            page: pageNum,
            pageSize: pageSizeNum
        });

        res.json({
            success: true,
            data: enrichedTransfers,
            pagination: {
                page: pageNum,
                pageSize: pageSizeNum,
                totalCount: count,
                totalPages: Math.ceil(count / pageSizeNum)
            }
        });
    } catch (error) {
        logError('CallTransferMetrics', 'Exception fetching transfer metrics', {
            error: error.message,
            stack: error.stack
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/summary', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const { organization_id, start_date, end_date } = req.query;

        const buildQuery = (baseFilters = {}) => {
            let query = supabase
                .from('call_transfers')
                .select('id', { count: 'exact', head: true })
                .not('campaign_id', 'is', null);

            if (organization_id) {
                query = query.eq('organization_id', organization_id);
            }
            if (start_date) {
                query = query.gte('transfer_timestamp', start_date);
            }
            if (end_date) {
                query = query.lte('transfer_timestamp', end_date);
            }

            if (baseFilters.hasRecording) {
                query = query.not('transfer_recording_url', 'is', null);
            }
            if (baseFilters.isCompleted) {
                query = query.eq('transfer_status', 'completed');
            }

            return query;
        };

        const [totalResult, withRecordingResult, completedResult] = await Promise.all([
            buildQuery(),
            buildQuery({ hasRecording: true }),
            buildQuery({ isCompleted: true })
        ]);

        res.json({
            success: true,
            data: {
                totalTransfers: totalResult.count || 0,
                transfersWithRecording: withRecordingResult.count || 0,
                completedTransfers: completedResult.count || 0,
                recordingCaptureRate: totalResult.count > 0 
                    ? Math.round((withRecordingResult.count / totalResult.count) * 100) 
                    : 0
            }
        });
    } catch (error) {
        logError('CallTransferMetrics', 'Exception fetching summary', {
            error: error.message
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/organizations', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const { data: orgsWithTransfers, error } = await supabase
            .from('call_transfers')
            .select('organization_id')
            .not('campaign_id', 'is', null)
            .not('organization_id', 'is', null);

        if (error) {
            return res.status(500).json({ error: 'Failed to fetch organizations' });
        }

        const uniqueOrgIds = [...new Set(orgsWithTransfers.map(t => t.organization_id))];

        if (uniqueOrgIds.length === 0) {
            return res.json({ success: true, data: [] });
        }

        const { data: organizations } = await supabase
            .from('organizations')
            .select('id, name')
            .in('id', uniqueOrgIds)
            .order('name');

        res.json({
            success: true,
            data: organizations || []
        });
    } catch (error) {
        logError('CallTransferMetrics', 'Exception fetching organizations', {
            error: error.message
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:transferId', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const { transferId } = req.params;

        const { data: transfer, error } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (error || !transfer) {
            return res.status(404).json({ error: 'Transfer not found' });
        }

        let callData = null;
        if (transfer.call_sid) {
            const { data: call } = await supabase
                .from('calls')
                .select('*')
                .eq('call_sid', transfer.call_sid)
                .single();
            callData = call;
        }

        let organizationName = 'Unknown';
        if (transfer.organization_id) {
            const { data: org } = await supabase
                .from('organizations')
                .select('name')
                .eq('id', transfer.organization_id)
                .single();
            organizationName = org?.name || 'Unknown';
        }

        let campaignName = 'Unknown';
        if (transfer.campaign_id) {
            const { data: campaign } = await supabase
                .from('campaigns')
                .select('name')
                .eq('id', transfer.campaign_id)
                .single();
            campaignName = campaign?.name || 'Unknown';
        }

        res.json({
            success: true,
            data: {
                ...transfer,
                organization_name: organizationName,
                campaign_name: campaignName,
                call_data: callData,
                ai_recording_url: callData?.recording_url || null,
                ai_recording_duration: callData?.duration || null,
                ai_summary: callData?.call_summary || null,
                transcript: callData?.transcript || null
            }
        });
    } catch (error) {
        logError('CallTransferMetrics', 'Exception fetching transfer detail', {
            error: error.message
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;

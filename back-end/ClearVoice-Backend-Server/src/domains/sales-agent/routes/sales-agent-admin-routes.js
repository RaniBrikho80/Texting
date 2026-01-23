/**
 * Sales Agent Admin Routes
 * 
 * Protected admin endpoints for managing inbound sales leads.
 * These routes require authentication and are restricted to internal staff.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const LOJIQ_INTERNAL_ORG_ID = process.env.LOJIQ_INTERNAL_ORG_ID;

/**
 * GET /api/v1/sales-agent/leads
 * 
 * Get all inbound sales leads (for Client Portal)
 * Requires authentication and internal staff access.
 */
router.get('/leads', async (req, res) => {
    try {
        const { status, interest_level, limit = 50, offset = 0 } = req.query;
        
        if (!LOJIQ_INTERNAL_ORG_ID) {
            logError('[SalesAgentAdmin] LOJIQ_INTERNAL_ORG_ID not configured');
            return res.status(500).json({ success: false, error: 'Internal configuration error' });
        }
        
        const userOrgId = req.user?.organization_id;
        const isMasterAdmin = req.user?.is_master_admin === true;
        
        if (!isMasterAdmin && userOrgId !== LOJIQ_INTERNAL_ORG_ID) {
            logError('[SalesAgentAdmin] Unauthorized access attempt to leads:', { 
                userId: req.user?.id, 
                userOrgId, 
                requiredOrgId: LOJIQ_INTERNAL_ORG_ID 
            });
            return res.status(403).json({ 
                success: false, 
                error: 'Access denied. This page is only available to internal staff.' 
            });
        }
        
        let query = supabaseServiceRole
            .from('inbound_sales_leads')
            .select('*')
            .eq('organization_id', LOJIQ_INTERNAL_ORG_ID)
            .order('created_at', { ascending: false })
            .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);
        
        if (status) {
            query = query.eq('status', status);
        }
        
        if (interest_level) {
            query = query.eq('interest_level', interest_level);
        }
        
        const { data: leads, error } = await query;
        
        if (error) {
            logError('[SalesAgentAdmin] Error fetching leads:', error);
            return res.status(500).json({ success: false, error: 'Failed to fetch leads' });
        }
        
        logInfo('[SalesAgentAdmin] Leads fetched successfully:', { 
            count: leads?.length || 0,
            userId: req.user?.id
        });
        
        return res.json({
            success: true,
            leads,
            count: leads?.length || 0
        });
        
    } catch (error) {
        logError('[SalesAgentAdmin] Error in GET /leads:', error);
        return res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

/**
 * PATCH /api/v1/sales-agent/leads/:leadId
 * 
 * Update a lead's status or details.
 * Requires authentication and internal staff access.
 */
router.patch('/leads/:leadId', async (req, res) => {
    try {
        const { leadId } = req.params;
        const updates = req.body;
        
        if (!LOJIQ_INTERNAL_ORG_ID) {
            return res.status(500).json({ success: false, error: 'Internal configuration error' });
        }
        
        const userOrgId = req.user?.organization_id;
        const isMasterAdmin = req.user?.is_master_admin === true;
        
        if (!isMasterAdmin && userOrgId !== LOJIQ_INTERNAL_ORG_ID) {
            return res.status(403).json({ 
                success: false, 
                error: 'Access denied. This action is only available to internal staff.' 
            });
        }
        
        const allowedFields = [
            'status', 'interest_level', 'assigned_to_user_id', 
            'follow_up_required', 'follow_up_date', 'next_steps',
            'notes'
        ];
        
        const filteredUpdates = {};
        for (const [key, value] of Object.entries(updates)) {
            if (allowedFields.includes(key)) {
                filteredUpdates[key] = value;
            }
        }
        
        if (Object.keys(filteredUpdates).length === 0) {
            return res.status(400).json({ success: false, error: 'No valid fields to update' });
        }
        
        filteredUpdates.updated_at = new Date().toISOString();
        
        const { data: lead, error } = await supabaseServiceRole
            .from('inbound_sales_leads')
            .update(filteredUpdates)
            .eq('id', leadId)
            .eq('organization_id', LOJIQ_INTERNAL_ORG_ID)
            .select()
            .single();
        
        if (error) {
            logError('[SalesAgentAdmin] Error updating lead:', error);
            return res.status(500).json({ success: false, error: 'Failed to update lead' });
        }
        
        if (!lead) {
            return res.status(404).json({ success: false, error: 'Lead not found' });
        }
        
        logInfo('[SalesAgentAdmin] Lead updated:', { leadId, updates: filteredUpdates });
        
        return res.json({
            success: true,
            lead
        });
        
    } catch (error) {
        logError('[SalesAgentAdmin] Error in PATCH /leads/:leadId:', error);
        return res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

export default router;

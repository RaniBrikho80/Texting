/**
 * Sales Agent Admin Routes
 * 
 * Protected admin endpoints for viewing inbound sales leads from the portal_leads table.
 * Filters leads by source='Inbound Sales Call' to show only leads from the public sales agent.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * GET /api/v1/sales-agent/leads
 * 
 * Get all inbound sales leads from the public sales agent (filtered from portal_leads).
 * Requires authentication - accessible to all authenticated users with portal access.
 */
router.get('/leads', async (req, res) => {
    try {
        const { priority, stage, limit = 50, offset = 0 } = req.query;
        
        let query = supabaseServiceRole
            .from('portal_leads')
            .select('*')
            .eq('source', 'Inbound Sales Call')
            .order('created_at', { ascending: false })
            .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);
        
        if (stage) {
            query = query.eq('stage', stage);
        }
        
        if (priority) {
            query = query.eq('priority', priority);
        }
        
        const { data: leads, error } = await query;
        
        if (error) {
            logError('[SalesAgentAdmin] Error fetching leads:', error);
            return res.status(500).json({ success: false, error: 'Failed to fetch leads' });
        }
        
        const transformedLeads = leads.map(lead => ({
            id: lead.id,
            organizationName: lead.organization_name,
            contactName: lead.contact_name,
            email: lead.email,
            phone: lead.phone,
            stage: lead.stage,
            lastContact: lead.last_contact,
            priority: lead.priority,
            source: lead.source,
            assignedTo: lead.assigned_to,
            createdAt: lead.created_at,
            updatedAt: lead.updated_at,
            tags: lead.tags || [],
            notes: lead.notes
        }));
        
        logInfo('[SalesAgentAdmin] Leads fetched successfully:', { 
            count: transformedLeads.length,
            userId: req.user?.id
        });
        
        return res.json({
            success: true,
            leads: transformedLeads,
            count: transformedLeads.length
        });
        
    } catch (error) {
        logError('[SalesAgentAdmin] Error in GET /leads:', error);
        return res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

/**
 * PATCH /api/v1/sales-agent/leads/:leadId
 * 
 * Update a lead's stage or details.
 * Requires authentication.
 */
router.patch('/leads/:leadId', async (req, res) => {
    try {
        const { leadId } = req.params;
        const updates = req.body;
        
        const allowedFields = [
            'stage', 'priority', 'assigned_to', 
            'notes', 'tags', 'last_contact'
        ];
        
        const filteredUpdates = {};
        for (const [key, value] of Object.entries(updates)) {
            const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
            if (allowedFields.includes(snakeKey)) {
                filteredUpdates[snakeKey] = value;
            }
        }
        
        if (Object.keys(filteredUpdates).length === 0) {
            return res.status(400).json({ success: false, error: 'No valid fields to update' });
        }
        
        filteredUpdates.updated_by = req.user?.id || null;
        
        const { data: lead, error } = await supabaseServiceRole
            .from('portal_leads')
            .update(filteredUpdates)
            .eq('id', leadId)
            .eq('source', 'Inbound Sales Call')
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
            lead: {
                id: lead.id,
                organizationName: lead.organization_name,
                contactName: lead.contact_name,
                email: lead.email,
                phone: lead.phone,
                stage: lead.stage,
                priority: lead.priority,
                source: lead.source,
                assignedTo: lead.assigned_to,
                createdAt: lead.created_at,
                updatedAt: lead.updated_at,
                tags: lead.tags || [],
                notes: lead.notes
            }
        });
        
    } catch (error) {
        logError('[SalesAgentAdmin] Error in PATCH /leads/:leadId:', error);
        return res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

export default router;

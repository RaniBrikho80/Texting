import express from 'express';
import BusinessIntelligenceService from '../services/BusinessIntelligenceService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import {
    businessIntelligenceLog,
    businessIntelligenceErrorLog
} from '../../../shared/logging-config.js';

// Helper logging functions to match expected interface
const logInfo = (category, message, data = null) => {
    businessIntelligenceLog(`[${category}] ${message}`, data);
};

const logError = (category, message, data = null) => {
    const error = new Error(message);
    businessIntelligenceErrorLog(category, data?.organizationId || 'unknown', error, data);
};

const logWarn = (category, message, data = null) => {
    businessIntelligenceLog(`[${category}] WARNING: ${message}`, data);
};

const router = express.Router();

/**
 * POST /organizations/business-intelligence/analyze
 * Manually trigger business intelligence analysis for an organization
 */
router.post('/analyze', authenticateToken, requirePermission('organizations:update'), async (req, res) => {
    try {
        const organizationId = req.organization_id;
        const { website_url, force_refresh = false } = req.body;

        if (!organizationId) {
            return res.status(400).json({
                status: 'error',
                message: 'Organization ID required'
            });
        }

        const businessIntelligenceService = new BusinessIntelligenceService();

        // Get organization details if website_url not provided
        let targetUrl = website_url;
        let businessName = '';

        if (!targetUrl) {
            const { data: org, error } = await businessIntelligenceService.supabase
                .from('organizations')
                .select('website_url, name')
                .eq('id', organizationId)
                .single();

            if (error || !org) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Organization not found'
                });
            }

            if (!org.website_url) {
                return res.status(400).json({
                    status: 'error',
                    message: 'No website URL available for this organization'
                });
            }

            targetUrl = org.website_url;
            businessName = org.name;
        }

        logInfo('BusinessIntelligenceAPI', 'Manual business intelligence analysis requested', {
            organizationId,
            websiteUrl: targetUrl,
            forceRefresh: force_refresh
        });

        // Check if fresh data exists unless force_refresh is true
        if (!force_refresh) {
            const existingData = await businessIntelligenceService.getBusinessIntelligence(organizationId);
            if (existingData && businessIntelligenceService.isDataFresh(existingData.updated_at)) {
                return res.json({
                    status: 'success',
                    message: 'Using existing fresh business intelligence data',
                    data: existingData,
                    from_cache: true
                });
            }
        }

        // Perform analysis
        const analysisResult = await businessIntelligenceService.analyzeBusinessForAI(
            organizationId,
            targetUrl,
            businessName,
            { manual_trigger: true }
        );

        res.json({
            status: 'success',
            message: 'Business intelligence analysis completed',
            data: analysisResult,
            from_cache: false
        });

    } catch (error) {
        logError('BusinessIntelligenceAPI', 'Business intelligence analysis failed', {
            organizationId: req.organization_id,
            error: error.message
        });

        res.status(500).json({
            status: 'error',
            message: 'Business intelligence analysis failed',
            error: error.message
        });
    }
});

/**
 * GET /organizations/business-intelligence
 * Get current business intelligence data for organization
 */
router.get('/', authenticateToken, requirePermission('organizations:view'), async (req, res) => {
    try {
        const organizationId = req.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                status: 'error',
                message: 'Organization ID required'
            });
        }

        const businessIntelligenceService = new BusinessIntelligenceService();
        
        // Get both detailed intelligence and quick-access business hours
        const [detailedIntel, orgData] = await Promise.all([
            businessIntelligenceService.getBusinessIntelligence(organizationId),
            businessIntelligenceService.getOrganizationBusinessHours(organizationId)
        ]);

        res.json({
            status: 'success',
            data: {
                detailed_intelligence: detailedIntel,
                business_hours: orgData?.business_hours,
                business_name: orgData?.business_name,
                has_intelligence: !!detailedIntel,
                last_updated: detailedIntel?.updated_at,
                confidence_score: detailedIntel?.confidence_score
            }
        });

    } catch (error) {
        logError('BusinessIntelligenceAPI', 'Failed to get business intelligence', {
            organizationId: req.organization_id,
            error: error.message
        });

        res.status(500).json({
            status: 'error',
            message: 'Failed to get business intelligence',
            error: error.message
        });
    }
});

/**
 * GET /organizations/business-intelligence/hours
 * Get quick-access business hours for organization (for AI agents)
 */
router.get('/hours', authenticateToken, requirePermission('organizations:view'), async (req, res) => {
    try {
        const organizationId = req.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                status: 'error',
                message: 'Organization ID required'
            });
        }

        const businessIntelligenceService = new BusinessIntelligenceService();
        const businessHours = await businessIntelligenceService.getOrganizationBusinessHours(organizationId);

        if (!businessHours) {
            return res.status(404).json({
                status: 'error',
                message: 'No business hours found for this organization'
            });
        }

        res.json({
            status: 'success',
            data: {
                business_hours: businessHours.business_hours,
                business_name: businessHours.business_name,
                formatted_hours: businessIntelligenceService.formatBusinessHoursForAI(businessHours.business_hours)
            }
        });

    } catch (error) {
        logError('BusinessIntelligenceAPI', 'Failed to get business hours', {
            organizationId: req.organization_id,
            error: error.message
        });

        res.status(500).json({
            status: 'error',
            message: 'Failed to get business hours',
            error: error.message
        });
    }
});

/**
 * POST /organizations/business-intelligence/refresh-agents
 * Refresh business intelligence and update all AI agents
 */
router.post('/refresh-agents', authenticateToken, requirePermission('ai_agents:update'), async (req, res) => {
    try {
        const organizationId = req.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                status: 'error',
                message: 'Organization ID required'
            });
        }

        // Import here to avoid circular dependency issues
        const { promptIntegrationService } = await import('../../agents/services/PromptIntegrationService.js');
        
        const updateResult = await promptIntegrationService.refreshBusinessIntelligenceAndUpdateAgents(organizationId);

        res.json({
            status: 'success',
            message: 'Business intelligence refreshed and AI agents updated',
            data: updateResult
        });

    } catch (error) {
        logError('BusinessIntelligenceAPI', 'Failed to refresh business intelligence and update agents', {
            organizationId: req.organization_id,
            error: error.message
        });

        res.status(500).json({
            status: 'error',
            message: 'Failed to refresh business intelligence and update agents',
            error: error.message
        });
    }
});

/**
 * GET /organizations/business-intelligence/context/:agent_id
 * Get business context formatted for specific AI agent
 */
router.get('/context/:agent_id', authenticateToken, requirePermission('ai_agents:view'), async (req, res) => {
    try {
        const organizationId = req.organization_id;
        const { agent_id } = req.params;

        if (!organizationId) {
            return res.status(400).json({
                status: 'error',
                message: 'Organization ID required'
            });
        }

        const businessIntelligenceService = new BusinessIntelligenceService();
        
        // Verify agent belongs to organization
        const { data: agent, error: agentError } = await businessIntelligenceService.supabase
            .from('legacy_ai_agents')
            .select('agent_id, agent_name, agent_type')
            .eq('agent_id', agent_id)
            .eq('organization_id', organizationId)
            .single();

        if (agentError || !agent) {
            return res.status(404).json({
                status: 'error',
                message: 'Agent not found for this organization'
            });
        }

        // Get business context formatted for AI
        const businessContext = await businessIntelligenceService.getBusinessContextForAI(organizationId);

        res.json({
            status: 'success',
            data: {
                agent_id: agent.agent_id,
                agent_name: agent.agent_name,
                agent_type: agent.agent_type,
                business_context: businessContext,
                has_context: !!businessContext
            }
        });

    } catch (error) {
        logError('BusinessIntelligenceAPI', 'Failed to get business context for agent', {
            organizationId: req.organization_id,
            agentId: req.params.agent_id,
            error: error.message
        });

        res.status(500).json({
            status: 'error',
            message: 'Failed to get business context for agent',
            error: error.message
        });
    }
});

export default router;
/**
 * Prompt Analysis Routes
 * 
 * API endpoints for analyzing agent prompts for conflicts with injections.
 */

import { Router } from 'express';
import { logInfo, logError } from '../../../shared/logger.js';
import PromptConflictAnalyzerService from '../services/PromptConflictAnalyzerService.js';

const router = Router();

/**
 * POST /api/v1/agents/:agentId/analyze-conflicts
 * 
 * Analyze an agent's prompt for conflicts with dynamic injections.
 * Returns a list of potential issues with severity levels.
 * 
 * Query params:
 *   - agentType: 'receptionist' | 'custom_agent' | 'campaign'
 *   - organizationId: UUID of the organization
 */
router.post('/:agentId/analyze-conflicts', async (req, res) => {
    try {
        const { agentId } = req.params;
        const { agentType, organizationId } = req.query;

        if (!agentId) {
            return res.status(400).json({
                success: false,
                error: 'Agent ID is required'
            });
        }

        if (!agentType || !['receptionist', 'custom_agent', 'campaign'].includes(agentType)) {
            return res.status(400).json({
                success: false,
                error: 'Valid agentType is required (receptionist, custom_agent, or campaign)'
            });
        }

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        logInfo('PromptAnalysisRoutes', `Analyzing conflicts for ${agentType}: ${agentId}`);

        const result = await PromptConflictAnalyzerService.analyzePromptConflicts(
            agentId,
            agentType,
            organizationId
        );

        return res.json(result);

    } catch (error) {
        logError('PromptAnalysisRoutes', 'Error analyzing prompt conflicts:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to analyze prompt conflicts',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/agents/:agentId/conflict-check
 * 
 * Quick check if an agent has critical conflicts (for use during save/publish).
 * Returns a simple boolean result for fast validation.
 */
router.get('/:agentId/conflict-check', async (req, res) => {
    try {
        const { agentId } = req.params;
        const { agentType, organizationId } = req.query;

        if (!agentId || !agentType || !organizationId) {
            return res.status(400).json({
                success: false,
                error: 'agentId, agentType, and organizationId are required'
            });
        }

        const hasConflicts = await PromptConflictAnalyzerService.hasConflicts(
            agentId,
            agentType,
            organizationId
        );

        return res.json({
            success: true,
            hasConflicts,
            agentId,
            agentType
        });

    } catch (error) {
        logError('PromptAnalysisRoutes', 'Error checking conflicts:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to check conflicts',
            hasConflicts: false
        });
    }
});

export default router;

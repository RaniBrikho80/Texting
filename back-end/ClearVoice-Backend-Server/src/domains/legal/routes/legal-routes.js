import express from 'express';
import LegalDocumentService from '../services/LegalDocumentService.js';

const router = express.Router();

function getClientIP(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        return forwarded.split(',')[0].trim();
    }
    return req.connection?.remoteAddress || req.socket?.remoteAddress || req.ip;
}

router.get('/documents/latest/:type', async (req, res) => {
    try {
        const { type } = req.params;
        
        if (!['account_terms', 'campaign_launch_disclaimer'].includes(type)) {
            return res.status(400).json({ 
                error: 'Invalid document type',
                validTypes: ['account_terms', 'campaign_launch_disclaimer']
            });
        }

        const document = await LegalDocumentService.getLatestActiveDocument(type);
        
        if (!document) {
            return res.status(404).json({ error: 'No active document found for this type' });
        }

        res.json({ document });
    } catch (error) {
        console.error('[LegalRoutes] Error fetching latest document:', error);
        res.status(500).json({ error: 'Failed to fetch document' });
    }
});

router.get('/user/acceptance-status', async (req, res) => {
    try {
        const userId = req.user?.id;
        
        if (!userId) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        const termsStatus = await LegalDocumentService.hasUserAcceptedLatest(userId, 'account_terms');

        res.json({
            termsAccepted: termsStatus.accepted,
            pendingDocuments: termsStatus.accepted ? [] : [{
                type: 'account_terms',
                document: termsStatus.document
            }]
        });
    } catch (error) {
        console.error('[LegalRoutes] Error checking acceptance status:', error);
        
        if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
            return res.status(503).json({ 
                error: 'Legal system not configured',
                code: 'LEGAL_TABLES_NOT_EXIST',
                message: 'Legal document tables have not been created. Migration pending.'
            });
        }
        
        res.status(500).json({ error: 'Failed to check acceptance status' });
    }
});

router.post('/user/accept', async (req, res) => {
    try {
        const userId = req.user?.id;
        const { documentId } = req.body;
        
        if (!userId) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        if (!documentId) {
            return res.status(400).json({ error: 'Document ID is required' });
        }

        const document = await LegalDocumentService.getDocumentById(documentId);
        
        if (!document) {
            return res.status(404).json({ error: 'Document not found' });
        }

        if (document.status !== 'active') {
            return res.status(400).json({ error: 'Cannot accept an inactive document' });
        }

        const acceptance = await LegalDocumentService.recordUserAcceptance(userId, documentId, {
            ip: getClientIP(req),
            userAgent: req.headers['user-agent'],
            context: {
                acceptedVia: 'web',
                timestamp: new Date().toISOString()
            }
        });

        console.log(`[LegalRoutes] User ${userId} accepted document ${documentId} from IP ${getClientIP(req)}`);

        res.json({
            success: true,
            acceptance: {
                id: acceptance.id,
                documentId: acceptance.document_id,
                documentVersion: acceptance.document_version,
                acceptedAt: acceptance.accepted_at
            }
        });
    } catch (error) {
        console.error('[LegalRoutes] Error recording acceptance:', error);
        res.status(500).json({ error: 'Failed to record acceptance' });
    }
});

router.get('/user/acceptances', async (req, res) => {
    try {
        const userId = req.user?.id;
        
        if (!userId) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        const acceptances = await LegalDocumentService.getUserAcceptances(userId);

        res.json({ acceptances });
    } catch (error) {
        console.error('[LegalRoutes] Error fetching user acceptances:', error);
        res.status(500).json({ error: 'Failed to fetch acceptances' });
    }
});

router.get('/campaign/:campaignId/acknowledgement-status', async (req, res) => {
    try {
        const { campaignId } = req.params;

        const status = await LegalDocumentService.hasCampaignAcknowledgement(campaignId);

        res.json({
            acknowledged: status.acknowledged,
            document: status.document,
            acknowledgement: status.acknowledgement
        });
    } catch (error) {
        console.error('[LegalRoutes] Error checking campaign acknowledgement:', error);
        res.status(500).json({ error: 'Failed to check acknowledgement status' });
    }
});

router.post('/campaign/:campaignId/acknowledge', async (req, res) => {
    try {
        const userId = req.user?.id;
        const organizationId = req.user?.organization_id;
        const { campaignId } = req.params;
        const { campaignName, leadCount } = req.body;
        
        if (!userId || !organizationId) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        const acknowledgement = await LegalDocumentService.recordCampaignAcknowledgement(
            campaignId,
            userId,
            organizationId,
            {
                ip: getClientIP(req),
                userAgent: req.headers['user-agent'],
                campaignName,
                leadCount,
                context: {
                    acknowledgedVia: 'web',
                    timestamp: new Date().toISOString()
                }
            }
        );

        console.log(`[LegalRoutes] User ${userId} acknowledged campaign ${campaignId} from IP ${getClientIP(req)}`);

        res.json({
            success: true,
            acknowledgement: {
                id: acknowledgement.id,
                campaignId: acknowledgement.campaign_id,
                documentVersion: acknowledgement.document_version,
                acknowledgedAt: acknowledgement.acknowledged_at
            }
        });
    } catch (error) {
        console.error('[LegalRoutes] Error recording campaign acknowledgement:', error);
        
        if (error.code === 'NO_DISCLAIMER_CONFIGURED') {
            return res.status(409).json({ 
                error: error.message,
                code: 'NO_DISCLAIMER_CONFIGURED'
            });
        }
        
        if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
            return res.status(503).json({ 
                error: 'Legal system not configured',
                code: 'LEGAL_TABLES_NOT_EXIST'
            });
        }
        
        res.status(500).json({ error: 'Failed to record acknowledgement' });
    }
});

router.get('/documents', async (req, res) => {
    try {
        const userRole = req.user?.role;
        
        if (!['super_admin', 'master_admin'].includes(userRole)) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }

        const { type, status } = req.query;
        const documents = await LegalDocumentService.getAllDocuments({ 
            documentType: type, 
            status 
        });

        res.json({ documents });
    } catch (error) {
        console.error('[LegalRoutes] Error fetching all documents:', error);
        res.status(500).json({ error: 'Failed to fetch documents' });
    }
});

router.post('/documents', async (req, res) => {
    try {
        const userId = req.user?.id;
        const userRole = req.user?.role;
        
        if (!['super_admin', 'master_admin'].includes(userRole)) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }

        const { document_type, version, title, summary, content, status, effective_at, supersedes_id } = req.body;

        if (!document_type || !version || !title || !content) {
            return res.status(400).json({ 
                error: 'Missing required fields',
                required: ['document_type', 'version', 'title', 'content']
            });
        }

        const document = await LegalDocumentService.createDocument({
            document_type,
            version,
            title,
            summary,
            content,
            status,
            effective_at,
            supersedes_id
        }, userId);

        res.status(201).json({ document });
    } catch (error) {
        console.error('[LegalRoutes] Error creating document:', error);
        res.status(500).json({ error: 'Failed to create document' });
    }
});

router.put('/documents/:documentId', async (req, res) => {
    try {
        const userRole = req.user?.role;
        
        if (!['super_admin', 'master_admin'].includes(userRole)) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }

        const { documentId } = req.params;
        const { title, summary, content, status, effective_at } = req.body;

        const document = await LegalDocumentService.updateDocument(documentId, {
            title,
            summary,
            content,
            status,
            effective_at
        });

        res.json({ document });
    } catch (error) {
        console.error('[LegalRoutes] Error updating document:', error);
        res.status(500).json({ error: 'Failed to update document' });
    }
});

router.post('/documents/:documentId/activate', async (req, res) => {
    try {
        const userRole = req.user?.role;
        
        if (!['super_admin', 'master_admin'].includes(userRole)) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }

        const { documentId } = req.params;

        const document = await LegalDocumentService.activateDocument(documentId);

        res.json({ 
            success: true,
            document,
            message: 'Document activated. Previous active version has been archived.'
        });
    } catch (error) {
        console.error('[LegalRoutes] Error activating document:', error);
        res.status(500).json({ error: 'Failed to activate document' });
    }
});

export default router;

import LegalDocumentService from '../services/LegalDocumentService.js';

const EXEMPT_PATHS = [
    '/api/v1/legal',
    '/api/v1/auth',
    '/api/v1/users/me',
    '/health',
    '/api/health',
    '/api/v1/organizations/me',
    '/api/v1/subscriptions/status',
    '/api/v1/subscriptions',
    '/api/v1/onboarding',
    '/api/v1/call-status',
    '/api/v1/stream-status',
    '/api/v1/connect-action',
    '/api/v1/voice',
    '/voice',
    '/twilio-events',
    '/api/v1/amd-status',
    '/api/v1/amd-result',
    '/api/v1/ultravox',
    '/api/v1/webhooks',
    '/api/v1/ai-agents/incoming',
    '/api/v1/payments/webhook',
    '/api/v1/salesforce',
    '/api/v1/do-not-call'
];

const EXEMPT_ROLES = ['super_admin', 'master_admin'];

export async function requireTermsAcceptance(req, res, next) {
    try {
        const fullPath = req.originalUrl || req.path;
        const isExempt = EXEMPT_PATHS.some(exemptPath => fullPath.startsWith(exemptPath));
        
        if (isExempt) {
            return next();
        }

        if (!req.user?.id) {
            return next();
        }

        if (EXEMPT_ROLES.includes(req.user.role)) {
            return next();
        }

        const termsStatus = await LegalDocumentService.hasUserAcceptedLatest(req.user.id, 'account_terms');

        if (!termsStatus.accepted && termsStatus.document) {
            return res.status(428).json({
                error: 'Terms acceptance required',
                code: 'TERMS_NOT_ACCEPTED',
                document: {
                    id: termsStatus.document.id,
                    type: termsStatus.document.document_type,
                    title: termsStatus.document.title,
                    version: termsStatus.document.version,
                    content: termsStatus.document.content,
                    effectiveAt: termsStatus.document.effective_at
                },
                message: 'You must accept the Terms of Service before continuing.'
            });
        }

        next();
    } catch (error) {
        console.error('[LegalGateMiddleware] Error checking terms acceptance:', error);
        next();
    }
}

export async function requireCampaignAcknowledgement(campaignId) {
    try {
        const status = await LegalDocumentService.hasCampaignAcknowledgement(campaignId);
        return status;
    } catch (error) {
        console.error('[LegalGateMiddleware] Error checking campaign acknowledgement:', error);
        return { acknowledged: true, reason: 'Error checking - allowing through' };
    }
}

export default {
    requireTermsAcceptance,
    requireCampaignAcknowledgement
};

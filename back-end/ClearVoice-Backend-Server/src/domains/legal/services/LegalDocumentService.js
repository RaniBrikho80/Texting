import { createClient } from '@supabase/supabase-js';

class LegalDocumentService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    async getLatestActiveDocument(documentType) {
        const { data, error } = await this.supabase
            .from('legal_documents')
            .select('*')
            .eq('document_type', documentType)
            .eq('status', 'active')
            .lte('effective_at', new Date().toISOString())
            .order('effective_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (error) {
            console.error('[LegalDocumentService] Error fetching latest document:', error);
            throw error;
        }

        return data;
    }

    async getDocumentById(documentId) {
        const { data, error } = await this.supabase
            .from('legal_documents')
            .select('*')
            .eq('id', documentId)
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error fetching document by ID:', error);
            throw error;
        }

        return data;
    }

    async getAllDocuments(filters = {}) {
        let query = this.supabase
            .from('legal_documents')
            .select('*')
            .order('created_at', { ascending: false });

        if (filters.documentType) {
            query = query.eq('document_type', filters.documentType);
        }
        if (filters.status) {
            query = query.eq('status', filters.status);
        }

        const { data, error } = await query;

        if (error) {
            console.error('[LegalDocumentService] Error fetching all documents:', error);
            throw error;
        }

        return data;
    }

    async createDocument(documentData, createdBy) {
        const { data, error } = await this.supabase
            .from('legal_documents')
            .insert({
                document_type: documentData.document_type,
                version: documentData.version,
                title: documentData.title,
                summary: documentData.summary,
                content: documentData.content,
                status: documentData.status || 'draft',
                effective_at: documentData.effective_at || new Date().toISOString(),
                supersedes_id: documentData.supersedes_id,
                created_by: createdBy
            })
            .select()
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error creating document:', error);
            throw error;
        }

        console.log(`[LegalDocumentService] Created document: ${data.id} (${data.document_type} v${data.version})`);
        return data;
    }

    async updateDocument(documentId, updates) {
        const { data, error } = await this.supabase
            .from('legal_documents')
            .update({
                title: updates.title,
                summary: updates.summary,
                content: updates.content,
                status: updates.status,
                effective_at: updates.effective_at
            })
            .eq('id', documentId)
            .select()
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error updating document:', error);
            throw error;
        }

        console.log(`[LegalDocumentService] Updated document: ${documentId}`);
        return data;
    }

    async activateDocument(documentId) {
        const document = await this.getDocumentById(documentId);
        
        const { error: archiveError } = await this.supabase
            .from('legal_documents')
            .update({ status: 'archived' })
            .eq('document_type', document.document_type)
            .eq('status', 'active');

        if (archiveError) {
            console.error('[LegalDocumentService] Error archiving old documents:', archiveError);
            throw archiveError;
        }

        const { data, error } = await this.supabase
            .from('legal_documents')
            .update({ 
                status: 'active',
                supersedes_id: document.supersedes_id
            })
            .eq('id', documentId)
            .select()
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error activating document:', error);
            throw error;
        }

        console.log(`[LegalDocumentService] Activated document: ${documentId} (archived previous version)`);
        return data;
    }

    async hasUserAcceptedLatest(userId, documentType) {
        const latestDocument = await this.getLatestActiveDocument(documentType);
        
        if (!latestDocument) {
            return { accepted: false, document: null, reason: 'NO_DOCUMENT_CONFIGURED' };
        }

        const { data: acceptance, error } = await this.supabase
            .from('user_legal_acceptances')
            .select('*')
            .eq('user_id', userId)
            .eq('document_id', latestDocument.id)
            .maybeSingle();

        if (error) {
            console.error('[LegalDocumentService] Error checking user acceptance:', error);
            throw error;
        }

        return {
            accepted: !!acceptance,
            document: latestDocument,
            acceptance: acceptance,
            reason: acceptance ? 'Already accepted' : 'Acceptance required'
        };
    }

    async recordUserAcceptance(userId, documentId, acceptanceDetails = {}) {
        const document = await this.getDocumentById(documentId);
        
        const { data, error } = await this.supabase
            .from('user_legal_acceptances')
            .upsert({
                user_id: userId,
                document_id: documentId,
                document_version: document.version,
                document_type: document.document_type,
                accepted_at: new Date().toISOString(),
                accepted_ip: acceptanceDetails.ip || null,
                user_agent: acceptanceDetails.userAgent || null,
                acceptance_context: acceptanceDetails.context || {}
            }, {
                onConflict: 'user_id,document_id'
            })
            .select()
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error recording acceptance:', error);
            throw error;
        }

        console.log(`[LegalDocumentService] Recorded acceptance for user ${userId} on document ${documentId}`);
        return data;
    }

    async getUserAcceptances(userId) {
        const { data, error } = await this.supabase
            .from('user_legal_acceptances')
            .select(`
                *,
                legal_documents (
                    id,
                    title,
                    document_type,
                    version,
                    effective_at
                )
            `)
            .eq('user_id', userId)
            .order('accepted_at', { ascending: false });

        if (error) {
            console.error('[LegalDocumentService] Error fetching user acceptances:', error);
            throw error;
        }

        return data;
    }

    async hasCampaignAcknowledgement(campaignId) {
        const latestDisclaimer = await this.getLatestActiveDocument('campaign_launch_disclaimer');
        
        if (!latestDisclaimer) {
            return { acknowledged: false, document: null, reason: 'NO_DISCLAIMER_CONFIGURED' };
        }

        const { data: acknowledgement, error } = await this.supabase
            .from('campaign_launch_acknowledgements')
            .select('*')
            .eq('campaign_id', campaignId)
            .eq('document_id', latestDisclaimer.id)
            .maybeSingle();

        if (error) {
            console.error('[LegalDocumentService] Error checking campaign acknowledgement:', error);
            throw error;
        }

        return {
            acknowledged: !!acknowledgement,
            document: latestDisclaimer,
            acknowledgement: acknowledgement,
            reason: acknowledgement ? 'Already acknowledged' : 'Acknowledgement required'
        };
    }

    async recordCampaignAcknowledgement(campaignId, userId, organizationId, acknowledgementDetails = {}) {
        const latestDisclaimer = await this.getLatestActiveDocument('campaign_launch_disclaimer');
        
        if (!latestDisclaimer) {
            const error = new Error('No campaign launch disclaimer configured. An administrator must create and activate a disclaimer before campaigns can be launched.');
            error.code = 'NO_DISCLAIMER_CONFIGURED';
            error.status = 409;
            throw error;
        }

        const { data, error } = await this.supabase
            .from('campaign_launch_acknowledgements')
            .upsert({
                campaign_id: campaignId,
                user_id: userId,
                organization_id: organizationId,
                document_id: latestDisclaimer.id,
                document_version: latestDisclaimer.version,
                acknowledged_at: new Date().toISOString(),
                acknowledged_ip: acknowledgementDetails.ip || null,
                user_agent: acknowledgementDetails.userAgent || null,
                campaign_name: acknowledgementDetails.campaignName || null,
                lead_count: acknowledgementDetails.leadCount || null,
                acknowledgement_context: acknowledgementDetails.context || {}
            }, {
                onConflict: 'campaign_id,document_id'
            })
            .select()
            .single();

        if (error) {
            console.error('[LegalDocumentService] Error recording campaign acknowledgement:', error);
            throw error;
        }

        console.log(`[LegalDocumentService] Recorded campaign acknowledgement for campaign ${campaignId} by user ${userId}`);
        return data;
    }

    async getCampaignAcknowledgements(organizationId) {
        const { data, error } = await this.supabase
            .from('campaign_launch_acknowledgements')
            .select(`
                *,
                legal_documents (
                    id,
                    title,
                    version
                )
            `)
            .eq('organization_id', organizationId)
            .order('acknowledged_at', { ascending: false });

        if (error) {
            console.error('[LegalDocumentService] Error fetching campaign acknowledgements:', error);
            throw error;
        }

        return data;
    }
}

export default new LegalDocumentService();

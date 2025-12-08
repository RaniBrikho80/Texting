import { fetchWithAuth } from './fetchWithAuth';

const API_BASE = import.meta.env.VITE_API_BASE_URL;

export interface LegalDocument {
  id: string;
  document_type: 'account_terms' | 'campaign_launch_disclaimer';
  version: string;
  title: string;
  summary: string | null;
  content: string;
  status: 'draft' | 'active' | 'archived';
  effective_at: string;
  created_at: string;
  updated_at: string;
}

export interface AcceptanceStatus {
  termsAccepted: boolean;
  pendingDocuments: Array<{
    type: string;
    document: LegalDocument;
  }>;
}

export interface UserAcceptance {
  id: string;
  document_id: string;
  document_version: string;
  accepted_at: string;
}

export interface CampaignAcknowledgement {
  acknowledged: boolean;
  document: LegalDocument | null;
  acknowledgement: any;
}

export async function getLatestDocument(type: 'account_terms' | 'campaign_launch_disclaimer'): Promise<LegalDocument | null> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/api/v1/legal/documents/latest/${type}`);
    
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Failed to fetch document: ${response.status}`);
    }
    
    const data = await response.json();
    return data.document;
  } catch (error) {
    console.error('[LegalApi] Error fetching latest document:', error);
    throw error;
  }
}

export async function getUserAcceptanceStatus(): Promise<AcceptanceStatus> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/api/v1/legal/user/acceptance-status`);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch acceptance status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('[LegalApi] Error fetching acceptance status:', error);
    throw error;
  }
}

export async function acceptDocument(documentId: string): Promise<UserAcceptance> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/api/v1/legal/user/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ documentId }),
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Failed to accept document: ${response.status}`);
    }
    
    const data = await response.json();
    return data.acceptance;
  } catch (error) {
    console.error('[LegalApi] Error accepting document:', error);
    throw error;
  }
}

export async function getCampaignAcknowledgementStatus(campaignId: string): Promise<CampaignAcknowledgement> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/api/v1/legal/campaign/${campaignId}/acknowledgement-status`);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch campaign acknowledgement status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('[LegalApi] Error fetching campaign acknowledgement status:', error);
    throw error;
  }
}

export async function acknowledgeCampaignLaunch(
  campaignId: string,
  campaignName?: string,
  leadCount?: number
): Promise<any> {
  try {
    const response = await fetchWithAuth(`${API_BASE}/api/v1/legal/campaign/${campaignId}/acknowledge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ campaignName, leadCount }),
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Failed to acknowledge campaign: ${response.status}`);
    }
    
    const data = await response.json();
    return data.acknowledgement;
  } catch (error) {
    console.error('[LegalApi] Error acknowledging campaign:', error);
    throw error;
  }
}

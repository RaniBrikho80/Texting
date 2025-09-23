import React, { useState, useEffect, useRef } from 'react';
import { Upload, Users, Search, AlertCircle, CheckCircle2, Loader2, X, FileText, Trash2, Eye } from 'lucide-react';
import Papa from 'papaparse';
import { useOrganization } from '../lib/context';

interface Lead {
  id: string;
  full_name: string;
  phone_number: string;
  email_address?: string;
  credit_score?: number;
  property_address?: string;
  annual_income?: number;
  status: 'pending' | 'called' | 'completed' | 'failed' | 'suppressed';
  last_attempt?: string;
  campaign_attempts: number;
}

interface CampaignLeadsTabProps {
  campaignId: string;
  onLeadsUpdated: () => void;
}

interface ParsedLead {
  full_name: string;
  phone_number: string;
  email_address?: string;
  credit_score?: number;
  property_address?: string;
  annual_income?: number;
}

export function CampaignLeadsTab({ campaignId, onLeadsUpdated }: CampaignLeadsTabProps) {
  const { organization } = useOrganization();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploadDisabled, setIsUploadDisabled] = useState(false);
  const [previewData, setPreviewData] = useState<ParsedLead[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchLeads();
    
    // Check if campaign is in draft status by fetching campaign details
    const checkCampaignStatus = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        if (!token || !organization?.id) return;
        
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Accept': 'application/json'
          }
        });
        
        if (response.ok) {
          const campaignData = await response.json();
          setIsUploadDisabled(campaignData.status !== 'draft');
        }
      } catch (error) {
        console.error('Error checking campaign status:', error);
      }
    };
    
    checkCampaignStatus();
  }, [campaignId]);

  const fetchLeads = async () => {
    if (!campaignId || !organization?.id) return;

    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch campaign leads');
      }

      const data = await response.json();
      setLeads(data.leads || []);
    } catch (error) {
      console.error('Error fetching leads:', error);
      setError('Failed to load campaign leads');
    } finally {
      setLoading(false);
    }
  };

  const validatePhoneNumber = (phone: string): boolean => {
    if (!phone) return false;
    const cleaned = phone.toString().replace(/\D/g, '');
    return cleaned.length === 10 || (cleaned.length === 11 && cleaned.startsWith('1'));
  };

  const formatPhoneNumber = (phone: string): string => {
    const cleaned = phone.replace(/\D/g, '');
    let finalPhone = cleaned;
    
    // Remove leading 1 if present and we have 11 digits
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      finalPhone = cleaned.substring(1);
    }
    
    // Add +1 prefix for E.164 format
    return `+1${finalPhone}`;
  };

  const parseCSVRow = (row: any): ParsedLead | null => {
    // Get phone number from various possible column names
    const phone = row['phone'] || row['Phone'] || row['phone_number'] || row['Phone Number'] || row['PhoneNumber'] || row['CellPhone'] || row['cellphone'] || row['cell_phone'];
    const phoneStr = phone?.toString().trim();
    
    if (!phoneStr || !validatePhoneNumber(phoneStr)) {
      return null;
    }

    // Get name from various possible column names
    const name = row['name'] || row['Name'] || row['full_name'] || row['Full Name'] || row['FullName'] || 'Unknown Lead';
    
    // Get other fields
    const email = row['email'] || row['Email'] || row['email_address'] || row['Email Address'];
    const creditScore = row['credit_score'] || row['Credit Score'] || row['CreditScore'];
    const address = row['address'] || row['Address'] || row['property_address'] || row['Property Address'];
    const income = row['income'] || row['Income'] || row['annual_income'] || row['Annual Income'];

    return {
      full_name: name.toString().trim() || 'Unknown Lead',
      phone_number: formatPhoneNumber(phoneStr),
      email_address: email ? email.toString().trim() : undefined,
      credit_score: creditScore ? parseInt(creditScore.toString()) : undefined,
      property_address: address ? address.toString().trim() : undefined,
      annual_income: income ? parseInt(income.toString().replace(/\D/g, '')) : undefined
    };
  };

  const processFile = (file: File) => {
    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      setError('File size exceeds 10MB limit');
      return;
    }

    setError(null);
    setSuccess(null);
    setUploading(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsedLeads: ParsedLead[] = [];
        let validCount = 0;
        let invalidCount = 0;

        results.data.forEach((row: any, index: number) => {
          const lead = parseCSVRow(row);
          if (lead) {
            parsedLeads.push(lead);
            validCount++;
          } else {
            invalidCount++;
          }
        });

        if (parsedLeads.length === 0) {
          setError('No valid leads found in CSV. Please check the format and required columns.');
          setUploading(false);
          return;
        }

        if (parsedLeads.length > 100000) {
          setError('Maximum 100,000 leads per campaign exceeded');
          setUploading(false);
          return;
        }

        setPreviewData(parsedLeads);
        setUploading(false);
        
        if (invalidCount > 0) {
          setError(`${invalidCount} rows were skipped due to invalid data. ${validCount} valid leads ready for upload.`);
        }
      },
      error: (error) => {
        setError('Failed to parse CSV file: ' + error.message);
        setUploading(false);
      }
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation(); // Prevent event bubbling
    const file = e.target.files?.[0];
    if (file) {
      console.log('File selected:', file.name, file.size);
      processFile(file);
    }
    // Reset the input value so the same file can be selected again if needed
    e.target.value = '';
  };

  const uploadLeads = async () => {
    if (!previewData?.length || !campaignId || !organization?.id) return;

    try {
      setUploading(true);
      setError(null);
      setUploadProgress(0);

      const token = localStorage.getItem('jwt_token');
      
      // Convert leads to the required format
      const formattedLeads = previewData.map(lead => {
        return [
          lead.full_name || 'Unknown',
          lead.phone_number,
          lead.credit_score || 'NO_CREDIT',
          lead.email_address || 'NO_EMAIL',
          lead.property_address || 'NO_ADDRESS',
          lead.annual_income || 'NO_INCOME'
        ].join(':');
      });

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          leads: formattedLeads
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to upload leads');
      }

      const data = await response.json();
      
      if (data.success) {
        setSuccess(`Successfully uploaded ${previewData.length} leads to campaign`);
        setPreviewData(null);
        await fetchLeads();
        onLeadsUpdated();
      } else {
        throw new Error(data.error || 'Upload failed');
      }
    } catch (error) {
      console.error('Error uploading leads:', error);
      setError(error instanceof Error ? error.message : 'Failed to upload leads');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const filteredLeads = leads.filter(lead =>
    lead.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    lead.phone_number.includes(searchQuery)
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-blue-100 text-blue-800';
      case 'called': return 'bg-yellow-100 text-yellow-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'failed': return 'bg-red-100 text-red-800';
      case 'suppressed': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div>
      {/* Header */}
      <div>
        <h3 className="text-lg font-medium text-gray-900">Lead Management</h3>
        <p className="text-sm text-gray-500 mt-1">Upload and manage leads for this campaign</p>
      </div>

      {/* Upload Button - Always visible */}
      <div className="flex justify-start mt-4">
        <button
          disabled={isUploadDisabled}
          onClick={(e) => {
            e.stopPropagation();
            if (!isUploadDisabled) {
              fileInputRef.current?.click();
            }
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors disabled:opacity-50
                    ${isUploadDisabled 
                      ? 'bg-gray-200 text-gray-500 cursor-not-allowed' 
                      : 'bg-blue-600 text-white hover:bg-blue-700'}`}
        >
          <Upload className="w-5 h-5" />
          {uploading ? 'Processing...' : isUploadDisabled ? 'Uploads Disabled' : 'Upload Leads'}
        </button>
      </div>
      
      {isUploadDisabled && (
        <div className="flex items-center gap-2 p-4 bg-amber-50 text-amber-700 rounded-lg my-4">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">Lead uploads are only allowed for campaigns in draft status. Once launched, leads cannot be modified.</p>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFileSelect}
        onClick={(e) => e.stopPropagation()}
      />

      {/* Error/Success Messages */}
      {error && (
        <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 p-4 bg-green-50 text-green-700 rounded-lg">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{success}</p>
          <button onClick={() => setSuccess(null)} className="ml-auto">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Preview Section */}
      {previewData && (
        <div className="space-y-4 mt-6">
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-medium text-gray-900">
              Preview ({previewData.length} leads)
            </h4>
            <button
              onClick={uploadLeads}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Confirm Upload
                </>
              )}
            </button>
          </div>

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Credit Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {previewData.slice(0, 5).map((lead, index) => (
                    <tr key={index}>
                      <td className="px-4 py-3 text-sm text-gray-900">{lead.full_name}</td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-900">{lead.phone_number}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{lead.email_address || 'N/A'}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{lead.credit_score || 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previewData.length > 5 && (
              <div className="px-4 py-3 bg-gray-50 text-sm text-gray-500">
                Showing 5 of {previewData.length} leads
              </div>
            )}
          </div>
        </div>
      )}

      {/* Existing Leads */}
      <div className="space-y-4 mt-6">
        <div className="flex items-center justify-between">
          <h4 className="text-lg font-medium text-gray-900">
            Campaign Leads ({leads.length})
          </h4>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search leads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        ) : leads.length === 0 ? (
          <div className="text-center py-12">
            <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No leads uploaded yet</h3>
            <p className="text-gray-600 mb-4">Upload a CSV file to get started</p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Upload className="w-5 h-5" />
              Upload Leads
            </button>
            
            {/* Drag and drop area */}
            <div 
              className="border-2 border-dashed border-gray-300 rounded-xl p-12 hover:border-purple-400 transition-colors mt-8 cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="text-center">
                <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Upload Lead List</h3>
                <p className="text-gray-600 mb-4">
                  Drag and drop your CSV file here, or click to select
                </p>
                <p className="text-sm text-gray-500">
                  File must be a CSV containing "Full Name" and "Phone Number" columns
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Attempts</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Attempt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredLeads.slice(0, 50).map((lead) => (
                    <tr key={lead.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{lead.full_name}</td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-900">{lead.phone_number}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{lead.email_address || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(lead.status)}`}>
                          {lead.status.charAt(0).toUpperCase() + lead.status.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{lead.campaign_attempts}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {lead.last_attempt ? new Date(lead.last_attempt).toLocaleDateString() : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredLeads.length > 50 && (
              <div className="px-4 py-3 bg-gray-50 text-sm text-gray-500">
                Showing 50 of {filteredLeads.length} leads
              </div>
            )}
          </div>
        )}
      </div>

      {/* Requirements - Moved to bottom */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mt-6">
        <h4 className="font-medium text-amber-900 mb-2">Lead Upload Requirements</h4>
        <ul className="text-sm text-amber-700 space-y-2">
          <li>• CSV format with headers: name, phone, email (optional)</li>
          <li>• Phone numbers should be in E.164 format (+1XXXXXXXXXX)</li>
          <li>• Maximum 100,000 leads per campaign</li>
          <li className="font-semibold">• Leads can only be uploaded to campaigns in draft status</li>
        </ul>
      </div>
    </div>
  );
}
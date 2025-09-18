import React, { useState, useEffect } from 'react';
import { Clock, ChevronDown, ChevronUp, Phone, User, FileText } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { formatPhoneNumber, formatDuration } from '../utils/format';

interface Transfer {
  id: string;
  call_sid: string;
  agent_id: string;
  start_time: string;
  end_time: string;
  duration: number;
  disposition: string | null;
  lead_data?: {
    full_name: string;
    phone_number: string;
    email_address?: string;
    property_address?: string;
    credit_score?: number;
    annual_income?: number;
  };
}

export function TransferHistory() {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTransfer, setExpandedTransfer] = useState<string | null>(null);
  const { user } = useAuth();
  const { organization } = useOrganization();

  useEffect(() => {
    fetchTransfers();
  }, [user?.email, organization?.id]);

  const fetchTransfers = async () => {
    if (!user?.email || !organization?.id) return;

    console.log('[Transfers] Fetching transfers:', {
      agentId: user.email,
      organizationId: organization.id
    });

    try {
      setLoading(true);
      setError(null);
      
      if (!user?.email || !organization?.id) {
        throw new Error('User or organization not initialized');
      }
      
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        console.error('[Transfers] No JWT token found');
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/transfer-history/${encodeURIComponent(user.email)}?organization_id=${encodeURIComponent(organization.id)}&limit=20`, {
        headers: {
          'Accept': 'application/json',
          'Cache-Control': 'no-cache',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Transfers] API error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorText
        });
        throw new Error(
          `Failed to fetch transfer history: ${
            response.status === 401 ? 'Unauthorized - Please log in again' :
            response.status === 403 ? 'Access denied' :
            response.status === 404 ? 'No transfer history found' :
            errorText || `Server error (${response.status})`
          }`
        );
      }

      const data = await response.json();
      setTransfers(data);
    } catch (error) {
      console.error('Error fetching transfers:', error);
      setError('Failed to load transfer history');
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getDispositionColor = (disposition: string | null) => {
    if (!disposition) return 'bg-gray-100 text-gray-800';
    
    switch (disposition.toLowerCase()) {
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'no_answer':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-600">
        <p>{error}</p>
        <button
          onClick={fetchTransfers}
          className="mt-4 px-4 py-2 text-sm text-blue-600 hover:text-blue-700 
                   bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (transfers.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <Phone className="w-12 h-12 mx-auto mb-4 text-gray-400" />
        <p>No transfer history available</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {transfers.map((transfer) => (
        <div
          key={transfer.id}
          className="bg-white rounded-lg border border-gray-200 overflow-hidden 
                   transition-all duration-200 hover:border-gray-300 hover:shadow-sm"
        >
          {/* Transfer Summary */}
          <div
            className="p-4 cursor-pointer"
            onClick={() => setExpandedTransfer(
              expandedTransfer === transfer.id ? null : transfer.id
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                  <User className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h4 className="font-medium text-gray-900">
                    {transfer.lead_data?.full_name || 'Unknown Lead'}
                  </h4>
                  <p className="text-sm text-gray-500">
                    {formatPhoneNumber(transfer.lead_data?.phone_number || '')}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900">
                    {formatDateTime(transfer.end_time)}
                  </p>
                  <p className="text-sm text-gray-500">
                    {formatDuration(transfer.duration)}
                  </p>
                </div>
                <div className={`px-2.5 py-1 rounded-full text-xs font-medium
                              ${getDispositionColor(transfer.disposition)}`}>
                  {transfer.disposition || 'Unknown'}
                </div>
                {expandedTransfer === transfer.id ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </div>
            </div>
          </div>

          {/* Expanded Details */}
          {expandedTransfer === transfer.id && transfer.lead_data && (
            <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Email Address</p>
                  <p className="text-sm text-gray-900">
                    {transfer.lead_data.email_address || 'Not available'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Credit Score</p>
                  <p className="text-sm text-gray-900">
                    {transfer.lead_data.credit_score || 'Not available'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Annual Income</p>
                  <p className="text-sm text-gray-900">
                    {transfer.lead_data.annual_income
                      ? `$${transfer.lead_data.annual_income.toLocaleString()}`
                      : 'Not available'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Transfer Duration</p>
                  <p className="text-sm text-gray-900">
                    {formatDuration(transfer.duration)}
                  </p>
                </div>
                {transfer.lead_data.property_address && (
                  <div className="col-span-2 space-y-1">
                    <p className="text-xs text-gray-500">Property Address</p>
                    <p className="text-sm text-gray-900">
                      {transfer.lead_data.property_address}
                    </p>
                  </div>
                )}
                <div className="col-span-2 space-y-1">
                  <p className="text-xs text-gray-500">Call Details</p>
                  <p className="text-sm font-mono text-gray-600">
                    {transfer.call_sid}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
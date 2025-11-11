import React, { useState, useEffect } from 'react';
import { Phone, User, Eye } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useInterval } from '../hooks/useInterval';

interface ActiveCall {
  id: string;
  leadName?: string;
  phoneNumber: string;
  status: 'ringing' | 'in-progress' | 'queued';
  duration: string;
  callSid?: string;
  startTime?: string;
}

interface ActiveCallsDisplayProps {
  onViewAllActiveCalls?: (calls: ActiveCall[]) => void;
  organizationId?: string;
}

export default function ActiveCallsDisplay({ onViewAllActiveCalls, organizationId }: ActiveCallsDisplayProps) {
  const [activeCalls, setActiveCalls] = useState<ActiveCall[]>([]);
  const [isLoadingCalls, setIsLoadingCalls] = useState(true);
  const [callsError, setCallsError] = useState<string | null>(null);

  const fetchActiveCalls = async () => {
    if (!organizationId) {
      setIsLoadingCalls(false);
      return;
    }

    try {
      setCallsError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/autodialer/active-calls`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch active calls: ${response.status}`);
      }

      const data = await response.json();
      
      // Transform API data to match our interface
      const transformedCalls = (Array.isArray(data) ? data : data.calls || []).map((call: any) => ({
        id: call.call_sid || call.callSid || call.id || Math.random().toString(),
        leadName: call.leadName || (call.leadData && call.leadData.full_name) || 'Unknown',
        phoneNumber: call.phoneNumber || call.to_number || (call.leadData && call.leadData.phone_number) || 'Unknown',
        status: (call.status || call.callStatus || 'unknown').toLowerCase(),
        duration: call.duration ? formatDuration(call.duration) : '0:00',
        callSid: call.call_sid || call.callSid || call.id,
        startTime: call.startTime ? new Date(call.startTime).toLocaleTimeString() : new Date().toLocaleTimeString()
      }));

      setActiveCalls(transformedCalls);
    } catch (error) {
      console.error('Error fetching active calls:', error);
      setCallsError(error instanceof Error ? error.message : 'Failed to fetch active calls');
    } finally {
      setIsLoadingCalls(false);
    }
  };

  // Initial fetch or clear loading state when no org
  useEffect(() => {
    if (organizationId) {
      setIsLoadingCalls(true);
      fetchActiveCalls();
    } else {
      setIsLoadingCalls(false);
    }
  }, [organizationId]);

  // Poll for updates every 2 seconds
  useInterval(fetchActiveCalls, organizationId ? 2000 : null);

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in-progress':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'ringing':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'queued':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'in-progress':
        return 'In Progress';
      case 'ringing':
        return 'Ringing';
      case 'queued':
        return 'Queued';
      default:
        return status;
    }
  };

  const isPreviewMode = activeCalls.length >= 5;
  const displayedCalls = isPreviewMode ? activeCalls.slice(0, 5) : activeCalls;

  return (
    <div className="bg-[var(--card-bg)] backdrop-blur-xl border border-[var(--card-border)] rounded-3xl overflow-hidden"
         style={{ boxShadow: 'var(--card-shadow)' }}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-[var(--table-border)]">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
          Active Calls
        </h2>
      </div>

      {/* Preview Mode Notice */}
      {isPreviewMode && (
        <div className="px-6 py-3 bg-blue-500/20 border-b border-blue-500/30">
          <div className="flex items-center gap-2 text-sm text-blue-300">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
            Showing preview mode - Click "View All Calls\" to see all {activeCalls.length} active calls
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-[var(--table-header-bg)] border-b border-[var(--table-border)]">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}>
                Lead Name
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}>
                Phone Number
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}>
                Status
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}>
                Duration
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--table-border)]">
            {isLoadingCalls ? (
              <>
                {[1, 2, 3].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-slate-700/50 rounded-xl"></div>
                        <div className="h-5 bg-slate-700/50 rounded w-32"></div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="h-10 bg-slate-700/30 rounded-lg w-40"></div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="h-8 bg-slate-700/50 rounded-full w-24"></div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="h-10 bg-slate-700/30 rounded-lg w-20 mx-auto"></div>
                    </td>
                  </tr>
                ))}
              </>
            ) : displayedCalls.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center">
                  <div className="w-16 h-16 bg-slate-700/50 rounded-2xl flex items-center justify-center mx-auto mb-4
                               shadow-[0_8px_16px_rgba(0,0,0,0.3)]">
                    <Phone className="w-8 h-8 text-slate-400" />
                  </div>
                  <p className="text-slate-400 text-lg font-medium">No active calls</p>
                </td>
              </tr>
            ) : (
              displayedCalls.map((call) => (
                <tr key={call.id} className="hover:bg-slate-700/30 transition-all duration-200">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                   rounded-xl flex items-center justify-center
                                   shadow-[0_4px_12px_rgba(59,130,246,0.2)]">
                        <User className="w-4 h-4 text-blue-600" />
                      </div>
                      <span className="text-base font-semibold text-white">
                        {call.leadName || 'Unknown'}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-300 text-base bg-slate-700/30 
                                 px-3 py-2 rounded-lg border border-slate-600/30">
                      {call.phoneNumber}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(call.status)}`}>
                      {getStatusText(call.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-300 text-lg bg-slate-700/30 
                                 px-3 py-2 rounded-lg border border-slate-600/30 text-center min-w-[80px]">
                      {call.duration}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 bg-slate-700/30 border-t border-slate-600/50 flex items-center justify-between">
        <div className="text-sm font-medium text-slate-400">
          {isPreviewMode 
            ? `Showing ${displayedCalls.length} of ${activeCalls.length} active calls`
            : `Showing ${activeCalls.length} active call${activeCalls.length !== 1 ? 's' : ''}`
          }
        </div>
        
        {/* View All Calls Button */}
        {isPreviewMode && onViewAllActiveCalls && (
          <button
            onClick={() => onViewAllActiveCalls(activeCalls)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 
                     text-white text-sm font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 
                     transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
          >
            <Eye className="w-4 h-4" />
            View All Calls
          </button>
        )}
      </div>
    </div>
  );
}
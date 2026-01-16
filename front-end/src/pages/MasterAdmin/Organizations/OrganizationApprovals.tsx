import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, CheckCircle2, Clock, AlertTriangle,
  ChevronDown, ChevronUp, Search, RefreshCw,
  Phone, Globe, Briefcase, Check, X, Loader2
} from 'lucide-react';
import { useAuth } from '../../../lib/auth';

const getAuthHeaders = () => {
  const token = localStorage.getItem('jwt_token');
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
};

interface PendingOrganization {
  id: string;
  name: string;
  organization_type: string;
  industry: string;
  status: string;
  setup_completed: boolean;
  owner_email: string;
  owner_name: string;
  website_url?: string;
  company_size?: string;
  created_at: string;
  subscription_plan?: string;
  subscription_status?: string;
}

interface EnterpriseInquiry {
  id: string;
  organization_name: string;
  contact_name: string;
  contact_email: string;
  contact_phone?: string;
  company_size: string;
  expected_call_volume: string;
  use_case: string;
  status: string;
  created_at: string;
  notes?: string;
}

const OrganizationApprovals: React.FC = () => {
  useAuth();
  const [activeTab, setActiveTab] = useState<'pending' | 'enterprise'>('pending');
  const [pendingOrgs, setPendingOrgs] = useState<PendingOrganization[]>([]);
  const [enterpriseInquiries, setEnterpriseInquiries] = useState<EnterpriseInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const API_BASE = import.meta.env.VITE_API_URL || '';

  const fetchPendingOrganizations = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/organizations/pending-approvals`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch pending organizations');
      const data = await response.json();
      setPendingOrgs(data.organizations || []);
    } catch (err: any) {
      console.error('Error fetching pending orgs:', err);
      setError(err.message);
    }
  };

  const fetchEnterpriseInquiries = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/organizations/enterprise-inquiries`, {
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to fetch enterprise inquiries');
      const data = await response.json();
      setEnterpriseInquiries(data.inquiries || []);
    } catch (err: any) {
      console.error('Error fetching enterprise inquiries:', err);
      setError(err.message);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchPendingOrganizations(), fetchEnterpriseInquiries()]);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApproveOrg = async (orgId: string) => {
    setProcessingId(orgId);
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/organizations/${orgId}/approve`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Failed to approve organization');
      await fetchPendingOrganizations();
    } catch (err: any) {
      console.error('Error approving org:', err);
      setError(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectOrg = async (orgId: string, reason: string = 'Application rejected') => {
    setProcessingId(orgId);
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/organizations/${orgId}/reject`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason })
      });
      if (!response.ok) throw new Error('Failed to reject organization');
      await fetchPendingOrganizations();
    } catch (err: any) {
      console.error('Error rejecting org:', err);
      setError(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const handleEnterpriseAction = async (inquiryId: string, action: 'contacted' | 'converted' | 'closed') => {
    setProcessingId(inquiryId);
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/organizations/enterprise-inquiries/${inquiryId}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: action })
      });
      if (!response.ok) throw new Error('Failed to update inquiry status');
      await fetchEnterpriseInquiries();
    } catch (err: any) {
      console.error('Error updating inquiry:', err);
      setError(err.message);
    } finally {
      setProcessingId(null);
    }
  };

  const filteredPendingOrgs = pendingOrgs.filter(org =>
    org.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    org.owner_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    org.industry?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredEnterpriseInquiries = enterpriseInquiries.filter(inquiry =>
    inquiry.organization_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inquiry.contact_email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inquiry.contact_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Organization Approvals</h1>
          <p className="text-slate-400 mt-1">
            Review and approve pending organizations and enterprise inquiries
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 hover:bg-slate-700 
                   text-white rounded-lg transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <span className="text-red-400">{error}</span>
        </div>
      )}

      <div className="flex gap-4 border-b border-white/10 pb-4">
        <button
          onClick={() => setActiveTab('pending')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeTab === 'pending'
              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
          }`}
        >
          <Clock className="w-4 h-4" />
          Pending Approvals
          {pendingOrgs.length > 0 && (
            <span className="ml-1 px-2 py-0.5 bg-amber-500/30 text-amber-300 text-xs rounded-full">
              {pendingOrgs.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('enterprise')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeTab === 'enterprise'
              ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          Enterprise Inquiries
          {enterpriseInquiries.filter(i => i.status === 'new').length > 0 && (
            <span className="ml-1 px-2 py-0.5 bg-purple-500/30 text-purple-300 text-xs rounded-full">
              {enterpriseInquiries.filter(i => i.status === 'new').length}
            </span>
          )}
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder={activeTab === 'pending' ? 'Search organizations...' : 'Search inquiries...'}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl
                   text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
        />
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'pending' ? (
          <motion.div
            key="pending"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
          >
            {filteredPendingOrgs.length === 0 ? (
              <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-white/10">
                <CheckCircle2 className="w-12 h-12 text-green-400 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-white">All Caught Up!</h3>
                <p className="text-slate-400 mt-1">No pending organization approvals</p>
              </div>
            ) : (
              filteredPendingOrgs.map((org) => (
                <motion.div
                  key={org.id}
                  layout
                  className="bg-slate-800/50 border border-white/10 rounded-xl overflow-hidden"
                >
                  <div
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-700/30 transition-colors"
                    onClick={() => setExpandedId(expandedId === org.id ? null : org.id)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 
                                    flex items-center justify-center">
                        <Building2 className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white">{org.name}</h3>
                        <div className="flex items-center gap-3 text-sm text-slate-400">
                          <span>{org.industry || 'No industry'}</span>
                          <span>|</span>
                          <span>{org.owner_email}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-3 py-1 bg-amber-500/20 text-amber-400 text-sm rounded-full">
                        {org.setup_completed ? 'Ready for Review' : 'Setup Incomplete'}
                      </span>
                      {expandedId === org.id ? (
                        <ChevronUp className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                  </div>

                  <AnimatePresence>
                    {expandedId === org.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-white/10"
                      >
                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Organization Type</span>
                              <p className="text-white mt-1">{org.organization_type || 'Not specified'}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Company Size</span>
                              <p className="text-white mt-1">{org.company_size || 'Not specified'}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Subscription</span>
                              <p className="text-white mt-1">{org.subscription_plan || 'None'}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Created</span>
                              <p className="text-white mt-1">{formatDate(org.created_at)}</p>
                            </div>
                          </div>

                          {org.website_url && (
                            <div className="flex items-center gap-2 text-slate-400">
                              <Globe className="w-4 h-4" />
                              <a href={org.website_url} target="_blank" rel="noopener noreferrer"
                                 className="hover:text-white transition-colors">
                                {org.website_url}
                              </a>
                            </div>
                          )}

                          <div className="flex items-center gap-3 pt-4 border-t border-white/10">
                            <button
                              onClick={(e) => { e.stopPropagation(); handleApproveOrg(org.id); }}
                              disabled={processingId === org.id}
                              className="flex items-center gap-2 px-4 py-2 bg-green-500/20 hover:bg-green-500/30
                                       text-green-400 rounded-lg transition-colors disabled:opacity-50"
                            >
                              {processingId === org.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                              Approve
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleRejectOrg(org.id); }}
                              disabled={processingId === org.id}
                              className="flex items-center gap-2 px-4 py-2 bg-red-500/20 hover:bg-red-500/30
                                       text-red-400 rounded-lg transition-colors disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                              Reject
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))
            )}
          </motion.div>
        ) : (
          <motion.div
            key="enterprise"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
          >
            {filteredEnterpriseInquiries.length === 0 ? (
              <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-white/10">
                <Briefcase className="w-12 h-12 text-purple-400 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-white">No Enterprise Inquiries</h3>
                <p className="text-slate-400 mt-1">No enterprise interest submissions yet</p>
              </div>
            ) : (
              filteredEnterpriseInquiries.map((inquiry) => (
                <motion.div
                  key={inquiry.id}
                  layout
                  className="bg-slate-800/50 border border-white/10 rounded-xl overflow-hidden"
                >
                  <div
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-700/30 transition-colors"
                    onClick={() => setExpandedId(expandedId === inquiry.id ? null : inquiry.id)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-400 to-pink-500 
                                    flex items-center justify-center">
                        <Briefcase className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white">{inquiry.organization_name}</h3>
                        <div className="flex items-center gap-3 text-sm text-slate-400">
                          <span>{inquiry.contact_name}</span>
                          <span>|</span>
                          <span>{inquiry.contact_email}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 text-sm rounded-full ${
                        inquiry.status === 'new' ? 'bg-purple-500/20 text-purple-400' :
                        inquiry.status === 'contacted' ? 'bg-blue-500/20 text-blue-400' :
                        inquiry.status === 'converted' ? 'bg-green-500/20 text-green-400' :
                        'bg-slate-500/20 text-slate-400'
                      }`}>
                        {inquiry.status.charAt(0).toUpperCase() + inquiry.status.slice(1)}
                      </span>
                      {expandedId === inquiry.id ? (
                        <ChevronUp className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                  </div>

                  <AnimatePresence>
                    {expandedId === inquiry.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-white/10"
                      >
                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Company Size</span>
                              <p className="text-white mt-1">{inquiry.company_size}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Expected Call Volume</span>
                              <p className="text-white mt-1">{inquiry.expected_call_volume}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Phone</span>
                              <p className="text-white mt-1">{inquiry.contact_phone || 'Not provided'}</p>
                            </div>
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Submitted</span>
                              <p className="text-white mt-1">{formatDate(inquiry.created_at)}</p>
                            </div>
                          </div>

                          <div>
                            <span className="text-xs text-slate-500 uppercase">Use Case</span>
                            <p className="text-white mt-1">{inquiry.use_case}</p>
                          </div>

                          {inquiry.notes && (
                            <div>
                              <span className="text-xs text-slate-500 uppercase">Notes</span>
                              <p className="text-white mt-1">{inquiry.notes}</p>
                            </div>
                          )}

                          <div className="flex items-center gap-3 pt-4 border-t border-white/10">
                            {inquiry.status === 'new' && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleEnterpriseAction(inquiry.id, 'contacted'); }}
                                disabled={processingId === inquiry.id}
                                className="flex items-center gap-2 px-4 py-2 bg-blue-500/20 hover:bg-blue-500/30
                                         text-blue-400 rounded-lg transition-colors disabled:opacity-50"
                              >
                                {processingId === inquiry.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Phone className="w-4 h-4" />
                                )}
                                Mark as Contacted
                              </button>
                            )}
                            {inquiry.status !== 'converted' && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleEnterpriseAction(inquiry.id, 'converted'); }}
                                disabled={processingId === inquiry.id}
                                className="flex items-center gap-2 px-4 py-2 bg-green-500/20 hover:bg-green-500/30
                                         text-green-400 rounded-lg transition-colors disabled:opacity-50"
                              >
                                <Check className="w-4 h-4" />
                                Mark as Converted
                              </button>
                            )}
                            {inquiry.status !== 'closed' && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleEnterpriseAction(inquiry.id, 'closed'); }}
                                disabled={processingId === inquiry.id}
                                className="flex items-center gap-2 px-4 py-2 bg-slate-500/20 hover:bg-slate-500/30
                                         text-slate-400 rounded-lg transition-colors disabled:opacity-50"
                              >
                                <X className="w-4 h-4" />
                                Close
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrganizationApprovals;

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PhoneIncoming,
  Users,
  Flame,
  ThermometerSun,
  Snowflake,
  Search,
  X,
  Loader2,
  ChevronDown,
  ArrowUpDown,
  Phone,
  Mail,
  Building2,
  Calendar,
  MessageSquare,
  CheckCircle,
  Clock,
  UserPlus,
  ExternalLink
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';

interface InboundLead {
  id: string;
  caller_name: string | null;
  caller_phone: string | null;
  caller_email: string | null;
  company_name: string | null;
  business_type: string | null;
  estimated_monthly_call_volume: number | null;
  current_solution: string | null;
  pain_points: string | null;
  interest_level: 'hot' | 'warm' | 'cold' | 'unknown';
  product_interest: string | null;
  free_trial_interested: boolean;
  lead_source: string | null;
  referral_source: string | null;
  conversation_summary: string | null;
  caller_questions: string | null;
  objections: string | null;
  next_steps: string | null;
  follow_up_required: boolean;
  follow_up_date: string | null;
  sms_follow_up_sent: boolean;
  status: 'new' | 'contacted' | 'qualified' | 'demo_scheduled' | 'trial_started' | 'converted' | 'lost';
  assigned_to_user_id: string | null;
  created_at: string;
  updated_at: string;
}

const interestColors = {
  hot: { bg: 'bg-red-500/20', text: 'text-red-300', icon: Flame, label: 'Hot' },
  warm: { bg: 'bg-amber-500/20', text: 'text-amber-300', icon: ThermometerSun, label: 'Warm' },
  cold: { bg: 'bg-blue-500/20', text: 'text-blue-300', icon: Snowflake, label: 'Cold' },
  unknown: { bg: 'bg-slate-500/20', text: 'text-slate-300', icon: Users, label: 'Unknown' }
};

const statusColors: Record<string, { bg: string; text: string; label: string }> = {
  new: { bg: 'bg-purple-500/20', text: 'text-purple-300', label: 'New' },
  contacted: { bg: 'bg-blue-500/20', text: 'text-blue-300', label: 'Contacted' },
  qualified: { bg: 'bg-emerald-500/20', text: 'text-emerald-300', label: 'Qualified' },
  demo_scheduled: { bg: 'bg-amber-500/20', text: 'text-amber-300', label: 'Demo Scheduled' },
  trial_started: { bg: 'bg-cyan-500/20', text: 'text-cyan-300', label: 'Trial Started' },
  converted: { bg: 'bg-green-500/20', text: 'text-green-300', label: 'Converted' },
  lost: { bg: 'bg-red-500/20', text: 'text-red-300', label: 'Lost' }
};

export function InboundLeads() {
  const [leads, setLeads] = useState<InboundLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [interestFilter, setInterestFilter] = useState<string>('');
  const [selectedLead, setSelectedLead] = useState<InboundLead | null>(null);

  const loadLeads = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (interestFilter) params.append('interest_level', interestFilter);
      
      const data = await fetchWithAuth(`/api/v1/sales-agent/leads?${params.toString()}`);
      setLeads(data.leads || []);
    } catch (err) {
      console.error('Error loading leads:', err);
      setError('Failed to load leads. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeads();
  }, [statusFilter, interestFilter]);

  const filteredLeads = leads.filter(lead => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      lead.caller_name?.toLowerCase().includes(search) ||
      lead.company_name?.toLowerCase().includes(search) ||
      lead.caller_phone?.includes(search) ||
      lead.caller_email?.toLowerCase().includes(search)
    );
  });

  const metrics = {
    total: leads.length,
    hot: leads.filter(l => l.interest_level === 'hot').length,
    warm: leads.filter(l => l.interest_level === 'warm').length,
    cold: leads.filter(l => l.interest_level === 'cold').length,
    trialInterested: leads.filter(l => l.free_trial_interested).length
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const formatPhone = (phone: string | null) => {
    if (!phone) return 'N/A';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    if (cleaned.length === 11 && cleaned[0] === '1') {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <PhoneIncoming className="w-7 h-7 text-rose-400" />
            Inbound Sales Leads
          </h1>
          <p className="text-slate-400 mt-1">Leads captured from the public AI support line</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-purple-500/20">
              <Users className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.total}</p>
              <p className="text-xs text-slate-400">Total Leads</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-500/20">
              <Flame className="w-5 h-5 text-red-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.hot}</p>
              <p className="text-xs text-slate-400">Hot Leads</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/20">
              <ThermometerSun className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.warm}</p>
              <p className="text-xs text-slate-400">Warm Leads</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/20">
              <Snowflake className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.cold}</p>
              <p className="text-xs text-slate-400">Cold Leads</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/20">
              <UserPlus className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.trialInterested}</p>
              <p className="text-xs text-slate-400">Trial Interest</p>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, company, phone, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/50"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X className="w-4 h-4 text-slate-400 hover:text-white" />
            </button>
          )}
        </div>

        <select
          value={interestFilter}
          onChange={(e) => setInterestFilter(e.target.value)}
          className="px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50"
        >
          <option value="">All Interest Levels</option>
          <option value="hot">Hot</option>
          <option value="warm">Warm</option>
          <option value="cold">Cold</option>
          <option value="unknown">Unknown</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50"
        >
          <option value="">All Statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="qualified">Qualified</option>
          <option value="demo_scheduled">Demo Scheduled</option>
          <option value="trial_started">Trial Started</option>
          <option value="converted">Converted</option>
          <option value="lost">Lost</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-rose-400 animate-spin" />
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <p className="text-red-400">{error}</p>
          <button
            onClick={loadLeads}
            className="mt-4 px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : filteredLeads.length === 0 ? (
        <div className="text-center py-12">
          <PhoneIncoming className="w-12 h-12 text-slate-500 mx-auto mb-4" />
          <p className="text-slate-400">No leads found</p>
          <p className="text-slate-500 text-sm mt-1">Leads will appear here when captured from the public support line</p>
        </div>
      ) : (
        <div className="bg-slate-800/30 rounded-xl border border-slate-700/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700/50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Lead</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Company</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Interest</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Trial</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-400 uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {filteredLeads.map((lead) => {
                  const interest = interestColors[lead.interest_level] || interestColors.unknown;
                  const InterestIcon = interest.icon;
                  const status = statusColors[lead.status] || statusColors.new;

                  return (
                    <motion.tr
                      key={lead.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      onClick={() => setSelectedLead(lead)}
                      className="hover:bg-slate-700/20 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-500/30 to-pink-500/30 flex items-center justify-center">
                            <span className="text-sm font-medium text-white">
                              {lead.caller_name ? lead.caller_name.charAt(0).toUpperCase() : '?'}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-white">{lead.caller_name || 'Unknown'}</p>
                            <p className="text-xs text-slate-400">{formatPhone(lead.caller_phone)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm text-white">{lead.company_name || 'N/A'}</p>
                          <p className="text-xs text-slate-400 capitalize">{lead.business_type?.replace(/_/g, ' ') || 'Unknown'}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${interest.bg} ${interest.text}`}>
                          <InterestIcon className="w-3 h-3" />
                          {interest.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${status.bg} ${status.text}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {lead.free_trial_interested ? (
                          <CheckCircle className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-slate-300">{formatDate(lead.created_at)}</p>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AnimatePresence>
        {selectedLead && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLead(null)}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ opacity: 0, x: 400 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 400 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-slate-900 border-l border-slate-700 z-50 overflow-y-auto"
            >
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-white">Lead Details</h2>
                  <button
                    onClick={() => setSelectedLead(null)}
                    className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-rose-500/30 to-pink-500/30 flex items-center justify-center">
                      <span className="text-2xl font-bold text-white">
                        {selectedLead.caller_name ? selectedLead.caller_name.charAt(0).toUpperCase() : '?'}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-white">{selectedLead.caller_name || 'Unknown'}</h3>
                      <p className="text-slate-400">{selectedLead.company_name || 'No company'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <div className="flex items-center gap-2 text-slate-400 mb-1">
                        <Phone className="w-4 h-4" />
                        <span className="text-xs uppercase">Phone</span>
                      </div>
                      <p className="text-white">{formatPhone(selectedLead.caller_phone)}</p>
                    </div>
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <div className="flex items-center gap-2 text-slate-400 mb-1">
                        <Mail className="w-4 h-4" />
                        <span className="text-xs uppercase">Email</span>
                      </div>
                      <p className="text-white truncate">{selectedLead.caller_email || 'N/A'}</p>
                    </div>
                  </div>

                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-slate-400 mb-2">
                      <Building2 className="w-4 h-4" />
                      <span className="text-xs uppercase">Business Info</span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Type</span>
                        <span className="text-white capitalize">{selectedLead.business_type?.replace(/_/g, ' ') || 'Unknown'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Monthly Calls</span>
                        <span className="text-white">{selectedLead.estimated_monthly_call_volume?.toLocaleString() || 'Unknown'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Current Solution</span>
                        <span className="text-white">{selectedLead.current_solution || 'Unknown'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Product Interest</span>
                        <span className="text-white capitalize">{selectedLead.product_interest?.replace(/_/g, ' ') || 'Unknown'}</span>
                      </div>
                    </div>
                  </div>

                  {selectedLead.pain_points && (
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <p className="text-xs uppercase text-slate-400 mb-2">Pain Points</p>
                      <p className="text-white text-sm">{selectedLead.pain_points}</p>
                    </div>
                  )}

                  {selectedLead.conversation_summary && (
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <div className="flex items-center gap-2 text-slate-400 mb-2">
                        <MessageSquare className="w-4 h-4" />
                        <span className="text-xs uppercase">Conversation Summary</span>
                      </div>
                      <p className="text-white text-sm">{selectedLead.conversation_summary}</p>
                    </div>
                  )}

                  {selectedLead.objections && (
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <p className="text-xs uppercase text-slate-400 mb-2">Objections</p>
                      <p className="text-white text-sm">{selectedLead.objections}</p>
                    </div>
                  )}

                  {selectedLead.next_steps && (
                    <div className="bg-slate-800/50 rounded-lg p-4">
                      <p className="text-xs uppercase text-slate-400 mb-2">Next Steps</p>
                      <p className="text-white text-sm">{selectedLead.next_steps}</p>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-4">
                    {selectedLead.sms_follow_up_sent && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/20 text-emerald-300 rounded-full text-xs">
                        <CheckCircle className="w-3 h-3" />
                        SMS Sent
                      </span>
                    )}
                    {selectedLead.free_trial_interested && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/20 text-purple-300 rounded-full text-xs">
                        <UserPlus className="w-3 h-3" />
                        Trial Interested
                      </span>
                    )}
                    {selectedLead.follow_up_required && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 text-amber-300 rounded-full text-xs">
                        <Clock className="w-3 h-3" />
                        Follow-up Required
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

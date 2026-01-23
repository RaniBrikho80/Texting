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
  Phone,
  Mail,
  Building2,
  Calendar,
  MessageSquare,
  Clock,
  AlertCircle,
  ExternalLink
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';

interface InboundLead {
  id: string;
  organizationName: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  stage: string;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  source: string;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  notes: string | null;
}

const priorityColors = {
  urgent: { bg: 'bg-red-500/20', text: 'text-red-300', icon: Flame, label: 'Urgent (Hot)' },
  high: { bg: 'bg-amber-500/20', text: 'text-amber-300', icon: ThermometerSun, label: 'High (Warm)' },
  medium: { bg: 'bg-blue-500/20', text: 'text-blue-300', icon: Snowflake, label: 'Medium (Cold)' },
  low: { bg: 'bg-slate-500/20', text: 'text-slate-300', icon: Users, label: 'Low' }
};

const stageColors: Record<string, { bg: string; text: string; label: string }> = {
  lead: { bg: 'bg-purple-500/20', text: 'text-purple-300', label: 'New Lead' },
  contacted: { bg: 'bg-blue-500/20', text: 'text-blue-300', label: 'Contacted' },
  qualified: { bg: 'bg-emerald-500/20', text: 'text-emerald-300', label: 'Qualified' },
  opportunity: { bg: 'bg-amber-500/20', text: 'text-amber-300', label: 'Opportunity' },
  converted: { bg: 'bg-green-500/20', text: 'text-green-300', label: 'Converted' },
  lost: { bg: 'bg-red-500/20', text: 'text-red-300', label: 'Lost' }
};

function parseNotesField(notes: string | null): Record<string, string> {
  if (!notes) return {};
  const result: Record<string, string> = {};
  const lines = notes.split('\n\n');
  for (const line of lines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0) {
      const key = line.substring(0, colonIndex).trim();
      const value = line.substring(colonIndex + 1).trim();
      result[key] = value;
    }
  }
  return result;
}

export function InboundLeads() {
  const [leads, setLeads] = useState<InboundLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [selectedLead, setSelectedLead] = useState<InboundLead | null>(null);

  const loadLeads = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const params = new URLSearchParams();
      if (stageFilter) params.append('stage', stageFilter);
      if (priorityFilter) params.append('priority', priorityFilter);
      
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
  }, [stageFilter, priorityFilter]);

  const filteredLeads = leads.filter(lead => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      lead.contactName?.toLowerCase().includes(search) ||
      lead.organizationName?.toLowerCase().includes(search) ||
      lead.phone?.includes(search) ||
      lead.email?.toLowerCase().includes(search)
    );
  });

  const metrics = {
    total: leads.length,
    urgent: leads.filter(l => l.priority === 'urgent').length,
    high: leads.filter(l => l.priority === 'high').length,
    medium: leads.filter(l => l.priority === 'medium').length,
    newLeads: leads.filter(l => l.stage === 'lead').length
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
          <p className="text-slate-400 mt-1">Leads captured from the public AI sales line</p>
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
              <p className="text-2xl font-bold text-white">{metrics.urgent}</p>
              <p className="text-xs text-slate-400">Hot (Urgent)</p>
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
              <p className="text-2xl font-bold text-white">{metrics.high}</p>
              <p className="text-xs text-slate-400">Warm (High)</p>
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
              <p className="text-2xl font-bold text-white">{metrics.medium}</p>
              <p className="text-xs text-slate-400">Cold (Medium)</p>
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
              <AlertCircle className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{metrics.newLeads}</p>
              <p className="text-xs text-slate-400">New Leads</p>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl border border-slate-700/50 p-4">
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, company, phone, or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-800/50 border border-slate-600/50 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/50"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex gap-3">
            <div className="relative">
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="appearance-none pl-4 pr-10 py-2 bg-slate-800/50 border border-slate-600/50 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50 cursor-pointer"
              >
                <option value="">All Stages</option>
                <option value="lead">New Lead</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="opportunity">Opportunity</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="appearance-none pl-4 pr-10 py-2 bg-slate-800/50 border border-slate-600/50 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50 cursor-pointer"
              >
                <option value="">All Priorities</option>
                <option value="urgent">Urgent (Hot)</option>
                <option value="high">High (Warm)</option>
                <option value="medium">Medium (Cold)</option>
                <option value="low">Low</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-rose-400 animate-spin" />
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
          <p className="text-red-300">{error}</p>
          <button
            onClick={loadLeads}
            className="mt-4 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      ) : filteredLeads.length === 0 ? (
        <div className="bg-slate-800/50 rounded-xl p-12 text-center border border-slate-700/50">
          <PhoneIncoming className="w-12 h-12 text-slate-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-2">No Leads Found</h3>
          <p className="text-slate-400">
            {searchTerm || stageFilter || priorityFilter
              ? 'Try adjusting your filters or search term.'
              : 'Leads from the public AI sales line will appear here.'}
          </p>
        </div>
      ) : (
        <div className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-sm rounded-xl border border-slate-700/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700/50">
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Contact</th>
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Company</th>
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Priority</th>
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Stage</th>
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Date</th>
                  <th className="text-left py-4 px-4 text-sm font-medium text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead, index) => {
                  const priority = priorityColors[lead.priority] || priorityColors.medium;
                  const PriorityIcon = priority.icon;
                  const stage = stageColors[lead.stage] || stageColors.lead;
                  
                  return (
                    <motion.tr
                      key={lead.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.03 }}
                      className="border-b border-slate-700/30 hover:bg-slate-700/20 transition-colors cursor-pointer"
                      onClick={() => setSelectedLead(lead)}
                    >
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-lg ${priority.bg}`}>
                            <PriorityIcon className={`w-4 h-4 ${priority.text}`} />
                          </div>
                          <div>
                            <p className="font-medium text-white">{lead.contactName || 'Unknown'}</p>
                            <p className="text-sm text-slate-400">{formatPhone(lead.phone)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">{lead.organizationName || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${priority.bg} ${priority.text}`}>
                          {priority.label}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${stage.bg} ${stage.text}`}>
                          {stage.label}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2 text-slate-400">
                          <Calendar className="w-4 h-4" />
                          <span className="text-sm">{formatDate(lead.createdAt)}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLead(lead);
                          }}
                          className="px-3 py-1.5 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg text-sm transition-colors"
                        >
                          View Details
                        </button>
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
          <LeadDetailPanel
            lead={selectedLead}
            onClose={() => setSelectedLead(null)}
            formatPhone={formatPhone}
            formatDate={formatDate}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface LeadDetailPanelProps {
  lead: InboundLead;
  onClose: () => void;
  formatPhone: (phone: string | null) => string;
  formatDate: (date: string) => string;
}

function LeadDetailPanel({ lead, onClose, formatPhone, formatDate }: LeadDetailPanelProps) {
  const priority = priorityColors[lead.priority] || priorityColors.medium;
  const PriorityIcon = priority.icon;
  const stage = stageColors[lead.stage] || stageColors.lead;
  
  const parsedNotes = parseNotesField(lead.notes);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, x: 300 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 300 }}
        className="fixed right-0 top-0 h-full w-full max-w-xl bg-gradient-to-br from-slate-800 to-slate-900 border-l border-slate-700/50 z-50 overflow-y-auto"
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-white">Lead Details</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>

          <div className="space-y-6">
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
              <div className="flex items-center gap-4 mb-4">
                <div className={`p-3 rounded-xl ${priority.bg}`}>
                  <PriorityIcon className={`w-6 h-6 ${priority.text}`} />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">{lead.contactName || 'Unknown Contact'}</h3>
                  <p className="text-slate-400">{lead.organizationName || 'No company'}</p>
                </div>
              </div>
              
              <div className="flex gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${priority.bg} ${priority.text}`}>
                  {priority.label}
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${stage.bg} ${stage.text}`}>
                  {stage.label}
                </span>
              </div>
            </div>

            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
              <h4 className="text-sm font-medium text-slate-400 mb-3">Contact Information</h4>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-slate-400" />
                  <span className="text-white">{formatPhone(lead.phone)}</span>
                  {lead.phone && (
                    <a
                      href={`tel:${lead.phone}`}
                      className="text-rose-400 hover:text-rose-300 text-sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
                {lead.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-slate-400" />
                    <span className="text-white">{lead.email}</span>
                    <a
                      href={`mailto:${lead.email}`}
                      className="text-rose-400 hover:text-rose-300 text-sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-300">Added {formatDate(lead.createdAt)}</span>
                </div>
              </div>
            </div>

            {Object.keys(parsedNotes).length > 0 && (
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-400 mb-3">Lead Details</h4>
                <div className="space-y-3">
                  {parsedNotes['Business Type'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Business Type</p>
                      <p className="text-slate-300">{parsedNotes['Business Type']}</p>
                    </div>
                  )}
                  {parsedNotes['Est. Monthly Call Volume'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Estimated Monthly Call Volume</p>
                      <p className="text-slate-300">{parsedNotes['Est. Monthly Call Volume']}</p>
                    </div>
                  )}
                  {parsedNotes['Current Solution'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Current Solution</p>
                      <p className="text-slate-300">{parsedNotes['Current Solution']}</p>
                    </div>
                  )}
                  {parsedNotes['Pain Points'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Pain Points</p>
                      <p className="text-slate-300">{parsedNotes['Pain Points']}</p>
                    </div>
                  )}
                  {parsedNotes['Product Interest'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Product Interest</p>
                      <p className="text-slate-300">{parsedNotes['Product Interest']}</p>
                    </div>
                  )}
                  {parsedNotes['Interest Level'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Interest Level</p>
                      <p className="text-slate-300">{parsedNotes['Interest Level']}</p>
                    </div>
                  )}
                  {parsedNotes['Free Trial Interested'] && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Free Trial Interest</p>
                      <p className="text-emerald-400">{parsedNotes['Free Trial Interested']}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {parsedNotes['Conversation Summary'] && (
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-400 mb-3 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Conversation Summary
                </h4>
                <p className="text-slate-300 text-sm leading-relaxed">{parsedNotes['Conversation Summary']}</p>
              </div>
            )}

            {parsedNotes['Questions Asked'] && (
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-400 mb-3">Questions Asked</h4>
                <p className="text-slate-300 text-sm leading-relaxed">{parsedNotes['Questions Asked']}</p>
              </div>
            )}

            {parsedNotes['Objections'] && (
              <div className="bg-amber-500/10 rounded-xl p-4 border border-amber-500/30">
                <h4 className="text-sm font-medium text-amber-300 mb-3">Objections</h4>
                <p className="text-slate-300 text-sm leading-relaxed">{parsedNotes['Objections']}</p>
              </div>
            )}

            {parsedNotes['Next Steps'] && (
              <div className="bg-emerald-500/10 rounded-xl p-4 border border-emerald-500/30">
                <h4 className="text-sm font-medium text-emerald-300 mb-3">Next Steps</h4>
                <p className="text-slate-300 text-sm leading-relaxed">{parsedNotes['Next Steps']}</p>
              </div>
            )}

            {lead.tags && lead.tags.length > 0 && (
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-400 mb-3">Tags</h4>
                <div className="flex flex-wrap gap-2">
                  {lead.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 bg-slate-700/50 rounded-full text-xs text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}

export default InboundLeads;

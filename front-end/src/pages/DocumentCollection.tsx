import { useState, useEffect, forwardRef } from 'react';
import { FileText, Plus, Phone, Calendar, AlertCircle, CheckCircle2, Clock, XCircle, Eye, RefreshCw, Loader2, Search, Check, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { ConversationHistory } from '../components/ConversationHistory';
import { motion, AnimatePresence } from 'framer-motion';
import { Combobox } from '@headlessui/react';
import axios from 'axios';
import { useOrganization } from '../lib/context';

interface DocumentTemplate {
  id: string;
  name: string;
  description?: string;
  category?: string;
  verificationPrompt: string;
  requiredFields: string[];
  qualityRequirements: any;
  collectionHints: string[];
  isSystemTemplate: boolean;
}

interface DocumentRequest {
  id: string;
  phoneNumber: string;
  contactName: string;
  documentType: string;
  documentDescription?: string;
  status: 'pending' | 'in_progress' | 'awaiting_upload' | 'submitted' | 'ai_rejected' | 'verified' | 'failed' | 'cancelled';
  intensityLevel: 'low' | 'medium' | 'high' | 'urgent';
  totalCallAttempts: number;
  totalSmsAttempts: number;
  lastContactAt?: string;
  nextContactAt?: string;
  createdAt: string;
  completedAt?: string;
  submissions?: Array<{
    id: string;
    ai_verification_status: string;
    submitted_at: string;
  }>;
}

export function DocumentCollection() {
  const { organization } = useOrganization();
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [templateQuery, setTemplateQuery] = useState('');
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<DocumentRequest | null>(null);
  const [formData, setFormData] = useState({
    phoneNumber: '',
    contactName: '',
    documentDescription: '',
    intensityLevel: 'medium' as 'low' | 'medium' | 'high' | 'urgent'
  });

  // Mouse tracking for parallax - use CSS variables to avoid re-renders
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 100;
      const y = (e.clientY / window.innerHeight) * 100;
      document.documentElement.style.setProperty('--mouse-x', `${x}%`);
      document.documentElement.style.setProperty('--mouse-y', `${y}%`);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Fetch document requests
  useEffect(() => {
    if (organization?.id) {
      fetchRequests();
    }
  }, [organization]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      const response = await axios.get(
        '/api/v1/document-collection/requests',
        {
          headers: { 
            Authorization: `Bearer ${token}`,
            'x-organization-id': organization?.id 
          }
        }
      );
      setRequests(response.data.requests || []);
      setError(null);
    } catch (err: any) {
      console.error('Failed to fetch document requests:', err);
      setError(err.response?.data?.message || 'Failed to load document requests');
    } finally {
      setLoading(false);
    }
  };

  const handleStartWorkflow = async (requestId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      await axios.post(
        `/api/v1/document-collection/requests/${requestId}/start`,
        {},
        {
          headers: { 
            Authorization: `Bearer ${token}`,
            'x-organization-id': organization?.id 
          }
        }
      );
      // Refresh requests to show updated status
      fetchRequests();
    } catch (err: any) {
      console.error('Failed to start workflow:', err);
      alert(err.response?.data?.message || 'Failed to start document collection workflow');
    }
  };

  const handleViewDetails = (request: DocumentRequest) => {
    setSelectedRequest(request);
    setShowDetailsModal(true);
  };

  const fetchTemplates = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await axios.get(
        '/api/v1/document-collection/templates',
        {
          headers: { 
            Authorization: `Bearer ${token}`,
            'x-organization-id': organization?.id 
          }
        }
      );
      setTemplates(response.data.templates || []);
    } catch (err: any) {
      console.error('Failed to fetch document templates:', err);
    }
  };

  const createRequest = async () => {
    try {
      setCreating(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!selectedTemplate) {
        alert('Please select a document type');
        return;
      }
      
      await axios.post(
        '/api/v1/document-collection/requests',
        {
          phoneNumber: formData.phoneNumber,
          contactName: formData.contactName,
          documentType: selectedTemplate.name,
          documentDescription: formData.documentDescription || null,
          templateId: selectedTemplate.id,
          intensityLevel: formData.intensityLevel
        },
        {
          headers: { 
            Authorization: `Bearer ${token}`,
            'x-organization-id': organization?.id 
          }
        }
      );
      
      // Reset form and close modal
      setFormData({
        phoneNumber: '',
        contactName: '',
        documentDescription: '',
        intensityLevel: 'medium'
      });
      setSelectedTemplate(null);
      setTemplateQuery('');
      setShowCreateModal(false);
      
      // Refresh requests
      await fetchRequests();
    } catch (err: any) {
      console.error('Failed to create document request:', err);
      alert(err.response?.data?.message || 'Failed to create document request');
    } finally {
      setCreating(false);
    }
  };

  // Filter templates based on search query
  const filteredTemplates = templateQuery === ''
    ? templates
    : templates.filter((template) =>
        template.name.toLowerCase().includes(templateQuery.toLowerCase()) ||
        template.description?.toLowerCase().includes(templateQuery.toLowerCase())
      );

  // Group requests by status for kanban columns
  const pendingRequests = requests.filter(r => r.status === 'pending');
  const inProgressRequests = requests.filter(r => 
    ['in_progress', 'awaiting_upload', 'submitted'].includes(r.status)
  );
  const verifiedRequests = requests.filter(r => r.status === 'verified');
  const failedRequests = requests.filter(r => ['ai_rejected', 'failed'].includes(r.status));

  // Status badge component
  const StatusBadge = ({ status, intensityLevel }: { status: string; intensityLevel: string }) => {
    const badges: Record<string, { bg: string; text: string; label: string }> = {
      pending: { bg: 'bg-slate-500/20', text: 'text-slate-300', label: 'Pending' },
      in_progress: { bg: 'bg-blue-500/20', text: 'text-blue-300', label: 'Calling' },
      awaiting_upload: { bg: 'bg-indigo-500/20', text: 'text-indigo-300', label: 'Awaiting Upload' },
      submitted: { bg: 'bg-purple-500/20', text: 'text-purple-300', label: 'Verifying' },
      ai_rejected: { bg: 'bg-orange-500/20', text: 'text-orange-300', label: 'Needs Review' },
      verified: { bg: 'bg-emerald-500/20', text: 'text-emerald-300', label: 'Verified' },
      failed: { bg: 'bg-red-500/20', text: 'text-red-300', label: 'Failed' }
    };

    const badge = badges[status] || badges.pending;
    
    const intensityColors: Record<string, string> = {
      low: 'border-blue-500/30',
      medium: 'border-indigo-500/30',
      high: 'border-orange-500/30',
      urgent: 'border-red-500/50'
    };

    return (
      <div className={`flex items-center gap-2`}>
        <span className={`px-3 py-1 rounded-full text-xs font-medium ${badge.bg} ${badge.text} border ${intensityColors[intensityLevel]}`}>
          {badge.label}
        </span>
      </div>
    );
  };

  // Request card component  
  const RequestCard = forwardRef<HTMLDivElement, { request: DocumentRequest }>((props, ref) => {
    const { request } = props;
    const formatDate = (dateStr?: string) => {
      if (!dateStr) return 'N/A';
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    return (
      <motion.div
        ref={ref}
        layout
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        whileHover={{ scale: 1.02 }}
        className="bg-slate-800/60 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4 hover:border-indigo-500/50 transition-all duration-300 cursor-pointer group"
      >
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <h3 className="text-white font-semibold text-sm mb-1">{request.contactName}</h3>
            <p className="text-slate-400 text-xs flex items-center gap-1">
              <Phone className="w-3 h-3" />
              {request.phoneNumber}
            </p>
          </div>
          <FileText className="w-5 h-5 text-indigo-400" />
        </div>

        <div className="mb-3">
          <div className="bg-slate-900/50 rounded-lg p-2 border border-slate-700/30">
            <p className="text-indigo-300 text-sm font-medium">{request.documentType}</p>
            {request.documentDescription && (
              <p className="text-slate-400 text-xs mt-1">{request.documentDescription}</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <StatusBadge status={request.status} intensityLevel={request.intensityLevel} />
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Phone className="w-3 h-3" />
            <span>{request.totalCallAttempts}</span>
            <span className="text-slate-600">•</span>
            <span>SMS: {request.totalSmsAttempts}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-700/30">
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{formatDate(request.createdAt)}</span>
          </div>
          {request.submissions && request.submissions.length > 0 && (
            <div className="flex items-center gap-1 text-indigo-400">
              <CheckCircle2 className="w-3 h-3" />
              <span>{request.submissions.length} uploaded</span>
            </div>
          )}
        </div>

        {/* Quick actions on hover */}
        <div className="flex gap-2 mt-3 pt-3 border-t border-slate-700/30 opacity-0 group-hover:opacity-100 transition-opacity">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              handleViewDetails(request);
            }}
            className="flex-1 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-xs py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1"
          >
            <Eye className="w-3 h-3" />
            View
          </button>
          {request.status === 'pending' && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleStartWorkflow(request.id);
              }}
              className="flex-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              <Phone className="w-3 h-3" />
              Start
            </button>
          )}
        </div>
      </motion.div>
    );
  });

  // Kanban column component
  const KanbanColumn = ({ 
    title, 
    count, 
    requests, 
    icon: Icon, 
    color 
  }: { 
    title: string; 
    count: number; 
    requests: DocumentRequest[]; 
    icon: any; 
    color: string;
  }) => (
    <div className="flex-1 min-w-0">
      <div className={`bg-slate-800/40 backdrop-blur-sm border ${color} rounded-xl p-4`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Icon className={`w-5 h-5 ${color.replace('border-', 'text-')}`} />
            <h2 className="text-white font-semibold">{title}</h2>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${color.replace('border-', 'bg-')}/20 ${color.replace('border-', 'text-')}`}>
            {count}
          </span>
        </div>

        <div className="space-y-3 max-h-[calc(100vh-300px)] overflow-y-auto pr-1 custom-scrollbar">
          <AnimatePresence mode="popLayout">
            {requests.map(request => (
              <RequestCard key={request.id} request={request} />
            ))}
          </AnimatePresence>

          {requests.length === 0 && (
            <div className="text-center py-8">
              <div className={`w-12 h-12 rounded-full ${color.replace('border-', 'bg-')}/10 flex items-center justify-center mx-auto mb-3`}>
                <Icon className={`w-6 h-6 ${color.replace('border-', 'text-')}/30`} />
              </div>
              <p className="text-slate-500 text-sm">No {title.toLowerCase()}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <DashboardLayout>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
      >
        {/* Header */}
        <div className="relative z-10 px-6 pt-6 pb-4">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Document Collection</h1>
              <p className="text-slate-400">AI-powered document retrieval with multi-channel outreach</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchRequests}
                disabled={loading}
                className="bg-slate-800/60 hover:bg-slate-800 text-white px-4 py-2 rounded-lg transition-colors border border-slate-700/50 flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                onClick={() => {
                  setShowCreateModal(true);
                  fetchTemplates();
                }}
                className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-6 py-2 rounded-lg transition-all shadow-lg shadow-indigo-500/25 flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                New Request
              </button>
            </div>
          </div>

          {/* Stats bar */}
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="bg-slate-800/40 backdrop-blur-sm border border-slate-700/50 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Total Requests</p>
                  <p className="text-2xl font-bold text-white">{requests.length}</p>
                </div>
                <FileText className="w-8 h-8 text-indigo-400" />
              </div>
            </div>
            <div className="bg-slate-800/40 backdrop-blur-sm border border-blue-500/30 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">In Progress</p>
                  <p className="text-2xl font-bold text-blue-300">{inProgressRequests.length}</p>
                </div>
                <Loader2 className="w-8 h-8 text-blue-400" />
              </div>
            </div>
            <div className="bg-slate-800/40 backdrop-blur-sm border border-emerald-500/30 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Verified</p>
                  <p className="text-2xl font-bold text-emerald-300">{verifiedRequests.length}</p>
                </div>
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
            </div>
            <div className="bg-slate-800/40 backdrop-blur-sm border border-red-500/30 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Need Attention</p>
                  <p className="text-2xl font-bold text-red-300">{failedRequests.length}</p>
                </div>
                <AlertCircle className="w-8 h-8 text-red-400" />
              </div>
            </div>
          </div>
        </div>

        {/* Kanban Board */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
          </div>
        ) : error ? (
          <div className="mx-6 bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-300">
            {error}
          </div>
        ) : (
          <div className="relative z-10 px-6 pb-6">
            <div className="flex gap-4 overflow-x-auto pb-4">
              <KanbanColumn
                title="Pending"
                count={pendingRequests.length}
                requests={pendingRequests}
                icon={Clock}
                color="border-slate-500/30"
              />
              <KanbanColumn
                title="In Progress"
                count={inProgressRequests.length}
                requests={inProgressRequests}
                icon={Loader2}
                color="border-blue-500/30"
              />
              <KanbanColumn
                title="Verified"
                count={verifiedRequests.length}
                requests={verifiedRequests}
                icon={CheckCircle2}
                color="border-emerald-500/30"
              />
              <KanbanColumn
                title="Failed"
                count={failedRequests.length}
                requests={failedRequests}
                icon={XCircle}
                color="border-red-500/30"
              />
            </div>
          </div>
        )}
      </motion.div>

      {/* Custom scrollbar styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(51, 65, 85, 0.3);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(99, 102, 241, 0.5);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(99, 102, 241, 0.7);
        }
      `}</style>

      {/* Create Request Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <h2 className="text-2xl font-bold text-white mb-6">New Document Request</h2>
              
              <div className="space-y-4">
                {/* Phone Number */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                    placeholder="+1 (555) 123-4567"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Contact Name */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Contact Name *
                  </label>
                  <input
                    type="text"
                    value={formData.contactName}
                    onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                    placeholder="John Doe"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Document Type */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Document Type *
                  </label>
                  <Combobox value={selectedTemplate} onChange={setSelectedTemplate}>
                    <div className="relative">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <Combobox.Input
                          className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="Search document types..."
                          displayValue={(template: DocumentTemplate | null) => template?.name || ''}
                          onChange={(event) => setTemplateQuery(event.target.value)}
                        />
                      </div>
                      <Combobox.Options className="absolute z-10 mt-2 w-full bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-60 overflow-auto">
                        {filteredTemplates.length === 0 && templateQuery !== '' ? (
                          <div className="px-4 py-3 text-slate-400 text-sm">No templates found</div>
                        ) : (
                          filteredTemplates.map((template) => (
                            <Combobox.Option
                              key={template.id}
                              value={template}
                              className={({ active }) =>
                                `px-4 py-3 cursor-pointer transition-colors ${
                                  active ? 'bg-indigo-600 text-white' : 'text-slate-300'
                                }`
                              }
                            >
                              {({ selected }) => (
                                <div className="flex items-center justify-between">
                                  <div>
                                    <div className="font-medium">{template.name}</div>
                                    {template.description && (
                                      <div className="text-sm opacity-75 mt-0.5">{template.description}</div>
                                    )}
                                  </div>
                                  {selected && <Check className="w-5 h-5" />}
                                </div>
                              )}
                            </Combobox.Option>
                          ))
                        )}
                      </Combobox.Options>
                    </div>
                  </Combobox>
                  {selectedTemplate && selectedTemplate.collectionHints && selectedTemplate.collectionHints.length > 0 && (
                    <div className="mt-2 p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                      <p className="text-xs font-medium text-blue-300 mb-1">Collection Tips:</p>
                      <ul className="text-xs text-blue-200 space-y-1">
                        {selectedTemplate.collectionHints.map((hint, i) => (
                          <li key={i}>• {hint}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Document Description */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Description (Optional)
                  </label>
                  <textarea
                    value={formData.documentDescription}
                    onChange={(e) => setFormData({ ...formData, documentDescription: e.target.value })}
                    placeholder="Additional details about what's needed..."
                    rows={3}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  />
                </div>

                {/* Intensity Level */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Urgency Level *
                  </label>
                  <div className="grid grid-cols-4 gap-3">
                    {(['low', 'medium', 'high', 'urgent'] as const).map((level) => (
                      <button
                        key={level}
                        onClick={() => setFormData({ ...formData, intensityLevel: level })}
                        className={`px-4 py-2 rounded-lg font-medium transition-all ${
                          formData.intensityLevel === level
                            ? level === 'urgent' ? 'bg-red-600 text-white border-2 border-red-400'
                            : level === 'high' ? 'bg-orange-600 text-white border-2 border-orange-400'
                            : level === 'medium' ? 'bg-indigo-600 text-white border-2 border-indigo-400'
                            : 'bg-blue-600 text-white border-2 border-blue-400'
                            : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600'
                        }`}
                      >
                        {level.charAt(0).toUpperCase() + level.slice(1)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    Higher urgency = more frequent contact attempts
                  </p>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                  className="px-6 py-2 text-slate-300 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createRequest}
                  disabled={creating || !formData.phoneNumber || !formData.contactName || !selectedTemplate}
                  className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-6 py-2 rounded-lg transition-all shadow-lg shadow-indigo-500/25 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Create Request
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Details Modal */}
        {showDetailsModal && selectedRequest && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowDetailsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 rounded-2xl p-6 max-w-2xl w-full border border-slate-700 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-white">Request Details</h2>
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-xs text-slate-400 mb-1">Contact Name</p>
                    <p className="text-white font-medium">{selectedRequest.contactName}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-xs text-slate-400 mb-1">Phone Number</p>
                    <p className="text-white font-medium">{selectedRequest.phoneNumber}</p>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-xs text-slate-400 mb-1">Document Type</p>
                  <p className="text-white font-medium">{selectedRequest.documentType}</p>
                </div>

                {selectedRequest.documentDescription && (
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-xs text-slate-400 mb-1">Description</p>
                    <p className="text-white">{selectedRequest.documentDescription}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-xs text-slate-400 mb-1">Status</p>
                    <StatusBadge status={selectedRequest.status} intensityLevel={selectedRequest.intensityLevel} />
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-xs text-slate-400 mb-1">Contact Attempts</p>
                    <p className="text-white font-medium">
                      📞 {selectedRequest.totalCallAttempts} • 💬 {selectedRequest.totalSmsAttempts}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-xs text-slate-400 mb-1">Created</p>
                  <p className="text-white">{new Date(selectedRequest.createdAt).toLocaleString()}</p>
                </div>
              </div>

              {/* Conversation History */}
              <div className="mt-6">
                <ConversationHistory 
                  requestId={selectedRequest.id} 
                  organizationId={organization?.id || ''} 
                />
              </div>

              <div className="flex items-center gap-3 mt-6">
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-white px-6 py-2 rounded-lg transition-colors"
                >
                  Close
                </button>
                {selectedRequest.status === 'pending' && (
                  <button
                    onClick={() => {
                      handleStartWorkflow(selectedRequest.id);
                      setShowDetailsModal(false);
                    }}
                    className="flex-1 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white px-6 py-2 rounded-lg transition-all shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2"
                  >
                    <Phone className="w-4 h-4" />
                    Start Collection
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}

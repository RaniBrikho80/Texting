import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useOrganization } from '../lib/context';
import { DashboardLayout } from '../components/DashboardLayout';
import { motion, AnimatePresence } from 'framer-motion';
import { io, Socket } from 'socket.io-client';
import {
  UserCircle2,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Loader2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Search,
  RefreshCw,
  Sparkles,
  AlertCircle,
  Calendar,
  ArrowRight,
  X,
  Edit3,
  Save,
  Trash2,
  Check,
  XCircle,
  MessageSquare,
  Plus,
  UserPlus
} from 'lucide-react';
import { formatPhoneNumber } from '../utils/format';

interface CRMClient {
  id: string;
  organization_id: string;
  potential_deal_id?: string;
  campaign_id?: string;
  campaign_name?: string;
  client_name: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  property_address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  credit_score?: number;
  annual_income?: number;
  deal_value?: string;
  deal_value_amount?: number;
  estimated_close_date?: string;
  pipeline_stage: string;
  stage_updated_at?: string;
  urgency?: string;
  priority?: string;
  ai_confidence?: number;
  pain_points?: string[];
  next_steps?: string[];
  call_transcript?: string;
  call_summary?: string;
  assigned_to?: string;
  assigned_at?: string;
  created_by?: string;
  notes?: string;
  last_contact_date?: string;
  last_activity?: string;
  status: string;
  custom_fields?: any;
  tags?: string[];
  created_at: string;
  updated_at: string;
}

interface PipelineStage {
  id: string;
  name: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  { id: 'new_lead', name: 'New Lead', color: 'text-blue-300', bgColor: 'bg-blue-500/20', borderColor: 'border-blue-500/50' },
  { id: 'contacted', name: 'Contacted', color: 'text-purple-300', bgColor: 'bg-purple-500/20', borderColor: 'border-purple-500/50' },
  { id: 'qualified', name: 'Qualified', color: 'text-indigo-300', bgColor: 'bg-indigo-500/20', borderColor: 'border-indigo-500/50' },
  { id: 'needs_analysis', name: 'Needs Analysis', color: 'text-cyan-300', bgColor: 'bg-cyan-500/20', borderColor: 'border-cyan-500/50' },
  { id: 'proposal_sent', name: 'Proposal Sent', color: 'text-amber-300', bgColor: 'bg-amber-500/20', borderColor: 'border-amber-500/50' },
  { id: 'in_processing', name: 'In Processing', color: 'text-orange-300', bgColor: 'bg-orange-500/20', borderColor: 'border-orange-500/50' },
  { id: 'underwriting', name: 'Underwriting', color: 'text-pink-300', bgColor: 'bg-pink-500/20', borderColor: 'border-pink-500/50' },
  { id: 'closed_won', name: 'Closed Won', color: 'text-emerald-300', bgColor: 'bg-emerald-500/20', borderColor: 'border-emerald-500/50' },
  { id: 'closed_lost', name: 'Closed Lost', color: 'text-red-300', bgColor: 'bg-red-500/20', borderColor: 'border-red-500/50' },
  { id: 'on_hold', name: 'On Hold', color: 'text-slate-300', bgColor: 'bg-slate-500/20', borderColor: 'border-slate-500/50' }
];

export function Clients() {
  const { organization } = useOrganization();
  const [clients, setClients] = useState<CRMClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClient, setSelectedClient] = useState<CRMClient | null>(null);
  const [expandedStages, setExpandedStages] = useState<string[]>(
    PIPELINE_STAGES.filter(s => !['closed_won', 'closed_lost', 'on_hold'].includes(s.id)).map(s => s.id)
  );
  const socketRef = useRef<Socket | null>(null);
  
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<CRMClient>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  
  // Add Client Modal State
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [addClientForm, setAddClientForm] = useState({
    client_name: '',
    phone: '',
    email: '',
    property_address: '',
    city: '',
    state: '',
    postal_code: '',
    pipeline_stage: 'new_lead',
    deal_value: '',
    urgency: 'medium',
    notes: ''
  });
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [addClientError, setAddClientError] = useState<string | null>(null);

  const fetchClients = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/crm/clients`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 404) {
          setClients([]);
          return;
        }
        throw new Error('Failed to fetch clients');
      }

      const data = await response.json();
      setClients(data.data || data || []);
      setError(null);
    } catch (err) {
      console.error('[Clients] Error fetching clients:', err);
      setError(err instanceof Error ? err.message : 'Failed to load clients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (organization?.id) {
      fetchClients();
    }
  }, [organization?.id]);

  useEffect(() => {
    const token = localStorage.getItem('jwt_token');
    if (!token || !organization?.id) return;

    socketRef.current = io(import.meta.env.VITE_API_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    socketRef.current.emit('join', { organizationId: organization.id });

    socketRef.current.on('client:created', (data) => {
      console.log('[Socket] Client created:', data);
      setClients(prev => [data.client, ...prev]);
    });

    socketRef.current.on('client:updated', (data) => {
      console.log('[Socket] Client updated:', data);
      setClients(prev => prev.map(c => c.id === data.client.id ? data.client : c));
      if (selectedClient?.id === data.client.id) {
        setSelectedClient(data.client);
      }
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [organization?.id]);

  const toggleStage = (stageId: string) => {
    setExpandedStages(prev =>
      prev.includes(stageId)
        ? prev.filter(s => s !== stageId)
        : [...prev, stageId]
    );
  };

  const getClientsByStage = (stageId: string) => {
    return clients.filter(c => {
      const matchesStage = c.pipeline_stage === stageId;
      const matchesSearch = !searchTerm || 
        c.client_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone?.includes(searchTerm) ||
        c.email?.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesStage && matchesSearch && c.status === 'active';
    });
  };

  const getUrgencyBadge = (urgency?: string) => {
    switch (urgency) {
      case 'high':
        return <span className="px-2 py-0.5 text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 rounded-full">High</span>;
      case 'medium':
        return <span className="px-2 py-0.5 text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full">Medium</span>;
      case 'low':
      default:
        return null;
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
  };

  const formatCurrency = (value?: number | string) => {
    if (!value) return null;
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(numValue)) return value;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(numValue);
  };

  const startEditing = () => {
    if (selectedClient) {
      setEditForm({
        client_name: selectedClient.client_name,
        phone: selectedClient.phone,
        email: selectedClient.email,
        property_address: selectedClient.property_address,
        city: selectedClient.city,
        state: selectedClient.state,
        postal_code: selectedClient.postal_code,
        pipeline_stage: selectedClient.pipeline_stage,
        urgency: selectedClient.urgency,
        deal_value: selectedClient.deal_value,
        notes: selectedClient.notes,
        pain_points: selectedClient.pain_points,
        next_steps: selectedClient.next_steps
      });
      setIsEditing(true);
      setSaveError(null);
      setSaveSuccess(false);
    }
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditForm({});
    setSaveError(null);
    setSaveSuccess(false);
  };

  const handleUpdateClient = async () => {
    if (!selectedClient || !organization?.id) return;
    
    setIsSaving(true);
    setSaveError(null);
    
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('Authentication required');

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/crm/clients/${selectedClient.id}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(editForm)
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to update client');
      }

      const result = await response.json();
      const updatedClient = result.data;
      
      setClients(prev => prev.map(c => c.id === updatedClient.id ? updatedClient : c));
      setSelectedClient(updatedClient);
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      console.error('[Clients] Error updating client:', err);
      setSaveError(err.message || 'Failed to update client');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStageChange = async (newStage: string) => {
    if (!selectedClient || !organization?.id) return;
    
    setIsSaving(true);
    setSaveError(null);
    
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('Authentication required');

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/crm/clients/${selectedClient.id}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ pipeline_stage: newStage })
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to update stage');
      }

      const result = await response.json();
      const updatedClient = result.data;
      
      setClients(prev => prev.map(c => c.id === updatedClient.id ? updatedClient : c));
      setSelectedClient(updatedClient);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      console.error('[Clients] Error updating stage:', err);
      setSaveError(err.message || 'Failed to update stage');
    } finally {
      setIsSaving(false);
    }
  };

  const removePainPoint = (index: number) => {
    setEditForm(prev => ({
      ...prev,
      pain_points: (prev.pain_points || []).filter((_, i) => i !== index)
    }));
  };

  const removeNextStep = (index: number) => {
    setEditForm(prev => ({
      ...prev,
      next_steps: (prev.next_steps || []).filter((_, i) => i !== index)
    }));
  };

  const resetAddClientForm = () => {
    setAddClientForm({
      client_name: '',
      phone: '',
      email: '',
      property_address: '',
      city: '',
      state: '',
      postal_code: '',
      pipeline_stage: 'new_lead',
      deal_value: '',
      urgency: 'medium',
      notes: ''
    });
    setAddClientError(null);
  };

  const handleAddClient = async () => {
    if (!organization?.id) return;
    
    if (!addClientForm.client_name.trim()) {
      setAddClientError('Client name is required');
      return;
    }
    
    setIsAddingClient(true);
    setAddClientError(null);
    
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('Authentication required');

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/crm/clients`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            client_name: addClientForm.client_name.trim(),
            phone: addClientForm.phone.trim() || null,
            email: addClientForm.email.trim() || null,
            property_address: addClientForm.property_address.trim() || null,
            city: addClientForm.city.trim() || null,
            state: addClientForm.state.trim() || null,
            postal_code: addClientForm.postal_code.trim() || null,
            pipeline_stage: addClientForm.pipeline_stage,
            deal_value: addClientForm.deal_value || null,
            urgency: addClientForm.urgency,
            notes: addClientForm.notes.trim() || null
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to create client');
      }

      // Socket will handle adding the client to the list
      // Close modal and reset form
      setShowAddClientModal(false);
      resetAddClientForm();
    } catch (err: any) {
      console.error('[Clients] Error adding client:', err);
      setAddClientError(err.message || 'Failed to create client');
    } finally {
      setIsAddingClient(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="min-h-screen flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
            <p className="text-slate-400">Loading your clients...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="min-h-screen overflow-x-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                             rounded-2xl flex items-center justify-center
                             shadow-[0_4px_16px_rgba(16,185,129,0.3)]">
                  <UserCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-theme-primary tracking-tight">Client Pipeline</h2>
                  <p className="text-sm text-theme-secondary mt-0.5 leading-relaxed">
                    Manage your saved opportunities and track their progress
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-secondary" />
                  <input
                    type="text"
                    placeholder="Search clients..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-64 pl-10 pr-4 py-2 surface-card border border-theme rounded-xl
                             text-theme-primary placeholder-slate-400 text-sm
                             focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                  />
                </div>

                {/* Refresh Button */}
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={fetchClients}
                  className="p-2 surface-card border border-theme rounded-xl text-theme-secondary 
                           hover:text-theme-primary hover:opacity-80 transition-colors"
                  title="Refresh"
                >
                  <RefreshCw className="w-5 h-5" />
                </motion.button>

                {/* Add Client Button */}
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowAddClientModal(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 
                           text-white font-medium rounded-xl shadow-lg shadow-emerald-500/20
                           hover:shadow-emerald-500/40 transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Client
                </motion.button>
              </div>
            </div>
          </motion.div>

          {/* Pipeline Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"
          >
            <div className="surface-card backdrop-blur-xl rounded-2xl border border-theme p-4">
              <p className="text-sm text-theme-secondary mb-1">Total Clients</p>
              <p className="text-2xl font-bold text-theme-primary">{clients.filter(c => c.status === 'active').length}</p>
            </div>
            <div className="surface-card backdrop-blur-xl rounded-2xl border border-theme p-4">
              <p className="text-sm text-theme-secondary mb-1">In Progress</p>
              <p className="text-2xl font-bold text-amber-300">
                {clients.filter(c => c.status === 'active' && !['closed_won', 'closed_lost', 'on_hold'].includes(c.pipeline_stage)).length}
              </p>
            </div>
            <div className="surface-card backdrop-blur-xl rounded-2xl border border-theme p-4">
              <p className="text-sm text-theme-secondary mb-1">Closed Won</p>
              <p className="text-2xl font-bold text-emerald-300">
                {clients.filter(c => c.pipeline_stage === 'closed_won').length}
              </p>
            </div>
            <div className="surface-card backdrop-blur-xl rounded-2xl border border-theme p-4">
              <p className="text-sm text-theme-secondary mb-1">Pipeline Value</p>
              <p className="text-2xl font-bold text-indigo-300">
                {formatCurrency(
                  clients
                    .filter(c => c.status === 'active' && c.deal_value_amount)
                    .reduce((sum, c) => sum + (c.deal_value_amount || 0), 0)
                ) || '$0'}
              </p>
            </div>
          </motion.div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 p-4 bg-red-500/20 border border-red-500/50 rounded-xl text-red-300 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
              <button
                onClick={fetchClients}
                className="ml-auto px-3 py-1 bg-red-500/30 rounded-lg hover:bg-red-500/50 transition-colors text-sm"
              >
                Retry
              </button>
            </div>
          )}

          {/* Empty State */}
          {clients.length === 0 && !error && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-16 surface-card backdrop-blur-xl border border-theme rounded-3xl"
            >
              <div className="w-20 h-20 mx-auto mb-6 surface-muted border border-theme rounded-2xl flex items-center justify-center">
                <UserCircle2 className="w-10 h-10 text-theme-secondary" />
              </div>
              <h3 className="text-xl font-semibold text-theme-primary mb-2">No Clients Yet</h3>
              <p className="text-theme-secondary max-w-md mx-auto mb-6">
                Add clients manually or save AI-identified potential deals to your CRM pipeline.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowAddClientModal(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 
                           text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/30 
                           hover:shadow-emerald-500/50 transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Client Manually
                </motion.button>
                <Link
                  to="/potential-deals"
                  className="inline-flex items-center gap-2 px-6 py-3 surface-muted border border-theme
                           text-theme-primary font-semibold rounded-xl hover:opacity-80 transition-all"
                >
                  View Potential Deals
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          )}

          {/* Pipeline View */}
          {clients.length > 0 && (
            <div className="space-y-4">
              {PIPELINE_STAGES.map((stage, index) => {
                const stageClients = getClientsByStage(stage.id);
                const isExpanded = expandedStages.includes(stage.id);

                return (
                  <motion.div
                    key={stage.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={`surface-card backdrop-blur-xl rounded-2xl border ${stage.borderColor} overflow-hidden`}
                  >
                    {/* Stage Header */}
                    <button
                      onClick={() => toggleStage(stage.id)}
                      className="w-full px-6 py-4 flex items-center justify-between hover:opacity-80 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${stage.bgColor} border ${stage.borderColor}`} />
                        <span className={`font-semibold ${stage.color}`}>{stage.name}</span>
                        <span className="px-2 py-0.5 text-xs font-medium surface-muted text-theme-secondary rounded-full">
                          {stageClients.length}
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-theme-secondary" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-theme-secondary" />
                      )}
                    </button>

                    {/* Stage Clients */}
                    <AnimatePresence>
                      {isExpanded && stageClients.length > 0 && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="border-t border-theme"
                        >
                          <div className="divide-y divide-slate-700/30">
                            {stageClients.map(client => (
                              <motion.div
                                key={client.id}
                                whileHover={{ backgroundColor: 'rgba(71, 85, 105, 0.2)' }}
                                onClick={() => setSelectedClient(client)}
                                className="px-6 py-4 cursor-pointer flex items-center justify-between"
                              >
                                <div className="flex items-center gap-4">
                                  <div className="w-10 h-10 surface-muted rounded-xl flex items-center justify-center">
                                    <span className="text-lg font-semibold text-theme-primary">
                                      {client.client_name?.charAt(0).toUpperCase() || '?'}
                                    </span>
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium text-white">{client.client_name}</span>
                                      {getUrgencyBadge(client.urgency)}
                                      {client.ai_confidence && (
                                        <span className="px-2 py-0.5 text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full flex items-center gap-1">
                                          <Sparkles className="w-3 h-3" />
                                          {client.ai_confidence}%
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 mt-1 text-sm text-slate-400">
                                      {client.phone && (
                                        <span className="flex items-center gap-1">
                                          <Phone className="w-3 h-3" />
                                          {formatPhoneNumber(client.phone)}
                                        </span>
                                      )}
                                      {client.deal_value && (
                                        <span className="flex items-center gap-1">
                                          <DollarSign className="w-3 h-3" />
                                          {client.deal_value}
                                        </span>
                                      )}
                                      {client.campaign_name && (
                                        <span className="text-slate-500">via {client.campaign_name}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4">
                                  <span className="text-sm text-slate-500">
                                    Added {formatDate(client.created_at)}
                                  </span>
                                  <ChevronRight className="w-5 h-5 text-slate-400" />
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Client Detail Slide-out Panel */}
      <AnimatePresence>
        {selectedClient && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { setSelectedClient(null); cancelEditing(); }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
            />
            
            {/* Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 h-full w-full max-w-lg admin-surface border-l border-theme z-50 overflow-y-auto"
            >
              <div className="p-6">
                {/* Panel Header */}
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-semibold text-theme-primary">Client Details</h3>
                  <div className="flex items-center gap-2">
                    {!isEditing ? (
                      <button
                        onClick={startEditing}
                        className="p-2 hover:opacity-80 rounded-lg transition-colors text-theme-secondary hover:text-theme-primary"
                        title="Edit client"
                      >
                        <Edit3 className="w-5 h-5" />
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={handleUpdateClient}
                          disabled={isSaving}
                          className="p-2 hover:bg-emerald-500/20 rounded-lg transition-colors text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
                          title="Save changes"
                        >
                          {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        </button>
                        <button
                          onClick={cancelEditing}
                          disabled={isSaving}
                          className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-red-400 hover:text-red-300 disabled:opacity-50"
                          title="Cancel"
                        >
                          <XCircle className="w-5 h-5" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => { setSelectedClient(null); cancelEditing(); }}
                      className="p-2 hover:opacity-80 rounded-lg transition-colors"
                    >
                      <X className="w-5 h-5 text-slate-400" />
                    </button>
                  </div>
                </div>

                {/* Success/Error Messages */}
                {saveSuccess && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mb-4 p-3 bg-emerald-500/20 border border-emerald-500/50 rounded-lg flex items-center gap-2"
                  >
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm text-emerald-300">Changes saved successfully!</span>
                  </motion.div>
                )}
                {saveError && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-red-400" />
                    <span className="text-sm text-red-300">{saveError}</span>
                  </motion.div>
                )}

                {/* Client Info */}
                <div className="space-y-6">
                  {/* Name and Stage */}
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 surface-muted rounded-2xl flex items-center justify-center">
                      <span className="text-2xl font-bold text-white">
                        {(isEditing ? editForm.client_name : selectedClient.client_name)?.charAt(0).toUpperCase() || '?'}
                      </span>
                    </div>
                    <div className="flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editForm.client_name || ''}
                          onChange={(e) => setEditForm(prev => ({ ...prev, client_name: e.target.value }))}
                          className="w-full text-lg font-semibold text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 focus:outline-none focus:border-indigo-500"
                          placeholder="Client name"
                        />
                      ) : (
                        <h4 className="text-lg font-semibold text-theme-primary">{selectedClient.client_name}</h4>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        {(() => {
                          const stage = PIPELINE_STAGES.find(s => s.id === selectedClient.pipeline_stage);
                          return stage ? (
                            <span className={`px-2 py-1 text-xs font-medium ${stage.bgColor} ${stage.color} border ${stage.borderColor} rounded-full`}>
                              {stage.name}
                            </span>
                          ) : null;
                        })()}
                        {getUrgencyBadge(selectedClient.urgency)}
                      </div>
                    </div>
                  </div>

                  {/* Stage Selector */}
                  <div className="space-y-3">
                    <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide">Move to Stage</h5>
                    <div className="grid grid-cols-2 gap-2">
                      {PIPELINE_STAGES.map(stage => (
                        <button
                          key={stage.id}
                          onClick={() => handleStageChange(stage.id)}
                          disabled={isSaving || stage.id === selectedClient.pipeline_stage}
                          className={`px-3 py-2 text-xs font-medium rounded-lg border transition-all ${
                            stage.id === selectedClient.pipeline_stage
                              ? `${stage.bgColor} ${stage.color} ${stage.borderColor} cursor-default`
                              : 'surface-card text-theme-secondary border-theme hover:border-blue-500 hover:text-theme-primary'
                          } disabled:opacity-50`}
                        >
                          {stage.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Contact Info */}
                  <div className="space-y-3">
                    <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide">Contact Information</h5>
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <input
                            type="tel"
                            value={editForm.phone || ''}
                            onChange={(e) => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
                            className="flex-1 text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                            placeholder="Phone number"
                          />
                        </div>
                        <div className="flex items-center gap-3">
                          <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <input
                            type="email"
                            value={editForm.email || ''}
                            onChange={(e) => setEditForm(prev => ({ ...prev, email: e.target.value }))}
                            className="flex-1 text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                            placeholder="Email address"
                          />
                        </div>
                        <div className="flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-2" />
                          <div className="flex-1 space-y-2">
                            <input
                              type="text"
                              value={editForm.property_address || ''}
                              onChange={(e) => setEditForm(prev => ({ ...prev, property_address: e.target.value }))}
                              className="w-full text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                              placeholder="Street address"
                            />
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={editForm.city || ''}
                                onChange={(e) => setEditForm(prev => ({ ...prev, city: e.target.value }))}
                                className="text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                                placeholder="City"
                              />
                              <input
                                type="text"
                                value={editForm.state || ''}
                                onChange={(e) => setEditForm(prev => ({ ...prev, state: e.target.value }))}
                                className="text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                                placeholder="State"
                              />
                              <input
                                type="text"
                                value={editForm.postal_code || ''}
                                onChange={(e) => setEditForm(prev => ({ ...prev, postal_code: e.target.value }))}
                                className="text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                                placeholder="ZIP"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {selectedClient.phone && (
                          <div className="flex items-center gap-3">
                            <Phone className="w-4 h-4 text-slate-400" />
                            <span className="text-white">{formatPhoneNumber(selectedClient.phone)}</span>
                          </div>
                        )}
                        {selectedClient.email && (
                          <div className="flex items-center gap-3">
                            <Mail className="w-4 h-4 text-slate-400" />
                            <span className="text-white">{selectedClient.email}</span>
                          </div>
                        )}
                        {(selectedClient.property_address || selectedClient.city) && (
                          <div className="flex items-center gap-3">
                            <MapPin className="w-4 h-4 text-slate-400" />
                            <span className="text-white">
                              {[selectedClient.property_address, selectedClient.city, selectedClient.state, selectedClient.postal_code]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          </div>
                        )}
                        {!selectedClient.phone && !selectedClient.email && !selectedClient.property_address && !selectedClient.city && (
                          <p className="text-slate-500 text-sm italic">No contact information available</p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Deal Info */}
                  <div className="space-y-3">
                    <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide">Deal Information</h5>
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <DollarSign className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <select
                            value={editForm.deal_value || ''}
                            onChange={(e) => setEditForm(prev => ({ ...prev, deal_value: e.target.value }))}
                            className="flex-1 text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Select deal value</option>
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-3">
                          <AlertCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <select
                            value={editForm.urgency || ''}
                            onChange={(e) => setEditForm(prev => ({ ...prev, urgency: e.target.value }))}
                            className="flex-1 text-theme-primary surface-card border border-theme rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                          >
                            <option value="">Select urgency</option>
                            <option value="low">Low</option>
                            <option value="normal">Normal</option>
                            <option value="high">High</option>
                            <option value="critical">Critical</option>
                          </select>
                        </div>
                      </div>
                    ) : (
                      <>
                        {selectedClient.deal_value && (
                          <div className="flex items-center gap-3">
                            <DollarSign className="w-4 h-4 text-slate-400" />
                            <span className="text-white capitalize">{selectedClient.deal_value}</span>
                          </div>
                        )}
                        {selectedClient.estimated_close_date && (
                          <div className="flex items-center gap-3">
                            <Calendar className="w-4 h-4 text-slate-400" />
                            <span className="text-white">Est. close: {formatDate(selectedClient.estimated_close_date)}</span>
                          </div>
                        )}
                        {!selectedClient.deal_value && !selectedClient.estimated_close_date && (
                          <p className="text-slate-500 text-sm italic">No deal information available</p>
                        )}
                      </>
                    )}
                  </div>

                  {/* AI Insights */}
                  <div className="space-y-3">
                    <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      AI Insights
                      {isEditing && (
                        <span className="text-xs text-slate-500 font-normal">(click X to remove inaccurate items)</span>
                      )}
                    </h5>
                    {selectedClient.ai_confidence && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-400">Confidence:</span>
                        <span className="text-theme-primary font-medium">{selectedClient.ai_confidence}%</span>
                      </div>
                    )}
                    
                    {/* Pain Points - editable when in edit mode */}
                    <div>
                      <span className="text-sm text-slate-400">Pain Points:</span>
                      {isEditing ? (
                        <div className="mt-1 space-y-1">
                          {(editForm.pain_points || []).length > 0 ? (
                            (editForm.pain_points || []).map((point, i) => (
                              <div key={i} className="flex items-center gap-2 group">
                                <span className="text-amber-400">•</span>
                                <span className="text-sm text-white flex-1">{point}</span>
                                <button
                                  onClick={() => removePainPoint(i)}
                                  className="p-1 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                                  title="Remove this pain point"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))
                          ) : (
                            <p className="text-sm text-slate-500 italic mt-1">No pain points recorded</p>
                          )}
                        </div>
                      ) : (
                        selectedClient.pain_points && selectedClient.pain_points.length > 0 ? (
                          <ul className="mt-1 space-y-1">
                            {selectedClient.pain_points.map((point, i) => (
                              <li key={i} className="text-sm text-white flex items-start gap-2">
                                <span className="text-amber-400 mt-1">•</span>
                                {point}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-slate-500 italic mt-1">No pain points recorded</p>
                        )
                      )}
                    </div>
                    
                    {/* Next Steps - editable when in edit mode */}
                    <div>
                      <span className="text-sm text-slate-400">Next Steps:</span>
                      {isEditing ? (
                        <div className="mt-1 space-y-1">
                          {(editForm.next_steps || []).length > 0 ? (
                            (editForm.next_steps || []).map((step, i) => (
                              <div key={i} className="flex items-center gap-2 group">
                                <span className="text-emerald-400">•</span>
                                <span className="text-sm text-white flex-1">{step}</span>
                                <button
                                  onClick={() => removeNextStep(i)}
                                  className="p-1 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                                  title="Remove this step"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))
                          ) : (
                            <p className="text-sm text-slate-500 italic mt-1">No next steps recorded</p>
                          )}
                        </div>
                      ) : (
                        selectedClient.next_steps && selectedClient.next_steps.length > 0 ? (
                          <ul className="mt-1 space-y-1">
                            {selectedClient.next_steps.map((step, i) => (
                              <li key={i} className="text-sm text-white flex items-start gap-2">
                                <span className="text-emerald-400 mt-1">•</span>
                                {step}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-slate-500 italic mt-1">No next steps recorded</p>
                        )
                      )}
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="space-y-2">
                    <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide flex items-center gap-2">
                      <MessageSquare className="w-4 h-4" />
                      Notes
                    </h5>
                    {isEditing ? (
                      <textarea
                        value={editForm.notes || ''}
                        onChange={(e) => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                        className="w-full text-theme-primary surface-card border border-theme rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 min-h-[100px] resize-y"
                        placeholder="Add notes about this client..."
                      />
                    ) : (
                      selectedClient.notes ? (
                        <p className="text-white text-sm whitespace-pre-wrap">{selectedClient.notes}</p>
                      ) : (
                        <p className="text-sm text-slate-500 italic">No notes yet. Click edit to add notes.</p>
                      )
                    )}
                  </div>

                  {/* Call Transcript */}
                  {selectedClient.call_transcript && (
                    <div className="space-y-2">
                      <h5 className="text-sm font-medium text-theme-secondary uppercase tracking-wide">Call Transcript</h5>
                      <div className="p-4 surface-card rounded-xl max-h-64 overflow-y-auto">
                        <p className="text-sm text-slate-300 whitespace-pre-wrap">{selectedClient.call_transcript}</p>
                      </div>
                    </div>
                  )}

                  {/* Metadata */}
                  <div className="pt-4 border-t border-theme">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-slate-400">Created</span>
                        <p className="text-white">{formatDate(selectedClient.created_at)}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Last Updated</span>
                        <p className="text-white">{formatDate(selectedClient.updated_at)}</p>
                      </div>
                      {selectedClient.campaign_name && (
                        <div className="col-span-2">
                          <span className="text-slate-400">Source Campaign</span>
                          <p className="text-white">{selectedClient.campaign_name}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Add Client Modal */}
      <AnimatePresence>
        {showAddClientModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => {
                setShowAddClientModal(false);
                resetAddClientForm();
              }}
            />
            
            {/* Modal Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg admin-surface backdrop-blur-xl border border-theme rounded-2xl shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-theme flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/20 border border-emerald-500/30 rounded-xl">
                    <UserPlus className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-theme-primary">Add New Client</h3>
                    <p className="text-sm text-theme-secondary">Add a client manually to your pipeline</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowAddClientModal(false);
                    resetAddClientForm();
                  }}
                  className="p-2 text-theme-secondary hover:text-theme-primary hover:opacity-80 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="px-6 py-4 max-h-[60vh] overflow-y-auto space-y-4">
                {/* Error Message */}
                {addClientError && (
                  <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-300 text-sm flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    {addClientError}
                  </div>
                )}

                {/* Client Name */}
                <div>
                  <label className="block text-sm font-medium text-theme-secondary mb-1">
                    Client Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={addClientForm.client_name}
                    onChange={(e) => setAddClientForm(prev => ({ ...prev, client_name: e.target.value }))}
                    className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                             placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                    placeholder="John Smith"
                  />
                </div>

                {/* Contact Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Phone</label>
                    <input
                      type="tel"
                      value={addClientForm.phone}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, phone: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                      placeholder="(555) 123-4567"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Email</label>
                    <input
                      type="email"
                      value={addClientForm.email}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, email: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                      placeholder="john@email.com"
                    />
                  </div>
                </div>

                {/* Address */}
                <div>
                  <label className="block text-sm font-medium text-theme-secondary mb-1">Property Address</label>
                  <input
                    type="text"
                    value={addClientForm.property_address}
                    onChange={(e) => setAddClientForm(prev => ({ ...prev, property_address: e.target.value }))}
                    className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                             placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                    placeholder="123 Main St"
                  />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">City</label>
                    <input
                      type="text"
                      value={addClientForm.city}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, city: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                      placeholder="City"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">State</label>
                    <input
                      type="text"
                      value={addClientForm.state}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, state: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                      placeholder="CA"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Zip Code</label>
                    <input
                      type="text"
                      value={addClientForm.postal_code}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, postal_code: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                      placeholder="90210"
                    />
                  </div>
                </div>

                {/* Pipeline Stage */}
                <div>
                  <label className="block text-sm font-medium text-theme-secondary mb-1">Pipeline Stage</label>
                  <select
                    value={addClientForm.pipeline_stage}
                    onChange={(e) => setAddClientForm(prev => ({ ...prev, pipeline_stage: e.target.value }))}
                    className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                             focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                  >
                    {PIPELINE_STAGES.map(stage => (
                      <option key={stage.id} value={stage.id}>{stage.name}</option>
                    ))}
                  </select>
                </div>

                {/* Deal Value & Urgency */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Deal Value</label>
                    <select
                      value={addClientForm.deal_value}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, deal_value: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                    >
                      <option value="">Select...</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Urgency</label>
                    <select
                      value={addClientForm.urgency}
                      onChange={(e) => setAddClientForm(prev => ({ ...prev, urgency: e.target.value }))}
                      className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                               focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-medium text-theme-secondary mb-1">Notes</label>
                  <textarea
                    value={addClientForm.notes}
                    onChange={(e) => setAddClientForm(prev => ({ ...prev, notes: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2 surface-card border border-theme rounded-lg text-theme-primary 
                             placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 resize-none"
                    placeholder="Add any notes about this client..."
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-theme flex items-center justify-end gap-3">
                <button
                  onClick={() => {
                    setShowAddClientModal(false);
                    resetAddClientForm();
                  }}
                  className="px-4 py-2 text-theme-secondary hover:text-theme-primary hover:opacity-80 rounded-lg transition-colors"
                  disabled={isAddingClient}
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleAddClient}
                  disabled={isAddingClient || !addClientForm.client_name.trim()}
                  className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 
                           text-theme-primary font-medium rounded-lg shadow-lg shadow-emerald-500/20
                           hover:shadow-emerald-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAddingClient ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Add Client
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}

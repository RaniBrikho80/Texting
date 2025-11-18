import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  User, 
  Mail, 
  Phone, 
  DollarSign, 
  Calendar,
  MessageSquare,
  Activity,
  FileText,
  AlertCircle,
  Clock,
  Edit2,
  Save,
  XCircle,
  CheckCircle
} from 'lucide-react';
import { CRMClient, STATUS_COLORS, ClientStatus } from '../../types/crm';
import { CommunicationHub } from './CommunicationHub';
import { OrganizationLinker } from './OrganizationLinker';
import { AuditHistoryTimeline } from './AuditHistoryTimeline';
import { crmClientsApi } from '../../lib/portalApi';

interface ClientDetailPanelProps {
  client: CRMClient;
  isOpen: boolean;
  onClose: () => void;
  onUpdate?: (updatedClient: CRMClient) => void;
}

type TabType = 'overview' | 'communications' | 'financial' | 'activity';

export function ClientDetailPanel({ client, isOpen, onClose, onUpdate }: ClientDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [currentClient, setCurrentClient] = useState<CRMClient>(client);
  const [draftClient, setDraftClient] = useState<CRMClient>(client);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [linkedOrgDetails, setLinkedOrgDetails] = useState<any>(null);
  
  useEffect(() => {
    if (isOpen) {
      setCurrentClient(client);
      setDraftClient(client);
      setIsEditing(false);
      fetchLinkedOrgDetails(client.organization_id);
    }
  }, [client, isOpen]);

  const fetchLinkedOrgDetails = async (organizationId: string | null | undefined) => {
    if (organizationId) {
      try {
        const orgDetails = await crmClientsApi.getOrganizationDetails(organizationId);
        setLinkedOrgDetails(orgDetails);
      } catch (error) {
        console.error('Error fetching organization details:', error);
      }
    } else {
      setLinkedOrgDetails(null);
    }
  };
  
  const statusColors = STATUS_COLORS[currentClient.status as ClientStatus] || STATUS_COLORS.Lead;

  const showToast = (type: 'success' | 'error', message: string) => {
    setToastMessage({ type, message });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updates: Record<string, any> = {};
      
      if (draftClient.contact_person !== currentClient.contact_person) updates.contact_person = draftClient.contact_person;
      if (draftClient.email !== currentClient.email) updates.email = draftClient.email;
      if (draftClient.phone !== currentClient.phone) updates.phone = draftClient.phone;
      if (draftClient.next_action_required !== currentClient.next_action_required) updates.next_action_required = draftClient.next_action_required;
      if (draftClient.action_owner !== currentClient.action_owner) updates.action_owner = draftClient.action_owner;
      
      if (Object.keys(updates).length === 0) {
        showToast('error', 'No changes to save');
        setIsEditing(false);
        return;
      }

      const updatedClient = await crmClientsApi.updateClient(currentClient.id, updates);
      
      setCurrentClient(updatedClient);
      setDraftClient(updatedClient);
      setIsEditing(false);
      onUpdate?.(updatedClient);
      showToast('success', 'Client updated successfully');
    } catch (error) {
      console.error('Failed to save client:', error);
      showToast('error', error instanceof Error ? error.message : 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setDraftClient(currentClient);
    setIsEditing(false);
  };

  const updateField = (field: keyof CRMClient, value: any) => {
    setDraftClient(prev => ({ ...prev, [field]: value }));
  };

  const formatCurrency = (value: number | null | undefined) => {
    if (!value) return '-';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const handleLinkOrganization = async (organizationId: string) => {
    try {
      const updatedClient = await crmClientsApi.updateClient(currentClient.id, { organization_id: organizationId });
      setCurrentClient(updatedClient);
      setDraftClient(updatedClient);
      onUpdate?.(updatedClient);
      await fetchLinkedOrgDetails(updatedClient.organization_id);
      showToast('success', 'Organization linked successfully');
    } catch (error) {
      console.error('Failed to link organization:', error);
      showToast('error', 'Failed to link organization');
    }
  };

  const handleUnlinkOrganization = async () => {
    try {
      const updatedClient = await crmClientsApi.updateClient(currentClient.id, { organization_id: null });
      setCurrentClient(updatedClient);
      setDraftClient(updatedClient);
      onUpdate?.(updatedClient);
      await fetchLinkedOrgDetails(null);
      showToast('success', 'Organization unlinked successfully');
    } catch (error) {
      console.error('Failed to unlink organization:', error);
      showToast('error', 'Failed to unlink organization');
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: User },
    { id: 'communications', label: 'Communications', icon: MessageSquare },
    { id: 'financial', label: 'Financial', icon: DollarSign },
    { id: 'activity', label: 'Activity', icon: Activity },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40"
            onClick={onClose}
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 h-full w-full max-w-2xl bg-slate-900/95 backdrop-blur-xl 
                     border-l border-slate-700/40 shadow-[-8px_0_32px_rgba(0,0,0,0.5)] z-50 
                     overflow-hidden flex flex-col"
          >
            <div className="flex-shrink-0 p-6 border-b border-slate-700/40 bg-slate-800/50">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h2 className="text-2xl font-bold text-white mb-2">
                    {currentClient.client_name}
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex px-3 py-1.5 rounded-full text-xs font-medium 
                                    ${statusColors.bg} ${statusColors.text} border ${statusColors.border}`}>
                      {currentClient.status}
                    </span>
                    {currentClient.priority && (
                      <span className={`inline-flex px-3 py-1.5 rounded-full text-xs font-medium ${
                        currentClient.priority === 'High' ? 'bg-red-500/20 text-red-300 border border-red-400/50' :
                        currentClient.priority === 'Medium' ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' :
                        'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                      }`}>
                        {currentClient.priority} Priority
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isEditing ? (
                    <>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 
                                 text-emerald-300 rounded-lg border border-emerald-400/50 transition-all duration-200
                                 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Save className="w-4 h-4" />
                        {isSaving ? 'Saving...' : 'Save'}
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleCancel}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 hover:bg-slate-700 
                                 text-slate-300 rounded-lg border border-slate-600 transition-all duration-200
                                 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancel
                      </motion.button>
                    </>
                  ) : (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setIsEditing(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-500/20 hover:bg-blue-500/30 
                               text-blue-300 rounded-lg border border-blue-400/50 transition-all duration-200"
                    >
                      <Edit2 className="w-4 h-4" />
                      Edit
                    </motion.button>
                  )}
                  <motion.button
                    whileHover={{ scale: 1.1, rotate: 90 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={onClose}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                             rounded-lg transition-all duration-200"
                  >
                    <X className="w-6 h-6" />
                  </motion.button>
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <motion.button
                      key={tab.id}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setActiveTab(tab.id as TabType)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium 
                               transition-all duration-200 whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-400/50'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/30'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {tab.label}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div 
              className="flex-1 overflow-y-auto p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  {activeTab === 'overview' && (
                    <>
                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <User className="w-5 h-5 text-blue-400" />
                          Contact Information
                        </h3>
                        
                        <div className="grid grid-cols-1 gap-4">
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Contact Person</label>
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftClient.contact_person || ''}
                                onChange={(e) => updateField('contact_person', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="Enter contact person name"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.contact_person || '-'}
                              </div>
                            )}
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block flex items-center gap-2">
                              <Mail className="w-4 h-4" />
                              Email
                            </label>
                            {isEditing ? (
                              <input
                                type="email"
                                value={draftClient.email || ''}
                                onChange={(e) => updateField('email', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="email@example.com"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.email ? (
                                  <a href={`mailto:${currentClient.email}`} 
                                     className="text-blue-400 hover:text-blue-300 transition-colors">
                                    {currentClient.email}
                                  </a>
                                ) : '-'}
                              </div>
                            )}
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block flex items-center gap-2">
                              <Phone className="w-4 h-4" />
                              Phone
                            </label>
                            {isEditing ? (
                              <input
                                type="tel"
                                value={draftClient.phone || ''}
                                onChange={(e) => updateField('phone', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="+1 (555) 123-4567"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.phone ? (
                                  <a href={`tel:${currentClient.phone}`} 
                                     className="text-blue-400 hover:text-blue-300 transition-colors">
                                    {currentClient.phone}
                                  </a>
                                ) : '-'}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <FileText className="w-5 h-5 text-emerald-400" />
                          Contract Details
                        </h3>
                        
                        <div className="grid grid-cols-1 gap-4">
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Client ID</label>
                            <div className="text-white font-mono font-medium">
                              {currentClient.client_id}
                            </div>
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Current Phase</label>
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftClient.current_phase || ''}
                                onChange={(e) => updateField('current_phase', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="e.g., Platform Configuration, Onboarding, Active"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.current_phase || '-'}
                              </div>
                            )}
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Revenue Status</label>
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftClient.revenue_status || ''}
                                onChange={(e) => updateField('revenue_status', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="e.g., Pending First Payment, Paying, Delinquent"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.revenue_status || '-'}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <Clock className="w-5 h-5 text-amber-400" />
                          Timeline
                        </h3>
                        
                        <div className="grid grid-cols-1 gap-4">
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Next Action Required</label>
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftClient.next_action_required || ''}
                                onChange={(e) => updateField('next_action_required', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="Describe the next action"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.next_action_required}
                              </div>
                            )}
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Action Owner</label>
                            {isEditing ? (
                              <input
                                type="text"
                                value={draftClient.action_owner || ''}
                                onChange={(e) => updateField('action_owner', e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg
                                         text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                                         focus:ring-blue-500/50 focus:border-blue-500 transition-all"
                                placeholder="Enter owner name"
                              />
                            ) : (
                              <div className="text-white font-medium">
                                {currentClient.action_owner || '-'}
                              </div>
                            )}
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm text-slate-400 mb-1 block">Due Date</label>
                              <div className="text-white font-medium">
                                {formatDate(currentClient.due_date)}
                              </div>
                            </div>
                            
                            <div>
                              <label className="text-sm text-slate-400 mb-1 block">Last Contact</label>
                              <div className="text-white font-medium">
                                {formatDate(currentClient.last_contact_date)}
                              </div>
                            </div>
                          </div>
                          
                          {currentClient.days_since_contact !== null && currentClient.days_since_contact !== undefined && (
                            <div>
                              <label className="text-sm text-slate-400 mb-1 block">Days Since Contact</label>
                              <span className={`inline-flex px-3 py-1.5 rounded-full text-sm font-medium ${
                                currentClient.days_since_contact > 30 ? 'bg-red-500/20 text-red-300 border border-red-400/50' :
                                currentClient.days_since_contact > 14 ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' :
                                'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                              }`}>
                                {currentClient.days_since_contact} days
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Organization Linking */}
                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <span className="text-2xl">🔗</span>
                          Platform Integration
                        </h3>
                        
                        <OrganizationLinker
                          currentOrganizationId={currentClient.organization_id || null}
                          currentOrganizationName={linkedOrgDetails?.organization_name}
                          currentOrganizationLogo={linkedOrgDetails?.logo_url}
                          onLink={handleLinkOrganization}
                          onUnlink={handleUnlinkOrganization}
                        />

                        {/* Organization Metrics */}
                        {linkedOrgDetails?.metrics && (
                          <div className="mt-4 bg-gradient-to-br from-blue-500/5 to-purple-500/5 
                                        rounded-xl border border-blue-400/20 p-4">
                            <h4 className="text-sm font-semibold text-blue-300 mb-3 flex items-center gap-2">
                              <Activity className="w-4 h-4" />
                              Organization Metrics
                            </h4>
                            <div className="grid grid-cols-3 gap-4">
                              <div className="text-center">
                                <div className="text-2xl font-bold text-white">
                                  {linkedOrgDetails.metrics.total_campaigns.toLocaleString()}
                                </div>
                                <div className="text-xs text-slate-400 mt-1">Campaigns</div>
                              </div>
                              <div className="text-center">
                                <div className="text-2xl font-bold text-white">
                                  {linkedOrgDetails.metrics.total_calls.toLocaleString()}
                                </div>
                                <div className="text-xs text-slate-400 mt-1">Total Calls</div>
                              </div>
                              <div className="text-center">
                                <div className="text-2xl font-bold text-white">
                                  {linkedOrgDetails.metrics.active_users.toLocaleString()}
                                </div>
                                <div className="text-xs text-slate-400 mt-1">Active Users</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {activeTab === 'communications' && (
                    <CommunicationHub client={currentClient} />
                  )}

                  {activeTab === 'financial' && (
                    <div className="space-y-6">
                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <DollarSign className="w-5 h-5 text-emerald-400" />
                          Financial Overview
                        </h3>
                        
                        <div className="grid grid-cols-1 gap-6">
                          <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 
                                        rounded-xl p-4 border border-emerald-400/30">
                            <label className="text-sm text-emerald-300 mb-2 block">
                              Monthly Recurring Revenue
                            </label>
                            <div className="text-3xl font-bold text-emerald-400">
                              {formatCurrency(currentClient.mrr)}
                            </div>
                          </div>
                          
                          <div className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 
                                        rounded-xl p-4 border border-blue-400/30">
                            <label className="text-sm text-blue-300 mb-2 block">
                              Total Contract Value
                            </label>
                            <div className="text-3xl font-bold text-blue-400">
                              {formatCurrency(currentClient.contract_value)}
                            </div>
                          </div>
                          
                          <div>
                            <label className="text-sm text-slate-400 mb-1 block">Revenue Status</label>
                            <span className={`inline-flex px-4 py-2 rounded-lg text-sm font-medium ${
                              currentClient.revenue_status === 'Paying - Active' 
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                                : currentClient.revenue_status === 'Payment Issue'
                                ? 'bg-red-500/20 text-red-300 border border-red-400/50'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                            }`}>
                              {currentClient.revenue_status || 'Not Set'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'activity' && (
                    <div className="space-y-6">
                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <Activity className="w-5 h-5 text-purple-400" />
                          Notes & Issues
                        </h3>
                        
                        <div className="space-y-4">
                          {currentClient.blockers_issues && (
                            <div>
                              <label className="text-sm text-red-400 mb-2 block flex items-center gap-2">
                                <AlertCircle className="w-4 h-4" />
                                Blockers & Issues
                              </label>
                              <div className="bg-red-500/10 border border-red-400/30 rounded-lg p-4 
                                            text-slate-200">
                                {currentClient.blockers_issues}
                              </div>
                            </div>
                          )}
                          
                          {currentClient.notes && (
                            <div>
                              <label className="text-sm text-slate-400 mb-2 block">Notes</label>
                              <div className="bg-slate-700/30 border border-slate-600/30 rounded-lg p-4 
                                            text-slate-200 whitespace-pre-wrap">
                                {currentClient.notes}
                              </div>
                            </div>
                          )}
                          
                          {!currentClient.blockers_issues && !currentClient.notes && (
                            <div className="text-center py-8 text-slate-500">
                              No notes or issues recorded
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <Calendar className="w-5 h-5 text-slate-400" />
                          Record Details
                        </h3>
                        
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <label className="text-slate-400 mb-1 block">Created</label>
                            <div className="text-white">
                              {formatDate(currentClient.created_at)}
                            </div>
                          </div>
                          
                          <div>
                            <label className="text-slate-400 mb-1 block">Last Updated</label>
                            <div className="text-white">
                              {formatDate(currentClient.updated_at)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Audit History */}
                      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border 
                                    border-slate-700/40 p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                          <Edit2 className="w-5 h-5 text-blue-400" />
                          Change History
                        </h3>
                        
                        <AuditHistoryTimeline clientId={currentClient.id} />
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Toast Notification */}
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                initial={{ opacity: 0, y: 50 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 50 }}
                className={`fixed bottom-8 right-8 px-6 py-4 rounded-lg shadow-2xl flex items-center gap-3 
                          backdrop-blur-xl border z-[60] ${
                  toastMessage.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                    : 'bg-red-500/20 text-red-300 border-red-400/50'
                }`}
              >
                {toastMessage.type === 'success' ? (
                  <CheckCircle className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
                <span className="font-medium">{toastMessage.message}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </AnimatePresence>
  );
}

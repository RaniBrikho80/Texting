import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  PhoneCall, Building2, User, Clock, CheckCircle2, 
  Play, Pause, XCircle, Settings, Eye, 
  FileText, Search, Download,
  UserPlus, MessageSquare, MoreHorizontal,
  Zap, Flag, Bell, AlertCircle, Filter
} from 'lucide-react';
import { useAuth } from '../../../lib/auth';
import { CampaignReadinessTracker } from '../../../components/CampaignReadinessTracker';
import { useNotifications, createCampaignNotification } from '../../../components/NotificationSystem';

interface Campaign {
  id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  description: string;
  status: string;
  industry: string;
  scheduled_start: string;
  scheduled_end: string;
  created_at: string;
  total_leads: number;
  assigned_prompt_engineer_id?: string;
  assigned_engineer_name?: string;
  assignment_notes?: string;
  assigned_at?: string;
  agent_configured: boolean;
  agent_tested: boolean;
  ready_for_launch: boolean;
  setup_progress?: any;
  created_by_name?: string;
}

interface User {
  id: string;
  full_name: string;
  email: string;
  system_role: string;
}

const statusConfig = {
  draft: { color: 'slate', icon: FileText, label: 'Draft' },
  pending_setup: { color: 'yellow', icon: Clock, label: 'Pending Setup' },
  in_setup: { color: 'blue', icon: Settings, label: 'In Setup' },
  ready: { color: 'green', icon: CheckCircle2, label: 'Ready' },
  active: { color: 'purple', icon: Play, label: 'Active' },
  paused: { color: 'orange', icon: Pause, label: 'Paused' },
  completed: { color: 'emerald', icon: CheckCircle2, label: 'Completed' },
  cancelled: { color: 'red', icon: XCircle, label: 'Cancelled' }
};

const CampaignManagement: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotifications();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [engineers, setEngineers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState('all'); // all, pending, ready, overdue
  const [showNotificationCenter, setShowNotificationCenter] = useState(false);

  // Fetch campaigns and engineers
  useEffect(() => {
    if (user) {
      fetchCampaigns();
      fetchEngineers();
    }
  }, [user]);

  const fetchCampaigns = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/all`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setCampaigns(data.campaigns || []);
      }
    } catch (error) {
      console.error('Failed to fetch campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEngineers = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        console.error('[CampaignManagement] No JWT token found');
        return;
      }

      console.log('[CampaignManagement] Fetching engineers from:', `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/engineers`);
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/engineers`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('[CampaignManagement] Engineers response status:', response.status, response.ok);
      if (response.ok) {
        const data = await response.json();
        console.log('[CampaignManagement] Engineers data:', data);
        setEngineers(data.engineers || []);
      } else {
        console.error('[CampaignManagement] Failed to fetch engineers, status:', response.status);
      }
    } catch (error) {
      console.error('Failed to fetch engineers:', error);
    }
  };

  const assignEngineer = async (campaignId: string, engineerId: string, notes: string) => {
    console.log('[CampaignManagement] assignEngineer called:', { campaignId, engineerId, notes });
    setAssignmentLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        console.error('[CampaignManagement] No JWT token for assignment');
        return;
      }

      const url = `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaignId}/assign`;
      console.log('[CampaignManagement] Sending assignment request to:', url);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          prompt_engineer_id: engineerId,
          assignment_notes: notes
        })
      });

      console.log('[CampaignManagement] Assignment response:', response.status, response.ok);
      if (response.ok) {
        // Show success notification
        const engineerName = engineers.find(e => e.id === engineerId)?.full_name || 'Unknown';
        console.log('[CampaignManagement] Assignment successful, engineer:', engineerName);
        addNotification(createCampaignNotification.assigned(
          selectedCampaign ? {
            id: selectedCampaign.id,
            name: selectedCampaign.name,
            organization_name: selectedCampaign.organization_name
          } : undefined,
          engineerName
        ));
        
        await fetchCampaigns();
        setShowAssignModal(false);
        setSelectedCampaign(null);
      } else {
        console.error('[CampaignManagement] Assignment failed, status:', response.status);
        addNotification({
          type: 'error',
          title: 'Assignment Failed',
          message: 'Failed to assign prompt engineer to campaign'
        });
      }
    } catch (error) {
      console.error('Failed to assign engineer:', error);
    } finally {
      setAssignmentLoading(false);
    }
  };

  // Status update function (can be implemented later)
  // const updateCampaignStatus = async (campaignId: string, newStatus: string) => { ... };

  // Get campaign readiness status
  const getCampaignReadinessStatus = (campaign: Campaign) => {
    if (!campaign.assigned_prompt_engineer_id) return 'unassigned';
    if (campaign.ready_for_launch) return 'ready';
    if (campaign.agent_tested) return 'tested';
    if (campaign.agent_configured) return 'configured';
    
    // Check if overdue
    const assignedDate = campaign.assigned_at ? new Date(campaign.assigned_at) : null;
    if (assignedDate) {
      const daysSinceAssigned = (Date.now() - assignedDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceAssigned > 3) return 'overdue';
    }
    
    return 'pending';
  };

  // Filter campaigns based on search, status, and readiness
  const filteredCampaigns = campaigns.filter(campaign => {
    const matchesSearch = campaign.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         campaign.organization_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         campaign.industry?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || campaign.status === statusFilter;
    
    const readinessStatus = getCampaignReadinessStatus(campaign);
    const matchesReadiness = readinessFilter === 'all' || 
      (readinessFilter === 'pending' && ['pending', 'configured', 'tested'].includes(readinessStatus)) ||
      (readinessFilter === 'ready' && readinessStatus === 'ready') ||
      (readinessFilter === 'overdue' && readinessStatus === 'overdue');
    
    return matchesSearch && matchesStatus && matchesReadiness;
  });

  // Get campaign statistics for the dashboard
  const campaignStats = {
    total: campaigns.length,
    assigned: campaigns.filter(c => c.assigned_prompt_engineer_id).length,
    ready: campaigns.filter(c => c.ready_for_launch).length,
    overdue: campaigns.filter(c => getCampaignReadinessStatus(c) === 'overdue').length
  };

  // Group campaigns by status (can be used for advanced filtering)
  // const campaignsByStatus = ...

  const getStatusIcon = (status: string) => {
    const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.draft;
    const Icon = config.icon;
    return <Icon className={`w-4 h-4 text-${config.color}-400`} />;
  };

  const getProgressPercent = (campaign: Campaign) => {
    let progress = 0;
    if (campaign.assigned_prompt_engineer_id) progress += 25;
    if (campaign.agent_configured) progress += 25;
    if (campaign.agent_tested) progress += 25;
    if (campaign.ready_for_launch) progress += 25;
    return progress;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white">Campaign Management</h2>
          <p className="text-slate-400 mt-1">Assign engineers, track progress, and manage campaigns</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-colors">
            <Download className="w-4 h-4" />
            Export Data
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Campaigns', value: campaigns.length, color: 'purple', icon: PhoneCall },
          { label: 'Pending Setup', value: campaigns.filter(c => c.status === 'pending_setup').length, color: 'yellow', icon: Clock },
          { label: 'Active', value: campaigns.filter(c => c.status === 'active').length, color: 'green', icon: Play },
          { label: 'Ready to Launch', value: campaigns.filter(c => c.ready_for_launch).length, color: 'blue', icon: Zap }
        ].map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`bg-slate-800/50 backdrop-blur-xl rounded-xl p-6 border border-slate-700/50`}
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-lg bg-${stat.color}-500/20`}>
                  <Icon className={`w-6 h-6 text-${stat.color}-400`} />
                </div>
                <div>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                  <p className="text-sm text-slate-400">{stat.label}</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search campaigns, organizations, or industries..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-colors"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-purple-500 transition-colors"
        >
          <option value="all">All Statuses</option>
          {Object.entries(statusConfig).map(([key, config]) => (
            <option key={key} value={key}>{config.label}</option>
          ))}
        </select>
        
        <select
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-purple-500 transition-colors"
        >
          <option value="all">All Readiness</option>
          <option value="pending">Pending Setup</option>
          <option value="ready">Ready to Launch</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      {/* Campaign List */}
      <div className="bg-slate-800/30 backdrop-blur-xl rounded-xl border border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-900/50">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Campaign</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Organization</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Status</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Engineer</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Progress</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Created</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredCampaigns.map((campaign) => {
                const currentStatusConfig = statusConfig[campaign.status as keyof typeof statusConfig] || statusConfig.draft;
                const progress = getProgressPercent(campaign);
                
                return (
                  <motion.tr
                    key={campaign.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div>
                        <div className="font-medium text-white">{campaign.name}</div>
                        <div className="text-sm text-slate-400">{campaign.industry}</div>
                        {campaign.description && (
                          <div className="text-xs text-slate-500 mt-1 truncate max-w-xs">
                            {campaign.description}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span className="text-white">{campaign.organization_name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-${currentStatusConfig.color}-500/20 text-${currentStatusConfig.color}-300 text-sm`}>
                        {getStatusIcon(campaign.status)}
                        {currentStatusConfig.label}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {campaign.assigned_engineer_name ? (
                        <div>
                          <div className="font-medium text-white">{campaign.assigned_engineer_name}</div>
                          {campaign.assigned_at && (
                            <div className="text-xs text-slate-400">
                              Assigned {new Date(campaign.assigned_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedCampaign(campaign);
                            setShowAssignModal(true);
                          }}
                          className="flex items-center gap-2 px-3 py-1 text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 rounded-lg transition-colors"
                        >
                          <UserPlus className="w-4 h-4" />
                          Assign Engineer
                        </button>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <CampaignReadinessTracker 
                        campaign={campaign}
                        compact={true}
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-white">{new Date(campaign.created_at).toLocaleDateString()}</div>
                      <div className="text-xs text-slate-400">
                        by {campaign.created_by_name || 'Unknown'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors">
                          <Eye className="w-4 h-4 text-slate-400" />
                        </button>
                        <button className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors">
                          <MessageSquare className="w-4 h-4 text-slate-400" />
                        </button>
                        <button className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors">
                          <MoreHorizontal className="w-4 h-4 text-slate-400" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assignment Modal */}
      <AssignmentModal
        campaign={selectedCampaign}
        engineers={engineers}
        isOpen={showAssignModal}
        onClose={() => {
          setShowAssignModal(false);
          setSelectedCampaign(null);
        }}
        onAssign={assignEngineer}
        loading={assignmentLoading}
      />
    </div>
  );
};

// Assignment Modal Component
const AssignmentModal: React.FC<{
  campaign: Campaign | null;
  engineers: User[];
  isOpen: boolean;
  onClose: () => void;
  onAssign: (campaignId: string, engineerId: string, notes: string) => void;
  loading: boolean;
}> = ({ campaign, engineers, isOpen, onClose, onAssign, loading }) => {
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[AssignmentModal] Form submitted:', { campaign: campaign?.id, selectedEngineer, notes });
    if (campaign && selectedEngineer) {
      console.log('[AssignmentModal] Calling onAssign with:', { campaignId: campaign.id, engineerId: selectedEngineer, notes });
      onAssign(campaign.id, selectedEngineer, notes);
    } else {
      console.warn('[AssignmentModal] Missing data:', { hasCampaign: !!campaign, selectedEngineer });
    }
  };

  if (!isOpen || !campaign) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-800 rounded-xl border border-slate-700 max-w-md w-full p-6"
      >
        <h3 className="text-xl font-bold text-white mb-4">Assign Prompt Engineer</h3>
        
        <div className="mb-4">
          <h4 className="text-slate-300 font-medium">{campaign.name}</h4>
          <p className="text-sm text-slate-400">{campaign.organization_name} • {campaign.industry}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Select Engineer
            </label>
            <select
              value={selectedEngineer}
              onChange={(e) => setSelectedEngineer(e.target.value)}
              className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-purple-500"
              required
            >
              <option value="">Choose an engineer...</option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>
                  {engineer.full_name} ({engineer.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Assignment Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Special instructions, requirements, or notes for the engineer..."
              className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 resize-none"
              rows={3}
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedEngineer || loading}
              className="flex-1 px-4 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Assign Engineer
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default CampaignManagement;
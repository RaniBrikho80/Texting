import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Phone, Building2, User, Clock, CheckCircle2, 
  Play, Pause, XCircle, Settings, Eye, 
  FileText, Search, Download,
  UserPlus, MessageSquare, MoreHorizontal,
  Zap, Flag, Bell, AlertCircle, Filter, PhoneIncoming,
  Wrench
} from 'lucide-react';
import { useAuth } from '../../../lib/auth';
import { useNotifications } from '../../../components/NotificationSystem';
import { ConfigureAgentModal } from '../../../components/ConfigureAgentModal';

interface Receptionist {
  agent_id: string;
  organization_id: string;
  organization_name: string;
  agent_name: string;
  phone_number: string;
  configuration_status: string;
  assigned_prompt_engineer_id?: string;
  assigned_engineer_name?: string;
  assignment_notes?: string;
  assigned_at?: string;
  agent_configured: boolean;
  created_at: string;
  updated_at: string;
}

interface User {
  id: string;
  full_name: string;
  email: string;
  system_role: string;
}

const statusConfig = {
  draft: { color: 'slate', icon: FileText, label: 'Draft' },
  pending_review: { color: 'yellow', icon: Clock, label: 'Pending Review' },
  in_configuration: { color: 'blue', icon: Settings, label: 'In Configuration' },
  published: { color: 'green', icon: CheckCircle2, label: 'Published' },
  active: { color: 'purple', icon: Play, label: 'Active' },
  inactive: { color: 'orange', icon: Pause, label: 'Inactive' },
  archived: { color: 'red', icon: XCircle, label: 'Archived' }
};

const ReceptionistManagement: React.FC = () => {
  const { user, systemRole } = useAuth();
  const { addNotification } = useNotifications();
  const [receptionists, setReceptionists] = useState<Receptionist[]>([]);
  const [engineers, setEngineers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReceptionist, setSelectedReceptionist] = useState<Receptionist | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [receptionistToConfig, setReceptionistToConfig] = useState<Receptionist | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState('all');
  
  // Check if user can configure agents (master_admin or prompt_engineer)
  const canConfigureAgent = systemRole === 'master_admin' || systemRole === 'prompt_engineer';

  useEffect(() => {
    if (user) {
      fetchReceptionists();
      fetchEngineers();
    }
  }, [user]);

  const fetchReceptionists = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      // Fetch both assigned and unassigned receptionists
      const [assignedResponse, unassignedResponse] = await Promise.all([
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/all`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }),
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/unassigned`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
      ]);

      const allReceptionists: Receptionist[] = [];

      if (assignedResponse.ok) {
        const assignedData = await assignedResponse.json();
        allReceptionists.push(...(assignedData.receptionists || []));
      }

      if (unassignedResponse.ok) {
        const unassignedData = await unassignedResponse.json();
        allReceptionists.push(...(unassignedData.receptionists || []));
      }

      setReceptionists(allReceptionists);
    } catch (error) {
      console.error('Failed to fetch receptionists:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEngineers = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/engineers`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setEngineers(data.engineers || []);
      }
    } catch (error) {
      console.error('Failed to fetch engineers:', error);
    }
  };

  const assignEngineer = async (receptionistId: string, engineerId: string, notes: string) => {
    setAssignmentLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${receptionistId}/assign`, {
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

      if (response.ok) {
        const engineerName = engineers.find(e => e.id === engineerId)?.full_name || 'Unknown';
        addNotification({
          type: 'success',
          title: 'Engineer Assigned',
          message: `${engineerName} has been assigned to ${selectedReceptionist?.agent_name}`
        });
        
        await fetchReceptionists();
        setShowAssignModal(false);
        setSelectedReceptionist(null);
      } else {
        addNotification({
          type: 'error',
          title: 'Assignment Failed',
          message: 'Failed to assign prompt engineer to receptionist'
        });
      }
    } catch (error) {
      console.error('Failed to assign engineer:', error);
    } finally {
      setAssignmentLoading(false);
    }
  };

  const getReceptionistReadinessStatus = (receptionist: Receptionist) => {
    if (!receptionist.assigned_prompt_engineer_id) return 'unassigned';
    if (receptionist.configuration_status === 'published') return 'ready';
    if (receptionist.agent_configured) return 'configured';
    
    const assignedDate = receptionist.assigned_at ? new Date(receptionist.assigned_at) : null;
    if (assignedDate) {
      const daysSinceAssigned = (Date.now() - assignedDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceAssigned > 3) return 'overdue';
    }
    
    return 'pending';
  };

  const filteredReceptionists = receptionists.filter(receptionist => {
    const matchesSearch = receptionist.agent_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         receptionist.organization_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         receptionist.phone_number?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || receptionist.configuration_status === statusFilter;
    
    const readinessStatus = getReceptionistReadinessStatus(receptionist);
    const matchesReadiness = readinessFilter === 'all' || 
      (readinessFilter === 'pending' && ['pending', 'configured'].includes(readinessStatus)) ||
      (readinessFilter === 'ready' && readinessStatus === 'ready') ||
      (readinessFilter === 'overdue' && readinessStatus === 'overdue');
    
    return matchesSearch && matchesStatus && matchesReadiness;
  });

  const getStatusIcon = (status: string) => {
    const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.draft;
    const Icon = config.icon;
    return <Icon className={`w-4 h-4 text-${config.color}-400`} />;
  };

  const getProgressPercent = (receptionist: Receptionist) => {
    let progress = 0;
    if (receptionist.assigned_prompt_engineer_id) progress += 33;
    if (receptionist.agent_configured) progress += 33;
    if (receptionist.configuration_status === 'published') progress += 34;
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white">Receptionist Management</h2>
          <p className="text-slate-400 mt-1">Assign engineers, track progress, and manage AI receptionists</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-colors">
            <Download className="w-4 h-4" />
            Export Data
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Receptionists', value: receptionists.length, color: 'purple', icon: PhoneIncoming },
          { label: 'Pending Review', value: receptionists.filter(r => r.configuration_status === 'pending_review').length, color: 'yellow', icon: Clock },
          { label: 'Published', value: receptionists.filter(r => r.configuration_status === 'published').length, color: 'green', icon: CheckCircle2 },
          { label: 'Unassigned', value: receptionists.filter(r => !r.assigned_prompt_engineer_id).length, color: 'red', icon: AlertCircle }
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

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search receptionists, organizations, or phone numbers..."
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
          <option value="ready">Ready</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      <div className="bg-slate-800/30 backdrop-blur-xl rounded-xl border border-slate-700/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-900/50">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Receptionist</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Organization</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Phone Number</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Status</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Engineer</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Progress</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Created</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-slate-300">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredReceptionists.map((receptionist) => {
                const currentStatusConfig = statusConfig[receptionist.configuration_status as keyof typeof statusConfig] || statusConfig.draft;
                const progress = getProgressPercent(receptionist);
                
                return (
                  <motion.tr
                    key={receptionist.agent_id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-medium text-white">{receptionist.agent_name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span className="text-white">{receptionist.organization_name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-white font-mono text-sm">{receptionist.phone_number}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-${currentStatusConfig.color}-500/20 text-${currentStatusConfig.color}-300 text-sm`}>
                        {getStatusIcon(receptionist.configuration_status)}
                        {currentStatusConfig.label}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {receptionist.assigned_engineer_name ? (
                        <div>
                          <div className="font-medium text-white">{receptionist.assigned_engineer_name}</div>
                          {receptionist.assigned_at && (
                            <div className="text-xs text-slate-400">
                              Assigned {new Date(receptionist.assigned_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedReceptionist(receptionist);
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
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${progress}%` }}
                            className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                          />
                        </div>
                        <span className="text-sm text-slate-400 w-12">{progress}%</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-white">{new Date(receptionist.created_at).toLocaleDateString()}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {canConfigureAgent && (
                          <motion.button
                            onClick={() => {
                              setReceptionistToConfig(receptionist);
                              setShowConfigureModal(true);
                            }}
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.95 }}
                            className="p-2 hover:bg-purple-500/20 rounded-lg transition-colors text-purple-400 hover:text-purple-300"
                            title="Configure agent prompt & tools"
                          >
                            <Wrench className="w-4 h-4" />
                          </motion.button>
                        )}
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

      <AssignmentModal
        receptionist={selectedReceptionist}
        engineers={engineers}
        isOpen={showAssignModal}
        onClose={() => {
          setShowAssignModal(false);
          setSelectedReceptionist(null);
        }}
        onAssign={assignEngineer}
        loading={assignmentLoading}
      />
      
      {/* Configure Agent Modal */}
      {receptionistToConfig && (
        <ConfigureAgentModal
          isOpen={showConfigureModal}
          onClose={() => {
            setShowConfigureModal(false);
            setReceptionistToConfig(null);
          }}
          campaign={{
            id: receptionistToConfig.agent_id,
            name: receptionistToConfig.agent_name,
            organization: {
              id: receptionistToConfig.organization_id,
              name: receptionistToConfig.organization_name,
              industry: ''
            }
          }}
          entityType="receptionist"
          onSuccess={() => {
            setShowConfigureModal(false);
            setReceptionistToConfig(null);
            fetchReceptionists();
          }}
        />
      )}
    </div>
  );
};

const AssignmentModal: React.FC<{
  receptionist: Receptionist | null;
  engineers: User[];
  isOpen: boolean;
  onClose: () => void;
  onAssign: (receptionistId: string, engineerId: string, notes: string) => void;
  loading: boolean;
}> = ({ receptionist, engineers, isOpen, onClose, onAssign, loading }) => {
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (receptionist && selectedEngineer) {
      onAssign(receptionist.agent_id, selectedEngineer, notes);
    }
  };

  if (!isOpen || !receptionist) return null;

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
          <h4 className="text-slate-300 font-medium">{receptionist.agent_name}</h4>
          <p className="text-sm text-slate-400">{receptionist.organization_name} • {receptionist.phone_number}</p>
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

export default ReceptionistManagement;

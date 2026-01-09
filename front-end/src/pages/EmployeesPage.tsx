import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users2, Plus, ChevronDown, ChevronRight, Phone, MessageSquare, 
  Eye, Bot, UserCircle, Activity, CheckCircle2, Clock, Briefcase
} from 'lucide-react';
import { DashboardNav } from '../components/DashboardNav';
import { useOrganization } from '../lib/context';

interface EmployeeRole {
  id: string;
  role_name: string;
  role_code: string;
  category: string;
  is_management_role: boolean;
  description: string;
}

interface CurrentTask {
  id: string;
  task_name: string;
  status: string;
  progress_percent: number;
  progress_message: string;
}

interface AIEmployee {
  id: string;
  employee_code: string;
  display_name: string;
  custom_title: string | null;
  division: string | null;
  status: string;
  phone_number: string | null;
  avatar_url: string | null;
  worker_type: string;
  role: EmployeeRole | null;
  manager_id: string | null;
  current_task: CurrentTask | null;
  direct_reports: AIEmployee[];
  direct_report_count: number;
  tasks_completed: number;
  success_rate: number;
}

interface EmployeeStats {
  total_employees: number;
  active_employees: number;
  leaders: number;
  pending_tasks: number;
  completed_tasks: number;
}

export function EmployeesPage() {
  const { organization } = useOrganization();
  const [hierarchy, setHierarchy] = useState<AIEmployee[]>([]);
  const [stats, setStats] = useState<EmployeeStats | null>(null);
  const [roles, setRoles] = useState<EmployeeRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedLeaders, setExpandedLeaders] = useState<Set<string>>(new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (organization?.id) {
      fetchData();
    }
  }, [organization?.id]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const headers = {
        'Authorization': `Bearer ${token}`,
        'x-organization-id': organization?.id || ''
      };

      const [hierarchyRes, statsRes, rolesRes] = await Promise.all([
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/employees/hierarchy`, { headers }),
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/employees/stats/overview`, { headers }),
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/employees/roles`, { headers })
      ]);

      if (hierarchyRes.ok) {
        const data = await hierarchyRes.json();
        setHierarchy(data.hierarchy || []);
      }

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data.stats);
      }

      if (rolesRes.ok) {
        const data = await rolesRes.json();
        setRoles(data.roles || []);
      }
    } catch (error) {
      console.error('Failed to fetch employee data:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleLeaderExpanded = (leaderId: string) => {
    setExpandedLeaders(prev => {
      const next = new Set(prev);
      if (next.has(leaderId)) {
        next.delete(leaderId);
      } else {
        next.add(leaderId);
      }
      return next;
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-400 bg-green-500/10 border-green-500/30';
      case 'busy': return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
      case 'idle': return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
      case 'offline': return 'text-gray-400 bg-gray-500/10 border-gray-500/30';
      default: return 'text-gray-400 bg-gray-500/10 border-gray-500/30';
    }
  };

  const getWorkerIcon = (workerType: string) => {
    switch (workerType) {
      case 'ai_agent': return Bot;
      case 'humanoid_robot': return UserCircle;
      default: return Bot;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <DashboardNav />
      
      <main className="lg:ml-80 pt-20 lg:pt-8 px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
              <Users2 className="w-8 h-8 text-purple-400" />
              Our Workforce
            </h1>
            <p className="text-gray-400 mt-1">Autonomous AI Agents for Any Industry Tasks</p>
          </div>
          
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 
                     text-white font-medium rounded-xl shadow-lg shadow-purple-500/25
                     hover:shadow-purple-500/40 transition-all"
          >
            <Plus className="w-5 h-5" />
            Create New Agent
          </motion.button>
        </div>

        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
            <StatCard 
              label="Total Employees" 
              value={stats.total_employees} 
              icon={Users2}
              color="purple"
            />
            <StatCard 
              label="Active" 
              value={stats.active_employees} 
              icon={Activity}
              color="green"
            />
            <StatCard 
              label="Leaders" 
              value={stats.leaders} 
              icon={Briefcase}
              color="blue"
            />
            <StatCard 
              label="Pending Tasks" 
              value={stats.pending_tasks} 
              icon={Clock}
              color="amber"
            />
            <StatCard 
              label="Completed Tasks" 
              value={stats.completed_tasks} 
              icon={CheckCircle2}
              color="emerald"
            />
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full" />
          </div>
        ) : hierarchy.length === 0 ? (
          <EmptyState onCreateClick={() => setShowCreateModal(true)} />
        ) : (
          <div className="space-y-6">
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-6">
              <h2 className="text-xl font-semibold text-white mb-6">Leadership Team</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {hierarchy.map(leader => (
                  <LeaderCard 
                    key={leader.id}
                    employee={leader}
                    isExpanded={expandedLeaders.has(leader.id)}
                    onToggle={() => toggleLeaderExpanded(leader.id)}
                    getStatusColor={getStatusColor}
                    getWorkerIcon={getWorkerIcon}
                  />
                ))}
              </div>
            </div>

            <AnimatePresence>
              {hierarchy.map(leader => (
                expandedLeaders.has(leader.id) && leader.direct_reports.length > 0 && (
                  <motion.div
                    key={`subordinates-${leader.id}`}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="bg-slate-800/30 backdrop-blur-sm border border-slate-700/30 rounded-2xl p-6"
                  >
                    <h3 className="text-lg font-medium text-white mb-4">
                      Reporting to {leader.display_name}
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {leader.direct_reports.map(subordinate => (
                        <SubordinateCard 
                          key={subordinate.id}
                          employee={subordinate}
                          getStatusColor={getStatusColor}
                          getWorkerIcon={getWorkerIcon}
                        />
                      ))}
                    </div>
                  </motion.div>
                )
              ))}
            </AnimatePresence>
          </div>
        )}

        {showCreateModal && (
          <CreateEmployeeModal 
            roles={roles}
            leaders={hierarchy}
            onClose={() => setShowCreateModal(false)}
            onCreated={() => {
              setShowCreateModal(false);
              fetchData();
            }}
            organizationId={organization?.id || ''}
          />
        )}
      </main>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }: { 
  label: string; 
  value: number; 
  icon: React.ElementType;
  color: string;
}) {
  const colorClasses = {
    purple: 'from-purple-500/20 to-purple-600/10 border-purple-500/30 text-purple-400',
    green: 'from-green-500/20 to-green-600/10 border-green-500/30 text-green-400',
    blue: 'from-blue-500/20 to-blue-600/10 border-blue-500/30 text-blue-400',
    amber: 'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
    emerald: 'from-emerald-500/20 to-emerald-600/10 border-emerald-500/30 text-emerald-400'
  };

  return (
    <div className={`bg-gradient-to-br ${colorClasses[color as keyof typeof colorClasses]} 
                    border rounded-xl p-4`}>
      <div className="flex items-center gap-3">
        <Icon className="w-5 h-5" />
        <div>
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="text-sm text-gray-400">{label}</p>
        </div>
      </div>
    </div>
  );
}

function LeaderCard({ 
  employee, 
  isExpanded, 
  onToggle,
  getStatusColor,
  getWorkerIcon
}: { 
  employee: AIEmployee; 
  isExpanded: boolean;
  onToggle: () => void;
  getStatusColor: (status: string) => string;
  getWorkerIcon: (type: string) => React.ElementType;
}) {
  const WorkerIcon = getWorkerIcon(employee.worker_type);
  
  return (
    <motion.div 
      whileHover={{ y: -2 }}
      className="bg-slate-700/50 border border-slate-600/50 rounded-xl p-4 cursor-pointer"
      onClick={onToggle}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                      border border-purple-500/30 flex items-center justify-center">
          {employee.avatar_url ? (
            <img src={employee.avatar_url} alt={employee.display_name} className="w-full h-full rounded-xl object-cover" />
          ) : (
            <WorkerIcon className="w-6 h-6 text-purple-400" />
          )}
        </div>
        
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-white truncate">{employee.display_name}</h3>
          <p className="text-sm text-gray-400 truncate">
            {employee.custom_title || employee.role?.role_name || 'AI Agent'}
          </p>
          <div className="flex items-center gap-2 mt-2">
            <span className={`px-2 py-0.5 text-xs rounded-full border ${getStatusColor(employee.status)}`}>
              {employee.status}
            </span>
            {employee.direct_report_count > 0 && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/30">
                {employee.direct_report_count} agents
              </span>
            )}
          </div>
        </div>
        
        <div className="text-gray-400">
          {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
        </div>
      </div>

      {employee.current_task && (
        <div className="mt-4 pt-3 border-t border-slate-600/50">
          <p className="text-xs text-gray-400 mb-1">Current Task</p>
          <p className="text-sm text-white truncate">{employee.current_task.task_name}</p>
          <div className="mt-2 h-1.5 bg-slate-600 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full transition-all"
              style={{ width: `${employee.current_task.progress_percent}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">{employee.current_task.progress_percent}%</p>
        </div>
      )}
    </motion.div>
  );
}

function SubordinateCard({ 
  employee,
  getStatusColor,
  getWorkerIcon
}: { 
  employee: AIEmployee;
  getStatusColor: (status: string) => string;
  getWorkerIcon: (type: string) => React.ElementType;
}) {
  const WorkerIcon = getWorkerIcon(employee.worker_type);
  
  return (
    <div className="bg-slate-700/30 border border-slate-600/30 rounded-xl p-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500/20 to-cyan-500/20 
                      border border-blue-500/30 flex items-center justify-center">
          {employee.avatar_url ? (
            <img src={employee.avatar_url} alt={employee.display_name} className="w-full h-full rounded-lg object-cover" />
          ) : (
            <WorkerIcon className="w-5 h-5 text-blue-400" />
          )}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">{employee.employee_code}</span>
            <span className={`px-1.5 py-0.5 text-[10px] rounded border ${getStatusColor(employee.status)}`}>
              {employee.status}
            </span>
          </div>
          <h4 className="font-medium text-white truncate">{employee.display_name}</h4>
          <p className="text-sm text-gray-400 truncate">
            {employee.custom_title || employee.role?.role_name || 'AI Agent'}
          </p>
        </div>
      </div>

      {employee.current_task && (
        <div className="mt-3 pt-3 border-t border-slate-600/30">
          <p className="text-xs text-gray-400 mb-1">Current Task</p>
          <p className="text-sm text-white truncate">{employee.current_task.task_name}</p>
          <div className="mt-2 h-1 bg-slate-600 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition-all"
              style={{ width: `${employee.current_task.progress_percent}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 mt-3">
        {employee.phone_number && (
          <button className="p-1.5 text-gray-400 hover:text-white hover:bg-slate-600/50 rounded-lg transition-all">
            <Phone className="w-4 h-4" />
          </button>
        )}
        <button className="p-1.5 text-gray-400 hover:text-white hover:bg-slate-600/50 rounded-lg transition-all">
          <MessageSquare className="w-4 h-4" />
        </button>
        <button className="p-1.5 text-gray-400 hover:text-white hover:bg-slate-600/50 rounded-lg transition-all">
          <Eye className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function EmptyState({ onCreateClick }: { onCreateClick: () => void }) {
  return (
    <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-12 text-center">
      <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                    border border-purple-500/30 flex items-center justify-center mb-6">
        <Users2 className="w-10 h-10 text-purple-400" />
      </div>
      <h2 className="text-2xl font-semibold text-white mb-2">No AI Employees Yet</h2>
      <p className="text-gray-400 max-w-md mx-auto mb-6">
        Create your first AI employee to start building your autonomous workforce. 
        AI agents can handle calls, texts, research, and much more.
      </p>
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onCreateClick}
        className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 
                 text-white font-medium rounded-xl shadow-lg shadow-purple-500/25"
      >
        <Plus className="w-5 h-5" />
        Create Your First Agent
      </motion.button>
    </div>
  );
}

function CreateEmployeeModal({ 
  roles, 
  leaders,
  onClose, 
  onCreated,
  organizationId 
}: { 
  roles: EmployeeRole[];
  leaders: AIEmployee[];
  onClose: () => void;
  onCreated: () => void;
  organizationId: string;
}) {
  const [displayName, setDisplayName] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [division, setDivision] = useState('');
  const [managerId, setManagerId] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!displayName.trim()) return;
    
    setLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/employees`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'x-organization-id': organizationId
        },
        body: JSON.stringify({
          display_name: displayName,
          role_id: selectedRoleId || null,
          custom_title: customTitle || null,
          division: division || null,
          manager_id: managerId || null
        })
      });

      if (response.ok) {
        onCreated();
      }
    } catch (error) {
      console.error('Failed to create employee:', error);
    } finally {
      setLoading(false);
    }
  };

  const managementRoles = roles.filter(r => r.is_management_role);
  const workerRoles = roles.filter(r => !r.is_management_role);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl"
      >
        <div className="p-6 border-b border-slate-700/50">
          <h2 className="text-xl font-semibold text-white">Create New AI Employee</h2>
          <p className="text-sm text-gray-400 mt-1">Deploy a new AI agent to your workforce</p>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Display Name *</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Sarah Chen, Alpha-734"
              className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl
                       text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Role</label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl
                       text-white focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            >
              <option value="">Select a role...</option>
              <optgroup label="Management Roles">
                {managementRoles.map(role => (
                  <option key={role.id} value={role.id}>{role.role_name}</option>
                ))}
              </optgroup>
              <optgroup label="Worker Roles">
                {workerRoles.map(role => (
                  <option key={role.id} value={role.id}>{role.role_name}</option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Custom Title (Optional)</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g., Head of Finance Division"
              className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl
                       text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Division (Optional)</label>
            <input
              type="text"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              placeholder="e.g., Finance, Marketing, Operations"
              className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl
                       text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Reports To (Optional)</label>
            <select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl
                       text-white focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            >
              <option value="">No manager (Top-level)</option>
              {leaders.map(leader => (
                <option key={leader.id} value={leader.id}>
                  {leader.display_name} ({leader.employee_code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-6 border-t border-slate-700/50 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={loading || !displayName.trim()}
            className="px-6 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white 
                     font-medium rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Creating...' : 'Create Employee'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default EmployeesPage;

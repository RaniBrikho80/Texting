import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bell, DollarSign, TrendingUp, Phone, Megaphone, CreditCard, 
  Bot, Users, UserPlus, X, Loader2, AlertCircle, 
  ChevronDown, ChevronUp, Trash2, Plus, Shield
} from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useTheme } from '../contexts/ThemeContext';
import clsx from 'clsx';

interface AlertType {
  type: string;
  displayName: string;
  description: string;
  hasThreshold?: boolean;
  hasMilestones?: boolean;
  defaultThreshold?: number;
  defaultMilestones?: number[];
  thresholdUnit?: string;
  isEnabled?: boolean;
  deliveryMethod?: string;
  thresholdValue?: number;
  milestones?: number[];
  recipients?: Recipient[];
  id?: string;
}

interface Recipient {
  id: string;
  recipientType: 'user' | 'role';
  userId?: string;
  roleId?: string;
  user?: { id: string; email: string; full_name?: string; username?: string };
  role?: { id: string; name: string; slug: string };
}

interface User {
  id: string;
  email: string;
  full_name?: string;
  username?: string;
}

interface Role {
  id: string;
  name: string;
  slug: string;
}

const ALERT_ICONS: Record<string, React.ReactNode> = {
  low_balance: <DollarSign className="w-5 h-5" />,
  potential_deal: <TrendingUp className="w-5 h-5" />,
  call_transfer: <Phone className="w-5 h-5" />,
  campaign_milestones: <Megaphone className="w-5 h-5" />,
  campaign_started: <Megaphone className="w-5 h-5" />,
  card_charge_failed: <CreditCard className="w-5 h-5" />,
  card_data_missing: <CreditCard className="w-5 h-5" />,
  receptionist_live: <Bot className="w-5 h-5" />
};

interface MilestoneBarProps {
  milestones: number[];
  onMilestonesChange: (milestones: number[]) => void;
  theme: string;
}

function MilestoneBar({ milestones, onMilestonesChange, theme }: MilestoneBarProps) {
  const [newMilestone, setNewMilestone] = useState<string>('');
  
  const sortedMilestones = [...milestones].sort((a, b) => a - b);
  
  const handleAddMilestone = () => {
    const value = parseInt(newMilestone);
    if (isNaN(value) || value < 1 || value > 100) return;
    if (milestones.includes(value)) return;
    
    const updated = [...milestones, value].sort((a, b) => a - b);
    onMilestonesChange(updated);
    setNewMilestone('');
  };
  
  const handleRemoveMilestone = (milestone: number) => {
    if (milestones.length <= 1) return;
    const updated = milestones.filter(m => m !== milestone);
    onMilestonesChange(updated);
  };

  return (
    <div className="space-y-4">
      <div className="relative h-12 mt-4 mb-8">
        <div className={clsx(
          "absolute top-1/2 -translate-y-1/2 left-0 right-0 h-2 rounded-full",
          theme === 'dark' ? 'bg-gray-700' : 'bg-gray-200'
        )} />
        
        <div 
          className="absolute top-1/2 -translate-y-1/2 left-0 h-2 rounded-full bg-gradient-to-r from-purple-500 to-cyan-400"
          style={{ width: '100%', opacity: 0.3 }}
        />
        
        {sortedMilestones.map((milestone) => {
          const canRemove = milestones.length > 1;
          return (
          <div
            key={milestone}
            className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center"
            style={{ left: `${milestone}%`, transform: 'translateX(-50%) translateY(-50%)' }}
          >
            <button
              onClick={() => handleRemoveMilestone(milestone)}
              disabled={!canRemove}
              className={clsx(
                "w-5 h-5 rounded-full border-2 transition-all",
                canRemove && "hover:scale-110",
                milestone === 100 
                  ? 'bg-green-500 border-green-400' 
                  : 'bg-purple-500 border-purple-400',
                canRemove ? "hover:bg-red-500 hover:border-red-400" : "opacity-60 cursor-not-allowed",
                "group"
              )}
              title={canRemove ? `Remove ${milestone}% milestone` : 'At least one milestone required'}
            >
              <X className={clsx(
                "w-3 h-3 text-white mx-auto",
                canRemove ? "opacity-0 group-hover:opacity-100" : "opacity-0"
              )} />
            </button>
            <span className={clsx(
              "text-xs mt-2 font-medium",
              theme === 'dark' ? 'text-gray-300' : 'text-gray-600'
            )}>
              {milestone}%
            </span>
          </div>
          );
        })}
      </div>
      
      <div className="flex items-center gap-3 mt-6">
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="1"
            max="100"
            value={newMilestone}
            onChange={(e) => setNewMilestone(e.target.value)}
            placeholder="Add %"
            className={clsx(
              "w-20 px-3 py-1.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500",
              theme === 'dark' 
                ? 'bg-gray-800 border-gray-600 text-white placeholder-gray-500' 
                : 'bg-white border-gray-300 placeholder-gray-400'
            )}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddMilestone();
              }
            }}
          />
          <button
            onClick={handleAddMilestone}
            disabled={!newMilestone || parseInt(newMilestone) < 1 || parseInt(newMilestone) > 100 || milestones.includes(parseInt(newMilestone))}
            className={clsx(
              "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1",
              "bg-purple-500 hover:bg-purple-600 text-white",
              "disabled:opacity-50 disabled:cursor-not-allowed"
            )}
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        
        <span className={clsx(
          "text-xs",
          theme === 'dark' ? 'text-gray-500' : 'text-gray-400'
        )}>
          Click a point to remove it
        </span>
      </div>
    </div>
  );
}

export function NotificationSettings() {
  const { organization } = useOrganization();
  const { theme } = useTheme();
  const [settings, setSettings] = useState<AlertType[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedAlert, setExpandedAlert] = useState<string | null>(null);
  const [showAddRecipientModal, setShowAddRecipientModal] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loadingUsersRoles, setLoadingUsersRoles] = useState(false);

  const fetchSettings = useCallback(async () => {
    if (!organization?.id) return;

    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/v1/notifications/organization-settings/settings', {
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organization.id
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch notification settings');
      }

      const data = await response.json();
      if (data.success) {
        setSettings(data.settings || []);
      }
    } catch (err) {
      console.error('Error fetching notification settings:', err);
      setError('Failed to load notification settings');
    } finally {
      setLoading(false);
    }
  }, [organization?.id]);

  const fetchUsersAndRoles = useCallback(async () => {
    if (!organization?.id) return;

    try {
      setLoadingUsersRoles(true);
      const response = await fetch('/api/v1/notifications/organization-settings/users-and-roles', {
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organization.id
        },
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setUsers(data.users || []);
          setRoles(data.roles || []);
        }
      }
    } catch (err) {
      console.error('Error fetching users and roles:', err);
    } finally {
      setLoadingUsersRoles(false);
    }
  }, [organization?.id]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSetting = async (alertType: string, updates: Partial<AlertType>) => {
    if (!organization?.id) return;

    try {
      setSaving(alertType);

      const response = await fetch(`/api/v1/notifications/organization-settings/settings/${alertType}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organization.id
        },
        credentials: 'include',
        body: JSON.stringify(updates)
      });

      if (!response.ok) {
        throw new Error('Failed to update setting');
      }

      setSettings(prev => prev.map(s => 
        s.type === alertType ? { ...s, ...updates } : s
      ));
    } catch (err) {
      console.error('Error updating setting:', err);
      setError('Failed to update setting');
    } finally {
      setSaving(null);
    }
  };

  const addRecipient = async (settingId: string, recipientType: 'user' | 'role', recipientId: string) => {
    if (!organization?.id) return;

    try {
      const response = await fetch(`/api/v1/notifications/organization-settings/settings/${settingId}/recipients`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organization.id
        },
        credentials: 'include',
        body: JSON.stringify({ recipientType, recipientId })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to add recipient');
      }

      await fetchSettings();
      setShowAddRecipientModal(null);
    } catch (err: any) {
      console.error('Error adding recipient:', err);
      setError(err.message || 'Failed to add recipient');
    }
  };

  const removeRecipient = async (recipientId: string) => {
    if (!organization?.id) return;

    try {
      const response = await fetch(`/api/v1/notifications/organization-settings/recipients/${recipientId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': organization.id
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to remove recipient');
      }

      await fetchSettings();
    } catch (err) {
      console.error('Error removing recipient:', err);
      setError('Failed to remove recipient');
    }
  };

  const toggleExpand = (alertType: string) => {
    setExpandedAlert(prev => prev === alertType ? null : alertType);
  };

  const openAddRecipientModal = (settingId: string) => {
    setShowAddRecipientModal(settingId);
    fetchUsersAndRoles();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <div className={clsx(
      "space-y-6 p-6",
      theme === 'dark' ? 'text-white' : 'text-gray-900'
    )}>
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Bell className="w-6 h-6 text-purple-500" />
            Notification Settings
          </h2>
          <p className={clsx(
            "mt-1 text-sm",
            theme === 'dark' ? 'text-gray-400' : 'text-gray-600'
          )}>
            Configure alerts for important business events
          </p>
        </div>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400"
        >
          <AlertCircle className="w-5 h-5" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      <div className="space-y-4">
        {settings.map((alert) => (
          <motion.div
            key={alert.type}
            layout
            className={clsx(
              "rounded-xl border overflow-hidden",
              theme === 'dark' 
                ? 'bg-gray-800/50 border-gray-700/50' 
                : 'bg-white border-gray-200'
            )}
          >
            <div 
              className={clsx(
                "p-4 flex items-center justify-between cursor-pointer transition-colors",
                theme === 'dark' ? 'hover:bg-gray-700/30' : 'hover:bg-gray-50'
              )}
              onClick={() => toggleExpand(alert.type)}
            >
              <div className="flex items-center gap-4">
                <div className={clsx(
                  "p-2 rounded-lg",
                  alert.isEnabled 
                    ? 'bg-purple-500/20 text-purple-400' 
                    : theme === 'dark' ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-500'
                )}>
                  {ALERT_ICONS[alert.type] || <Bell className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-medium">{alert.displayName}</h3>
                  <p className={clsx(
                    "text-sm",
                    theme === 'dark' ? 'text-gray-400' : 'text-gray-600'
                  )}>
                    {alert.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {alert.recipients && alert.recipients.length > 0 && (
                  <div className="flex items-center gap-1 text-sm text-gray-500">
                    <Users className="w-4 h-4" />
                    <span>{alert.recipients.length}</span>
                  </div>
                )}
                
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateSetting(alert.type, { isEnabled: !alert.isEnabled });
                  }}
                  disabled={saving === alert.type}
                  className={clsx(
                    "relative w-12 h-6 rounded-full transition-colors",
                    alert.isEnabled ? 'bg-purple-500' : theme === 'dark' ? 'bg-gray-600' : 'bg-gray-300'
                  )}
                >
                  {saving === alert.type ? (
                    <Loader2 className="w-4 h-4 absolute top-1 left-1 animate-spin text-white" />
                  ) : (
                    <motion.div
                      layout
                      className={clsx(
                        "absolute top-1 w-4 h-4 rounded-full bg-white shadow",
                        alert.isEnabled ? 'right-1' : 'left-1'
                      )}
                    />
                  )}
                </button>

                {expandedAlert === alert.type ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </div>
            </div>

            <AnimatePresence>
              {expandedAlert === alert.type && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className={clsx(
                    "p-4 border-t space-y-4",
                    theme === 'dark' ? 'border-gray-700/50 bg-gray-900/30' : 'border-gray-200 bg-gray-50'
                  )}>
                    {alert.hasThreshold && (
                      <div className="flex items-center gap-4">
                        <label className="text-sm font-medium">Threshold:</label>
                        <div className="flex items-center gap-2">
                          {alert.thresholdUnit === 'dollars' && <span>$</span>}
                          <input
                            type="number"
                            value={alert.thresholdValue || alert.defaultThreshold || 0}
                            onChange={(e) => updateSetting(alert.type, { 
                              thresholdValue: parseFloat(e.target.value) 
                            })}
                            className={clsx(
                              "w-24 px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-purple-500",
                              theme === 'dark' 
                                ? 'bg-gray-800 border-gray-600 text-white' 
                                : 'bg-white border-gray-300'
                            )}
                          />
                          {alert.thresholdUnit === 'percent' && <span>%</span>}
                        </div>
                      </div>
                    )}
                    
                    {alert.hasMilestones && (
                      <div className="space-y-2">
                        <label className="text-sm font-medium block">Campaign Progress Milestones:</label>
                        <p className={clsx(
                          "text-xs",
                          theme === 'dark' ? 'text-gray-400' : 'text-gray-500'
                        )}>
                          Set milestone percentages at which you'd like to receive notifications
                        </p>
                        <MilestoneBar
                          milestones={alert.milestones || alert.defaultMilestones || [25, 50, 75, 90, 100]}
                          onMilestonesChange={(milestones) => updateSetting(alert.type, { milestones })}
                          theme={theme}
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-4">
                      <label className="text-sm font-medium">Delivery Method:</label>
                      <select
                        value={alert.deliveryMethod || 'both'}
                        onChange={(e) => updateSetting(alert.type, { deliveryMethod: e.target.value })}
                        className={clsx(
                          "px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-purple-500",
                          theme === 'dark' 
                            ? 'bg-gray-800 border-gray-600 text-white' 
                            : 'bg-white border-gray-300'
                        )}
                      >
                        <option value="email">Email Only</option>
                        <option value="sms">SMS Only</option>
                        <option value="both">Email & SMS</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          Recipients
                        </label>
                        <button
                          onClick={() => openAddRecipientModal(alert.id || '')}
                          className="flex items-center gap-1 text-sm text-purple-400 hover:text-purple-300"
                        >
                          <Plus className="w-4 h-4" />
                          Add
                        </button>
                      </div>

                      {alert.recipients && alert.recipients.length > 0 ? (
                        <div className="space-y-2">
                          {alert.recipients.map((recipient) => (
                            <div
                              key={recipient.id}
                              className={clsx(
                                "flex items-center justify-between p-2 rounded-lg",
                                theme === 'dark' ? 'bg-gray-800' : 'bg-white border border-gray-200'
                              )}
                            >
                              <div className="flex items-center gap-2">
                                {recipient.recipientType === 'user' ? (
                                  <>
                                    <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center">
                                      <span className="text-xs text-purple-400">
                                        {recipient.user?.full_name?.[0] || recipient.user?.email?.[0] || '?'}
                                      </span>
                                    </div>
                                    <div>
                                      <p className="text-sm font-medium">
                                        {recipient.user?.full_name || recipient.user?.username || 'Unknown User'}
                                      </p>
                                      <p className="text-xs text-gray-500">{recipient.user?.email}</p>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                                      <Shield className="w-4 h-4 text-blue-400" />
                                    </div>
                                    <div>
                                      <p className="text-sm font-medium">{recipient.role?.name}</p>
                                      <p className="text-xs text-gray-500">Role</p>
                                    </div>
                                  </>
                                )}
                              </div>
                              <button
                                onClick={() => removeRecipient(recipient.id)}
                                className="p-1 text-gray-400 hover:text-red-400 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500 italic">
                          No recipients configured. Add users or roles to receive this alert.
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {showAddRecipientModal && (
          <AddRecipientModal
            settingId={showAddRecipientModal}
            users={users}
            roles={roles}
            loading={loadingUsersRoles}
            onClose={() => setShowAddRecipientModal(null)}
            onAdd={addRecipient}
            theme={theme}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface AddRecipientModalProps {
  settingId: string;
  users: User[];
  roles: Role[];
  loading: boolean;
  onClose: () => void;
  onAdd: (settingId: string, recipientType: 'user' | 'role', recipientId: string) => void;
  theme: string;
}

function AddRecipientModal({ settingId, users, roles, loading, onClose, onAdd, theme }: AddRecipientModalProps) {
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredUsers = users.filter(u => 
    u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.username?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredRoles = roles.filter(r =>
    r.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className={clsx(
          "w-full max-w-md rounded-xl shadow-2xl overflow-hidden",
          theme === 'dark' ? 'bg-gray-800' : 'bg-white'
        )}
      >
        <div className={clsx(
          "p-4 border-b flex items-center justify-between",
          theme === 'dark' ? 'border-gray-700' : 'border-gray-200'
        )}>
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-purple-500" />
            Add Recipient
          </h3>
          <button onClick={onClose} className="p-1 hover:bg-gray-700/50 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={clsx(
          "flex border-b",
          theme === 'dark' ? 'border-gray-700' : 'border-gray-200'
        )}>
          <button
            onClick={() => setTab('users')}
            className={clsx(
              "flex-1 py-3 text-sm font-medium transition-colors",
              tab === 'users' 
                ? 'text-purple-400 border-b-2 border-purple-500' 
                : 'text-gray-400 hover:text-gray-300'
            )}
          >
            Users
          </button>
          <button
            onClick={() => setTab('roles')}
            className={clsx(
              "flex-1 py-3 text-sm font-medium transition-colors",
              tab === 'roles' 
                ? 'text-purple-400 border-b-2 border-purple-500' 
                : 'text-gray-400 hover:text-gray-300'
            )}
          >
            Roles
          </button>
        </div>

        <div className="p-4">
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={clsx(
              "w-full px-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-purple-500 mb-4",
              theme === 'dark' 
                ? 'bg-gray-900 border-gray-600 text-white placeholder-gray-500' 
                : 'bg-gray-50 border-gray-300 placeholder-gray-400'
            )}
          />

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2">
              {tab === 'users' ? (
                filteredUsers.length > 0 ? (
                  filteredUsers.map(user => (
                    <button
                      key={user.id}
                      onClick={() => onAdd(settingId, 'user', user.id)}
                      className={clsx(
                        "w-full p-3 rounded-lg flex items-center gap-3 transition-colors text-left",
                        theme === 'dark' 
                          ? 'hover:bg-gray-700' 
                          : 'hover:bg-gray-100'
                      )}
                    >
                      <div className="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center">
                        <span className="text-sm text-purple-400">
                          {user.full_name?.[0] || user.email?.[0] || '?'}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium">{user.full_name || user.username || 'Unknown User'}</p>
                        <p className="text-sm text-gray-500">{user.email}</p>
                      </div>
                    </button>
                  ))
                ) : (
                  <p className="text-center text-gray-500 py-4">No users found</p>
                )
              ) : (
                filteredRoles.length > 0 ? (
                  filteredRoles.map(role => (
                    <button
                      key={role.id}
                      onClick={() => onAdd(settingId, 'role', role.id)}
                      className={clsx(
                        "w-full p-3 rounded-lg flex items-center gap-3 transition-colors text-left",
                        theme === 'dark' 
                          ? 'hover:bg-gray-700' 
                          : 'hover:bg-gray-100'
                      )}
                    >
                      <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <Shield className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <p className="font-medium">{role.name}</p>
                        <p className="text-sm text-gray-500">All users with this role</p>
                      </div>
                    </button>
                  ))
                ) : (
                  <p className="text-center text-gray-500 py-4">No roles found</p>
                )
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default NotificationSettings;

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Plus,
  Mail,
  Key,
  Loader2,
  CheckCircle2,
  Search,
  Shield,
  X,
  Building2,
  Pencil,
  Phone
} from 'lucide-react';
import { fetchWithAuth } from '../../../lib/fetchWithAuth';
import { useNotifications } from '../../../components/NotificationSystem';
import { ManageOrganizationsModal } from '../../../components/ManageOrganizationsModal';
import { PasswordResetModal } from '../../../components/PasswordResetModal';

interface SystemRole {
  role_name: string;
  assigned_at: string;
  assigned_by?: string | null;
}

interface OrganizationMembership {
  organization_id: string;
  organization_name: string;
  organization_status: string;
  role_id: string;
  role_name: string;
  role_slug: string;
  is_active: boolean;
  joined_at: string;
}

interface User {
  id: string;
  email: string;
  full_name: string;
  phone_number?: string | null;
  created_at: string;
  system_role: string | null; // Legacy role
  system_roles?: SystemRole[]; // New multi-role system
  organization_memberships?: OrganizationMembership[];
}

interface RoleDefinition {
  name: string;
  label: string;
  description: string;
  color: string;
}

const SYSTEM_ROLES: RoleDefinition[] = [
  { 
    name: 'prompt_engineer', 
    label: 'Prompt Engineer', 
    description: 'Can engineer AI agent prompts',
    color: 'indigo'
  },
  { 
    name: 'support_agent', 
    label: 'Support Agent', 
    description: 'Can access staff support interface',
    color: 'blue'
  },
  { 
    name: 'client_portal_admin', 
    label: 'Client Portal Admin', 
    description: 'Can access client success portal',
    color: 'purple'
  },
  { 
    name: 'master_admin', 
    label: 'Master Admin', 
    description: 'Full system access',
    color: 'red'
  },
  { 
    name: 'admin', 
    label: 'Admin', 
    description: 'Administrative access',
    color: 'orange'
  },
  { 
    name: 'developer', 
    label: 'Developer', 
    description: 'Developer access',
    color: 'green'
  },
  { 
    name: 'beta_tester', 
    label: 'Beta Tester', 
    description: 'Beta program participant',
    color: 'yellow'
  },
  { 
    name: 'user', 
    label: 'User', 
    description: 'Standard user',
    color: 'slate'
  }
];

const getRoleColor = (roleName: string): string => {
  const role = SYSTEM_ROLES.find(r => r.name === roleName);
  return role?.color || 'slate';
};

const RoleBadge: React.FC<{ roleName: string }> = ({ roleName }) => {
  const color = getRoleColor(roleName);
  const role = SYSTEM_ROLES.find(r => r.name === roleName);
  const label = role?.label || roleName;

  const colorClasses = {
    indigo: 'bg-indigo-500/20 border-indigo-500/30 text-indigo-300',
    blue: 'bg-blue-500/20 border-blue-500/30 text-blue-300',
    purple: 'bg-purple-500/20 border-purple-500/30 text-purple-300',
    red: 'bg-red-500/20 border-red-500/30 text-red-300',
    orange: 'bg-orange-500/20 border-orange-500/30 text-orange-300',
    green: 'bg-green-500/20 border-green-500/30 text-green-300',
    yellow: 'bg-yellow-500/20 border-yellow-500/30 text-yellow-300',
    slate: 'bg-slate-500/20 border-slate-500/30 text-slate-300'
  };

  return (
    <div className={`px-3 py-1 border rounded-lg ${colorClasses[color as keyof typeof colorClasses] || colorClasses.slate}`}>
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
};

interface RoleManagementModalProps {
  user: User;
  onClose: () => void;
  onSave: () => void;
}

interface EmailEditModalProps {
  user: User;
  onClose: () => void;
  onSave: () => void;
}

const EmailEditModal: React.FC<EmailEditModalProps> = ({ user, onClose, onSave }) => {
  const { addNotification } = useNotifications();
  const [newEmail, setNewEmail] = useState(user.email);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!newEmail || newEmail === user.email) {
      onClose();
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      addNotification({
        type: 'error',
        title: 'Invalid Email',
        message: 'Please enter a valid email address',
        duration: 5000
      });
      return;
    }

    try {
      setSaving(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/${user.id}/email`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ email: newEmail })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: 'Email updated successfully',
          duration: 5000
        });
        onSave();
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.message || 'Failed to update email');
      }
    } catch (error) {
      console.error('Error updating email:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to update email',
        duration: 5000
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={() => !saving && onClose()}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
      >
        <div className="p-6 border-b border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                  <Mail className="w-6 h-6 text-emerald-400" />
                </div>
                Edit Email Address
              </h3>
              <p className="text-slate-400 mt-2">
                {user.full_name}
              </p>
            </div>
            <button
              onClick={onClose}
              disabled={saving}
              className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>
        </div>

        <div className="p-6">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Current Email
            </label>
            <p className="text-slate-500 text-sm mb-4">{user.email}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              New Email Address
            </label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Enter new email address"
              disabled={saving}
              className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            />
            <p className="text-xs text-slate-500 mt-2">
              No email verification will be required.
            </p>
          </div>
        </div>

        <div className="p-6 border-t border-slate-700 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !newEmail || newEmail === user.email}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Save Email
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

const RoleManagementModal: React.FC<RoleManagementModalProps> = ({ user, onClose, onSave }) => {
  const { addNotification } = useNotifications();
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadUserRoles();
  }, [user.id]);

  const loadUserRoles = async () => {
    try {
      setLoading(true);
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/${user.id}/system-roles`
      );

      if (response.ok) {
        const data = await response.json();
        const roles = new Set<string>(data.roles.map((r: SystemRole) => r.role_name));
        setSelectedRoles(roles);
      } else {
        throw new Error('Failed to load user roles');
      }
    } catch (error) {
      console.error('Error loading user roles:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'Failed to load user roles',
        duration: 5000
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleRole = (roleName: string) => {
    const newRoles = new Set(selectedRoles);
    if (newRoles.has(roleName)) {
      newRoles.delete(roleName);
    } else {
      newRoles.add(roleName);
    }
    setSelectedRoles(newRoles);
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/${user.id}/system-roles`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            roles: Array.from(selectedRoles)
          })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: 'User roles updated successfully',
          duration: 5000
        });
        onSave();
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update roles');
      }
    } catch (error) {
      console.error('Error updating roles:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to update roles',
        duration: 5000
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={() => !saving && onClose()}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
      >
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-700 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-500/20 rounded-lg flex items-center justify-center">
                  <Shield className="w-6 h-6 text-indigo-400" />
                </div>
                Manage System Roles
              </h3>
              <p className="text-slate-400 mt-2">
                {user.full_name} ({user.email})
              </p>
            </div>
            <button
              onClick={onClose}
              disabled={saving}
              className="p-2 hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
            </div>
          ) : (
            <div className="space-y-3">
              {SYSTEM_ROLES.map((role) => {
                const isSelected = selectedRoles.has(role.name);
                const color = getRoleColor(role.name);

                return (
                  <motion.div
                    key={role.name}
                    whileHover={{ scale: 1.01 }}
                    className={`p-4 border rounded-xl cursor-pointer transition-all ${
                      isSelected
                        ? `border-${color}-500/50 bg-${color}-500/10`
                        : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
                    }`}
                    onClick={() => !saving && toggleRole(role.name)}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 mt-1">
                        <div
                          className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                            isSelected
                              ? `border-${color}-500 bg-${color}-500`
                              : 'border-slate-600 bg-slate-800'
                          }`}
                        >
                          {isSelected && (
                            <CheckCircle2 className="w-3 h-3 text-white" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-white font-medium">{role.label}</h4>
                        <p className="text-sm text-slate-400 mt-1">{role.description}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-6 border-t border-slate-700 flex gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

const SystemUsersManager: React.FC = () => {
  const { addNotification } = useNotifications();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [managingOrgsUser, setManagingOrgsUser] = useState<User | null>(null);
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [showPasswordResetModal, setShowPasswordResetModal] = useState(false);
  const [editingEmailUser, setEditingEmailUser] = useState<User | null>(null);
  const [editingPhoneUser, setEditingPhoneUser] = useState<User | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    email: '',
    full_name: '',
    password: ''
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      
      // Fetch all users with system roles and organization memberships
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/admin/users?limit=100`
      );

      if (response.ok) {
        const data = await response.json();
        setUsers(data.data || []);
      } else {
        throw new Error('Failed to load users');
      }
    } catch (error) {
      console.error('Error loading users:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'Failed to load users',
        duration: 5000
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email || !formData.full_name || !formData.password) {
      addNotification({
        type: 'error',
        title: 'Validation Error',
        message: 'All fields are required',
        duration: 5000
      });
      return;
    }

    try {
      setCreating(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            ...formData,
            system_role: 'user' // Default role
          })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: 'User account created successfully',
          duration: 5000
        });

        // Reset form and close modal
        setFormData({ email: '', full_name: '', password: '' });
        setShowCreateModal(false);

        // Reload users list
        await loadUsers();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create user');
      }
    } catch (error) {
      console.error('Error creating user:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to create user',
        duration: 5000
      });
    } finally {
      setCreating(false);
    }
  };

  const handlePasswordReset = async (newPassword: string) => {
    if (!resettingUser) return;

    try {
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${resettingUser.id}/admin-reset-password`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ newPassword })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: `Password reset successfully for ${resettingUser.full_name}`,
          duration: 5000
        });

        setShowPasswordResetModal(false);
        setResettingUser(null);
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to reset password');
      }
    } catch (error) {
      console.error('Error resetting password:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to reset password',
        duration: 5000
      });
      throw error;
    }
  };

  const handleSavePhone = async () => {
    if (!editingPhoneUser) return;

    try {
      setSavingPhone(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${editingPhoneUser.id}/phone`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ phone_number: phoneNumber || null })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: `Phone number updated for ${editingPhoneUser.full_name}`,
          duration: 5000
        });

        setUsers(users.map(u => 
          u.id === editingPhoneUser.id 
            ? { ...u, phone_number: phoneNumber || null }
            : u
        ));

        setEditingPhoneUser(null);
        setPhoneNumber('');
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update phone number');
      }
    } catch (error) {
      console.error('Error updating phone:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to update phone number',
        duration: 5000
      });
    } finally {
      setSavingPhone(false);
    }
  };

  const getUserRoles = (user: User): string[] => {
    if (user.system_roles && user.system_roles.length > 0) {
      return user.system_roles.map(r => r.role_name);
    }
    if (user.system_role) {
      return [user.system_role];
    }
    return [];
  };

  const filteredUsers = users.filter(user =>
    (user.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (user.full_name || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white flex items-center gap-3">
            <Users className="w-8 h-8 text-indigo-400" />
            System Users
          </h2>
          <p className="text-slate-400 mt-2">Manage user accounts and system roles</p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-medium transition-all"
        >
          <Plus className="w-5 h-5" />
          Create User Account
        </motion.button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search by name or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
        />
      </div>

      {/* Users List */}
      {loading ? (
        <div className="grid gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="p-6 bg-slate-800/50 rounded-xl border border-slate-700 animate-pulse"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-slate-700 rounded-full" />
                <div className="flex-1 space-y-3">
                  <div className="h-5 bg-slate-700 rounded w-1/3" />
                  <div className="h-4 bg-slate-700 rounded w-1/2" />
                  <div className="flex gap-2">
                    <div className="h-8 bg-slate-700 rounded w-24" />
                    <div className="h-8 bg-slate-700 rounded w-28" />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <div className="h-6 bg-slate-700 rounded w-32" />
                    <div className="h-6 bg-slate-700 rounded w-36" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="h-10 w-32 bg-slate-700 rounded-lg" />
                  <div className="h-10 w-40 bg-slate-700 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredUsers.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12 bg-slate-800/50 rounded-xl border border-slate-700"
        >
          <Users className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">No Users Found</h3>
          <p className="text-slate-400 mb-6">
            {searchQuery ? 'No users match your search' : 'Create your first user account to get started'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors"
            >
              Create User Account
            </button>
          )}
        </motion.div>
      ) : (
        <div className="grid gap-4">
          <AnimatePresence>
            {filteredUsers.map((user) => {
              const roles = getUserRoles(user);
              
              return (
                <motion.div
                  key={user.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="p-6 bg-slate-800/50 backdrop-blur-sm rounded-xl border border-slate-700 hover:border-indigo-500/50 transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-full flex items-center justify-center flex-shrink-0">
                        <Users className="w-6 h-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-semibold text-white">{user.full_name}</h3>
                        <p className="text-sm text-slate-400 flex items-center gap-2 mt-1">
                          <Mail className="w-4 h-4" />
                          {user.email}
                          <button
                            onClick={() => setEditingEmailUser(user)}
                            className="p-1.5 bg-slate-700/50 hover:bg-emerald-600/20 border border-slate-600 hover:border-emerald-500/50 rounded-md transition-all ml-2 group"
                            title="Edit Email"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400" />
                          </button>
                        </p>
                        
                        {/* System Roles */}
                        <div className="space-y-2 mt-3">
                          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">System Roles</p>
                          <div className="flex flex-wrap gap-2">
                            {roles.length > 0 ? (
                              roles.map(role => (
                                <RoleBadge key={role} roleName={role} />
                              ))
                            ) : (
                              <div className="px-3 py-1 bg-slate-700/50 border border-slate-600 rounded-lg">
                                <span className="text-xs text-slate-400">No system roles</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Organization Memberships */}
                        <div className="space-y-2 mt-4">
                          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Organizations</p>
                          <div className="flex flex-wrap gap-2">
                            {user.organization_memberships && user.organization_memberships.length > 0 ? (
                              user.organization_memberships.map(org => (
                                <div
                                  key={org.organization_id}
                                  className="px-3 py-1 bg-purple-500/20 border border-purple-500/30 text-purple-300 rounded-lg"
                                  title={org.role_name}
                                >
                                  <span className="text-xs font-medium">{org.organization_name}</span>
                                </div>
                              ))
                            ) : (
                              <div className="px-3 py-1 bg-slate-700/50 border border-slate-600 rounded-lg">
                                <span className="text-xs text-slate-400">No organizations</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="flex flex-col gap-2">
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setEditingUser(user)}
                          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                          <Shield className="w-4 h-4" />
                          System Roles
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setManagingOrgsUser(user)}
                          className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                          <Building2 className="w-4 h-4" />
                          Organizations
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => {
                            setResettingUser(user);
                            setShowPasswordResetModal(true);
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                          title="Reset Password"
                        >
                          <Key className="w-4 h-4" />
                          Reset Password
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => {
                            setEditingPhoneUser(user);
                            setPhoneNumber(user.phone_number || '');
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors"
                          title="Set Phone Number"
                        >
                          <Phone className="w-4 h-4" />
                          {user.phone_number ? 'Edit Phone' : 'Set Phone'}
                        </motion.button>
                      </div>
                      <p className="text-xs text-slate-500">
                        Created {new Date(user.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Create User Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => !creating && setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-700">
                <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-500/20 rounded-lg flex items-center justify-center">
                    <Plus className="w-6 h-6 text-indigo-400" />
                  </div>
                  Create User Account
                </h3>
                <p className="text-slate-400 mt-2">Add a new system user</p>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleCreateUser} className="p-6 space-y-4">
                {/* Full Name */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    placeholder="Enter full name"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="user@example.com"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Password
                  </label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Create a secure password"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                  <p className="text-xs text-slate-500 mt-2">Minimum 6 characters</p>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    disabled={creating}
                    className="flex-1 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {creating ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Create Account
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Role Management Modal */}
      <AnimatePresence>
        {editingUser && (
          <RoleManagementModal
            user={editingUser}
            onClose={() => setEditingUser(null)}
            onSave={loadUsers}
          />
        )}
      </AnimatePresence>

      {/* Manage Organizations Modal */}
      {managingOrgsUser && (
        <ManageOrganizationsModal
          isOpen={!!managingOrgsUser}
          onClose={() => setManagingOrgsUser(null)}
          user={{
            ...managingOrgsUser,
            organization_memberships: managingOrgsUser.organization_memberships || []
          }}
          onUpdate={loadUsers}
        />
      )}

      {/* Password Reset Modal */}
      {resettingUser && (
        <PasswordResetModal
          isOpen={showPasswordResetModal}
          onClose={() => {
            setShowPasswordResetModal(false);
            setResettingUser(null);
          }}
          onConfirm={handlePasswordReset}
          userEmail={resettingUser.email}
          userName={resettingUser.full_name || resettingUser.email}
        />
      )}

      {/* Email Edit Modal */}
      <AnimatePresence>
        {editingEmailUser && (
          <EmailEditModal
            user={editingEmailUser}
            onClose={() => setEditingEmailUser(null)}
            onSave={loadUsers}
          />
        )}
      </AnimatePresence>

      {/* Phone Number Edit Modal */}
      <AnimatePresence>
        {editingPhoneUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => !savingPhone && setEditingPhoneUser(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            >
              <div className="p-6 border-b border-slate-700">
                <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                    <Phone className="w-6 h-6 text-emerald-400" />
                  </div>
                  Set Phone Number
                </h3>
                <p className="text-slate-400 mt-2">Update phone for {editingPhoneUser.full_name}</p>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Phone className="w-4 h-4" />
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 (555) 123-4567"
                    disabled={savingPhone}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                  <p className="text-xs text-slate-500 mt-2">
                    Used for SMS notifications. Leave empty to remove.
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPhoneUser(null);
                      setPhoneNumber('');
                    }}
                    disabled={savingPhone}
                    className="flex-1 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePhone}
                    disabled={savingPhone}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-medium transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {savingPhone ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Save Phone
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SystemUsersManager;

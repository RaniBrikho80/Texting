import { useState, useEffect } from 'react';
import { X, Building2, Plus, Trash2, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { useNotifications } from './NotificationSystem';

interface OrganizationMembership {
  organization_id: string;
  organization_name: string;
  organization_status: string;
  role_id: string;
  role_name: string;
  role_slug: string;
  role_display_name: string;
  is_active: boolean;
  joined_at: string;
}

interface Organization {
  id: string;
  name: string;
  status: string;
  roles: {
    id: string;
    name: string;
    slug: string;
    display_name: string;
  }[];
}

interface User {
  id: string;
  email: string;
  full_name: string;
  organization_memberships: OrganizationMembership[];
}

interface ManageOrganizationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onUpdate: () => void;
}

export function ManageOrganizationsModal({ 
  isOpen, 
  onClose, 
  user,
  onUpdate 
}: ManageOrganizationsModalProps) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const { addNotification } = useNotifications();

  useEffect(() => {
    if (isOpen) {
      fetchOrganizations();
    }
  }, [isOpen]);

  const fetchOrganizations = async () => {
    try {
      setLoading(true);
      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/admin/all-with-roles`);
      const data = await response.json();
      setOrganizations(data.data || []);
    } catch (error) {
      console.error('Error fetching organizations:', error);
      setError('Failed to load organizations');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToOrganization = async () => {
    if (!selectedOrg || !selectedRole) {
      setError('Please select both organization and role');
      return;
    }

    try {
      setAdding(true);
      setError(null);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${selectedOrg}/members`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user_id: user.id,
            role: selectedRole
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add user to organization');
      }

      addNotification({
        title: 'Success',
        message: 'User added to organization successfully',
        type: 'success'
      });

      setSelectedOrg('');
      setSelectedRole('');
      onUpdate();
    } catch (error) {
      console.error('Error adding user to organization:', error);
      setError(error instanceof Error ? error.message : 'Failed to add user to organization');
      addNotification({
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to add user to organization',
        type: 'error'
      });
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveFromOrganization = async (organizationId: string, organizationName: string) => {
    if (!confirm(`Remove ${user.full_name} from ${organizationName}?`)) {
      return;
    }

    try {
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${user.id}/organization/${organizationId}`,
        {
          method: 'DELETE'
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to remove user from organization');
      }

      addNotification({
        title: 'Success',
        message: 'User removed from organization successfully',
        type: 'success'
      });

      onUpdate();
    } catch (error) {
      console.error('Error removing user from organization:', error);
      addNotification({
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to remove user from organization',
        type: 'error'
      });
    }
  };

  const availableOrganizations = organizations.filter(
    org => !user.organization_memberships.some(m => m.organization_id === org.id)
  );

  const selectedOrgData = organizations.find(org => org.id === selectedOrg);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-800 sm:rounded-2xl shadow-2xl border border-slate-700/50 w-full sm:max-w-3xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-slate-800 flex items-center justify-between p-6 border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-500/10 rounded-lg">
              <Building2 className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">
                Manage Organization Access
              </h2>
              <p className="text-sm text-slate-400">
                {user.full_name} • {user.email}
              </p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Error Message */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-400">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="p-1 hover:bg-red-500/10 rounded transition-colors"
              >
                <X className="w-4 h-4 text-red-400" />
              </button>
            </motion.div>
          )}

          {/* Current Memberships */}
          <div>
            <h3 className="text-lg font-semibold text-white mb-4">Current Organizations</h3>
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="animate-pulse bg-slate-700/50 rounded-lg p-4 h-20" />
                ))}
              </div>
            ) : user.organization_memberships.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                <Building2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No organization memberships</p>
              </div>
            ) : (
              <div className="space-y-3">
                <AnimatePresence mode="popLayout">
                  {user.organization_memberships.map((membership) => (
                    <motion.div
                      key={membership.organization_id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="bg-slate-700/30 border border-slate-600/50 rounded-lg p-4 hover:border-slate-500/50 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-semibold text-white">{membership.organization_name}</h4>
                            {membership.organization_status !== 'active' && (
                              <span className="px-2 py-0.5 bg-yellow-500/20 border border-yellow-500/30 text-yellow-300 text-xs rounded">
                                {membership.organization_status}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-slate-400">
                            Role: <span className="text-purple-400">{membership.role_display_name || membership.role_name}</span>
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            Joined {new Date(membership.joined_at).toLocaleDateString()}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRemoveFromOrganization(membership.organization_id, membership.organization_name)}
                          className="p-2 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors"
                          title="Remove from organization"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Add to Organization */}
          <div>
            <h3 className="text-lg font-semibold text-white mb-4">Add to Organization</h3>
            {loading ? (
              <div className="space-y-3">
                <div className="animate-pulse bg-slate-700/50 rounded-lg h-12" />
                <div className="animate-pulse bg-slate-700/50 rounded-lg h-12" />
              </div>
            ) : availableOrganizations.length === 0 ? (
              <div className="text-center py-6 text-slate-400 bg-slate-700/30 border border-slate-600/50 rounded-lg">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p>User has access to all organizations</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Organization Select */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Select Organization
                  </label>
                  <select
                    value={selectedOrg}
                    onChange={(e) => {
                      setSelectedOrg(e.target.value);
                      setSelectedRole('');
                    }}
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white 
                             focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  >
                    <option value="">Choose an organization...</option>
                    {availableOrganizations.map(org => (
                      <option key={org.id} value={org.id}>
                        {org.name} {org.status !== 'active' ? `(${org.status})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Role Select */}
                {selectedOrg && selectedOrgData && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Select Role
                    </label>
                    <select
                      value={selectedRole}
                      onChange={(e) => setSelectedRole(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white 
                               focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    >
                      <option value="">Choose a role...</option>
                      {selectedOrgData.roles.map(role => (
                        <option key={role.id} value={role.slug}>
                          {role.display_name || role.name}
                        </option>
                      ))}
                    </select>
                  </motion.div>
                )}

                {/* Add Button */}
                <button
                  onClick={handleAddToOrganization}
                  disabled={!selectedOrg || !selectedRole || adding}
                  className="w-full px-4 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 
                           disabled:cursor-not-allowed text-white font-medium rounded-lg 
                           transition-colors flex items-center justify-center gap-2"
                >
                  {adding ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Add to Organization
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

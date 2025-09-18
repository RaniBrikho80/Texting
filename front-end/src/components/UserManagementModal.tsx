import React, { useState, useEffect } from 'react';
import { X, UserPlus, Loader2, AlertCircle, Shield } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { User, Role } from '../types';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (userId?: string, data?: any) => Promise<void>;
  user?: User | null;
  mode?: 'create' | 'edit';
  organizationId?: string;
}

export function UserManagementModal({ 
  isOpen, 
  onClose, 
  onSubmit, 
  user, 
  mode = 'create',
  organizationId
}: UserManagementModalProps) {
  const { organization } = useOrganization();
  const [email, setEmail] = useState(user?.email || '');
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [systemRole, setSystemRole] = useState(user?.system_role || 'user');
  const [status, setStatus] = useState(user?.status || 'active');
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(organizationId || organization?.id || '');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [roles, setRoles] = useState<Role[]>([]);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [orgsLoading, setOrgsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (mode === 'create') {
        fetchOrganizations();
      }
      
      if (selectedOrganizationId) {
        fetchRolesForSelectedOrganization();
      }
    }
  }, [isOpen, selectedOrganizationId]);

  const fetchOrganizations = async () => {
    try {
      setOrgsLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch('https://clearaivoice.com/api/v1/organizations/me', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch organizations');
      }

      const data = await response.json();
      setOrganizations(data);
    } catch (error) {
      console.error('Error fetching organizations:', error);
    } finally {
      setOrgsLoading(false);
    }
  };

  const fetchRolesForSelectedOrganization = async () => {
    if (!selectedOrganizationId) return;
    
    try {
      setRolesLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`https://clearaivoice.com/api/v1/roles?organizationId=${selectedOrganizationId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': selectedOrganizationId
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch roles');
      }

      const data = await response.json();
      setRoles(data.roles || []);
    } catch (error) {
      console.error('Error fetching roles:', error);
    } finally {
      setRolesLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Validate required fields
      if (mode === 'create') {
        if (!email || !password || !confirmPassword) {
          throw new Error('Email and password are required');
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match');
        }

        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters');
        }
      }

      const data: any = {
        email,
        full_name: fullName,
        username,
        system_role: systemRole,
        status
      };

      if (mode === 'create') {
        data.password = password;
        data.organization_id = selectedOrganizationId;
        data.role_id = selectedRoleId || undefined;
      }

      await onSubmit(user?.id, data);
      onClose();
    } catch (error) {
      console.error('Error submitting user:', error);
      setError(error instanceof Error ? error.message : 'Failed to save user');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50">
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-lg">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                  <UserPlus className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    {mode === 'create' ? 'New User' : 'Edit User'}
                  </h2>
                  <p className="text-sm text-gray-500">
                    {mode === 'create' ? 'Create a new user account' : 'Update user details'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address {mode === 'create' && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required={mode === 'create'}
                  disabled={mode === 'edit'}
                />
              </div>

              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {mode === 'create' && (
                <>
                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                      Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      id="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                      Confirm Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      id="confirmPassword"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="systemRole" className="block text-sm font-medium text-gray-700 mb-1">
                  System Role
                </label>
                <select
                  id="systemRole"
                  value={systemRole}
                  onChange={(e) => setSystemRole(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="master_admin">Master Admin</option>
                  <option value="admin">Admin</option>
                  <option value="developer">Developer</option>
                  <option value="beta_tester">Beta Tester</option>
                  <option value="user">User</option>
                </select>
              </div>

              {mode === 'create' && (
                <>
                  <div>
                    <label htmlFor="organization" className="block text-sm font-medium text-gray-700 mb-1">
                      Organization
                    </label>
                    <select
                      id="organization"
                      value={selectedOrganizationId}
                      onChange={(e) => setSelectedOrganizationId(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      disabled={orgsLoading}
                    >
                      <option value="">Select Organization</option>
                      {organizations.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="role" className="block text-sm font-medium text-gray-700 mb-1">
                      Role
                    </label>
                    <select
                      id="role"
                      value={selectedRoleId}
                      onChange={(e) => setSelectedRoleId(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      disabled={!selectedOrganizationId || rolesLoading}
                    >
                      <option value="">No Role</option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.display_name || role.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {mode === 'edit' && (
                <div>
                  <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    id="status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                             focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 text-white bg-blue-600 hover:bg-blue-700 
                         rounded-lg transition-colors flex items-center gap-2
                         disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === 'create' ? 'Creating...' : 'Saving...'}
                  </>
                ) : (
                  mode === 'create' ? 'Create User' : 'Save Changes'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
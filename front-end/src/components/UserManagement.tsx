import { useState, useEffect } from 'react';
import { Users, Search, Edit2, Trash2, AlertCircle, Loader2, Filter, RefreshCcw, Shield, UserPlus, UserX2, Settings, Plus, Edit3, Key } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { User, Role } from '../types';
import { UserManagementModal } from './UserManagementModal';
import { DeleteUserModal } from './DeleteUserModal';
import { PasswordResetModal } from './PasswordResetModal';
import { RoleModal } from './RoleModal';
import { RoleComposer } from './RoleComposer';
import { motion } from 'framer-motion';
import { UsersSkeleton } from './UsersSkeleton';

// Animation variants for progressive loading
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1],
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

export function UserManagement() {
  const { organization } = useOrganization();
  const { isAdmin, isOrganizationAdmin, isMasterAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<string | null>(null);
  const [showPermanentDeleteModal, setShowPermanentDeleteModal] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [pageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [showContent, setShowContent] = useState(false);
  
  // Password reset state
  const [showPasswordResetModal, setShowPasswordResetModal] = useState(false);
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  
  // Role management state
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleModalMode, setRoleModalMode] = useState<'create' | 'edit' | 'permissions'>('create');
  const [showDeleteRoleModal, setShowDeleteRoleModal] = useState<string | null>(null);
  const [showRoleComposer, setShowRoleComposer] = useState(false);

  // Fetch data based on active tab
  useEffect(() => {
    if (organization?.id) {
      if (activeTab === 'users') {
        fetchUsers();
      } else {
        fetchRoles();
      }
    }
  }, [activeTab, organization?.id, currentPage, statusFilter, roleFilter, searchQuery]);

  // Fetch roles on mount for the role filter
  useEffect(() => {
    if (organization?.id) {
      fetchRoles();
    }
  }, [organization?.id]);

  // Fetch users with pagination and filters
  const fetchUsers = async () => {
    if (!organization?.id) return;

    try {
      setShowContent(false); // Reset for fresh animation on every load
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      console.log('[UserManagement] fetchUsers called with:', {
        organizationId: organization.id,
        hasToken: !!token,
        tokenLength: token?.length || 0
      });

      if (!token) {
        console.error('[UserManagement] No JWT token found in localStorage');
        throw new Error('Authentication required. Please refresh the page or log in again.');
      }

      // Build query parameters
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: pageSize.toString()
      });

      if (searchQuery) {
        params.append('search', searchQuery);
      }

      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }

      if (roleFilter !== 'all') {
        params.append('role_id', roleFilter);
      }

      console.log('[UserManagement] Making API call to:', `${import.meta.env.VITE_API_BASE_URL}/api/v1/users?${params}`);
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        }
      });

      console.log('[UserManagement] API response:', {
        status: response.status,
        ok: response.ok,
        statusText: response.statusText
      });

      if (!response.ok) {
        let errorMessage = `Failed to fetch users: ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.message || errorMessage;
          console.error('[UserManagement] API error details:', errorData);
        } catch (e) {
          console.error('[UserManagement] Could not parse error response');
        }
        
        if (response.status === 401 || response.status === 403) {
          console.error('[UserManagement] Authentication failed - token may be invalid');
          errorMessage = 'Authentication failed. Please refresh the page or log in again.';
        }
        
        throw new Error(errorMessage);
      }

      const data = await response.json();
      
      console.log('[UserManagement] Received data:', {
        hasData: !!data,
        usersCount: data.data?.length || 0,
        total: data.total
      });
      
      // Transform data to match our User interface
      const transformedUsers = (data.data || []).map((user: any) => ({
        id: user.id,
        username: user.username || user.email.split('@')[0],
        email: user.email,
        full_name: user.full_name,
        system_role: user.system_role,
        created_at: user.created_at,
        last_login: user.last_login,
        status: user.status,
        role: user.role // Role is now flattened by backend
      }));

      setUsers(transformedUsers);
      setTotalUsers(data.total || transformedUsers.length);
      
      console.log('[UserManagement] Users state updated:', {
        usersCount: transformedUsers.length,
        totalUsers: data.total || transformedUsers.length
      });
      
      // Trigger content fade-in after data is set
      setTimeout(() => setShowContent(true), 50);
    } catch (error) {
      console.error('[UserManagement] Error fetching users:', error);
      setError(error instanceof Error ? error.message : 'Failed to load users');
      // Trigger content fade-in even on error
      setTimeout(() => setShowContent(true), 50);
    } finally {
      setLoading(false);
    }
  };

  // Fetch roles
  const fetchRoles = async () => {
    if (!organization?.id) return;

    try {
      setShowContent(false); // Reset for fresh animation on every load
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/roles/?organizationId=${organization.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch roles: ${response.status}`);
      }

      const data = await response.json();
      setRoles(data.roles || []);
      
      // Trigger content fade-in after data is set
      setTimeout(() => setShowContent(true), 50);
    } catch (error) {
      console.error('Error fetching roles:', error);
      setError(error instanceof Error ? error.message : 'Failed to load roles');
      // Trigger content fade-in even on error
      setTimeout(() => setShowContent(true), 50);
    } finally {
      setLoading(false);
    }
  };

  // Handle user creation
  const handleCreateUser = async (data: any) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication or organization context missing');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/create-with-organization`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        },
        body: JSON.stringify({
          ...data,
          organization_id: organization.id
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create user');
      }

      // Refresh user list
      fetchUsers();
      setShowUserModal(false);
    } catch (error) {
      console.error('Error creating user:', error);
      throw error;
    }
  };

  // Handle user update
  const handleUpdateUser = async (userId: string, data: any) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication or organization context missing');
      }

      // Update user details (name, status)
      const userResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        },
        body: JSON.stringify({
          full_name: data.full_name,
          status: data.status
        })
      });

      if (!userResponse.ok) {
        const errorData = await userResponse.json();
        throw new Error(errorData.message || 'Failed to update user details');
      }

      // Update user role if role_id is provided (uses separate endpoint)
      if (data.role_id) {
        console.log('[UserManagement] Updating user role:', { userId, role_id: data.role_id, organization_id: organization.id });
        const roleResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}/role`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Organization-ID': organization.id
          },
          body: JSON.stringify({
            organization_id: organization.id,
            role_id: data.role_id
          })
        });

        if (!roleResponse.ok) {
          const errorData = await roleResponse.json();
          throw new Error(errorData.message || 'Failed to update user role');
        }
        console.log('[UserManagement] User role updated successfully');
      }

      // Refresh user list
      fetchUsers();
      setEditingUser(null);
    } catch (error) {
      console.error('Error updating user:', error);
      throw error;
    }
  };

  // Handle user removal from organization
  const handleRemoveUser = async (userId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication or organization context missing');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}/organization/${organization.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to remove user');
      }

      // Refresh user list
      await fetchUsers();
      setShowDeleteModal(null);
    } catch (error) {
      console.error('Error removing user:', error);
      setError(error instanceof Error ? error.message : 'Failed to remove user');
    }
  };

  // Handle permanent account deletion (complete removal)
  const handlePermanentDelete = async (userId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication missing');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}/permanent`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to permanently delete user');
      }

      // Refresh user list
      await fetchUsers();
      setShowPermanentDeleteModal(null);
    } catch (error) {
      console.error('Error permanently deleting user:', error);
      setError(error instanceof Error ? error.message : 'Failed to permanently delete user account');
    }
  };

  // Role Management Functions
  const handleCreateRole = () => {
    setEditingRole(null);
    setRoleModalMode('create');
    setShowRoleModal(true);
  };

  const handleEditRole = (role: Role) => {
    setEditingRole(role);
    setRoleModalMode('edit');
    setShowRoleModal(true);
  };

  const handleEditRolePermissions = (role: Role) => {
    setEditingRole(role);
    setRoleModalMode('permissions');
    setShowRoleModal(true);
  };

  const handleSaveRole = async (roleData: any) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('Authentication required');
      }

      let response;
      if (roleModalMode === 'create') {
        response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/roles`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization?.id || ''
          },
          body: JSON.stringify(roleData)
        });
      } else if (roleModalMode === 'edit' && editingRole) {
        response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/roles/${editingRole.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization?.id || ''
          },
          body: JSON.stringify(roleData)
        });
      }

      if (response && !response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save role');
      }

      // Refresh roles list
      await fetchRoles();
      setShowRoleModal(false);
      setEditingRole(null);

    } catch (error) {
      console.error('[UserManagement] Error saving role:', error);
      setError(error instanceof Error ? error.message : 'Failed to save role');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('Authentication required');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/roles/${roleId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete role');
      }

      // Refresh roles list
      await fetchRoles();
      setShowDeleteRoleModal(null);

    } catch (error) {
      console.error('[UserManagement] Error deleting role:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete role');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (newPassword: string) => {
    if (!resettingUser) return;

    try {
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('Authentication required');
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${resettingUser.id}/admin-reset-password`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization?.id || ''
          },
          body: JSON.stringify({ newPassword })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to reset password');
      }

      const data = await response.json();
      console.log('[UserManagement] Password reset successful:', data);

      setShowPasswordResetModal(false);
      setResettingUser(null);
      
      setError(null);

    } catch (error) {
      console.error('[UserManagement] Error resetting password:', error);
      throw error;
    }
  };

  // Use server-side filtered users directly (no client-side filtering)
  const filteredUsers = users;

  // Filter roles based on search query (used when roles tab is active)
  const filteredRoles = roles.filter(role => {
    return role.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
           (role.description?.toLowerCase().includes(searchQuery.toLowerCase()) || false);
  });

  // Check if user has permission to manage users
  if (!isAdmin && !isOrganizationAdmin && !isMasterAdmin) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-red-100 to-red-200 
                       rounded-2xl flex items-center justify-center mx-auto mb-4
                       shadow-[0_8px_24px_rgba(239,68,68,0.15)]">
            <Shield className="w-8 h-8 text-red-600" />
          </div>
          <p className="text-gray-600 font-medium">You don't have permission to manage users</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-8">
      {/* Enhanced Header - Mobile Optimized */}
      <div className="admin-card rounded-2xl sm:rounded-3xl p-4 sm:p-8 
                    shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                    sm:hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                    transition-all duration-300">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 sm:gap-6">
            <div className="relative flex-shrink-0">
              <div className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                           rounded-2xl sm:rounded-3xl flex items-center justify-center 
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                           sm:hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                           transition-all duration-300">
                <Users className="w-7 h-7 sm:w-10 sm:h-10 text-white" />
              </div>
              <div className="absolute -top-1 -right-1 sm:-top-2 sm:-right-2 w-5 h-5 sm:w-8 sm:h-8 bg-indigo-500 rounded-full 
                           flex items-center justify-center animate-pulse">
                <div className="w-2 h-2 sm:w-3 sm:h-3 bg-white rounded-full"></div>
              </div>
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">User Management</h1>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
            {isMasterAdmin && (
              <motion.button
                onClick={() => setShowUserModal(true)}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                className="relative z-10 flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 sm:px-6 sm:py-3 
                         bg-gradient-to-r from-indigo-600 to-purple-600 text-white 
                         hover:from-indigo-500 hover:to-purple-500
                         rounded-lg sm:rounded-xl 
                         font-semibold text-sm sm:text-base
                         min-h-[44px] sm:min-h-[48px]
                         shadow-lg hover:shadow-xl
                         transition-all duration-200"
                type="button"
              >
                <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Add User</span>
              </motion.button>
            )}
            <motion.button
              onClick={fetchUsers}
              disabled={loading}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-6 py-2 sm:py-3 
                       text-slate-800 dark:text-slate-300 admin-muted 
                       hover:bg-gray-100 dark:hover:bg-slate-600/50 hover:text-slate-900 dark:hover:text-white 
                       border admin-border hover:border-blue-400/50 
                       rounded-lg sm:rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                       sm:transform sm:hover:-translate-y-0.5 font-semibold backdrop-blur-sm text-sm sm:text-base"
            >
              <RefreshCcw className={`w-4 h-4 sm:w-5 sm:h-5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Tabs for Users/Roles Management */}
      <div className="admin-card backdrop-blur-xl rounded-xl p-2 shadow-sm">
        <div className="flex admin-muted rounded-lg p-1">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
              activeTab === 'users'
                ? 'bg-indigo-600 text-white shadow-lg'
                : 'text-slate-800 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-700/50'
            }`}
          >
            <Users className="w-4 h-4" />
            Users ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('roles')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
              activeTab === 'roles'
                ? 'bg-indigo-600 text-white shadow-lg'
                : 'text-slate-800 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-700/50'
            }`}
          >
            <Shield className="w-4 h-4" />
            Roles ({roles.length})
          </button>
        </div>
      </div>

      {/* Search and Filters - Mobile Optimized */}
      <div className="admin-card backdrop-blur-xl rounded-xl p-4 sm:p-6 shadow-sm">
        <div className="space-y-3">
          <div className="w-full relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border admin-border 
                       focus:ring-2 focus:ring-indigo-400/20 focus:border-indigo-400
                       bg-white dark:bg-slate-700/50 text-slate-800 dark:text-white 
                       placeholder-slate-400 backdrop-blur-sm text-sm sm:text-base"
            />
          </div>
          
          <div className="flex gap-2 sm:gap-4">
            <div className="relative flex-1">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                className="w-full pl-9 sm:pl-10 pr-2 sm:pr-4 py-2 sm:py-2.5 border admin-border rounded-lg
                         text-xs sm:text-sm font-medium text-slate-800 dark:text-white appearance-none backdrop-blur-sm
                         bg-white dark:bg-slate-700/50 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <Filter className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            </div>
            
            <div className="relative flex-1">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full pl-9 sm:pl-10 pr-2 sm:pr-4 py-2 sm:py-2.5 border admin-border rounded-lg
                         text-xs sm:text-sm font-medium text-slate-800 dark:text-white appearance-none backdrop-blur-sm
                         bg-white dark:bg-slate-700/50 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
              >
                <option value="all">All Roles</option>
                {roles.map(role => (
                  <option key={role.id} value={role.id}>{role.name}</option>
                ))}
              </select>
              <Shield className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-3 p-6 bg-red-500/20 backdrop-blur-xl border border-red-400/50
                      text-red-300 rounded-xl shadow-lg">
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <p className="text-base font-medium">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto p-1 hover:bg-red-500/30 rounded-lg transition-colors"
          >
            ×
          </button>
        </div>
      )}

      {/* Loading State - Show skeleton only on initial load */}
      {loading && users.length === 0 && roles.length === 0 ? (
        <UsersSkeleton />
      ) : (
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate={showContent ? "visible" : "hidden"}
        >
          {/* Users Management View */}
          {activeTab === 'users' && (
        <>
          {/* Mobile Card View */}
          <div className="block sm:hidden space-y-3">
            {filteredUsers.length === 0 ? (
              <div className="admin-card backdrop-blur-xl rounded-xl p-8 text-center">
                <div className="text-slate-600 dark:text-slate-400">
                  {searchQuery ? 'No users match your search criteria' : 'No users found'}
                </div>
              </div>
            ) : (
              filteredUsers.map((user) => (
                <div key={user.id} className="admin-card backdrop-blur-xl rounded-xl p-4 shadow-sm">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex-shrink-0 h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center">
                        <span className="text-indigo-600 font-medium text-sm">
                          {user.full_name?.split(' ').map(n => n[0]).join('') || user.email[0].toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-900 dark:text-white">{user.full_name || 'No name'}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">{user.email}</div>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {(isMasterAdmin || isOrganizationAdmin) && (
                        <button
                          onClick={() => setEditingUser(user)}
                          className="text-indigo-400 hover:text-indigo-300 p-1.5 rounded 
                                   hover:bg-indigo-500/10 transition-colors"
                          title="Edit user"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {(isMasterAdmin || isOrganizationAdmin) && (
                        <button
                          onClick={() => setShowDeleteModal(user.id)}
                          className="text-red-400 hover:text-red-300 p-1.5 rounded 
                                   hover:bg-red-500/10 transition-colors"
                          title="Remove user from organization"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Role:</span>
                      <span className="ml-2 px-2 py-0.5 inline-flex leading-5 font-semibold rounded-full bg-indigo-100 text-indigo-800">
                        {user.role?.name || 'No Role'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Status:</span>
                      <span className={`ml-2 px-2 py-0.5 inline-flex leading-5 font-semibold rounded-full ${
                        user.status === 'active' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {user.status}
                      </span>
                    </div>
                  </div>
                  
                  <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>Last login: </span>
                    <span>{user.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden sm:block admin-card backdrop-blur-xl rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="admin-muted border-b admin-border">
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      User
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Role
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Last Login
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-600/30">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-600 dark:text-slate-400">
                        {searchQuery ? 'No users match your search criteria' : 'No users found'}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <tr key={user.id} className="hover:bg-gray-100 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="flex-shrink-0 h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center">
                              <span className="text-indigo-600 font-medium">
                                {user.full_name?.split(' ').map(n => n[0]).join('') || user.email[0].toUpperCase()}
                              </span>
                            </div>
                            <div className="ml-4">
                              <div className="text-sm font-medium text-slate-900 dark:text-white">{user.full_name}</div>
                              <div className="text-sm text-slate-600 dark:text-slate-400">{user.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-indigo-100 text-indigo-800">
                            {user.role?.name || 'No Role'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            user.status === 'active' 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {user.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
                          {user.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            {(isMasterAdmin || isOrganizationAdmin) && (
                              <button
                                onClick={() => setEditingUser(user)}
                                className="text-indigo-400 hover:text-indigo-300 p-1.5 rounded 
                                         hover:bg-indigo-500/10 transition-colors"
                                title="Edit user"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {isMasterAdmin && (
                              <button
                                onClick={() => {
                                  setResettingUser(user);
                                  setShowPasswordResetModal(true);
                                }}
                                className="text-blue-400 hover:text-blue-300 p-1.5 rounded 
                                         hover:bg-blue-500/10 transition-colors"
                                title="Reset Password"
                              >
                                <Key className="w-4 h-4" />
                              </button>
                            )}
                            {(isMasterAdmin || isOrganizationAdmin) && (
                              <button
                                onClick={() => setShowDeleteModal(user.id)}
                                className="text-red-400 hover:text-red-300 p-1.5 rounded 
                                         hover:bg-red-500/10 transition-colors"
                                title="Remove user from organization"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                            {isMasterAdmin && (
                              <button
                                onClick={() => setShowPermanentDeleteModal(user.id)}
                                className="text-orange-400 hover:text-orange-300 p-1.5 rounded 
                                         hover:bg-orange-500/10 transition-colors"
                                title="Permanently delete user"
                              >
                                <UserX2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination - Desktop */}
            {totalUsers > pageSize && (
              <div className="px-6 py-4 admin-muted border-t admin-border flex items-center justify-between">
                <div className="text-sm text-slate-300">
                  Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalUsers)} of {totalUsers} users
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 border admin-border rounded-md text-sm font-medium 
                             text-slate-800 dark:text-slate-300 admin-muted 
                             hover:bg-gray-100 dark:hover:bg-slate-600/50 
                             hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => p + 1)}
                    disabled={currentPage * pageSize >= totalUsers}
                    className="px-3 py-1 border admin-border rounded-md text-sm font-medium 
                             text-slate-800 dark:text-slate-300 admin-muted 
                             hover:bg-gray-100 dark:hover:bg-slate-600/50 
                             hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Pagination - Mobile */}
          {totalUsers > pageSize && (
            <div className="sm:hidden admin-card backdrop-blur-xl rounded-xl p-4">
              <div className="flex flex-col gap-3">
                <div className="text-xs text-slate-300 text-center">
                  Showing {((currentPage - 1) * pageSize) + 1}-{Math.min(currentPage * pageSize, totalUsers)} of {totalUsers}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="flex-1 px-3 py-2 border border-slate-600/50 rounded-lg text-sm font-medium text-slate-300 
                             bg-slate-700/50 hover:bg-slate-600/50 hover:text-white disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => p + 1)}
                    disabled={currentPage * pageSize >= totalUsers}
                    className="flex-1 px-3 py-2 border border-slate-600/50 rounded-lg text-sm font-medium text-slate-300 
                             bg-slate-700/50 hover:bg-slate-600/50 hover:text-white disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
          </>
          )}

          {/* Roles Management View */}
          {activeTab === 'roles' && (
            <>
              {/* Roles List */}
              <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 overflow-hidden shadow-sm">
                <div className="p-6 border-b border-slate-700/50">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-white">Organization Roles</h3>
                    <motion.button 
                      onClick={() => setShowRoleComposer(true)}
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 
                               hover:from-indigo-700 hover:to-purple-700 text-white rounded-lg text-sm font-semibold
                               shadow-lg hover:shadow-indigo-500/25 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      Create Custom Role
                    </motion.button>
                  </div>
                </div>
                
                <div className="divide-y divide-slate-700/50">
                  {filteredRoles.length === 0 ? (
                    <div className="p-8 text-center text-slate-400">
                      {searchQuery ? 'No roles match your search criteria' : 'No roles found'}
                    </div>
                  ) : (
                    filteredRoles.map((role) => {
                      const isSystemRole = role.organization_id === null;
                      const canEdit = !isSystemRole;
                      const canDelete = !isSystemRole && role.status !== 'default';
                      
                      return (
                        <motion.div 
                          key={role.id} 
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="p-6 hover:bg-slate-700/30 transition-all duration-200 border-l-4 border-transparent hover:border-indigo-500/50"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                                  isSystemRole 
                                    ? 'bg-gradient-to-br from-blue-500 to-indigo-600' 
                                    : 'bg-gradient-to-br from-indigo-500 to-purple-600'
                                }`}>
                                  <Shield className="w-6 h-6 text-white" />
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center gap-3 mb-1">
                                    <h4 className="text-lg font-semibold text-white">{role.name}</h4>
                                    <div className="flex items-center gap-2">
                                      {isSystemRole ? (
                                        <span className="px-3 py-1 bg-blue-500/20 text-blue-300 rounded-full text-xs font-medium">
                                          System Role
                                        </span>
                                      ) : (
                                        <span className="px-3 py-1 bg-green-500/20 text-green-300 rounded-full text-xs font-medium">
                                          Custom Role
                                        </span>
                                      )}
                                      
                                      {role.status === 'default' && (
                                        <span className="px-3 py-1 bg-amber-500/20 text-amber-300 rounded-full text-xs font-medium">
                                          Default
                                        </span>
                                      )}
                                      
                                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                                        role.status === 'active' 
                                          ? 'bg-emerald-500/20 text-emerald-300' 
                                          : 'bg-slate-500/20 text-slate-300'
                                      }`}>
                                        {role.status === 'active' ? 'Active' : 'Inactive'}
                                      </span>
                                    </div>
                                  </div>
                                  
                                  {role.description && (
                                    <p className="text-sm text-slate-400 mb-3 max-w-2xl">
                                      {role.description}
                                    </p>
                                  )}
                                  
                                  <div className="flex items-center gap-6 text-xs text-slate-500">
                                    <span>Created: {new Date(role.created_at || '').toLocaleDateString()}</span>
                                    {role.updated_at && (
                                      <span>Updated: {new Date(role.updated_at).toLocaleDateString()}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2 ml-4">
                              {canEdit && (
                                <>
                                  <button
                                    onClick={() => handleEditRolePermissions(role)}
                                    className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-indigo-300 
                                             hover:text-indigo-200 bg-indigo-500/10 hover:bg-indigo-500/20 
                                             border border-indigo-500/30 hover:border-indigo-500/50 
                                             rounded-lg transition-all duration-200"
                                    title="Edit Permissions"
                                  >
                                    <Settings className="w-4 h-4" />
                                    Permissions
                                  </button>
                                  
                                  <button
                                    onClick={() => handleEditRole(role)}
                                    className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 
                                             hover:text-white bg-slate-600/50 hover:bg-slate-500/50 
                                             border border-slate-500/50 hover:border-slate-400/50 
                                             rounded-lg transition-all duration-200"
                                    title="Edit Role Details"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                    Edit
                                  </button>
                                </>
                              )}
                              
                              {canDelete && (
                                <button
                                  onClick={() => setShowDeleteRoleModal(role.id)}
                                  className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-300 
                                           hover:text-red-200 bg-red-500/10 hover:bg-red-500/20 
                                           border border-red-500/30 hover:border-red-500/50 
                                           rounded-lg transition-all duration-200"
                                  title="Delete Role"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </motion.div>
      )}

      {/* User Management Modal */}
      {(showUserModal || editingUser) && (
        <UserManagementModal
          isOpen={true}
          onClose={() => {
            setShowUserModal(false);
            setEditingUser(null);
          }}
          onSubmit={editingUser ? 
            (_, data) => handleUpdateUser(editingUser.id, data) : 
            (_, data) => handleCreateUser(data)
          }
          user={editingUser}
          mode={editingUser ? 'edit' : 'create'}
          organizationId={organization?.id || ''}
        />
      )}

      {/* Delete User Confirmation Modal (Remove from Organization) */}
      {showDeleteModal && (
        <DeleteUserModal
          isOpen={true}
          onClose={() => setShowDeleteModal(null)}
          onConfirm={async () => {
            // Capture the userId before async operations
            const userIdToDelete = showDeleteModal;
            if (!userIdToDelete) {
              throw new Error('No user selected for deletion');
            }
            await handleRemoveUser(userIdToDelete);
          }}
          username={users.find(u => u.id === showDeleteModal)?.full_name || 'this user'}
        />
      )}

      {/* Permanent Delete Confirmation Modal (Complete Account Deletion) */}
      {showPermanentDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowPermanentDeleteModal(null)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-800 rounded-xl shadow-2xl p-6">
            <div className="mb-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 rounded-full bg-red-600/20 text-red-400">
                  <UserX2 className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">Permanently Delete Account</h3>
              </div>
              <div className="space-y-3 text-sm text-slate-300">
                <p className="font-semibold text-red-400">
                  ⚠️ This is a permanent and irreversible action!
                </p>
                <p>
                  You are about to permanently delete the account for:
                  <span className="block mt-1 font-semibold text-white">
                    {users.find(u => u.id === showPermanentDeleteModal)?.full_name || 'this user'}
                  </span>
                </p>
                <div className="bg-red-950/30 border border-red-500/30 rounded-lg p-3 space-y-2">
                  <p className="font-semibold text-red-400">This will:</p>
                  <ul className="list-disc list-inside space-y-1 text-xs">
                    <li>Remove the user from ALL organizations</li>
                    <li>Delete their authentication account completely</li>
                    <li>Delete all user data from the system</li>
                    <li>Prevent them from logging in ever again</li>
                    <li>Cannot be undone or recovered</li>
                  </ul>
                </div>
                <p className="text-yellow-400">
                  ⚠️ Only proceed if you're absolutely sure you want to permanently delete this user's entire account.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowPermanentDeleteModal(null)}
                className="flex-1 px-4 py-2 border border-slate-600 rounded-lg text-slate-300 hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const userIdToDelete = showPermanentDeleteModal;
                  if (!userIdToDelete) {
                    throw new Error('No user selected for permanent deletion');
                  }
                  await handlePermanentDelete(userIdToDelete);
                }}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Management Modal */}
      {showRoleModal && (
        <RoleModal
          isOpen={showRoleModal}
          onClose={() => {
            setShowRoleModal(false);
            setEditingRole(null);
          }}
          onSave={handleSaveRole}
          role={editingRole}
          mode={roleModalMode}
          organizationId={organization?.id || ''}
        />
      )}

      {/* Delete Role Confirmation Modal */}
      {showDeleteRoleModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-slate-800 rounded-2xl shadow-2xl border border-slate-700/50 w-full max-w-md"
          >
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-red-500/10 rounded-lg">
                  <AlertCircle className="w-6 h-6 text-red-400" />
                </div>
                <h3 className="text-lg font-semibold text-white">Delete Role</h3>
              </div>
              
              <p className="text-slate-300 mb-6">
                Are you sure you want to delete this role? This action cannot be undone and will affect all users currently assigned to this role.
              </p>
              
              <div className="flex items-center justify-end gap-4">
                <button
                  onClick={() => setShowDeleteRoleModal(null)}
                  className="px-4 py-2 text-slate-300 hover:text-white bg-slate-700/50 
                           hover:bg-slate-600/50 border border-slate-600/50 hover:border-slate-500/50 
                           rounded-lg transition-all duration-200"
                >
                  Cancel
                </button>
                
                <button
                  onClick={() => showDeleteRoleModal && handleDeleteRole(showDeleteRoleModal)}
                  disabled={loading}
                  className="flex items-center gap-2 px-4 py-2 text-white bg-red-600 
                           hover:bg-red-700 disabled:bg-slate-600 disabled:cursor-not-allowed 
                           rounded-lg transition-all duration-200"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  {loading ? 'Deleting...' : 'Delete Role'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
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

      {/* Role Composer Wizard */}
      {organization?.id && (
        <RoleComposer
          isOpen={showRoleComposer}
          onClose={() => setShowRoleComposer(false)}
          onComplete={() => {
            setShowRoleComposer(false);
            fetchRoles(); // Refresh the roles list
          }}
          organizationId={organization.id}
        />
      )}
    </div>
  );
}
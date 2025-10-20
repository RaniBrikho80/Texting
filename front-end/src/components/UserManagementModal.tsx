import React, { useState, useEffect } from 'react';
import { X, UserPlus, Loader2, AlertCircle } from 'lucide-react';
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
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState(user?.status || 'active');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rolesLoading, setRolesLoading] = useState(false);
  
  // Use current organization from context
  const currentOrganizationId = organizationId || organization?.id;

  // SECURITY: System role management is handled by backend authorization
  // Frontend always sets system_role to 'user' - only master admins can override via backend

  useEffect(() => {
    if (isOpen && currentOrganizationId) {
      fetchRolesForCurrentOrganization();
    }
    // Set initial role when editing user
    if (mode === 'edit' && user?.role?.id) {
      setSelectedRoleId(user.role.id);
    } else {
      setSelectedRoleId('');
    }
  }, [isOpen, currentOrganizationId, mode, user]);


  const fetchRolesForCurrentOrganization = async () => {
    if (!currentOrganizationId) return;
    
    try {
      setRolesLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Fetch existing organization roles
      const rolesResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/roles?organizationId=${currentOrganizationId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': currentOrganizationId || ''
        }
      });

      if (!rolesResponse.ok) {
        throw new Error('Failed to fetch roles');
      }

      const rolesData = await rolesResponse.json();
      const existingRoles = rolesData.data || rolesData.roles || [];
      console.log('[UserManagement] Fetched existing roles from API:', existingRoles);
      
      // Fetch role templates from API based on organization context
      let templates = [];
      try {
        const templatesResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/role-templates`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'X-Organization-ID': currentOrganizationId
          }
        });

        if (templatesResponse.ok) {
          const templatesData = await templatesResponse.json();
          
          // Backend returns templates appropriate for this organization type
          const allTemplates = templatesData.data || [];
          
          // Map the system templates to frontend format
          templates = allTemplates
            .map((template: any) => ({
              id: `template_${template.slug}`,
              name: template.name,
              description: template.description,
              is_template: true,
              permissions: template.permissions || [],
              template_slug: template.slug,
              organization_id: currentOrganizationId,
              created_at: template.created_at || new Date().toISOString(),
              updated_at: template.updated_at || new Date().toISOString()
            }));
        }
      } catch (templateError) {
        console.log('Could not fetch role templates:', templateError);
      }
      
      console.log('[UserManagement] Fetched templates:', templates);
      
      // Combine existing roles and templates
      const allRoles = [...existingRoles, ...templates];
      console.log('[UserManagement] Combined all roles (existing + templates):', allRoles);
      setRoles(allRoles);
      
    } catch (error) {
      console.error('Error fetching roles:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch roles');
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
        if (!currentOrganizationId) {
          throw new Error('No organization context. Please select an organization in the dashboard.');
        }
        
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
        system_role: 'user', // SECURITY: Always force 'user' - only backend can set system roles
        status
      };

      // Include role assignment for both create and edit modes
      if (selectedRoleId && !selectedRoleId.startsWith('template_')) {
        data.role_id = selectedRoleId;
      }

      if (mode === 'create') {
        data.password = password;
        data.organization_id = currentOrganizationId;
        
        // Handle template roles - check if role already exists before creating
        if (selectedRoleId && selectedRoleId.startsWith('template_')) {
          const templateSlug = selectedRoleId.replace('template_', '');
          const templateRole = roles.find(r => r.template_slug === templateSlug && r.is_template);
          
          if (templateRole) {
            // Debug logging
            console.log('[UserManagement] Looking for existing role:', templateRole.name);
            console.log('[UserManagement] Available roles:', roles.map(r => ({ name: r.name, id: r.id, is_template: r.is_template })));
            
            // First check if a role with this name already exists in the organization (non-template roles)
            const existingRole = roles.find(r => {
              const isExistingRole = r.name === templateRole.name && r.is_template !== true;
              if (isExistingRole) {
                console.log('[UserManagement] Found existing role:', r.name, 'with ID:', r.id);
              }
              return isExistingRole;
            });
            
            if (existingRole) {
              // Use the existing role instead of creating a new one
              console.log(`[UserManagement] Using existing ${templateRole.name} role with ID: ${existingRole.id}`);
              data.role_id = existingRole.id;
            } else {
              console.log(`[UserManagement] No existing role found for ${templateRole.name}, creating from template`);
              
              // Role doesn't exist, create it from the template
              try {
                const token = localStorage.getItem('jwt_token');
                const customRoleResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/role-templates/custom`, {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'X-Organization-ID': currentOrganizationId || ''
                  },
                  body: JSON.stringify({
                    organization_id: currentOrganizationId,
                    name: templateRole.name,
                    description: templateRole.description || `Law firm role: ${templateRole.name}`,
                    permissions: templateRole.permissions || []
                  })
                });
                
                if (customRoleResponse.ok) {
                  const roleResult = await customRoleResponse.json();
                  data.role_id = roleResult.data?.id;
                } else {
                  const errorData = await customRoleResponse.json().catch(() => ({}));
                  throw new Error(`Failed to create role: ${errorData.message || 'Unknown error'}`);
                }
              } catch (roleError) {
                console.error('Error creating template role:', roleError);
                throw new Error(`Could not create ${templateRole.name} role. ${roleError instanceof Error ? roleError.message : ''}`);
              }
            }
          } else {
            throw new Error('Selected role template not found.');
          }
        } else {
          data.role_id = selectedRoleId || undefined;
        }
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 overflow-y-auto">
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
        <div className="bg-gradient-to-br from-slate-800/95 via-slate-800/90 to-slate-900/95 
                      rounded-2xl shadow-2xl w-full max-w-lg border border-slate-700/50 backdrop-blur-xl
                      max-h-[90vh] flex flex-col my-4">
          {/* Fixed Header */}
          <div className="p-4 sm:p-6 border-b border-slate-700/50 flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-indigo-500/20 to-purple-600/20 
                              rounded-2xl flex items-center justify-center border border-indigo-400/20">
                  <UserPlus className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    {mode === 'create' ? 'Add New User' : 'Edit User'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 font-medium hidden sm:block">
                    {mode === 'create' ? 'Create a new user account for this organization' : 'Update user details and permissions'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-700/50 transition-all duration-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Form Content */}
          <form id="user-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
            <div className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-slate-300 mb-2">
                  Email Address {mode === 'create' && <span className="text-red-400">*</span>}
                </label>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70
                           disabled:opacity-50 disabled:cursor-not-allowed"
                  required={mode === 'create'}
                  disabled={mode === 'edit'}
                  placeholder="user@organization.com"
                />
              </div>

              <div>
                <label htmlFor="fullName" className="block text-sm font-semibold text-slate-300 mb-2">
                  Full Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                  placeholder="Enter full name"
                  required
                />
              </div>

              {mode === 'create' && (
                <>
                  <div>
                    <label htmlFor="password" className="block text-sm font-semibold text-slate-300 mb-2">
                      Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      id="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                               text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                               focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                      placeholder="Minimum 8 characters"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-semibold text-slate-300 mb-2">
                      Confirm Password <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="password"
                      id="confirmPassword"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                               text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                               focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                      placeholder="Confirm your password"
                      required
                    />
                  </div>
                </>
              )}

              {/* SECURITY: System roles hidden from frontend - backend authorization required */}

              {mode === 'create' && (
                <>

                  <div>
                    <label htmlFor="role" className="block text-sm font-semibold text-slate-300 mb-2">
                      Organization Role
                    </label>
                    <select
                      id="role"
                      value={selectedRoleId}
                      onChange={(e) => setSelectedRoleId(e.target.value)}
                      className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                               text-white backdrop-blur-sm transition-all duration-200 appearance-none
                               focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70
                               disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={!currentOrganizationId || rolesLoading}
                    >
                      <option value="" className="bg-slate-700 text-slate-400">Select Role (Optional)</option>
                      
                      {/* Group existing roles */}
                      {roles.filter(role => !role.is_template).length > 0 && (
                        <>
                          <optgroup label="Existing Organization Roles" className="bg-slate-600 text-slate-200">
                            {roles.filter(role => !role.is_template).map((role) => (
                              <option key={role.id} value={role.id} className="bg-slate-700 text-white">
                                {role.name}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      
                      {/* Group template roles */}
                      {roles.filter(role => role.is_template).length > 0 && (
                        <>
                          <optgroup label={
                            organization?.organization_type === 'law' 
                              ? "Law Firm Role Templates"
                              : organization?.organization_type === 'mortgage'
                              ? "Mortgage Role Templates"
                              : "Role Templates"
                          } className="bg-slate-600 text-slate-200">
                            {roles.filter(role => role.is_template).map((role) => (
                              <option key={role.id} value={role.id} className="bg-slate-700 text-indigo-300">
                                ⭐ {role.name}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                    </select>
                    {rolesLoading && (
                      <div className="flex items-center gap-2 mt-2 text-sm text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading roles and templates...
                      </div>
                    )}
                    
                  </div>
                </>
              )}

              {mode === 'edit' && (
                <>
                  <div>
                    <label htmlFor="role" className="block text-sm font-semibold text-slate-300 mb-2">
                      Organization Role
                    </label>
                    <select
                      id="role"
                      value={selectedRoleId}
                      onChange={(e) => setSelectedRoleId(e.target.value)}
                      className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                               text-white backdrop-blur-sm transition-all duration-200 appearance-none
                               focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70
                               disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={!currentOrganizationId || rolesLoading}
                    >
                      <option value="" className="bg-slate-700 text-slate-400">No Role Assigned</option>
                      
                      {/* Only show existing roles for edit mode - no templates */}
                      {roles.filter(role => !role.is_template).map((role) => (
                        <option key={role.id} value={role.id} className="bg-slate-700 text-white">
                          {role.name}
                        </option>
                      ))}
                    </select>
                    {rolesLoading && (
                      <div className="flex items-center gap-2 mt-2 text-sm text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading roles...
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="status" className="block text-sm font-semibold text-slate-300 mb-2">
                      Status
                    </label>
                    <select
                      id="status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                      className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                               text-white backdrop-blur-sm transition-all duration-200 appearance-none
                               focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                    >
                      <option value="active" className="bg-slate-700 text-white">Active</option>
                      <option value="inactive" className="bg-slate-700 text-white">Inactive</option>
                    </select>
                  </div>
                </>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-3 p-3 sm:p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl backdrop-blur-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                <p className="text-xs sm:text-sm font-medium">{error}</p>
              </div>
            )}
            
            {/* Add padding at bottom for mobile to ensure content isn't hidden behind buttons */}
            <div className="pb-20 sm:pb-0"></div>
          </form>

          {/* Fixed Action Buttons */}
          <div className="p-4 sm:p-6 border-t border-slate-700/50 bg-slate-800/95 backdrop-blur-xl flex-shrink-0">
            <div className="flex flex-col sm:flex-row justify-end gap-3 sm:gap-4">
              <button
                type="button"
                onClick={onClose}
                className="px-4 sm:px-6 py-2.5 sm:py-3 text-slate-300 bg-slate-700/50 hover:bg-slate-600/50 
                         hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 font-semibold backdrop-blur-sm
                         transform sm:hover:-translate-y-0.5 sm:hover:shadow-lg
                         w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="user-form"
                onClick={handleSubmit}
                disabled={loading || (mode === 'create' && !currentOrganizationId)}
                className="px-6 sm:px-8 py-2.5 sm:py-3 text-white bg-gradient-to-r from-indigo-600 to-purple-600 
                         hover:from-indigo-700 hover:to-purple-700 rounded-xl transition-all duration-200 
                         flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed
                         font-semibold transform sm:hover:-translate-y-0.5 sm:hover:shadow-lg
                         focus:ring-2 focus:ring-indigo-400/40 focus:outline-none
                         w-full sm:w-auto"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                    <span className="text-sm sm:text-base">
                      {mode === 'create' ? 'Creating...' : 'Saving...'}
                    </span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="text-sm sm:text-base">
                      {mode === 'create' ? 'Create User' : 'Save Changes'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
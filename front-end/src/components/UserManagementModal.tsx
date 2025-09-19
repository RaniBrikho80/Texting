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
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [roles, setRoles] = useState<Role[]>([]);
  const [roleTemplates, setRoleTemplates] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rolesLoading, setRolesLoading] = useState(false);
  
  // Use current organization from context
  const currentOrganizationId = organizationId || organization?.id;
  
  // Detect if this is a law firm organization
  const isLawFirm = organization?.industry?.toLowerCase().includes('law') ||
                   organization?.industry?.toLowerCase().includes('legal') ||
                   organization?.name?.toLowerCase().includes('law') ||
                   organization?.name?.toLowerCase().includes('morse') || // Mike Morse Law Firm
                   organization?.name?.toLowerCase().includes('attorney') ||
                   organization?.name?.toLowerCase().includes('legal');

  useEffect(() => {
    if (isOpen && currentOrganizationId) {
      fetchRolesForCurrentOrganization();
    }
    // Reset role selection when organization context changes
    setSelectedRoleId('');
  }, [isOpen, currentOrganizationId]);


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
          'X-Organization-ID': currentOrganizationId
        }
      });

      if (!rolesResponse.ok) {
        throw new Error('Failed to fetch roles');
      }

      const rolesData = await rolesResponse.json();
      const existingRoles = rolesData.roles || [];
      
      // Fetch role templates if this is a law firm
      let templates = [];
      if (isLawFirm) {
        
        try {
          const templatesResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/role-templates`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json'
            }
          });

          if (templatesResponse.ok) {
            const templatesData = await templatesResponse.json();
            // Filter for law firm templates
            // Create template roles from law firm template data
          const lawFirmTemplates = (templatesData.data || []).filter((template: any) => 
            template.slug === 'law_firms' || template.category === 'legal_professional'
          );
          
          templates = [];
          for (const template of lawFirmTemplates) {
            if (template.roles) {
              for (const role of template.roles) {
                templates.push({
                  id: `template_${role.slug}`,
                  name: role.name,
                  display_name: role.name,
                  description: `Law firm role: ${role.name}`,
                  is_template: true,
                  permissions: role.permissions || [],
                  template_slug: role.slug,
                  organization_id: currentOrganizationId,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString()
                });
              }
            }
          }
            
            setRoleTemplates(templates);
          }
        } catch (templateError) {
          console.log('Could not fetch role templates:', templateError);
        }
      }
      
      // Combine existing roles and templates
      const allRoles = [...existingRoles, ...templates];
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
        username,
        system_role: systemRole,
        status
      };

      if (mode === 'create') {
        data.password = password;
        data.organization_id = currentOrganizationId;
        
        // Handle template roles - create custom role for law firm templates
        if (selectedRoleId && selectedRoleId.startsWith('template_')) {
          const templateSlug = selectedRoleId.replace('template_', '');
          const templateRole = roles.find(r => r.template_slug === templateSlug && r.is_template);
          
          if (templateRole) {
            try {
              // Create custom role based on template for this organization
              const token = localStorage.getItem('jwt_token');
              const customRoleResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/role-templates/custom`, {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Content-Type': 'application/json',
                  'X-Organization-ID': currentOrganizationId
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
              throw new Error(`Could not create ${templateRole.name} role. ${roleError.message || ''}`);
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50">
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <div className="bg-gradient-to-br from-slate-800/95 via-slate-800/90 to-slate-900/95 
                      rounded-2xl shadow-2xl w-full max-w-lg border border-slate-700/50 backdrop-blur-xl">
          <div className="p-6 border-b border-slate-700/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-indigo-500/20 to-purple-600/20 
                              rounded-2xl flex items-center justify-center border border-indigo-400/20">
                  <UserPlus className="w-6 h-6 text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white">
                    {mode === 'create' ? 'Add New User' : 'Edit User'}
                  </h2>
                  <p className="text-sm text-slate-400 font-medium">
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

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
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
                  Full Name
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
                />
              </div>

              <div>
                <label htmlFor="username" className="block text-sm font-semibold text-slate-300 mb-2">
                  Username
                </label>
                <input
                  type="text"
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                  placeholder="Choose a username"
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

              <div>
                <label htmlFor="systemRole" className="block text-sm font-semibold text-slate-300 mb-2">
                  System Role
                </label>
                <select
                  id="systemRole"
                  value={systemRole}
                  onChange={(e) => setSystemRole(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white backdrop-blur-sm transition-all duration-200 appearance-none
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                >
                  <option value="user" className="bg-slate-700 text-white">User</option>
                  <option value="admin" className="bg-slate-700 text-white">Admin</option>
                  <option value="developer" className="bg-slate-700 text-white">Developer</option>
                  <option value="beta_tester" className="bg-slate-700 text-white">Beta Tester</option>
                  <option value="master_admin" className="bg-slate-700 text-white">Master Admin</option>
                </select>
              </div>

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
                                {role.display_name || role.name}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      
                      {/* Group law firm template roles */}
                      {roles.filter(role => role.is_template).length > 0 && (
                        <>
                          <optgroup label="Law Firm Role Templates" className="bg-slate-600 text-slate-200">
                            {roles.filter(role => role.is_template).map((role) => (
                              <option key={role.id} value={role.id} className="bg-slate-700 text-indigo-300">
                                ⭐ {role.display_name || role.name}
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
                    
                    {/* Show info about template roles */}
                    {isLawFirm && roles.filter(r => r.is_template).length > 0 && (
                      <div className="mt-2 p-3 bg-indigo-500/10 border border-indigo-400/20 rounded-xl">
                        <div className="flex items-center gap-2 text-sm text-indigo-300">
                          <Shield className="w-4 h-4" />
                          <span className="font-medium">Law Firm Role Templates</span>
                        </div>
                        <p className="text-xs text-indigo-400/80 mt-1">
                          Template roles (⭐) will be created for your organization with industry-specific permissions.
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {mode === 'edit' && (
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
              )}
            </div>

            {error && (
              <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl backdrop-blur-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                <p className="text-sm font-medium">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-4 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3 text-slate-300 bg-slate-700/50 hover:bg-slate-600/50 
                         hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 font-semibold backdrop-blur-sm
                         transform hover:-translate-y-0.5 hover:shadow-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || (mode === 'create' && !currentOrganizationId)}
                className="px-8 py-3 text-white bg-gradient-to-r from-indigo-600 to-purple-600 
                         hover:from-indigo-700 hover:to-purple-700 rounded-xl transition-all duration-200 
                         flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed
                         font-semibold transform hover:-translate-y-0.5 hover:shadow-lg
                         focus:ring-2 focus:ring-indigo-400/40 focus:outline-none"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {mode === 'create' ? 'Creating User...' : 'Saving Changes...'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-5 h-5" />
                    {mode === 'create' ? 'Create User' : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
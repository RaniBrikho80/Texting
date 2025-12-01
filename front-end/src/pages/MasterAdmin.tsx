import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search, Plus, Shield, Loader2, AlertCircle, LogOut, Activity, Clock, PhoneIncoming, Settings, Edit2, Users, FileText, Sparkles, ExternalLink, Phone, MessageSquare, Crown } from 'lucide-react';
import { NewOrganizationModal } from '../components/NewOrganizationModal';
import { ReportingDashboard } from '../components/ReportingDashboard';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../lib/auth';
import { useOrganization, setCurrentOrganizationForPortal } from '../lib/context';
import { AccessDenied } from '../components/AccessDenied';
import { EditOrganizationModal } from '../components/EditOrganizationModal';
import { MasterAdminUserCreateModal } from '../components/MasterAdminUserCreateModal';
import { DeleteUserModal } from '../components/DeleteUserModal';
import { supabase } from '../lib/supabase';
import { Organization, OrganizationPrompt, User } from '../types';

type Tab = 'organizations' | 'reporting' | 'users';

interface User {
  id: string;
  username: string;
  system_role: string;
  created_at: string;
  last_login: string | null;
  status: string;
}

const pageVariants = {
  initial: { 
    opacity: 0,
    x: 20,
    scale: 0.98
  },
  animate: { 
    opacity: 1,
    x: 0,
    scale: 1,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1],
      staggerChildren: 0.1
    }
  },
  exit: {
    opacity: 0,
    x: -20,
    scale: 0.98,
    transition: {
      duration: 0.3,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

const listItemVariants = {
  initial: { opacity: 1, x: 0 },
  animate: { 
    opacity: 1, 
    x: 0,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
  }
};

export function MasterAdmin() {
  const [activeTab, setActiveTab] = useState<Tab>('organizations');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [prompts, setPrompts] = useState<OrganizationPrompt[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewOrgModal, setShowNewOrgModal] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [showMenu, setShowMenu] = useState<string | null>(null);
  const navigate = useNavigate();
  const { user, isMasterAdmin, adminLoading } = useAuth();
  const { setOrganization, setCurrentOrganizationId, setFeatures } = useOrganization();
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<string | null>(null);
  const [showNewPromptModal, setShowNewPromptModal] = useState(false);

  useEffect(() => {
    console.log('[Users] Component mounted');
  }, []);

  useEffect(() => {
    console.log('[Users] Tab changed:', activeTab);
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    try {
      console.log('[Users] Starting data fetch for tab:', activeTab);
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      if (activeTab === 'organizations') {
        const { data: orgs, error: orgsError } = await supabase
          .from('organizations')
          .select('*')
          .order('name');

        if (orgsError) throw orgsError;
        setOrganizations(orgs || []);
      }

      if (activeTab === 'users') {
        const params = new URLSearchParams({
          page: currentPage.toString(),
          limit: pageSize.toString()
        });

        if (searchQuery) {
          params.append('search', searchQuery);
        }

        const token = localStorage.getItem('jwt_token');
        if (!token) {
          throw new Error('No authentication token found');
        }

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users?${params}`, {
          headers: {
            'Accept': 'application/json',
            'Authorization': `Bearer ${token}`, 
            'Cache-Control': 'no-cache'
          }
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch users: ${response.status}`);
        }

        const responseText = await response.text();
        let parsedData;
        
        try {
          parsedData = JSON.parse(responseText);
        } catch (error) {
          console.error('[Users] Failed to parse response:', error);
          throw new Error('Failed to parse API response');
        }

        if (!parsedData.data || !Array.isArray(parsedData.data)) {
          throw new Error('Invalid response format: users array not found');
        }

        const userData = parsedData.data.map(user => ({
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          email: user.email,
          system_role: user.system_role,
          created_at: user.created_at,
          last_login: user.last_login,
          status: user.status
        }));

        setUsers(userData);
        setUsersTotal(parsedData.total || userData.length);
        console.log('[Users] Fetched users:', userData);
      }

    } catch (error) {
      console.error('[Users] Error fetching data:', error);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const lojiqOrg = organizations.find(org => org.is_lojiq_internal);

  const handleSwitchToLojiqOrg = async (org: Organization, redirectPath: string = '/dashboard') => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${org.id}/features`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': org.id
        }
      });

      const featuresData = await response.json();
      const enabledFeatures = Array.isArray(featuresData) ? featuresData.map((f: any) => f.feature_key) : [];

      setOrganization(org);
      setFeatures(enabledFeatures);
      setCurrentOrganizationId(org.id);
      setCurrentOrganizationForPortal(org.id);
      
      window.dispatchEvent(new CustomEvent('organizationChanged', { detail: { organizationId: org.id } }));
      
      navigate(redirectPath);
    } catch (error) {
      console.error('[MasterAdmin] Error switching to lojiq org:', error);
      setError('Failed to switch organization');
    }
  };

  const handleSetAsLojiqInternal = async (org: Organization) => {
    if (!confirm(`Set "${org.name}" as the Lojiq Internal organization?\n\nThis will:\n- Enable billing bypass (usage tracked for analytics only)\n- Pin this organization at the top of Master Admin\n- Remove the internal flag from any other organization`)) {
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${org.id}/set-lojiq-internal`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': org.id
        },
        body: JSON.stringify({ setInternal: true })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to set organization as Lojiq Internal');
      }

      const result = await response.json();
      console.log('[MasterAdmin] Set Lojiq Internal result:', result);
      
      fetchData();
    } catch (error) {
      console.error('[MasterAdmin] Error setting Lojiq Internal:', error);
      setError(error instanceof Error ? error.message : 'Failed to set organization as Lojiq Internal');
    }
  };

  const handleCreateOrganization = async (data: Partial<Organization>) => {
    try {
      const { error } = await supabase
        .from('organizations')
        .insert([data]);

      if (error) throw error;
      
      setShowNewOrgModal(false);
      fetchData();
    } catch (error) {
      console.error('Error creating organization:', error);
      setError('Failed to create organization');
    }
  };

  const handleCreatePrompt = async (data: Partial<OrganizationPrompt>) => {
    try {
      const { error } = await supabase
        .from('organization_prompts')
        .insert([data]);

      if (error) throw error;
      
      setShowNewPromptModal(false);
      fetchData();
    } catch (error) {
      console.error('Error creating prompt:', error);
      setError('Failed to create prompt');
    }
  };

  const handleCreateUser = async (data: any) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('No authentication token found');

      console.log('Creating user with data:', data);

      // Check if we have all required fields
      if (!data.email || !data.password || !data.full_name || !data.system_role) {
        throw new Error('Email, password, full name, system role, and organization id are required.');
      }

      // Prepare the request body
      const requestBody = {
        email: data.email,
        password: data.password,
        username: data.username,
        full_name: data.full_name,
        system_role: data.system_role,
        organization_id: data.organization_id,
        role_id: data.role_id
      };

      console.log('Sending request with body:', requestBody);

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        // Try to get error details from response
        let errorMessage = `Failed to create user: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.message || errorMessage;
        } catch (e) {
          // If we can't parse JSON, use the status text
          console.error('Error parsing error response:', e);
        }
        throw new Error(errorMessage);
      }

      const result = await response.json();
      console.log('User created successfully:', result);

      setShowCreateUserModal(false);
      fetchData();
    } catch (error) {
      console.error('Error creating user:', error);
      throw error;
    }
  };

  const handleUpdateUser = async (userId: string, data: any) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to update user: ${errorText}`);
      }

      setEditingUser(null);
      fetchData();
    } catch (error) {
      console.error('Error updating user:', error);
      throw error;
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/${userId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to delete user: ${errorText}`);
      }

      setShowDeleteModal(null);
      fetchData();
    } catch (error) {
      console.error('Error deleting user:', error);
      throw error;
    }
  };

  // Show loading state while checking admin status
  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-t-2 border-b-2 border-blue-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Show access denied if user is not a master admin
  if (!isMasterAdmin) {
    return <AccessDenied message="You must have master admin privileges to access this page." />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <Settings className="h-8 w-8 text-blue-500" />
                <span className="ml-2 text-xl font-semibold text-gray-900">
                  Master Admin
                </span>
              </div>
            </div>
            <div className="flex items-center">
              <button
                onClick={() => navigate('/select-org')}
                className="ml-6 inline-flex items-center px-4 py-2 border border-transparent 
                         text-sm font-medium rounded-md text-blue-700 bg-blue-100 
                         hover:bg-blue-200 focus:outline-none focus:ring-2 
                         focus:ring-offset-2 focus:ring-blue-500"
              >
                <Building2 className="w-5 h-5 mr-2" />
                Organization Select
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="sticky top-16 z-40 bg-gray-50 pt-6 pb-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex justify-between">
            <button
              onClick={() => setActiveTab('organizations')}
              className={`${
                activeTab === 'organizations'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm flex-1 flex items-center justify-center`}
            >
              <Building2 className="w-5 h-5 inline-block mr-2" />
              Organizations
            </button>
            <button
              onClick={() => setActiveTab('reporting')}
              className={`${
                activeTab === 'reporting'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm flex-1 flex items-center justify-center`}
            >
              <FileText className="w-5 h-5 inline-block mr-2" />
              Reporting
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`${
                activeTab === 'users'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-6 border-b-2 font-medium text-sm flex-1 flex items-center justify-center`}
            >
              <Users className="w-5 h-5 inline-block mr-2" />
              Users
            </button>
          </nav>
        </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search and Actions */}
        <div className="flex justify-between mb-6">
          <div className="w-64">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder={`Search ${activeTab}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 
                         rounded-md leading-5 bg-white placeholder-gray-500 
                         focus:outline-none focus:ring-2 focus:ring-blue-500 
                         focus:border-blue-500 sm:text-sm"
              />
            </div>
          </div>
          {activeTab !== 'reporting' && (
            <>
              {activeTab === 'organizations' && (
                <button
                  onClick={() => setShowNewOrgModal(true)}
                  className="inline-flex items-center px-4 py-2 border border-transparent 
                         text-sm font-medium rounded-md shadow-sm text-white 
                         bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 
                         focus:ring-offset-2 focus:ring-blue-500"
                >
                  <Plus className="w-5 h-5 mr-2" />
                  New Organization
                </button>
              )}
            </>
          )}
          {activeTab === 'users' && (
            <button
              style={{ display: isMasterAdmin ? 'inline-flex' : 'none' }}
              onClick={() => setShowCreateUserModal(true)}
              className="inline-flex items-center px-4 py-2 border border-transparent 
                     text-sm font-medium rounded-md shadow-sm text-white 
                     bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 
                     focus:ring-offset-2 focus:ring-blue-500"
            >
              <Plus className="w-5 h-5 mr-2" />
              New User
            </button>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div className="rounded-md bg-red-50 p-4 mb-6">
            <div className="flex">
              <AlertCircle className="h-5 w-5 text-red-400" />
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">{error}</h3>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        ) : (
          <div>
            {/* Organizations Tab */}
            {activeTab === 'organizations' && (
              <div className="space-y-6">
                {/* Pinned Lojiq Internal Card */}
                {lojiqOrg && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative"
                  >
                    <div className="absolute -top-2 left-4 z-10">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg">
                        <Sparkles className="w-3 h-3" />
                        Internal
                      </span>
                    </div>
                    <div className="bg-gradient-to-br from-purple-50 via-indigo-50 to-blue-50 rounded-2xl border-2 border-purple-200/50 overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300">
                      <div className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                              <Building2 className="w-7 h-7 text-white" />
                            </div>
                            <div>
                              <h3 className="text-xl font-semibold text-gray-900">
                                {lojiqOrg.name}
                              </h3>
                              <p className="text-sm text-purple-600 font-medium">
                                Lojiq AI Internal Operations
                              </p>
                            </div>
                          </div>
                          <div className={`px-3 py-1.5 rounded-full text-xs font-medium
                            ${lojiqOrg.status === 'active'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-yellow-100 text-yellow-800'}`}>
                            {lojiqOrg.status?.charAt(0).toUpperCase() + lojiqOrg.status?.slice(1)}
                          </div>
                        </div>

                        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
                          <button
                            onClick={() => handleSwitchToLojiqOrg(lojiqOrg, '/dashboard')}
                            className="flex items-center justify-center gap-2 px-4 py-3 
                                     bg-gradient-to-r from-purple-600 to-indigo-600 text-white
                                     rounded-xl font-medium text-sm shadow-md
                                     hover:from-purple-700 hover:to-indigo-700
                                     transform transition-all duration-200
                                     hover:shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                          >
                            <ExternalLink className="w-4 h-4" />
                            Open Dashboard
                          </button>
                          <button
                            onClick={() => handleSwitchToLojiqOrg(lojiqOrg, '/receptionist')}
                            className="flex items-center justify-center gap-2 px-4 py-3 
                                     bg-white/80 border border-purple-200 text-purple-700
                                     rounded-xl font-medium text-sm
                                     hover:bg-purple-50 hover:border-purple-300
                                     transform transition-all duration-200
                                     hover:shadow-md hover:scale-[1.02] active:scale-[0.98]"
                          >
                            <Phone className="w-4 h-4" />
                            Support Agent
                          </button>
                          <button
                            onClick={() => handleSwitchToLojiqOrg(lojiqOrg, '/campaigns')}
                            className="flex items-center justify-center gap-2 px-4 py-3 
                                     bg-white/80 border border-purple-200 text-purple-700
                                     rounded-xl font-medium text-sm
                                     hover:bg-purple-50 hover:border-purple-300
                                     transform transition-all duration-200
                                     hover:shadow-md hover:scale-[1.02] active:scale-[0.98]"
                          >
                            <MessageSquare className="w-4 h-4" />
                            Campaigns
                          </button>
                          <button
                            onClick={() => setEditingOrg(lojiqOrg)}
                            className="flex items-center justify-center gap-2 px-4 py-3 
                                     bg-white/80 border border-purple-200 text-purple-700
                                     rounded-xl font-medium text-sm
                                     hover:bg-purple-50 hover:border-purple-300
                                     transform transition-all duration-200
                                     hover:shadow-md hover:scale-[1.02] active:scale-[0.98]"
                          >
                            <Settings className="w-4 h-4" />
                            Settings
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Other Organizations */}
                <motion.div
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                  variants={pageVariants}
                  initial="initial"
                  animate="animate"
                >
                  {organizations
                    .filter(org => 
                      !org.is_lojiq_internal &&
                      (org.name || '').toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((org) => (
                      <motion.li
                        key={org.id}
                        variants={listItemVariants}
                        className="list-none"
                      >
                        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden
                                    hover:shadow-lg hover:border-blue-500/30 
                                    transform transition-all duration-300">
                          <div className="p-6">
                            <div className="flex items-center gap-4 mb-4">
                              <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-indigo-100 
                                          rounded-xl flex items-center justify-center shadow-sm">
                                <Building2 className="w-6 h-6 text-blue-600" />
                              </div>
                              <div>
                                <h3 className="text-lg font-medium text-gray-900">
                                  {org.name || 'Unnamed Organization'}
                                </h3>
                                <p className="text-sm text-gray-500 capitalize">
                                  {org.organization_type?.replace('_', ' ') || 'No Type'}
                                </p>
                              </div>
                            </div>
                            
                            <div className="space-y-3">
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-gray-500">Status</span>
                                <div className={`px-2.5 py-1 rounded-full text-xs font-medium
                                             ${org.status === 'active'
                                               ? 'bg-green-100 text-green-800'
                                               : org.status === 'suspended'
                                               ? 'bg-red-100 text-red-800'
                                               : 'bg-yellow-100 text-yellow-800'}`}>
                                  {org.status?.charAt(0).toUpperCase() + org.status?.slice(1)}
                                </div>
                              </div>
                              
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-gray-500">Created</span>
                                <span className="text-gray-900">
                                  {new Date(org.created_at).toLocaleDateString()}
                                </span>
                              </div>
                              
                              {org.industry && (
                                <div className="flex items-center justify-between text-sm">
                                  <span className="text-gray-500">Industry</span>
                                  <span className="text-gray-900">{org.industry}</span>
                                </div>
                              )}
                            </div>
                            
                            <div className="mt-6 pt-4 border-t border-gray-100 space-y-2">
                              <button
                                onClick={() => setEditingOrg(org)}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2
                                         text-blue-600 bg-blue-50 hover:bg-blue-100
                                         rounded-lg transition-all duration-200
                                         hover:shadow-md hover:scale-[1.02] active:scale-[0.98]"
                              >
                                <Edit2 className="w-4 h-4" />
                                <span>Edit Organization</span>
                              </button>
                              <button
                                onClick={() => handleSetAsLojiqInternal(org)}
                                className="w-full flex items-center justify-center gap-2 px-4 py-2
                                         text-purple-600 bg-purple-50 hover:bg-purple-100
                                         rounded-lg transition-all duration-200
                                         hover:shadow-md hover:scale-[1.02] active:scale-[0.98]"
                              >
                                <Crown className="w-4 h-4" />
                                <span>Set as Lojiq Internal</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.li>
                    ))}
                </motion.div>
              </div>
            )}

            {/* Reporting Tab */}
            {activeTab === 'reporting' && (
              <div className="bg-white shadow sm:rounded-lg">
                <div className="p-6">
                  <ReportingDashboard />
                </div>
              </div>
            )}

            {/* Users Tab */}
            {activeTab === 'users' && (
              <div className="bg-white shadow sm:rounded-md flex flex-col h-[calc(100vh-280px)]">
                <div className="sticky top-0 z-10 bg-white border-b border-gray-200">
                  <div className="p-6 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                        <Users className="w-5 h-5 text-blue-600" />
                      </div>
                      <div>
                        <h2 className="text-lg font-medium text-gray-900">Users</h2>
                        <p className="text-sm text-gray-500">Manage system users</p>
                      </div>
                    </div>
                    {isMasterAdmin && (
                      <button
                        onClick={() => setShowCreateUserModal(true)}
                        className="btn btn-primary flex items-center gap-2"
                      >
                        <Plus className="w-5 h-5" />
                        New User
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-6 space-y-4 overflow-y-auto">
                  <div className="flex items-center gap-4">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search users..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200
                                focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-gray-200 rounded-lg">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-gray-50/50">
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Username
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Created / Last Login 
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Role
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Status
                          </th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-20">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {users.map((user) => (
                          <tr key={user.id} className="hover:bg-gray-50/50">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-blue-600">
                                  {user.username}
                                </span>
                                {user.system_role === 'master_admin' && (
                                  <Shield className="w-4 h-4 text-purple-500" />
                                )}
                              </div>
                              {user.email && (
                                <div className="text-sm text-gray-500">{user.email}</div>
                              )}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-500">
                              <div>Created {new Date(user.created_at).toLocaleDateString()}</div>
                              {user.last_login && (
                                <div>Last login {new Date(user.last_login).toLocaleDateString()}</div>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                                ${user.system_role === 'master_admin'
                                  ? 'bg-purple-100 text-purple-800'
                                  : user.system_role === 'org_admin'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-gray-100 text-gray-800'}`}>
                                {user.system_role === 'master_admin' && <Shield className="w-3 h-3 mr-1" />}
                                {user.system_role.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                                ${user.status === 'active'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-red-100 text-red-800'}`}>
                                {user.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button
                                onClick={() => setEditingUser(user)}
                                className="text-gray-400 hover:text-gray-600 p-2 rounded-lg hover:bg-gray-100"
                              >
                                <Edit2 className="w-5 h-5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  {usersTotal > pageSize && (
                    <div className="flex items-center justify-between pt-4">
                      <p className="text-sm text-gray-500">
                        Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, usersTotal)} of {usersTotal} users
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          className="px-3 py-1 text-sm text-gray-600 bg-white border border-gray-200
                                   rounded hover:bg-gray-50 disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <button
                          onClick={() => setCurrentPage(p => p + 1)}
                          disabled={currentPage * pageSize >= usersTotal}
                          className="px-3 py-1 text-sm text-gray-600 bg-white border border-gray-200
                                   rounded hover:bg-gray-50 disabled:opacity-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* New Organization Modal */}
      <NewOrganizationModal
        isOpen={showNewOrgModal}
        onClose={() => setShowNewOrgModal(false)}
        onSuccess={() => {
          fetchData();
        }}
      />
      
      {/* Edit Organization Modal */}
      {editingOrg && (
        <EditOrganizationModal
          isOpen={true}
          onClose={() => setEditingOrg(null)}
          onSuccess={() => {
            fetchData();
          }}
          organization={editingOrg}
        />
      )}

      {/* User Management Modal */}
      {showCreateUserModal && (
        <MasterAdminUserCreateModal
          isOpen={true}
          onClose={() => {
            setShowCreateUserModal(false);
          }}
          onSubmit={handleCreateUser}
        />
      )}

      {/* Delete User Modal */}
      {showDeleteModal && (
        <DeleteUserModal
          isOpen={true}
          onClose={() => setShowDeleteModal(null)}
          onConfirm={() => handleDeleteUser(showDeleteModal)}
          username={users.find(u => u.id === showDeleteModal)?.username || ''}
        />
      )}
    </div>
  );
}


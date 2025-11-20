import express from 'express';
const router = express.Router();
import { createClient } from '@supabase/supabase-js'; // For serviceRoleSupabase

// Ensure this path is correct for your project structure
// It's common to have a central supabase client initialization
// Supabase client will be passed from index.js
// For now, define a placeholder to avoid immediate ReferenceError during module loading
// Initialize Supabase client with proper configuration
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

import { authenticateToken, requirePermission, isMasterAdmin } from '../../../shared/middleware/auth.js';
import UserService from '../services/UserService.js';
import AuditService from '../services/AuditService.js';

// Initialize services
const userService = new UserService();
const auditService = new AuditService();

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(message, error);
    return res.status(500).json({
        message,
        error: error.message || error,
        code: error.code || 'UNKNOWN_ERROR'
    });
};

// --- Create a new user with organization and role assignment (Master Admin only) ---
router.post('/create-with-organization', isMasterAdmin, async (req, res) => {
    const {
        email,
        password,
        full_name,
        system_role,
        organization_id,
        role_id,
        username
    } = req.body;

    // Validate required fields
    if (!email || !password || !full_name || !system_role || !organization_id) {
        return res.status(400).json({
            message: 'Email, password, full_name, system_role, and organization_id are required.'
        });
    }

    if (!['user', 'beta_tester', 'developer', 'admin', 'master_admin'].includes(system_role)) {
        return res.status(400).json({
            message: "Invalid system_role. Must be one of: 'user', 'beta_tester', 'developer', 'admin', 'master_admin'."
        });
    }

    try {
        const userData = {
            email,
            password,
            full_name,
            system_role,
            organization_id,
            role_id,
            username
        };

        const result = await userService.createUserWithOrganizationAndRole(userData, req.user.id);

        res.status(201).json({
            message: 'User created successfully with organization and role assignment',
            data: result
        });

    } catch (error) {
        console.error('Error creating user with organization:', error.message);
        
        if (error.message.includes('already exists')) {
            return res.status(409).json({ message: error.message });
        }
        if (error.message.includes('not found')) {
            return res.status(404).json({ message: error.message });
        }
        if (error.message.includes('Invalid')) {
            return res.status(400).json({ message: error.message });
        }
        
        return res.status(500).json({
            message: 'Internal server error creating user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Create a new user (Legacy endpoint - basic user creation without organization) ---
router.post('/', requirePermission('users:create'), async (req, res) => {
    const { email, password, full_name, system_role, organization_id } = req.body;

    if (!email || !password || !full_name || !system_role) {
        return res.status(400).json({ message: 'Email, password, full_name, and system_role are required.' });
    }

    // For legacy compatibility, if no organization_id provided, this endpoint creates system-level users
    // System-level users (master_admin, admin, developer, beta_tester) don't need organization assignment
    const isSystemUser = ['master_admin', 'admin', 'developer', 'beta_tester'].includes(system_role);
    
    if (!isSystemUser && !organization_id) {
        return res.status(400).json({
            message: 'Organization ID is required for user role. Use /organizations/:id/users endpoint for organization users.'
        });
    }

    try {
        // Use UserService for race-condition-safe user creation
        const result = await userService.createUserWithOrganizationAndRole({
            email,
            password,
            full_name,
            system_role,
            organization_id: organization_id || null, // null for system users
            username: req.body.username,
            role_id: null // No specific role assignment for system users
        }, req.user?.id || 'system', true); // (userData, createdBy, skipUserLimit)

        res.status(201).json({
            id: result.user.id,
            email: result.user.email,
            full_name: result.user.full_name,
            system_role: result.user.system_role,
            status: result.user.status,
            created_at: result.user.created_at
        });
    } catch (error) {
        console.error('Error in legacy user creation endpoint:', error);
        
        if (error.message.includes('already exists')) {
            return res.status(409).json({ message: error.message });
        }
        if (error.message.includes('not found')) {
            return res.status(404).json({ message: error.message });
        }
        if (error.message.includes('Invalid')) {
            return res.status(400).json({ message: error.message });
        }
        
        return res.status(500).json({
            message: 'Internal server error creating user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- List all users ---
router.get('/', requirePermission('users:read'), async (req, res) => {
    let { limit = 10, page = 1, status, role_id, search } = req.query;
    limit = parseInt(limit, 10);
    page = parseInt(page, 10);
    
    // Convert page to offset
    const offset = (page - 1) * limit;

    if (isNaN(limit) || isNaN(page) || limit < 1 || page < 1) {
        return res.status(400).json({ message: 'Invalid limit or page parameter. Both must be > 0.' });
    }

    try {
        // Since requirePermission('users:read') middleware passed, we can use service role to bypass RLS
        if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables to use service role client.");
            return handleError(res, null, 'Server configuration error for master admin access.', 500);
        }

        const serviceRoleSupabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        // Check organization context - both master admins and org admins see organization-scoped users
        const orgId = req.headers['x-organization-id'];
        const isMasterAdmin = req.user?.system_role === 'master_admin';
        
        if (!orgId) {
            return res.status(400).json({ 
                message: 'Organization ID is required for user management' 
            });
        }

        // For non-master admins, verify they have access to this organization
        if (!isMasterAdmin) {
            const { data: userOrgAccess, error: accessError } = await serviceRoleSupabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', req.user.id)
                .eq('organization_id', orgId)
                .limit(1)
                .maybeSingle();

            if (accessError || !userOrgAccess) {
                return res.status(403).json({ 
                    message: 'Access denied: You do not have permission to view users for this organization' 
                });
            }
        }

        // Build query for organization users with role information
        let query = serviceRoleSupabase
            .from('users')
            .select(`
                id, username, email, full_name, system_role, 
                created_at, last_login, status, updated_at,
                onboarding_status, has_completed_onboarding, onboarding_completed_at,
                user_roles!user_roles_user_id_fkey!inner(
                    organization_id,
                    roles(id, name, slug)
                )
            `, { count: 'exact' })
            .eq('user_roles.organization_id', orgId)
            .order('created_at', { ascending: false });

        // Apply filters
        if (status && status !== 'all') {
            query = query.eq('status', status);
        }
        if (role_id && role_id !== 'all') {
            query = query.eq('user_roles.role_id', role_id);
        }
        if (search) {
            // Escape special characters and use safer search approach
            const escapedSearch = search.replace(/[%_]/g, '\\$&');
            query = query.or(`email.ilike.%${escapedSearch}%,full_name.ilike.%${escapedSearch}%`);
        }

        const { data: users, error, count } = await query
            .range(offset, offset + limit - 1);

        if (error) {
            console.error('Error fetching organization users:', error);
            return handleError(res, error, 'Error fetching organization users.');
        }


        // Transform data to include role information and clean up structure
        const transformedUsers = users?.map(user => {
            const roleData = user.user_roles?.[0]?.roles;
            return {
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                system_role: user.system_role,
                created_at: user.created_at,
                last_login: user.last_login,
                status: user.status,
                updated_at: user.updated_at,
                onboarding_status: user.onboarding_status,
                has_completed_onboarding: user.has_completed_onboarding,
                onboarding_completed_at: user.onboarding_completed_at,
                // Flatten role to match frontend expectations
                role: roleData ? roleData.name : null
            };
        }) || [];

        return res.status(200).json({
            data: transformedUsers,
            total: count,
            limit: limit,
            offset: offset,
            page: page
        });
    } catch (error) {
        console.error('Unexpected error fetching users:', error);
        handleError(res, error, 'Unexpected error fetching users.');
    }
});

// --- Get current user's information ---
router.get('/me', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const userEmail = req.user.email;
        
        console.log(`[UserRoutes] GET /me called for user: ${userEmail} (ID: ${userId})`);
        
        // Fetch user data from the users table
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .single();

        if (userError || !userData) {
            console.error(`[UserRoutes] Error fetching user data for ${userEmail}:`, userError);
            return res.status(404).json({ error: 'User not found' });
        }

        console.log(`[UserRoutes] User data retrieved for ${userEmail}`);
        
        // Return user information
        res.json({
            id: userData.id,
            email: userData.email,
            full_name: userData.full_name,
            username: userData.username,
            system_role: userData.system_role,
            status: userData.status,
            created_at: userData.created_at,
            last_login: userData.last_login,
            user_metadata: userData.user_metadata || {},
            app_metadata: userData.app_metadata || {}
        });

    } catch (error) {
        console.error('[UserRoutes] Error in GET /me:', error);
        return res.status(500).json({ 
            error: 'Failed to fetch user information',
            message: process.env.NODE_ENV === 'development' ? error.message : undefined 
        });
    }
});

// --- Get current user's admin status for frontend visibility ---
router.get('/me/admin-status', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const userEmail = req.user.email;
        
        console.log(`[AdminStatus] Checking admin status for user: ${userEmail} (ID: ${userId})`);
        
        // Check if user is master admin
        const { data: userData, error: userError } = await supabase
            .from('users')
            .select('system_role, email')
            .eq('id', userId)
            .single();

        if (userError) {
            console.error(`[AdminStatus] Error checking user system role for ${userEmail}:`, userError);
            return res.status(500).json({ error: 'Failed to check admin status' });
        }

        console.log(`[AdminStatus] User data for ${userEmail}:`, {
            systemRole: userData?.system_role,
            email: userData?.email
        });

        if (userData?.system_role === 'master_admin') {
            console.log(`[AdminStatus] User ${userEmail} is master admin`);
            return res.json({
                isAdmin: true,
                type: 'master_admin',
                permissions: ['all'],
                organizationId: null
            });
        }

        // Check all user roles first for debugging
        const { data: allUserRoles, error: allRolesError } = await supabase
            .from('user_roles')
            .select(`
                organization_id,
                is_active,
                roles!inner(
                    slug,
                    organization_id
                ),
                organizations!inner(
                    name,
                    status
                )
            `)
            .eq('user_id', userId);

        if (allRolesError) {
            console.error(`[AdminStatus] Error checking all user roles for ${userEmail}:`, allRolesError);
        } else {
            console.log(`[AdminStatus] All roles for user ${userEmail}:`, allUserRoles?.map(role => ({
                organizationId: role.organization_id,
                organizationName: role.organizations?.name,
                roleSlug: role.roles?.slug,
                isActive: role.is_active,
                orgStatus: role.organizations?.status
            })));
        }

        // Check if user has organization admin role using RBAC system
        // Accept 'org_admin', 'organization_admin', and 'law_firm_admin' slugs for compatibility
        const { data: userRoles, error: rolesError } = await supabase
            .from('user_roles')
            .select(`
                organization_id,
                roles!inner(
                    slug,
                    organization_id
                ),
                organizations!inner(
                    name,
                    status
                )
            `)
            .eq('user_id', userId)
            .in('roles.slug', ['organization_admin', 'org_admin', 'law_firm_admin'])
            .eq('is_active', true);

        if (rolesError) {
            console.error(`[AdminStatus] Error checking organization admin roles for ${userEmail}:`, rolesError);
            return res.status(500).json({ error: 'Failed to check admin status' });
        }

        console.log(`[AdminStatus] Organization admin roles for user ${userEmail}:`, userRoles?.map(role => ({
            organizationId: role.organization_id,
            organizationName: role.organizations?.name,
            roleSlug: role.roles?.slug,
            orgStatus: role.organizations?.status
        })));

        // Returns user organization roles from RBAC system
        // All role checking uses the RBAC user_roles table with proper role slug validation

        if (userRoles && userRoles.length > 0) {
            // Return the first active organization admin role
            const activeRole = userRoles.find(role => role.organizations.status === 'active') || userRoles[0];
            
            console.log(`[AdminStatus] User ${userEmail} is organization admin for:`, {
                organizationId: activeRole.organization_id,
                organizationName: activeRole.organizations.name,
                totalAdminOrgs: userRoles.length
            });
            
            return res.json({
                isAdmin: true,
                type: 'organization_admin',
                organizationId: activeRole.organization_id,
                organizationName: activeRole.organizations.name,
                organizations: userRoles.map(role => ({
                    id: role.organization_id,
                    name: role.organizations.name,
                    status: role.organizations.status
                }))
            });
        }

        // User is not an admin
        console.log(`[AdminStatus] User ${userEmail} is NOT an admin - no organization_admin roles found`);
        res.json({
            isAdmin: false,
            type: null,
            organizationId: null
        });

    } catch (error) {
        console.error('Error checking admin status:', error);
        res.status(500).json({ error: 'Failed to check admin status' });
    }
});

// --- Get details for a specific user with roles and organizations ---
router.get('/:userId', requirePermission('users:read'), async (req, res) => {
    const { userId } = req.params;

    // Basic UUID validation (optional but good practice)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    try {
        // Use UserService to get comprehensive user data with roles
        const userData = await userService.getUserWithRoles(userId);
        res.status(200).json(userData);

    } catch (error) {
        console.error('Error fetching user with roles:', error.message);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ message: 'User not found.' });
        }
        
        return res.status(500).json({
            message: 'Error fetching user details',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Get basic user details (legacy endpoint) ---
router.get('/:userId/basic', requirePermission('users:read'), async (req, res) => {
    const { userId } = req.params;

    // Basic UUID validation (optional but good practice)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    try {
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                return res.status(404).json({ message: 'User not found.' });
            }
            return handleError(res, error, 'Error fetching user details.');
        }
        // .single() should throw PGRST116 if not found, so this is a redundant check but safe.
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }

        res.status(200).json(user);
    } catch (error) {
        handleError(res, error, 'Unexpected error fetching user details.');
    }
});

// --- Update user role in organization (Master Admin or Org Admin only) ---
router.put('/:userId/role', authenticateToken, async (req, res) => {
    const { userId } = req.params;
    const { organization_id, role_id } = req.body;

    console.log(`[USER-ROUTES] PUT /:userId/role called`);
    console.log(`[USER-ROUTES] Request params:`, { userId });
    console.log(`[USER-ROUTES] Request body:`, { organization_id, role_id });
    console.log(`[USER-ROUTES] Request user:`, {
        id: req.user?.id,
        email: req.user?.email,
        system_role: req.user?.system_role
    });

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    
    console.log(`[USER-ROUTES] UUID validation - userId: ${userId}, valid: ${uuidRegex.test(userId)}`);
    
    if (!uuidRegex.test(userId)) {
        console.log(`[USER-ROUTES] UUID validation failed for userId`);
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    if (!organization_id || !role_id) {
        return res.status(400).json({ message: 'Organization ID and role ID are required.' });
    }

    try {
        // Check if user has permission to update roles in this organization
        const isMaster = req.user.system_role === 'master_admin';
        
        if (!isMaster) {
            // Check if user is org admin of the target organization
            // Check organization admin role using RBAC user_roles table
            const { data: userRole, error: roleError } = await supabase
                .from('user_roles')
                .select(`
                    roles!inner(slug)
                `)
                .eq('user_id', req.user.id)
                .eq('organization_id', organization_id)
                .in('roles.slug', ['organization_admin', 'org_admin', 'law_firm_admin'])
                .single();

            if (roleError || !userRole || !userRole.roles?.slug) {
                return res.status(403).json({
                    message: 'Insufficient permissions to update user roles in this organization.'
                });
            }
        }

        const result = await userService.updateUserRole(userId, organization_id, role_id, req.user.id);

        res.status(200).json({
            message: 'User role updated successfully',
            data: result
        });

    } catch (error) {
        console.error('Error updating user role:', error.message);
        
        if (error.message.includes('not found') || error.message.includes('not a member')) {
            return res.status(404).json({ message: error.message });
        }
        if (error.message.includes('inactive')) {
            return res.status(400).json({ message: error.message });
        }
        
        return res.status(500).json({
            message: 'Error updating user role',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Remove user from organization (Master Admin or Org Admin only) ---
router.delete('/:userId/organization/:organizationId', authenticateToken, async (req, res) => {
    const { userId, organizationId } = req.params;

    console.log(`[USER-ROUTES] DELETE /:userId/organization/:organizationId called`);
    console.log(`[USER-ROUTES] Request params:`, { userId, organizationId });
    console.log(`[USER-ROUTES] Request user:`, {
        id: req.user?.id,
        email: req.user?.email,
        system_role: req.user?.system_role
    });

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    
    console.log(`[USER-ROUTES] UUID validation - userId: ${userId}, valid: ${uuidRegex.test(userId)}`);
    console.log(`[USER-ROUTES] UUID validation - organizationId: ${organizationId}, valid: ${uuidRegex.test(organizationId)}`);
    
    if (!uuidRegex.test(userId) || !uuidRegex.test(organizationId)) {
        console.log(`[USER-ROUTES] UUID validation failed`);
        return res.status(400).json({ message: 'Invalid User ID or Organization ID format.' });
    }

    try {
        console.log(`[USER-ROUTES] Checking permissions for user removal`);
        
        // Check if user has permission to remove users from this organization
        const isMasterAdmin = req.user.system_role === 'master_admin';
        console.log(`[USER-ROUTES] Is Master Admin: ${isMasterAdmin}`);
        
        if (!isMasterAdmin) {
            console.log(`[USER-ROUTES] Checking if user is Organization Admin`);
            // Verify user has organization admin role in RBAC system
            // Check if user is org admin of the target organization
            const { data: userRole, error: roleError } = await supabase
                .from('user_roles')
                .select(`
                    roles!inner(slug)
                `)
                .eq('user_id', req.user.id)
                .eq('organization_id', organizationId)
                .in('roles.slug', ['organization_admin', 'org_admin', 'law_firm_admin'])
                .single();

            console.log(`[USER-ROUTES] User role query result:`, { userRole, roleError });

            if (roleError || !userRole || !userRole.roles?.slug) {
                console.log(`[USER-ROUTES] Permission denied - not organization admin`);
                return res.status(403).json({
                    message: 'Insufficient permissions to remove users from this organization.'
                });
            }
            console.log(`[USER-ROUTES] User is organization admin`);
        }

        console.log(`[USER-ROUTES] Calling userService.removeUserFromOrganization`);
        const result = await userService.removeUserFromOrganization(userId, organizationId, req.user.id);
        console.log(`[USER-ROUTES] User removal successful:`, result);

        res.status(200).json({
            message: 'User removed from organization successfully',
            data: result
        });

    } catch (error) {
        console.error('Error removing user from organization:', error.message);
        
        if (error.message.includes('not found') || error.message.includes('not a member')) {
            return res.status(404).json({ message: error.message });
        }
        if (error.message.includes('inactive')) {
            return res.status(400).json({ message: error.message });
        }
        
        return res.status(500).json({
            message: 'Error removing user from organization',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Permanently delete user account (Master Admin only) ---
router.delete('/:userId/permanent', authenticateToken, isMasterAdmin, async (req, res) => {
    const { userId } = req.params;

    console.log(`[USER-ROUTES] DELETE /:userId/permanent called`);
    console.log(`[USER-ROUTES] Request params:`, { userId });
    console.log(`[USER-ROUTES] Request user (master admin):`, {
        id: req.user?.id,
        email: req.user?.email,
        system_role: req.user?.system_role
    });

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    
    if (!uuidRegex.test(userId)) {
        console.log(`[USER-ROUTES] UUID validation failed`);
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    try {
        console.log(`[USER-ROUTES] Starting permanent user deletion for userId: ${userId}`);
        
        // First, get all organizations this user belongs to and remove them
        const { data: userOrgs, error: orgError } = await supabase
            .from('user_roles')
            .select('organization_id')
            .eq('user_id', userId);
            
        if (!orgError && userOrgs) {
            console.log(`[USER-ROUTES] User belongs to ${userOrgs.length} organizations, removing from all`);
            for (const org of userOrgs) {
                try {
                    await userService.removeUserFromOrganization(userId, org.organization_id, req.user.id);
                    console.log(`[USER-ROUTES] Removed user from organization ${org.organization_id}`);
                } catch (removeError) {
                    console.error(`[USER-ROUTES] Error removing from org ${org.organization_id}:`, removeError.message);
                }
            }
        }
        
        // Delete from organization_users table if any entries exist
        const { error: orgUsersDeleteError } = await supabase
            .from('organization_users')
            .delete()
            .eq('user_id', userId);
            
        if (orgUsersDeleteError) {
            console.error(`[USER-ROUTES] Error deleting from organization_users:`, orgUsersDeleteError);
        }
        
        // Delete from users table
        const { error: usersDeleteError } = await supabase
            .from('users')
            .delete()
            .eq('id', userId);
            
        if (usersDeleteError) {
            console.error(`[USER-ROUTES] Error deleting from users table:`, usersDeleteError);
        }
        
        // Finally, delete from Supabase Auth
        const { error: authDeleteError } = await supabase.auth.admin.deleteUser(userId);
        
        if (authDeleteError) {
            console.error(`[USER-ROUTES] Error deleting from Supabase Auth:`, authDeleteError);
            throw new Error(`Failed to delete user from authentication system: ${authDeleteError.message}`);
        }
        
        console.log(`[USER-ROUTES] User ${userId} permanently deleted successfully`);
        
        // Log audit event
        await auditService.createAuditLog(
            null, // No specific organization
            req.user.id,
            'user_permanently_deleted',
            'user',
            userId,
            {
                deleted_user_id: userId,
                deleted_by: req.user.email,
                ip_address: req.ip,
                user_agent: req.get('user-agent')
            },
            'success'
        );
        
        res.status(200).json({
            message: 'User account permanently deleted',
            success: true
        });

    } catch (error) {
        console.error('Error permanently deleting user:', error.message);
        
        return res.status(500).json({
            message: 'Error permanently deleting user account',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Get available roles for an organization ---
router.get('/organization/:organizationId/roles', requirePermission('roles:read'), async (req, res) => {
    const { organizationId } = req.params;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(organizationId)) {
        return res.status(400).json({ message: 'Invalid Organization ID format.' });
    }

    try {
        const roles = await userService.getOrganizationRoles(organizationId);

        res.status(200).json({
            organization_id: organizationId,
            roles: roles
        });

    } catch (error) {
        console.error('Error fetching organization roles:', error.message);
        
        return res.status(500).json({
            message: 'Error fetching organization roles',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// --- Get organizations a specific user belongs to ---
router.get('/:userId/organizations', requirePermission('users:read'), async (req, res) => {
    const { userId } = req.params;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    try {
        // Query user roles from RBAC user_roles table
        const { data: userRoles, error } = await supabase
            .from('user_roles')
            .select(`
                id,
                organization_id,
                roles!inner(slug, name),
                organizations (
                    id,
                    name,
                    industry,
                    description,
                    status,
                    organization_type
                )
            `)
            .eq('user_id', userId);

        if (error) {
            console.error(`Error fetching organizations for user ${userId}:`, error.message);
            return handleError(res, error, 'Error fetching user organizations.');
        }

        // Flatten the structure to make it easier for the frontend
        const userOrganizations = userRoles.map(userRole => ({
            user_role_id: userRole.id,
            organization_id: userRole.organization_id,
            role: userRole.roles?.slug || 'unknown',
            role_display_name: userRole.roles?.name || 'Unknown Role',
            ...userRole.organizations // Spread organization details
        }));

        res.status(200).json(userOrganizations);
    } catch (error) {
        handleError(res, error, 'Unexpected error fetching user organizations.');
    }
});


// --- Update user details ---
router.put('/:userId', requirePermission('users:update'), async (req, res) => {
    const { userId } = req.params;
    const { full_name, system_role, status } = req.body;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    const updatePayload = {};
    if (full_name !== undefined) updatePayload.full_name = full_name;
    if (system_role !== undefined) {
        if (!['user', 'beta_tester', 'developer', 'admin', 'master_admin'].includes(system_role)) {
            return res.status(400).json({ message: "Invalid system_role. Must be one of: 'user', 'beta_tester', 'developer', 'admin', 'master_admin'." });
        }
        updatePayload.system_role = system_role;
    }
    if (status !== undefined) {
        if (!['active', 'inactive'].includes(status)) {
            return res.status(400).json({ message: "Invalid status. Must be one of: 'active', 'inactive'." });
        }
        updatePayload.status = status;
    }

    if (Object.keys(updatePayload).length === 0) {
        return res.status(400).json({ message: 'No updateable fields provided (full_name, system_role, status).' });
    }

    // Add updated_at manually if your trigger isn't working or for explicit control
    // updatePayload.updated_at = new Date().toISOString();

    try {
        const { data: updatedUser, error } = await supabase
            .from('users')
            .update(updatePayload)
            .eq('id', userId)
            .select()
            .single();

        if (error) {
            if (error.code === 'PGRST116') { // Not found
                return res.status(404).json({ message: 'User not found to update.' });
            }
            return handleError(res, error, 'Error updating user details.');
        }
        if (!updatedUser) { // Should be caught by PGRST116
             return res.status(404).json({ message: 'User not found after update attempt (should not happen if PGRST116 is handled).' });
        }

        res.status(200).json(updatedUser);
    } catch (error) {
        handleError(res, error, 'Unexpected error updating user details.');
    }
});

// --- Admin password reset (Master Admin only) ---
router.post('/:userId/admin-reset-password', isMasterAdmin, async (req, res) => {
    const { userId } = req.params;
    const { newPassword } = req.body;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    if (!newPassword) {
        return res.status(400).json({ message: 'New password is required.' });
    }

    try {
        // Get organization ID and request metadata for audit logging
        const organizationId = req.headers['x-organization-id'] || 'system';
        const ipAddress = req.ip || req.connection?.remoteAddress || '127.0.0.1';
        const userAgent = req.headers['user-agent'] || 'Unknown';

        // Call service method to reset password
        const result = await userService.adminResetPassword(
            userId,
            newPassword,
            req.user.id,
            organizationId,
            ipAddress,
            userAgent
        );

        res.status(200).json({
            success: true,
            message: 'Password reset successfully'
        });

    } catch (error) {
        console.error('Error in admin password reset endpoint:', error.message);
        
        // Sanitize error messages - don't expose internal details
        if (error.message.includes('not found')) {
            return res.status(404).json({ message: 'User not found.' });
        }
        if (error.message.includes('Password must')) {
            return res.status(400).json({ message: error.message });
        }
        
        return res.status(500).json({
            message: 'Failed to reset password. Please try again.'
        });
    }
});

// --- Soft delete a user ---
router.delete('/:userId', requirePermission('users:delete'), async (req, res) => {
    const { userId } = req.params;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!uuidRegex.test(userId)) {
        return res.status(400).json({ message: 'Invalid User ID format.' });
    }

    try {
        // First, check if user exists and is not already inactive
        const { data: existingUser, error: fetchError } = await supabase
            .from('users')
            .select('status')
            .eq('id', userId)
            .single();

        if (fetchError) {
            if (fetchError.code === 'PGRST116') {
                return res.status(404).json({ message: 'User not found.' });
            }
            return handleError(res, fetchError, 'Error checking user status before delete.');
        }

        if (existingUser && existingUser.status === 'inactive') {
            return res.status(200).json({ message: 'User is already inactive.', user: existingUser });
        }

        const { data: updatedUser, error: updateError } = await supabase
            .from('users')
            .update({ status: 'inactive' /*, updated_at: new Date().toISOString() */ })
            .eq('id', userId)
            .select()
            .single();

        if (updateError) {
            // PGRST116 here means the user was deleted between the check and the update.
            if (updateError.code === 'PGRST116') {
                return res.status(404).json({ message: 'User not found to soft delete (possibly deleted concurrently).' });
            }
            return handleError(res, updateError, 'Error soft deleting user.');
        }
         if (!updatedUser) { // Should be caught by PGRST116
              return res.status(404).json({ message: 'User not found after soft delete attempt (should not happen if PGRST116 is handled).' });
         }

        // Optional: Disable Supabase Auth user
        // For now, as per instructions, focus on public.users table.
        // if (supabase.auth && supabase.auth.admin && supabase.auth.admin.updateUserById) {
        //     try {
        //         await supabase.auth.admin.updateUserById(userId, {
        //             // Supabase doesn't have a direct 'disable' flag like Firebase.
        //             // You might ban the user or set a custom metadata flag.
        //             // ban_duration: 'none' (to lift a ban), or a time string like '24h', '7d', '365d'
        //             // For a permanent "disable", you might use a very long ban_duration or rely on app logic + 'inactive' status.
        //             // For example, setting a custom metadata:
        //             // user_metadata: { disabled: true }
        //             // Or if you want to ban:
        //             // ban_duration: '876000h' // 100 years
        //         });
        //         console.log(`Supabase Auth user ${userId} also updated/banned as part of soft delete.`);
        //     } catch (authUpdateError) {
        //         console.error(`Failed to update/ban Supabase Auth user ${userId} during soft delete:`, authUpdateError);
        //         // Do not fail the whole operation for this, but log it.
        //     }
        // }


        res.status(200).json({ message: 'User successfully soft-deleted.', user: updatedUser });
    } catch (error) {
        handleError(res, error, 'Unexpected error soft deleting user.');
    }
});

// --- Cleanup orphaned users (Master Admin only) ---
router.post('/cleanup-orphaned', isMasterAdmin, async (req, res) => {
    try {
        console.log('[UserRoutes] Starting orphaned user cleanup...');
        
        const cleanupResult = await userService.cleanupOrphanedUsers();
        
        res.status(200).json({
            message: 'Orphaned user cleanup completed',
            result: cleanupResult
        });

    } catch (error) {
        return handleError(res, error, 'Error during orphaned user cleanup');
    }
});

// --- Get all users with organization memberships (Master Admin only) ---
router.get('/admin/users', isMasterAdmin, async (req, res) => {
    try {
        let { limit = 50, page = 1, search } = req.query;
        limit = parseInt(limit, 10);
        page = parseInt(page, 10);
        
        const offset = (page - 1) * limit;

        if (isNaN(limit) || isNaN(page) || limit < 1 || page < 1) {
            return res.status(400).json({ message: 'Invalid limit or page parameter. Both must be > 0.' });
        }

        const serviceRoleSupabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        // Build query for all users with their organization memberships and system roles
        let userQuery = serviceRoleSupabase
            .from('users')
            .select(`
                id, username, email, full_name, created_at, last_login, status, updated_at
            `, { count: 'exact' })
            .order('created_at', { ascending: false });

        // Apply search filter if provided
        if (search) {
            const escapedSearch = search.replace(/[%_]/g, '\\$&');
            userQuery = userQuery.or(`email.ilike.%${escapedSearch}%,full_name.ilike.%${escapedSearch}%`);
        }

        const { data: users, error: usersError, count } = await userQuery
            .range(offset, offset + limit - 1);

        if (usersError) {
            console.error('[AdminUsers] Error fetching users:', usersError);
            return res.status(500).json({ 
                message: 'Error fetching users',
                error: usersError.message 
            });
        }

        // Fetch system roles for all users
        const userIds = users.map(u => u.id);
        const { data: systemRoles, error: rolesError } = await serviceRoleSupabase
            .from('user_system_roles')
            .select('user_id, role_name, assigned_at')
            .in('user_id', userIds);

        if (rolesError) {
            console.error('[AdminUsers] Error fetching system roles:', rolesError);
        }

        // Fetch organization memberships for all users
        const { data: orgMemberships, error: orgError } = await serviceRoleSupabase
            .from('user_roles')
            .select(`
                user_id,
                organization_id,
                role_id,
                is_active,
                assigned_at,
                roles!inner(
                    id,
                    name,
                    slug
                ),
                organizations!inner(
                    id,
                    name,
                    status
                )
            `)
            .in('user_id', userIds);

        if (orgError) {
            console.error('[AdminUsers] Error fetching organization memberships:', orgError);
        }

        // Combine data
        const enrichedUsers = users.map(user => {
            const userSystemRoles = systemRoles?.filter(r => r.user_id === user.id) || [];
            const userOrgMemberships = orgMemberships?.filter(m => m.user_id === user.id) || [];

            return {
                ...user,
                system_roles: userSystemRoles.map(r => ({
                    role_name: r.role_name,
                    assigned_at: r.assigned_at
                })),
                organization_memberships: userOrgMemberships.map(m => ({
                    organization_id: m.organization_id,
                    organization_name: m.organizations?.name,
                    organization_status: m.organizations?.status,
                    role_id: m.role_id,
                    role_name: m.roles?.name,
                    role_slug: m.roles?.slug,
                    is_active: m.is_active,
                    joined_at: m.assigned_at
                }))
            };
        });

        return res.status(200).json({
            data: enrichedUsers,
            total: count,
            limit,
            offset,
            page
        });

    } catch (error) {
        console.error('[AdminUsers] Unexpected error:', error);
        return res.status(500).json({
            message: 'Unexpected error fetching users',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

export default router;
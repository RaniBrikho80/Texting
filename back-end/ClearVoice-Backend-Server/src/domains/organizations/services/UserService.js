import { createClient } from '@supabase/supabase-js';
import RoleService from './RoleService.js';
import RBACService from './RBACService.js';

/**
 * User Service - Comprehensive user management with RBAC integration
 * Handles user creation, organization assignment, and role management
 */
class UserService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        // Initialize RBAC services
        this.roleService = new RoleService();
        this.auditService = new RBACService();
    }

    /**
     * Get or create a role with fallback to organization's default role
     */
    async getOrCreateRole(organizationId, roleSlug, createdBy, maxRetries = 3) {
        // First, try to get existing role
        const { data: existingRole, error: fetchError } = await this.supabase
            .from('roles')
            .select('id')
            .eq('slug', roleSlug)
            .eq('organization_id', organizationId)
            .maybeSingle();

        if (existingRole) {
            console.log(`[UserService] Found existing role '${roleSlug}' with ID ${existingRole.id}`);
            return existingRole;
        }

        // If requesting organization_member but it doesn't exist, use the organization's default role
        if (roleSlug === 'organization_member') {
            console.log(`[UserService] Role 'organization_member' not found, looking for organization's default role...`);
            const { data: defaultRole, error: defaultError } = await this.supabase
                .from('roles')
                .select('id, slug')
                .eq('organization_id', organizationId)
                .eq('is_default', true)
                .maybeSingle();

            if (defaultRole) {
                console.log(`[UserService] Using organization's default role '${defaultRole.slug}' with ID ${defaultRole.id}`);
                return defaultRole;
            }
        }

        // Role doesn't exist and no fallback available, try to create it
        const roleConfig = {
            'organization_admin': {
                name: 'Organization Admin',
                description: 'Administrative access to organization settings and users'
            },
            'organization_member': {
                name: 'Organization Member',
                description: 'Standard member access to organization resources'
            }
        };

        const config = roleConfig[roleSlug];
        if (!config) {
            throw new Error(`Unknown role slug: ${roleSlug}`);
        }

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                console.log(`[UserService] Creating role '${roleSlug}' in organization ${organizationId} (attempt ${attempt})`);
                
                const { data: newRole, error: createError } = await this.supabase
                    .from('roles')
                    .insert({
                        organization_id: organizationId,
                        name: config.name,
                        slug: roleSlug,
                        description: config.description,
                        is_default: false, // Don't set as default if organization already has roles
                        created_by: createdBy,
                        created_at: new Date().toISOString()
                    })
                    .select('id')
                    .single();

                if (newRole) {
                    console.log(`[UserService] Successfully created role '${roleSlug}' with ID ${newRole.id}`);
                    return newRole;
                }

                // If creation failed due to duplicate, immediately try to fetch existing role
                if (createError && (createError.code === '23505' || createError.message.includes('duplicate key'))) {
                    console.log(`[UserService] Role creation race condition detected on attempt ${attempt}, fetching existing role...`);
                    
                    // Wait a moment for the other transaction to complete
                    await new Promise(resolve => setTimeout(resolve, 50 * attempt));
                    
                    const { data: existingRole, error: refetchError } = await this.supabase
                        .from('roles')
                        .select('id')
                        .eq('slug', roleSlug)
                        .eq('organization_id', organizationId)
                        .maybeSingle();

                    if (existingRole) {
                        console.log(`[UserService] Found existing role '${roleSlug}' with ID ${existingRole.id} after race condition`);
                        return existingRole;
                    }

                    if (refetchError) {
                        console.warn(`[UserService] Refetch error on attempt ${attempt}: ${refetchError.message}`);
                    }

                    // If still not found, continue to retry
                    continue;
                }

                // Other creation error
                if (createError) {
                    throw new Error(`Failed to create role '${roleSlug}': ${createError.message}`);
                }

            } catch (error) {
                console.error(`[UserService] Error on attempt ${attempt}: ${error.message}`);
                if (attempt === maxRetries) {
                    throw new Error(`Failed to get/create role '${roleSlug}' after ${maxRetries} attempts: ${error.message}`);
                }
                // Wait a bit before retrying
                await new Promise(resolve => setTimeout(resolve, 100 * attempt));
            }
        }

        throw new Error(`Failed to get/create role '${roleSlug}' after ${maxRetries} attempts`);
    }

    /**
     * Check if organization has reached its monthly call limit
     * @param {string} organizationId - Organization ID to check
     * @returns {Promise<{canMakeCall: boolean, currentCount: number, maxCalls: number}>}
     */
    async checkOrganizationCallLimit(organizationId) {
        try {
            // Get organization's max_calls limit
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('max_calls')
                .eq('id', organizationId)
                .single();

            if (orgError) {
                throw new Error(`Failed to fetch organization: ${orgError.message}`);
            }

            if (!org) {
                throw new Error('Organization not found');
            }

            // Get start and end of current month
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

            // Count current month's calls for the organization (more efficient count)
            const { count: currentCount, error: countError } = await this.supabase
                .from('calls')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .gte('created_at', startOfMonth.toISOString())
                .lte('created_at', endOfMonth.toISOString());

            if (countError) {
                throw new Error(`Failed to count organization calls: ${countError.message}`);
            }

            const callCount = currentCount || 0;
            const maxCalls = org.max_calls || Infinity; // Default to no limit if null/undefined
            const canMakeCall = callCount < maxCalls;

            return {
                canMakeCall,
                currentCount: callCount,
                maxCalls
            };

        } catch (error) {
            console.error('Error checking organization call limit:', error.message);
            throw error;
        }
    }

    /**
     * Check if organization has reached its user limit
     * @param {string} organizationId - Organization ID to check
     * @returns {Promise<{canAddUser: boolean, currentCount: number, maxUsers: number}>}
     */
    async checkOrganizationUserLimit(organizationId) {
        try {
            // Get organization's max_users limit
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('max_users')
                .eq('id', organizationId)
                .single();

            if (orgError) {
                throw new Error(`Failed to fetch organization: ${orgError.message}`);
            }

            if (!org) {
                throw new Error('Organization not found');
            }

            // Count current users in the organization using user_roles RBAC system
            const { data: memberships, error: countError } = await this.supabase
                .from('user_roles')
                .select('user_id')
                .eq('organization_id', organizationId);

            if (countError) {
                throw new Error(`Failed to count organization users: ${countError.message}`);
            }

            const currentCount = memberships ? memberships.length : 0;
            const maxUsers = org.max_users;
            const canAddUser = currentCount < maxUsers;

            return {
                canAddUser,
                currentCount,
                maxUsers
            };

        } catch (error) {
            console.error('Error checking organization user limit:', error.message);
            throw error;
        }
    }


    /**
     * Create a new user with Supabase Auth integration, organization assignment, and role assignment
     * @param {Object} userData - User data
     * @param {string} userData.email - User email
     * @param {string} userData.password - User password
     * @param {string} userData.full_name - User full name
     * @param {string} userData.system_role - System role (user, beta_tester, developer, admin, master_admin)
     * @param {string} userData.organization_id - Organization to assign user to
     * @param {string} userData.role_id - Role ID to assign to user (optional)
     * @param {string} userData.username - Username (optional)
     * @param {string} createdBy - ID of user creating this user
     * @param {boolean} skipUserLimit - Whether to skip user limit checking (for master admins)
     * @returns {Promise<Object>} Created user with organization and role assignments
     */
    async createUserWithOrganizationAndRole(userData, createdBy, skipUserLimit = false) {
        const { 
            email, 
            password, 
            full_name, 
            system_role, 
            organization_id, 
            role_id, 
            username 
        } = userData;

        // Validate required fields
        if (!email || !password || !full_name || !system_role || !organization_id) {
            throw new Error('Email, password, full_name, system_role, and organization_id are required');
        }

        // Validate system role - updated for new enum values
        if (!['user', 'beta_tester', 'developer', 'admin', 'master_admin'].includes(system_role)) {
            throw new Error("Invalid system_role. Must be one of: 'user', 'beta_tester', 'developer', 'admin', 'master_admin'");
        }

        let authUser = null;
        let publicUser = null;
        let membership = null;
        let roleAssignment = null;

        try {
            console.log(`[UserService] Creating user ${email} for organization ${organization_id}`);

            // Step 0: Check for existing users by email first
            const { data: existingUserByEmail, error: emailCheckError } = await this.supabase
                .from('users')
                .select('id, email, status')
                .eq('email', email)
                .single();

            if (emailCheckError && emailCheckError.code !== 'PGRST116') { // PGRST116 = no rows returned
                throw new Error(`Error checking existing user by email: ${emailCheckError.message}`);
            }

            if (existingUserByEmail) {
                throw new Error(`User with email ${email} already exists in the system`);
            }

            // Step 1: Create user in Supabase Auth
            const { data: authUserResponse, error: authError } = await this.supabase.auth.admin.createUser({
                email: email,
                password: password,
                email_confirm: true, // Auto-confirm for admin-created users
                user_metadata: {
                    full_name: full_name,
                    system_role: system_role,
                    created_by: createdBy
                }
            });

            if (authError) {
                if (authError.message && authError.message.toLowerCase().includes('user already registered')) {
                    throw new Error('User with this email already exists in authentication system');
                }
                throw new Error(`Authentication error: ${authError.message}`);
            }

            if (!authUserResponse || !authUserResponse.user) {
                throw new Error('Authentication user creation did not return expected user object');
            }

            authUser = authUserResponse.user;
            console.log(`[UserService] Auth user created: ${authUser.id}`);

            // Step 2: Create or update user in public.users table using UPSERT to handle race conditions
            console.log(`[UserService] Creating/updating public user record for: ${authUser.id}`);
            
            const { data: publicUserData, error: publicUserError } = await this.supabase
                .from('users')
                .upsert({
                    id: authUser.id,
                    full_name: full_name,
                    email: authUser.email,
                    username: username || null,
                    system_role: system_role,
                    status: 'active',
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'id',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            if (publicUserError) {
                throw new Error(`Public user upsert error: ${publicUserError.message}`);
            }

            publicUser = publicUserData;
            console.log(`[UserService] Public user upserted successfully: ${publicUser.id}`);

            // Step 3: Verify organization exists
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, status')
                .eq('id', organization_id)
                .single();

            if (orgError || !organization) {
                throw new Error(`Organization not found: ${organization_id}`);
            }

            if (organization.status !== 'active') {
                throw new Error(`Cannot assign user to inactive organization: ${organization.name}`);
            }

            // Step 4: Check organization user limit (unless skipped for master admins)
            if (!skipUserLimit) {
                const limitCheck = await this.checkOrganizationUserLimit(organization_id);
                if (!limitCheck.canAddUser) {
                    throw new Error(`Organization has reached its user limit (${limitCheck.currentCount}/${limitCheck.maxUsers}). Cannot add more users.`);
                }
                console.log(`[UserService] Organization user limit check passed: ${limitCheck.currentCount}/${limitCheck.maxUsers}`);
            } else {
                console.log(`[UserService] Skipping user limit check for master admin operation`);
            }

            // Step 5: Assign organization role using RBAC system
            // Map the system role to appropriate RBAC role
            let roleSlug;
            switch (system_role) {
                case 'master_admin':
                case 'admin':
                    roleSlug = 'organization_admin';
                    break;
                case 'developer':
                case 'beta_tester':
                case 'user':
                default:
                    roleSlug = 'organization_member';
                    break;
            }
            
            console.log(`[UserService] Assigning role ${roleSlug} to user ${authUser.id} in organization ${organization_id}`);
            
            // Get or create the role with retry logic for race conditions
            let roleData = await this.getOrCreateRole(organization_id, roleSlug, createdBy);

            // Use RoleService to assign the role
            const assignedRole = await this.roleService.assignUserToRole(
                authUser.id,
                roleData.id,
                organization_id,
                createdBy
            );
            
            if (!assignedRole || assignedRole.error) {
                throw new Error(`Role assignment error: ${assignedRole?.error || 'Failed to assign role'}`);
            }

            console.log(`[UserService] Successfully assigned role ${roleSlug} to user ${authUser.id}`);

            // Step 5: Assign role if specified
            if (role_id) {
                let finalRoleId = role_id;
                let roleName = '';

                // Check if this looks like a template slug (starts with 'template_' or is a known template)
                if (typeof role_id === 'string' && (role_id.startsWith('template_') || ['org_admin', 'agent', 'manager'].includes(role_id))) {
                    // This is a role template slug - find the template and clone it
                    console.log(`[UserService] Role ${role_id} appears to be a template slug, looking up template...`);
                    
                    // Handle both 'template_org_admin' and 'org_admin' formats
                    let templateSlug = role_id;
                    if (role_id.startsWith('template_')) {
                        templateSlug = role_id.replace('template_', '');
                    }
                    
                    const { data: template, error: templateError } = await this.supabase
                        .from('roles')
                        .select('id, name, slug, is_system_template, is_active')
                        .eq('slug', templateSlug)
                        .eq('is_system_template', true)
                        .eq('is_active', true)
                        .single();

                    if (templateError || !template) {
                        throw new Error(`Role template not found: ${templateSlug} (original: ${role_id})`);
                    }

                    console.log(`[UserService] Found template ${template.id} (${template.name}), assigning directly to user`);
                    
                    // Assign the template role directly - no cloning needed
                    finalRoleId = template.id;
                    roleName = template.name;
                    console.log(`[UserService] Will assign template role ${finalRoleId} (${roleName}) directly to user`);
                } else {
                    // This should be a regular role ID - verify it exists and belongs to the organization
                    const { data: role, error: roleError } = await this.supabase
                        .from('roles')
                        .select('id, name, organization_id, is_active, is_system_template')
                        .eq('id', role_id)
                        .single();

                    if (roleError || !role) {
                        throw new Error(`Role not found: ${role_id}`);
                    }

                    if (role.is_system_template) {
                        throw new Error(`Cannot directly assign system template. Use template slug instead: ${role_id}`);
                    }

                    if (role.organization_id !== organization_id) {
                        throw new Error(`Role not found or does not belong to organization: ${role_id}`);
                    }

                    if (!role.is_active) {
                        throw new Error(`Cannot assign inactive role: ${role.name}`);
                    }

                    finalRoleId = role_id;
                    roleName = role.name;
                }

                // Assign role using RoleService
                roleAssignment = await this.roleService.assignUserToRole(
                    authUser.id,
                    finalRoleId,
                    organization_id,
                    createdBy
                );

                console.log(`[UserService] Role assigned: ${roleName} to user ${authUser.id}`);
            }

            // Step 6: Log audit event
            await this.auditService.createAuditLog(
                organization_id,
                createdBy,
                'user_created',
                'user',
                authUser.id,
                {
                    email: email,
                    full_name: full_name,
                    system_role: system_role,
                    role_assigned: role_id ? true : false,
                    target_user_id: authUser.id,
                    ip_address: '127.0.0.1',
                    user_agent: 'UserService'
                },
                'success'
            );

            // Return comprehensive user data
            const result = {
                user: publicUser,
                membership: membership,
                organization: organization,
                role_assignment: roleAssignment,
                auth_user_id: authUser.id
            };

            console.log(`[UserService] User creation completed successfully: ${email}`);
            return result;

        } catch (error) {
            console.error(`[UserService] User creation failed: ${error.message}`);

            // Cleanup on failure - rollback in reverse order
            if (roleAssignment) {
                try {
                    await this.roleService.removeUserFromRole(authUser.id, role_id, createdBy);
                    console.log(`[UserService] Rolled back role assignment`);
                } catch (rollbackError) {
                    console.error(`[UserService] Failed to rollback role assignment: ${rollbackError.message}`);
                }
            }

            // Role assignment rollback is already handled above in roleAssignmentResult check

            if (publicUser) {
                try {
                    await this.supabase
                        .from('users')
                        .delete()
                        .eq('id', authUser.id);
                    console.log(`[UserService] Rolled back public user`);
                } catch (rollbackError) {
                    console.error(`[UserService] Failed to rollback public user: ${rollbackError.message}`);
                }
            }

            if (authUser) {
                try {
                    await this.supabase.auth.admin.deleteUser(authUser.id);
                    console.log(`[UserService] Rolled back auth user`);
                } catch (rollbackError) {
                    console.error(`[UserService] Failed to rollback auth user: ${rollbackError.message}`);
                }
            }

            throw error;
        }
    }

    /**
     * Create a new user without organization assignment (for public sign-up)
     * @param {Object} userData - User data
     * @param {string} userData.email - User email
     * @param {string} userData.full_name - User full name
     * @param {string} userData.username - Username (optional)
     * @param {string} userData.system_role - System role (defaults to 'user')
     * @returns {Promise<Object>} Created user data
     */
    async createStandaloneUser(userData) {
        const {
            email,
            full_name,
            username,
            system_role = 'user'
        } = userData;

        // Validate required fields
        if (!email || !full_name) {
            throw new Error('Email and full_name are required');
        }

        // Validate system role
        if (!['user', 'beta_tester', 'developer', 'admin', 'master_admin'].includes(system_role)) {
            throw new Error("Invalid system_role. Must be one of: 'user', 'beta_tester', 'developer', 'admin', 'master_admin'");
        }

        try {
            console.log(`[UserService] Creating standalone user: ${email}`);

            // Check for existing user by email
            const { data: existingUserByEmail, error: emailCheckError } = await this.supabase
                .from('users')
                .select('id, email, status')
                .eq('email', email)
                .single();

            if (emailCheckError && emailCheckError.code !== 'PGRST116') { // PGRST116 = no rows returned
                throw new Error(`Error checking existing user by email: ${emailCheckError.message}`);
            }

            if (existingUserByEmail) {
                throw new Error(`User with email ${email} already exists in the system`);
            }

            // This method is typically used with AuthService which handles auth user creation
            // So we just create the public user record with provided ID
            const result = {
                email: email.toLowerCase(),
                full_name: full_name,
                username: username || null,
                system_role: system_role,
                status: 'pending_verification'
            };

            console.log(`[UserService] Standalone user data prepared: ${email}`);
            return result;

        } catch (error) {
            console.error(`[UserService] Standalone user creation failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get user information with optional organization memberships
     * @param {string} userId - User ID
     * @param {boolean} includeOrganizations - Whether to include organization memberships
     * @returns {Promise<Object>} User data with optional organization info
     */
    async getUserWithMemberships(userId, includeOrganizations = true) {
        try {
            // Get basic user info
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('*')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            const result = { user };

            if (includeOrganizations) {
                // Get organization memberships via user_roles
                const { data: memberships, error: membershipError } = await this.supabase
                    .from('user_roles')
                    .select(`
                        organization_id,
                        role_id,
                        created_at,
                        organizations:organization_id (
                            id,
                            name,
                            slug,
                            status,
                            type
                        ),
                        roles:role_id (
                            id,
                            name,
                            slug,
                            description
                        )
                    `)
                    .eq('user_id', userId);

                if (membershipError) {
                    console.warn(`[UserService] Could not fetch memberships for user ${userId}: ${membershipError.message}`);
                    result.organizations = [];
                } else {
                    result.organizations = memberships || [];
                }
            }

            return result;

        } catch (error) {
            console.error(`[UserService] Failed to get user with memberships: ${error.message}`);
            throw error;
        }
    }

    /**
     * Add user to organization with role assignment
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} roleSlug - Role slug to assign (optional, defaults to organization_member)
     * @param {string} assignedBy - ID of user making the assignment
     * @returns {Promise<Object>} Assignment result
     */
    async addUserToOrganization(userId, organizationId, roleSlug = 'organization_member', assignedBy) {
        try {
            console.log(`[UserService] Adding user ${userId} to organization ${organizationId} with role ${roleSlug}`);

            // Verify user exists
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, system_role')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            // Verify organization exists and is active
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, status')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new Error(`Organization not found: ${organizationId}`);
            }

            if (organization.status !== 'active') {
                throw new Error(`Cannot assign user to inactive organization: ${organization.name}`);
            }

            // Check if user is already a member
            const { data: existingMembership, error: membershipCheckError } = await this.supabase
                .from('user_roles')
                .select('role_id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (existingMembership && !membershipCheckError) {
                throw new Error(`User is already a member of this organization`);
            }

            // Check organization user limit
            const limitCheck = await this.checkOrganizationUserLimit(organizationId);
            if (!limitCheck.canAddUser) {
                throw new Error(`Organization has reached its user limit (${limitCheck.currentCount}/${limitCheck.maxUsers}). Cannot add more users.`);
            }

            // Get or create the role
            const roleData = await this.getOrCreateRole(organizationId, roleSlug, assignedBy);

            // Assign role using RoleService
            const roleAssignment = await this.roleService.assignUserToRole(
                userId,
                roleData.id,
                organizationId,
                assignedBy
            );

            if (!roleAssignment || roleAssignment.error) {
                throw new Error(`Role assignment error: ${roleAssignment?.error || 'Failed to assign role'}`);
            }

            // Log audit event
            await this.auditService.createAuditLog(
                organizationId,
                assignedBy,
                'user_added_to_organization',
                'user',
                userId,
                {
                    email: user.email,
                    full_name: user.full_name,
                    role_assigned: roleSlug,
                    target_user_id: userId,
                    organization_id: organizationId,
                    ip_address: '127.0.0.1',
                    user_agent: 'UserService'
                },
                'success'
            );

            console.log(`[UserService] Successfully added user ${userId} to organization ${organizationId}`);

            return {
                success: true,
                user: user,
                organization: organization,
                role_assignment: roleAssignment
            };

        } catch (error) {
            console.error(`[UserService] Failed to add user to organization: ${error.message}`);
            throw error;
        }
    }

    /**
     * Remove user from organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} removedBy - ID of user making the removal
     * @returns {Promise<Object>} Removal result
     */
    async removeUserFromOrganization(userId, organizationId, removedBy) {
        try {
            console.log(`[UserService] Removing user ${userId} from organization ${organizationId}`);

            // Verify user exists
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            // Get current membership
            const { data: membership, error: membershipError } = await this.supabase
                .from('user_roles')
                .select('role_id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (membershipError || !membership) {
                throw new Error(`User is not a member of this organization`);
            }

            // Remove role assignment
            const result = await this.roleService.removeUserFromRole(
                userId,
                membership.role_id,
                removedBy
            );

            if (!result || result.error) {
                throw new Error(`Failed to remove user from organization: ${result?.error || 'Unknown error'}`);
            }

            // Log audit event
            await this.auditService.createAuditLog(
                organizationId,
                removedBy,
                'user_removed_from_organization',
                'user',
                userId,
                {
                    email: user.email,
                    full_name: user.full_name,
                    target_user_id: userId,
                    organization_id: organizationId,
                    ip_address: '127.0.0.1',
                    user_agent: 'UserService'
                },
                'success'
            );

            console.log(`[UserService] Successfully removed user ${userId} from organization ${organizationId}`);

            return {
                success: true,
                user: user
            };

        } catch (error) {
            console.error(`[UserService] Failed to remove user from organization: ${error.message}`);
            throw error;
        }
    }

    /**
     * Check if user has any organization memberships
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Membership status
     */
    async checkUserOrganizationMemberships(userId) {
        try {
            const { data: memberships, error } = await this.supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId);

            if (error) {
                throw new Error(`Failed to check user memberships: ${error.message}`);
            }

            return {
                hasOrganizations: (memberships && memberships.length > 0),
                organizationCount: memberships ? memberships.length : 0,
                organizationIds: memberships ? memberships.map(m => m.organization_id) : []
            };

        } catch (error) {
            console.error(`[UserService] Failed to check user organization memberships: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get users without any organization memberships
     * @param {number} limit - Limit number of results
     * @param {number} offset - Offset for pagination
     * @returns {Promise<Array>} Users without organizations
     */
    async getUsersWithoutOrganizations(limit = 100, offset = 0) {
        try {
            const { data: users, error } = await this.supabase
                .from('users')
                .select(`
                    id,
                    email,
                    full_name,
                    username,
                    system_role,
                    status,
                    created_at
                `)
                .not('id', 'in', `(
                    SELECT DISTINCT user_id
                    FROM user_roles
                    WHERE user_id IS NOT NULL
                )`)
                .eq('status', 'active')
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new Error(`Failed to get users without organizations: ${error.message}`);
            }

            return users || [];

        } catch (error) {
            console.error(`[UserService] Failed to get users without organizations: ${error.message}`);
            throw error;
        }
    }

    /**
     * Clean up orphaned user records (public users without auth users)
     * This method helps prevent constraint violations by removing incomplete user records
     * @returns {Promise<Object>} Cleanup results
     */
    async cleanupOrphanedUsers() {
        try {
            console.log('[UserService] Starting orphaned user cleanup...');

            // Get all public users
            const { data: publicUsers, error: publicUsersError } = await this.supabase
                .from('users')
                .select('id, email, created_at');

            if (publicUsersError) {
                throw new Error(`Failed to fetch public users: ${publicUsersError.message}`);
            }

            const orphanedUsers = [];
            const validUsers = [];

            // Check each public user against auth users
            for (const publicUser of publicUsers) {
                try {
                    const { data: authUser, error: authError } = await this.supabase.auth.admin.getUserById(publicUser.id);
                    
                    if (authError || !authUser.user) {
                        orphanedUsers.push(publicUser);
                    } else {
                        validUsers.push(publicUser);
                    }
                } catch (error) {
                    // If we can't check the auth user, consider it orphaned
                    orphanedUsers.push(publicUser);
                }
            }

            console.log(`[UserService] Found ${orphanedUsers.length} orphaned users out of ${publicUsers.length} total`);

            // Remove orphaned users
            const cleanupResults = [];
            for (const orphanedUser of orphanedUsers) {
                try {
                    // Remove from user_roles table (RBAC system)
                    await this.supabase
                        .from('user_roles')
                        .delete()
                        .eq('user_id', orphanedUser.id);

                    // Remove from users table
                    await this.supabase
                        .from('users')
                        .delete()
                        .eq('id', orphanedUser.id);

                    cleanupResults.push({
                        id: orphanedUser.id,
                        email: orphanedUser.email,
                        status: 'cleaned'
                    });

                    console.log(`[UserService] Cleaned up orphaned user: ${orphanedUser.email}`);
                } catch (error) {
                    cleanupResults.push({
                        id: orphanedUser.id,
                        email: orphanedUser.email,
                        status: 'failed',
                        error: error.message
                    });
                    console.error(`[UserService] Failed to cleanup user ${orphanedUser.email}: ${error.message}`);
                }
            }

            const result = {
                totalUsers: publicUsers.length,
                validUsers: validUsers.length,
                orphanedUsers: orphanedUsers.length,
                cleanedUp: cleanupResults.filter(r => r.status === 'cleaned').length,
                failed: cleanupResults.filter(r => r.status === 'failed').length,
                details: cleanupResults
            };

            console.log(`[UserService] Cleanup completed: ${result.cleanedUp} cleaned, ${result.failed} failed`);
            return result;

        } catch (error) {
            console.error(`[UserService] Orphaned user cleanup failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get user with organization memberships and roles
     * @param {string} userId - User ID
     * @returns {Promise<Object>} User with memberships and roles
     */
    async getUserWithRoles(userId) {
        try {
            // Get user basic info
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('*')
                .eq('id', userId)
                .single();

            if (userError) {
                throw new Error(`User not found: ${userError.message}`);
            }

            // Get user roles (organization memberships) - migrated to user_roles table
            const { data: userRoles, error: membershipError } = await this.supabase
                .from('user_roles')
                .select(`
                    id,
                    organization_id,
                    role_id,
                    created_at,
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
                .eq('user_id', userId)
                .order('created_at', { ascending: false });

            if (membershipError) {
                console.error(`[UserService] Error fetching user roles: ${membershipError.message}`);
                throw new Error(`Error fetching user roles: ${membershipError.message}`);
            }

            // Transform user_roles data to match the expected membership format
            const membershipWithRoles = await Promise.all(
                userRoles.map(async (userRole) => {
                    try {
                        // Get the full role details
                        const roleDetails = await this.roleService.getRole(userRole.roles.slug);
                        
                        return {
                            membership_id: userRole.id,
                            organization_id: userRole.organization_id,
                            role: userRole.roles.slug === 'organization_admin' ? 'admin' : 'member',
                            status: 'active', // user_roles doesn't have status, default to active
                            organizations: userRole.organizations,
                            assigned_role: roleDetails
                        };
                    } catch (roleError) {
                        console.warn(`[UserService] Could not fetch role details for ${userRole.roles.slug}: ${roleError.message}`);
                        return {
                            membership_id: userRole.id,
                            organization_id: userRole.organization_id,
                            role: userRole.roles.slug === 'organization_admin' ? 'admin' : 'member',
                            status: 'active',
                            organizations: userRole.organizations,
                            assigned_role: null
                        };
                    }
                })
            );

            return {
                user: user,
                memberships: membershipWithRoles
            };

        } catch (error) {
            console.error(`[UserService] Error getting user with roles: ${error.message}`);
            throw error;
        }
    }

    /**
     * Update user role in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} newRoleId - New role ID
     * @param {string} updatedBy - ID of user making the change
     * @returns {Promise<Object>} Updated role assignment
     */
    async updateUserRole(userId, organizationId, newRoleId, updatedBy) {
        try {
            console.log(`[UserService] Updating role for user ${userId} in org ${organizationId} to role ${newRoleId}`);

            // Check if user has an existing role in organization (using maybeSingle to avoid errors)
            const { data: existingUserRoles, error: membershipError } = await this.supabase
                .from('user_roles')
                .select('id, role_id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId);

            const hasExistingRole = existingUserRoles && existingUserRoles.length > 0;
            console.log(`[UserService] User ${userId} existing roles in org ${organizationId}:`, {
                count: existingUserRoles?.length || 0,
                roles: existingUserRoles?.map(r => r.role_id) || [],
                error: membershipError?.message || null
            });

            // Get current role assignment and remove it if exists
            let currentRole = null;
            
            if (hasExistingRole) {
                // User has an existing entry in user_roles
                try {
                    currentRole = await this.roleService.getUserRole(userId, organizationId);
                    console.log(`[UserService] User ${userId} current role: ${currentRole?.name || 'none'}`);
                } catch (error) {
                    console.log(`[UserService] User ${userId} getUserRole error: ${error.message}`);
                }

                // Remove current role if exists
                // Signature: removeUserFromRole(userId, organizationId, revokedBy)
                if (currentRole) {
                    await this.roleService.removeUserFromRole(userId, organizationId, updatedBy);
                    console.log(`[UserService] Removed current role: ${currentRole.name}`);
                } else {
                    // Role entry exists in user_roles but no role found via roleService
                    // This can happen if the role data is inconsistent - clean up by removing the existing entry
                    for (const existingRole of existingUserRoles) {
                        console.log(`[UserService] Cleaning up orphan user_role entry: ${existingRole.id}`);
                        const { error: deleteError } = await this.supabase
                            .from('user_roles')
                            .delete()
                            .eq('id', existingRole.id);
                        if (deleteError) {
                            console.warn(`[UserService] Failed to clean up orphan entry: ${deleteError.message}`);
                        }
                    }
                }
            } else {
                console.log(`[UserService] User ${userId} has no existing role in org ${organizationId}, will create new assignment`);
            }

            // Assign new role (this also adds user to organization if not already a member)
            // Signature: assignUserToRole(userId, roleId, organizationId, assignedBy, expiresAt, notes)
            const roleAssignment = await this.roleService.assignUserToRole(
                userId,
                newRoleId,
                organizationId,
                updatedBy,
                null,
                JSON.stringify({
                    action: 'role_update',
                    previous_role_id: currentRole?.id || null,
                    user_agent: 'UserService',
                    ip_address: '127.0.0.1'
                })
            );

            // Log audit event
            await this.auditService.createAuditLog(
                organizationId,
                updatedBy,
                'user_role_updated',
                'user_role',
                userId,
                {
                    previous_role_id: currentRole?.id || null,
                    previous_role_name: currentRole?.name || null,
                    new_role_id: newRoleId,
                    new_role_name: roleAssignment.role?.name || 'Unknown',
                    target_user_id: userId,
                    ip_address: '127.0.0.1',
                    user_agent: 'UserService'
                },
                'success'
            );

            console.log(`[UserService] Role update completed for user ${userId}`);
            return roleAssignment;

        } catch (error) {
            console.error(`[UserService] Error updating user role: ${error.message}`);
            throw error;
        }
    }

    /**
     * Remove user from organization (soft delete membership)
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} removedBy - ID of user making the change
     * @returns {Promise<Object>} Updated membership
     */
    async removeUserFromOrganization(userId, organizationId, removedBy) {
        try {
            console.log(`[UserService] Removing user ${userId} from organization ${organizationId}`);

            // Check if user has a role in the organization
            const { data: userRole, error: membershipError } = await this.supabase
                .from('user_roles')
                .select('id, role_id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            // If user has a role, remove it
            if (userRole && !membershipError) {
                console.log(`[UserService] User has role, removing role assignment`);
                try {
                    await this.roleService.removeUserFromRole(userId, organizationId, removedBy);
                    console.log(`[UserService] Removed user role assignment for user ${userId} in org ${organizationId}`);
                } catch (error) {
                    console.error(`[UserService] Error removing user role: ${error.message}`);
                    throw new Error(`Error removing user from organization: ${error.message}`);
                }

                // Log audit event for role removal
                await this.auditService.createAuditLog(
                    organizationId,
                    removedBy,
                    'user_removed_from_organization',
                    'user_role',
                    userRole.id,
                    {
                        user_role_id: userRole.id,
                        target_user_id: userId,
                        role_id: userRole.role_id,
                        ip_address: '127.0.0.1',
                        user_agent: 'UserService'
                    },
                    'success'
                );
            } else {
                console.log(`[UserService] User has no role in organization, proceeding with removal`);
            }

            // Check if user is in organization_users table
            const { data: orgUser, error: orgUserError } = await this.supabase
                .from('organization_users')
                .select('id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (orgUser && !orgUserError) {
                // Remove from organization_users table
                const { error: deleteError } = await this.supabase
                    .from('organization_users')
                    .delete()
                    .eq('user_id', userId)
                    .eq('organization_id', organizationId);

                if (deleteError) {
                    throw new Error(`Failed to remove user from organization_users: ${deleteError.message}`);
                }

                console.log(`[UserService] Removed user from organization_users table`);
            } else {
                console.log(`[UserService] User not found in organization_users table`);
            }

            console.log(`[UserService] User ${userId} removed from organization ${organizationId}`);
            return { success: true };

        } catch (error) {
            console.error(`[UserService] Error removing user from organization: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get available roles for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Available roles
     */
    async getOrganizationRoles(organizationId) {
        try {
            return await this.roleService.getRoles(organizationId);
        } catch (error) {
            console.error(`[UserService] Error getting organization roles: ${error.message}`);
            throw error;
        }
    }

    /**
     * Admin password reset - Directly set user password without email verification
     * @param {string} userId - User ID
     * @param {string} newPassword - New password
     * @param {string} adminUserId - Admin user ID performing the reset
     * @param {string} organizationId - Organization ID for audit logging
     * @param {string} ipAddress - Request IP address
     * @param {string} userAgent - Request user agent
     * @returns {Promise<Object>} Reset result
     */
    async adminResetPassword(userId, newPassword, adminUserId, organizationId, ipAddress = '127.0.0.1', userAgent = 'Unknown') {
        try {
            console.log(`[UserService] Admin password reset initiated for user ${userId} by admin ${adminUserId}`);

            // Comprehensive password validation - all requirements must be met
            if (!newPassword) {
                throw new Error('Password must be at least 12 characters long');
            }

            const hasMinLength = newPassword.length >= 12;
            const hasUppercase = /[A-Z]/.test(newPassword);
            const hasLowercase = /[a-z]/.test(newPassword);
            const hasNumber = /[0-9]/.test(newPassword);
            
            if (!hasMinLength) {
                throw new Error('Password must be at least 12 characters long');
            }
            
            if (!hasUppercase || !hasLowercase || !hasNumber) {
                throw new Error('Password must contain at least one uppercase letter, one lowercase letter, and one number');
            }

            // Verify the target user exists
            const { data: targetUser, error: fetchError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', userId)
                .single();

            if (fetchError || !targetUser) {
                throw new Error('User not found');
            }

            // Use Supabase Admin API to reset password
            const { data, error: resetError } = await this.supabase.auth.admin.updateUserById(
                userId,
                { password: newPassword }
            );

            if (resetError) {
                console.error(`[UserService] Error resetting password: ${resetError.message}`);
                // Don't expose internal Supabase error messages
                throw new Error('Failed to reset password');
            }

            console.log(`[UserService] Password reset successful for user ${userId}`);

            // Create audit log for successful password reset
            await this.auditService.createAuditLog(
                organizationId,
                adminUserId,
                'admin_password_reset',
                'user',
                userId,
                {
                    target_user_id: userId,
                    target_user_email: targetUser.email,
                    target_user_name: targetUser.full_name,
                    reset_by: adminUserId,
                    ip_address: ipAddress,
                    user_agent: userAgent
                },
                'success'
            );

            return {
                success: true,
                message: 'Password reset successfully'
            };

        } catch (error) {
            console.error(`[UserService] Error in admin password reset: ${error.message}`);
            
            // Log failed attempt with detailed error context
            try {
                await this.auditService.createAuditLog(
                    organizationId,
                    adminUserId,
                    'admin_password_reset',
                    'user',
                    userId,
                    {
                        target_user_id: userId,
                        reset_by: adminUserId,
                        failure_reason: error.message,
                        ip_address: ipAddress,
                        user_agent: userAgent
                    },
                    'failure'
                );
            } catch (auditError) {
                console.error(`[UserService] Failed to log failed password reset: ${auditError.message}`);
            }
            
            throw error;
        }
    }

    /**
     * Handle error with proper logging and cleanup
     * @param {Error} error - Error object
     * @param {string} context - Context where error occurred
     * @returns {Error} Formatted error
     */
    handleError(error, context) {
        const message = `[UserService] ${context}: ${error.message}`;
        console.error(message);
        return new Error(message);
    }
}

export default UserService;
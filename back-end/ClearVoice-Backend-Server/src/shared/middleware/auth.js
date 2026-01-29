// middleware/auth.js
import { createClient } from '@supabase/supabase-js';
import { DISABLE_AUTH_LOGS } from '../logging-config.js';
import PermissionService from '../../domains/organizations/services/PermissionService.js';
import RoleService from '../../domains/organizations/services/RoleService.js';
import RBACService from '../../domains/organizations/services/RBACService.js';

// Log environment variables immediately upon module load for debugging

// --- Supabase Setup ---
// Ensure these are consistent with your main Supabase client setup if it's different
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // Explicitly name for clarity

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('CRITICAL: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not defined in environment variables. Auth middleware will be non-functional.');
  // This is a server configuration issue. The service cannot operate correctly.
}

// Initialize Supabase client. If env vars are missing, create a dummy client for testing
let supabase;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.warn('Auth middleware: Missing environment variables, setting supabase to null for testing');
  supabase = null;
} else {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  } catch (error) {
    console.warn('Failed to create Supabase client:', error.message);
    supabase = null;
  }
}

// Initialize RBAC services
const permissionService = new PermissionService();
const roleService = new RoleService();
const rbacService = new RBACService();

/**
 * Middleware to authenticate a user via JWT from Authorization header.
 * Populates `req.user` if authentication is successful.
 */
export async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!DISABLE_AUTH_LOGS) {
    console.log('[AuthMiddleware] authenticateToken: Received Authorization Header:', authHeader ? 'Bearer [REDACTED]' : 'None');
  }
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
  if (!DISABLE_AUTH_LOGS) {
    console.log('[AuthMiddleware] authenticateToken: Token extracted and ready for validation');
  }

  if (!token) {
    // No token provided. For some public routes this might be okay,
    // but protected routes will fail later if req.user is not set.
    // Alternatively, could send 401 here if all routes using this are protected.
    // For now, let it pass and allow route-specific guards to handle missing req.user.
    return next();
  }

  try {
    // Pre-flight check for server configuration
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !supabase) {
      return res.status(503).json({ success: false, error: 'Server configuration error: Authentication service not available.' });
    }

    // Check if this is a temporary token for unverified users
    if (token.startsWith('unverified_')) {
      if (!DISABLE_AUTH_LOGS) {
        console.log('[AuthMiddleware] authenticateToken: Processing temporary token for unverified user');
      }
      
      // Parse the temporary token: unverified_{userId}_{timestamp}
      const tokenParts = token.split('_');
      if (tokenParts.length !== 3) {
        if (!DISABLE_AUTH_LOGS) {
          console.log('[AuthMiddleware] authenticateToken: Invalid temporary token format');
        }
        return res.status(401).json({ success: false, error: 'Invalid temporary token format' });
      }
      
      const userId = tokenParts[1];
      const timestamp = parseInt(tokenParts[2]);
      
      // Check if token is expired (24 hours)
      const now = Date.now();
      const tokenAge = now - timestamp;
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      
      if (tokenAge > maxAge) {
        if (!DISABLE_AUTH_LOGS) {
          console.log('[AuthMiddleware] authenticateToken: Temporary token expired');
        }
        return res.status(401).json({ success: false, error: 'Temporary token expired. Please log in again.' });
      }
      
      // Fetch user from database
      if (!supabase) {
        return res.status(503).json({ success: false, error: 'Database service not available for testing' });
      }
      
      const { data: userRecord, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();
        
      if (userError || !userRecord) {
        if (!DISABLE_AUTH_LOGS) {
          console.log('[AuthMiddleware] authenticateToken: User not found for temporary token');
        }
        return res.status(401).json({ success: false, error: 'User not found' });
      }
      
      // Create a mock user object similar to Supabase auth response
      req.user = {
        id: userRecord.id,
        email: userRecord.email,
        user_metadata: {
          full_name: userRecord.full_name
        },
        created_at: userRecord.created_at,
        system_role: userRecord.system_role,
        system_roles: [],
        is_unverified: true // Flag to indicate this is an unverified user
      };
      
      // Also fetch system roles from user_system_roles table for unverified users
      const { data: systemRoles, error: systemRolesError } = await supabase
        .from('user_system_roles')
        .select('role_name')
        .eq('user_id', userRecord.id);
      
      if (systemRolesError) {
        console.error(`[AuthMiddleware] authenticateToken: Database error fetching system roles for temporary token user ${userRecord.id}:`, systemRolesError.message);
        // Continue with empty system_roles array - don't fail authentication
      } else if (systemRoles) {
        req.user.system_roles = systemRoles.map(r => r.role_name);
        // If user has master_admin in user_system_roles, upgrade system_role for backward compatibility
        if (req.user.system_roles.includes('master_admin') && req.user.system_role !== 'master_admin') {
          req.user.system_role = 'master_admin';
        }
      }
      
      if (!DISABLE_AUTH_LOGS) {
        console.log(`[AuthMiddleware] authenticateToken: Temporary token validated for unverified user ${req.user.id}, system_role: ${req.user.system_role}, system_roles: [${req.user.system_roles.join(', ')}]`);
      }
      
      return next();
    }

    // Standard Supabase JWT token processing
    const { data, error: authError } = await supabase.auth.getUser(token);
    if (!DISABLE_AUTH_LOGS) {
      console.log('[AuthMiddleware] authenticateToken: supabase.auth.getUser() data:', JSON.stringify(data, null, 2));
      console.log('[AuthMiddleware] authenticateToken: supabase.auth.getUser() authError:', JSON.stringify(authError, null, 2));
    }

    if (authError) {
      // Only log authentication errors if auth logs are enabled AND it's not a normal JWT expiration
      const isJWTExpiration = authError.code === 'bad_jwt' && authError.message && authError.message.toLowerCase().includes('expired');
      
      if (!DISABLE_AUTH_LOGS && !isJWTExpiration) {
        console.warn(`[AuthMiddleware] authenticateToken: supabase.auth.getUser() returned an error. Message: "${authError.message}". Status: ${authError.status}. Code: ${authError.code}. Full error: ${JSON.stringify(authError)}`);
        console.log(`[AuthMiddleware] authenticateToken: authError.status: ${authError.status}`);
        console.log(`[AuthMiddleware] authenticateToken: authError.message includes "api key": ${authError.message && authError.message.toLowerCase().includes("api key")}`);
        console.log(`[AuthMiddleware] authenticateToken: authError.message includes "unauthorized": ${authError.message && authError.message.toLowerCase().includes("unauthorized")}`);
      } else if (isJWTExpiration && !DISABLE_AUTH_LOGS) {
        // Only log JWT expiration at debug level if auth logs are enabled
        console.log(`[AuthMiddleware] authenticateToken: JWT token expired (${authError.code})`);
      }

      if (authError.status === 401 || (authError.message && (authError.message.toLowerCase().includes("api key") || authError.message.toLowerCase().includes("unauthorized")))) {
        if (!DISABLE_AUTH_LOGS) {
          console.log("[AuthMiddleware] authenticateToken: Detected API key issue in authError. Sending custom response: 'Authentication service API key issue. Please contact support.'");
        }
        return res.status(401).json({ success: false, error: 'Authentication service API key issue. Please contact support.' });
      }
      
      if (!DISABLE_AUTH_LOGS) {
        console.log("[AuthMiddleware] authenticateToken: Detected other token validation error in authError. Sending custom response: 'Invalid or expired token. Please log in again.'");
      }
      return res.status(401).json({ success: false, error: 'Invalid or expired token. Please log in again.' });
    }

    if (data && data.user) {
      // Read organization_id from request header
      const organizationId = req.headers['x-organization-id'];
      
      // Normalize the user object to ensure it has all required properties
      req.user = {
        ...data.user,
        id: data.user.id,
        email: data.user.email || data.user.user_metadata?.email || 'unknown',
        organization_id: organizationId || null
      };
      
      if (!DISABLE_AUTH_LOGS) {
        console.log(`[AuthMiddleware] authenticateToken: User data attached to req.user: ID=${req.user.id}, Email=${req.user.email}, OrgID=${req.user.organization_id}`);
      }

      // Fetch system_role from the 'users' table and user_system_roles table
      if (!supabase) {
        console.warn('[AuthMiddleware] authenticateToken: Supabase client not available, skipping system_role fetch');
        req.user.system_role = 'user'; // Default role for testing
        req.user.system_roles = [];
        return next();
      }
      
      // Fetch legacy system_role from users table
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role')
        .eq('id', req.user.id)
        .single();

      if (dbError) {
        console.error(`[AuthMiddleware] authenticateToken: Database error fetching user ${req.user.id} system_role:`, dbError.message);
      } else if (userProfile) {
        req.user.system_role = userProfile.system_role;
        if (!DISABLE_AUTH_LOGS) {
          console.log(`[AuthMiddleware] authenticateToken: Attached legacy system_role '${userProfile.system_role}' to req.user for user ${req.user.id}`);
        }
      } else {
        console.warn(`[AuthMiddleware] authenticateToken: User profile not found in 'users' table for ID ${req.user.id}. system_role will not be attached.`);
      }
      
      // Also fetch system roles from user_system_roles table (new role system)
      const { data: systemRoles, error: systemRolesError } = await supabase
        .from('user_system_roles')
        .select('role_name')
        .eq('user_id', req.user.id);
      
      if (systemRolesError) {
        console.error(`[AuthMiddleware] authenticateToken: Database error fetching user ${req.user.id} system roles from user_system_roles:`, systemRolesError.message);
        req.user.system_roles = [];
      } else {
        req.user.system_roles = (systemRoles || []).map(r => r.role_name);
        if (!DISABLE_AUTH_LOGS) {
          console.log(`[AuthMiddleware] authenticateToken: Attached system_roles from user_system_roles table: [${req.user.system_roles.join(', ')}] for user ${req.user.id}`);
        }
        
        // If user has master_admin in user_system_roles, also set system_role for backward compatibility
        if (req.user.system_roles.includes('master_admin') && req.user.system_role !== 'master_admin') {
          req.user.system_role = 'master_admin';
          if (!DISABLE_AUTH_LOGS) {
            console.log(`[AuthMiddleware] authenticateToken: Upgraded system_role to 'master_admin' based on user_system_roles for user ${req.user.id}`);
          }
        }
      }

    } else {
      console.warn('[AuthMiddleware] authenticateToken: Token validated by Supabase but no user object returned. Full response data:', JSON.stringify(data));
      if (!DISABLE_AUTH_LOGS) {
        console.log("[AuthMiddleware] authenticateToken: No user object from Supabase. Sending custom response: 'Unable to identify user from token.'");
      }
      return res.status(401).json({ success: false, error: 'Unable to identify user from token.' });
    }
    next();
  } catch (error) {
    console.error(`[AuthMiddleware] authenticateToken: CAUGHT UNEXPECTED EXCEPTION. Name: ${error.name}, Message: "${error.message}". Status: ${error.status}. Code: ${error.code}. Stack: ${error.stack}. Full error: ${JSON.stringify(error)}`);
    if (!DISABLE_AUTH_LOGS) {
      console.log(`[AuthMiddleware] authenticateToken: Error message includes "invalid or missing api key": ${error.message && error.message.toLowerCase().includes("invalid or missing api key")}`);
    }
    
    let errorResponseJson = null;
    if (error && typeof error.json === 'function') {
      try {
        errorResponseJson = await error.json();
        if (!DISABLE_AUTH_LOGS) {
          console.log("[AuthMiddleware] authenticateToken: Parsed JSON from error object in catch:", errorResponseJson);
        }
      } catch (parseErr) {
        console.error("[AuthMiddleware] authenticateToken: Failed to parse JSON from error object in catch:", parseErr);
      }
    } else if (error && error.data) {
       errorResponseJson = error.data;
       if (!DISABLE_AUTH_LOGS) {
         console.log("[AuthMiddleware] authenticateToken: Found error.data in catch:", errorResponseJson);
       }
    }

    if (error.message && error.message.toLowerCase().includes("invalid or missing api key")) {
        if (!DISABLE_AUTH_LOGS) {
          console.log("[AuthMiddleware] authenticateToken: Caught exception message indicates API key issue. Sending custom response: 'Authentication service API key issue (from exception message). Please contact support.'");
        }
        return res.status(401).json({ success: false, error: 'Authentication service API key issue (from exception message). Please contact support.' });
    }
    if (errorResponseJson && typeof errorResponseJson.error === 'string' && errorResponseJson.error.toLowerCase().includes("invalid or missing api key")) {
      if (!DISABLE_AUTH_LOGS) {
        console.log("[AuthMiddleware] authenticateToken: Parsed JSON from caught exception indicates API key issue. Sending custom response: 'Authentication service API key issue (from parsed exception). Please contact support.'");
      }
      return res.status(401).json({ success: false, error: 'Authentication service API key issue (from parsed exception). Please contact support.' });
    }
    
    if (!DISABLE_AUTH_LOGS) {
      console.log("[AuthMiddleware] authenticateToken: Unhandled exception type in catch. Sending generic 500: 'Internal server error during authentication process (unexpected exception).'");
    }
    return res.status(500).json({ success: false, error: 'Internal server error during authentication process (unexpected exception).' });
  }
}

/**
 * Optional authentication middleware.
 * Attempts to authenticate but does not require authentication.
 * Useful for endpoints that can work with or without authentication (e.g., Ultravox webhooks).
 * If a token is provided, it will be validated and req.user will be populated.
 * If no token is provided or validation fails, the request continues without req.user.
 */
export async function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    // No token provided - continue without authentication
    return next();
  }

  try {
    if (!supabase) {
      // No database connection - continue without authentication
      return next();
    }

    // Try to validate the token
    const { data: { user }, error } = await supabase.auth.getUser(token);
    
    if (error || !user) {
      // Token validation failed - continue without authentication
      return next();
    }

    // Fetch user profile
    const { data: userRecord, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single();

    if (!userError && userRecord) {
      req.user = {
        id: user.id,
        email: user.email,
        ...userRecord
      };
    }

    return next();
  } catch (error) {
    // Any error - continue without authentication
    return next();
  }
}

/**
 * Helper function to check if a system role has admin privileges
 * @param {string} systemRole - The system role to check
 * @param {string} level - The level of admin privileges needed ('master' or 'admin')
 * @returns {boolean} Whether the role has the required privileges
 */
function hasSystemAdminPrivileges(systemRole, level = 'admin') {
  if (level === 'master') {
    return systemRole === 'master_admin';
  }
  return ['admin', 'master_admin'].includes(systemRole);
}

/**
 * Middleware to require Master Administrator privileges
 * This is an alias to isMasterAdmin for consistency with other middleware
 */
export async function requireMasterAdmin(req, res, next) {
  return isMasterAdmin(req, res, next);
}

/**
 * Middleware to check if the authenticated user is a Master Administrator.
 * Assumes a preceding authentication middleware populates `req.user` with user details, including `id`.
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 */
export async function isMasterAdmin(req, res, next) {
  // Bypass isMasterAdmin for the specific organizations/me endpoint
  if (req.path === '/me' || req.originalUrl === '/api/v1/organizations/me') {
    return next();
  }

  const userId = req.user?.id;

  if (!userId) {
    console.warn('isMasterAdmin: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  // First check if authenticateToken already determined the user is master_admin
  // (this covers both legacy system_role and new user_system_roles table)
  if (req.user.system_role === 'master_admin' || (req.user.system_roles && req.user.system_roles.includes('master_admin'))) {
    return next();
  }

  try {
    // Fallback: check database directly (for routes that might not have run authenticateToken)
    const { data: userProfile, error: dbError } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', userId)
      .single();

    if (dbError) {
      console.error(`isMasterAdmin: Database error fetching user ${userId} role:`, dbError.message);
      return res.status(500).json({ error: 'Internal server error while verifying user role.' });
    }

    if (!userProfile) {
      console.warn(`isMasterAdmin: User profile not found for ID ${userId}.`);
      return res.status(403).json({ error: 'Forbidden: User profile not found.' });
    }

    // Check legacy system_role column
    if (userProfile.system_role === 'master_admin') {
      return next();
    }

    // Also check user_system_roles table for master_admin
    const { data: systemRoles, error: rolesError } = await supabase
      .from('user_system_roles')
      .select('role_name')
      .eq('user_id', userId);

    if (!rolesError && systemRoles && systemRoles.some(r => r.role_name === 'master_admin')) {
      return next();
    }

    console.warn(`isMasterAdmin: User ${userId} with role '${userProfile.system_role}' and system_roles '${systemRoles?.map(r => r.role_name).join(', ') || 'none'}' attempted master admin action.`);
    return res.status(403).json({ error: 'Forbidden: Insufficient privileges.' });
  } catch (error) {
    console.error('isMasterAdmin: Unexpected error:', error.message);
    return res.status(500).json({ error: 'Internal server error during authorization.' });
  }
}

/**
 * Middleware to require Prompt Engineer or Master Administrator privileges
 * Allows both 'prompt_engineer' and 'master_admin' system roles
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 */
export async function requirePromptEngineer(req, res, next) {
  const userId = req.user?.id;

  if (!userId) {
    console.warn('requirePromptEngineer: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  // First check if authenticateToken already determined roles
  const allowedRoles = ['prompt_engineer', 'master_admin'];
  if (allowedRoles.includes(req.user.system_role) || 
      (req.user.system_roles && req.user.system_roles.some(r => allowedRoles.includes(r)))) {
    return next();
  }

  try {
    const { data: userProfile, error: dbError } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', userId)
      .single();

    if (dbError) {
      console.error(`requirePromptEngineer: Database error fetching user ${userId} role:`, dbError.message);
      return res.status(500).json({ error: 'Internal server error while verifying user role.' });
    }

    if (!userProfile) {
      console.warn(`requirePromptEngineer: User profile not found for ID ${userId}.`);
      return res.status(403).json({ error: 'Forbidden: User profile not found.' });
    }

    // Check legacy system_role column
    if (allowedRoles.includes(userProfile.system_role)) {
      return next();
    }

    // Also check user_system_roles table
    const { data: systemRoles, error: rolesError } = await supabase
      .from('user_system_roles')
      .select('role_name')
      .eq('user_id', userId);

    if (!rolesError && systemRoles && systemRoles.some(r => allowedRoles.includes(r.role_name))) {
      return next();
    }

    console.warn(`requirePromptEngineer: User ${userId} with role '${userProfile.system_role}' attempted prompt engineer action.`);
    return res.status(403).json({ error: 'Forbidden: Insufficient privileges. Prompt engineer or master admin role required.' });
  } catch (error) {
    console.error('requirePromptEngineer: Unexpected error:', error.message);
    return res.status(500).json({ error: 'Internal server error during authorization.' });
  }
}

/**
 * Middleware to check if the authenticated user is a Master Administrator OR a member of the specified organization.
 * Assumes a preceding authentication middleware populates `req.user` with user details, including `id`.
 * Expects `req.params.orgId` to be present for organization membership check.
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 */
export async function isMasterAdminOrOrgMember(req, res, next) {
  const userId = req.user?.id;
  const orgId = req.params.orgId || req.organization_id || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id']; // Support multiple formats

  if (!userId) {
    console.warn('isMasterAdminOrOrgMember: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  // First check if authenticateToken already determined the user is master_admin
  if (req.user.system_role === 'master_admin' || (req.user.system_roles && req.user.system_roles.includes('master_admin'))) {
    return next();
  }

  try {
    // Fallback: check if the user is a Master Admin from database
    const { data: userProfile, error: dbError } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', userId)
      .single();

    if (dbError) {
      console.error(`isMasterAdminOrOrgMember: Database error fetching user ${userId} role:`, dbError.message);
      return res.status(500).json({ error: 'Internal server error while verifying user role.' });
    }

    if (!userProfile) {
      console.warn(`isMasterAdminOrOrgMember: User profile not found for ID ${userId}.`);
      return res.status(403).json({ error: 'Forbidden: User profile not found.' });
    }

    // Check legacy system_role column
    if (hasSystemAdminPrivileges(userProfile.system_role, 'master')) {
      return next();
    }

    // Also check user_system_roles table for master_admin
    const { data: systemRoles, error: rolesError } = await supabase
      .from('user_system_roles')
      .select('role_name')
      .eq('user_id', userId);

    if (!rolesError && systemRoles && systemRoles.some(r => r.role_name === 'master_admin')) {
      return next();
    }

    // If not a master admin, check for organization membership
    if (!orgId) {
      console.warn('isMasterAdminOrOrgMember: orgId not found in request parameters or headers for non-master_admin. This middleware might be misplaced or route misconfigured.');
      // This path implies the middleware is used on a route without :orgId but the user isn't master_admin.
      // This should ideally be a 403 as they don't meet the master_admin criteria and org membership can't be checked.
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges or missing organization context.' });
    }

    console.log(`[AuthMiddleware] isMasterAdminOrOrgMember: Checking user roles for user ${userId} in organization ${orgId}`); // Updated for user_roles
    // Migrated from organization_memberships to user_roles
    const { data: membership, error: membershipError } = await supabase
      .from('user_roles')
      .select('user_id') // We only need to confirm existence
      .eq('user_id', userId)
      .eq('organization_id', orgId)
      .maybeSingle(); // Use maybeSingle as a user might not have roles

    console.log(`[AuthMiddleware] isMasterAdminOrOrgMember: User roles query result - data: ${JSON.stringify(membership)}, error: ${JSON.stringify(membershipError)}`); // Updated for user_roles

    if (membershipError) {
      console.error(`isMasterAdminOrOrgMember: Database error checking membership for user ${userId} in org ${orgId}:`, membershipError.message);
      return res.status(500).json({ error: 'Internal server error while verifying organization membership.' });
    }

    if (membership) {
      next(); // User is a member of the organization, proceed
    } else {
      console.warn(`isMasterAdminOrOrgMember: User ${userId} is not a master admin and not a member of organization ${orgId}.`);
      return res.status(403).json({ error: 'Forbidden: You do not have access to this organization\'s resources.' });
    }
  } catch (error) {
    console.error('isMasterAdminOrOrgMember: Unexpected error:', error.message);
    return res.status(500).json({ error: 'Internal server error during authorization.' });
  }
}

/**
 * Middleware to check if the authenticated user has valid system role (for organization-less users)
 * This is for endpoints that should work for users regardless of organization membership
 * @param {Array} allowedRoles - Array of allowed system roles (optional, defaults to all valid roles)
 */
export async function requireValidUser(allowedRoles = ['user', 'beta_tester', 'developer', 'admin', 'master_admin']) {
  return async (req, res, next) => {
    const userId = req.user?.id;

    if (!userId) {
      console.warn('requireValidUser: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role, status')
        .eq('id', userId)
        .single();

      if (dbError) {
        console.error(`requireValidUser: Database error fetching user ${userId} profile:`, dbError.message);
        return res.status(500).json({ error: 'Internal server error while verifying user.' });
      }

      if (!userProfile) {
        console.warn(`requireValidUser: User profile not found for ID ${userId}.`);
        return res.status(403).json({ error: 'Forbidden: User profile not found.' });
      }

      // Check if user is active
      if (userProfile.status !== 'active') {
        console.warn(`requireValidUser: User ${userId} has status '${userProfile.status}', expected 'active'.`);
        return res.status(403).json({ error: 'Forbidden: User account is not active.' });
      }

      // Check if system role is allowed
      if (!allowedRoles.includes(userProfile.system_role)) {
        console.warn(`requireValidUser: User ${userId} with role '${userProfile.system_role}' attempted access. Allowed roles: ${allowedRoles.join(', ')}`);
        return res.status(403).json({ error: 'Forbidden: Insufficient privileges.' });
      }

      // Attach user profile data to request for downstream use
      req.userProfile = userProfile;
      next();

    } catch (error) {
      console.error('requireValidUser: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during user validation.' });
    }
  };
}

/**
 * Middleware to check if the authenticated user is an admin (system admin or higher)
 * This allows access regardless of organization membership
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 */
export async function requireSystemAdmin(req, res, next) {
  const userId = req.user?.id;

  if (!userId) {
    console.warn('requireSystemAdmin: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  // First check if authenticateToken already determined admin roles
  const adminRoles = ['admin', 'master_admin'];
  if (adminRoles.includes(req.user.system_role) || 
      (req.user.system_roles && req.user.system_roles.some(r => adminRoles.includes(r)))) {
    return next();
  }

  try {
    const { data: userProfile, error: dbError } = await supabase
      .from('users')
      .select('system_role, status')
      .eq('id', userId)
      .single();

    if (dbError) {
      console.error(`requireSystemAdmin: Database error fetching user ${userId} profile:`, dbError.message);
      return res.status(500).json({ error: 'Internal server error while verifying user role.' });
    }

    if (!userProfile) {
      console.warn(`requireSystemAdmin: User profile not found for ID ${userId}.`);
      return res.status(403).json({ error: 'Forbidden: User profile not found.' });
    }

    // Check if user is active
    if (userProfile.status !== 'active') {
      console.warn(`requireSystemAdmin: User ${userId} has status '${userProfile.status}', expected 'active'.`);
      return res.status(403).json({ error: 'Forbidden: User account is not active.' });
    }

    // Check legacy system_role column
    if (hasSystemAdminPrivileges(userProfile.system_role, 'admin')) {
      req.userProfile = userProfile;
      return next();
    }

    // Also check user_system_roles table for admin roles
    const { data: systemRoles, error: rolesError } = await supabase
      .from('user_system_roles')
      .select('role_name')
      .eq('user_id', userId);

    if (!rolesError && systemRoles && systemRoles.some(r => adminRoles.includes(r.role_name))) {
      req.userProfile = userProfile;
      return next();
    }

    console.warn(`requireSystemAdmin: User ${userId} with role '${userProfile.system_role}' attempted admin action.`);
    return res.status(403).json({ error: 'Forbidden: Admin privileges required.' });

  } catch (error) {
    console.error('requireSystemAdmin: Unexpected error:', error.message);
    return res.status(500).json({ error: 'Internal server error during admin verification.' });
  }
}

/**
 * Middleware that allows access to organization-less users OR users with organization membership
 * This is more permissive - good for endpoints that should work for both types of users
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 * @param {Array} allowedSystemRoles - Array of allowed system roles for organization-less users
 */
export async function allowOrganizationLessOrMember(allowedSystemRoles = ['user', 'beta_tester', 'developer', 'admin', 'master_admin']) {
  return async (req, res, next) => {
    const userId = req.user?.id;
    const orgId = req.params.orgId || req.organization_id || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];

    if (!userId) {
      console.warn('allowOrganizationLessOrMember: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    // First check if authenticateToken already determined master_admin role
    if (req.user.system_role === 'master_admin' || (req.user.system_roles && req.user.system_roles.includes('master_admin'))) {
      return next();
    }

    // Check if user has allowed system role from authenticateToken
    if (allowedSystemRoles.includes(req.user.system_role) ||
        (req.user.system_roles && req.user.system_roles.some(r => allowedSystemRoles.includes(r)))) {
      return next();
    }

    try {
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role, status')
        .eq('id', userId)
        .single();

      if (dbError) {
        console.error(`allowOrganizationLessOrMember: Database error fetching user ${userId} profile:`, dbError.message);
        return res.status(500).json({ error: 'Internal server error while verifying user.' });
      }

      if (!userProfile) {
        console.warn(`allowOrganizationLessOrMember: User profile not found for ID ${userId}.`);
        return res.status(403).json({ error: 'Forbidden: User profile not found.' });
      }

      // Check if user is active
      if (userProfile.status !== 'active') {
        console.warn(`allowOrganizationLessOrMember: User ${userId} has status '${userProfile.status}', expected 'active'.`);
        return res.status(403).json({ error: 'Forbidden: User account is not active.' });
      }

      // If user is master admin (legacy), always allow
      if (hasSystemAdminPrivileges(userProfile.system_role, 'master')) {
        req.userProfile = userProfile;
        return next();
      }

      // Check user_system_roles table for master_admin
      const { data: systemRoles, error: rolesError } = await supabase
        .from('user_system_roles')
        .select('role_name')
        .eq('user_id', userId);

      if (!rolesError && systemRoles && systemRoles.some(r => r.role_name === 'master_admin')) {
        req.userProfile = userProfile;
        return next();
      }

      // If there's an organization context, check membership
      if (orgId) {
        const { data: membership, error: membershipError } = await supabase
          .from('user_roles')
          .select('user_id')
          .eq('user_id', userId)
          .eq('organization_id', orgId)
          .maybeSingle();

        if (membershipError) {
          console.error(`allowOrganizationLessOrMember: Database error checking membership for user ${userId} in org ${orgId}:`, membershipError.message);
          return res.status(500).json({ error: 'Internal server error while verifying organization membership.' });
        }

        if (membership) {
          // User is a member of the organization
          req.userProfile = userProfile;
          return next();
        }
      }

      // No organization context or user not a member - check if allowed as organization-less user
      if (allowedSystemRoles.includes(userProfile.system_role)) {
        req.userProfile = userProfile;
        return next();
      }

      // Also check user_system_roles table for allowed roles
      if (!rolesError && systemRoles && systemRoles.some(r => allowedSystemRoles.includes(r.role_name))) {
        req.userProfile = userProfile;
        return next();
      }

      console.warn(`allowOrganizationLessOrMember: User ${userId} with role '${userProfile.system_role}' denied access. No organization membership and role not in allowed list: ${allowedSystemRoles.join(', ')}`);
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges or organization membership required.' });

    } catch (error) {
      console.error('allowOrganizationLessOrMember: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during authorization.' });
    }
  };
}

/**
 * Enhanced version of isMasterAdminOrOrgMember that also allows organization-less users with specific system roles
 * Checks both legacy users.system_role column AND the new user_system_roles table.
 * @param {Array} allowedSystemRoles - Array of system roles allowed for organization-less users
 */
export async function isMasterAdminOrOrgMemberOrSystemRole(allowedSystemRoles = []) {
  return async (req, res, next) => {
    const userId = req.user?.id;
    const orgId = req.params.orgId || req.organization_id || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];

    if (!userId) {
      console.warn('isMasterAdminOrOrgMemberOrSystemRole: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    // First check if authenticateToken already determined master_admin role
    if (req.user.system_role === 'master_admin' || (req.user.system_roles && req.user.system_roles.includes('master_admin'))) {
      return next();
    }

    // Check if user has allowed system role from authenticateToken (organization-less access)
    if (allowedSystemRoles.includes(req.user.system_role) ||
        (req.user.system_roles && req.user.system_roles.some(r => allowedSystemRoles.includes(r)))) {
      return next();
    }

    try {
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role, status')
        .eq('id', userId)
        .single();

      if (dbError) {
        console.error(`isMasterAdminOrOrgMemberOrSystemRole: Database error fetching user ${userId} profile:`, dbError.message);
        return res.status(500).json({ error: 'Internal server error while verifying user.' });
      }

      if (!userProfile) {
        console.warn(`isMasterAdminOrOrgMemberOrSystemRole: User profile not found for ID ${userId}.`);
        return res.status(403).json({ error: 'Forbidden: User profile not found.' });
      }

      // Check if user is active
      if (userProfile.status !== 'active') {
        console.warn(`isMasterAdminOrOrgMemberOrSystemRole: User ${userId} has status '${userProfile.status}', expected 'active'.`);
        return res.status(403).json({ error: 'Forbidden: User account is not active.' });
      }

      // Check if user is master admin first (legacy)
      if (hasSystemAdminPrivileges(userProfile.system_role, 'master')) {
        req.userProfile = userProfile;
        return next();
      }

      // Check if user has allowed system role (legacy, organization-less access)
      if (allowedSystemRoles.includes(userProfile.system_role)) {
        req.userProfile = userProfile;
        return next();
      }

      // Also check user_system_roles table
      const { data: systemRoles, error: rolesError } = await supabase
        .from('user_system_roles')
        .select('role_name')
        .eq('user_id', userId);

      if (!rolesError && systemRoles) {
        // Check for master_admin in new role system
        if (systemRoles.some(r => r.role_name === 'master_admin')) {
          req.userProfile = userProfile;
          return next();
        }
        // Check for allowed system roles in new role system
        if (systemRoles.some(r => allowedSystemRoles.includes(r.role_name))) {
          req.userProfile = userProfile;
          return next();
        }
      }

      // If there's an organization context, check membership
      if (orgId) {
        const { data: membership, error: membershipError } = await supabase
          .from('user_roles')
          .select('user_id')
          .eq('user_id', userId)
          .eq('organization_id', orgId)
          .maybeSingle();

        if (membershipError) {
          console.error(`isMasterAdminOrOrgMemberOrSystemRole: Database error checking membership for user ${userId} in org ${orgId}:`, membershipError.message);
          return res.status(500).json({ error: 'Internal server error while verifying organization membership.' });
        }

        if (membership) {
          req.userProfile = userProfile;
          return next();
        }
      }

      console.warn(`isMasterAdminOrOrgMemberOrSystemRole: User ${userId} with role '${userProfile.system_role}' denied access. Not master admin, not in allowed system roles [${allowedSystemRoles.join(', ')}], and no organization membership found.`);
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges, allowed system role, or organization membership required.' });

    } catch (error) {
      console.error('isMasterAdminOrOrgMemberOrSystemRole: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during authorization.' });
    }
  };
}

/**
 * Middleware to check if the authenticated user has the required role in the organization.
 * Assumes a preceding authentication middleware populates `req.user` with user details, including `id`.
 * Expects `req.params.orgId` to be present for organization membership check.
 * @param {string[]} allowedRoles - Array of roles that are allowed (e.g., ['admin', 'team_leader'])
 */
export function requireOrganizationRole(allowedRoles) {
  return async (req, res, next) => {
    const userId = req.user?.id;
    const orgId = req.params.orgId || req.organization_id || req.params.organizationId; // Support multiple formats

    if (!userId) {
      console.warn('requireOrganizationRole: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      // First, check if the user is a Master Admin (bypasses role checks)
      if (hasSystemAdminPrivileges(req.user.system_role, 'master')) {
        // Master admin bypasses role checks - no need to log this frequently
        return next();
      }

      // Check organization membership and role
      if (!orgId) {
        console.warn('requireOrganizationRole: orgId not found in request parameters or headers.');
        return res.status(400).json({ error: 'Bad Request: Organization context required.' });
      }

      console.log(`requireOrganizationRole: Checking user roles for user ${userId} in organization ${orgId}`);
      // Migrated from organization_memberships to user_roles with role lookup
      const { data: membership, error: membershipError } = await supabase
        .from('user_roles')
        .select(`
          roles!inner(slug)
        `)
        .eq('user_id', userId)
        .eq('organization_id', orgId)
        .maybeSingle();

      if (membershipError) {
        console.error(`requireOrganizationRole: Database error checking membership for user ${userId} in org ${orgId}:`, membershipError.message);
        return res.status(500).json({ error: 'Internal server error while verifying organization membership.' });
      }

      if (!membership) {
        console.warn(`requireOrganizationRole: User ${userId} is not a member of organization ${orgId}.`);
        return res.status(403).json({ error: 'Forbidden: You are not a member of this organization.' });
      }

      // Check if user's role is in the allowed roles
      if (!allowedRoles.includes(membership.role)) {
        console.warn(`requireOrganizationRole: User ${userId} has role '${membership.role}' but requires one of: ${allowedRoles.join(', ')}`);
        return res.status(403).json({
          error: `Forbidden: This action requires one of the following roles: ${allowedRoles.join(', ')}. Your role: ${membership.role}`
        });
      }

      // Attach user's organization role to request for downstream use
      req.user.organization_role = membership.role;
      console.log(`requireOrganizationRole: User ${userId} has valid role '${membership.role}' in organization ${orgId}`);
      
      next();
    } catch (error) {
      console.error('requireOrganizationRole: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during role verification.' });
    }
  };
}

/**
 * Convenience middleware for campaign management (admin only)
 */
export const requireCampaignAccess = requireOrganizationRole(['admin']);

/**
 * Convenience middleware for team leader and admin access
 */
export const requireTeamLeaderAccess = requireOrganizationRole(['admin', 'team_leader']);

/**
 * Convenience middleware for any organization member
 */
export const requireOrganizationMember = requireOrganizationRole(['admin', 'team_leader', 'agent']);

/**
 * Middleware to check if the authenticated user has a specific permission.
 * @param {string} permission - The permission to check (e.g., 'users.create', 'campaigns.delete')
 * @param {object} options - Additional options for permission checking
 * @param {boolean} options.requireOrgContext - Whether organization context is required (default: true)
 * @param {function} options.getContext - Function to extract context from request
 */
export function requirePermission(permission, options = {}) {
  const { requireOrgContext = true, getContext } = options;

  return async (req, res, next) => {
    const userId = req.user?.id;
    let organizationId = null;

    if (!userId) {
      console.warn('requirePermission: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      // Master admin bypasses all permission checks
      if (hasSystemAdminPrivileges(req.user.system_role, 'master')) {
        return next();
      }

      // Get organization context if required
      if (requireOrgContext) {
        organizationId = req.params.orgId || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];
        
        if (!organizationId) {
          console.warn('requirePermission: Organization context required but not found in request.');
          return res.status(400).json({ error: 'Bad Request: Organization context required.' });
        }
      }

      // Get additional context if provided
      const context = getContext ? getContext(req) : {};

      // Check permission
      const hasPermission = await permissionService.hasPermission(
        userId,
        organizationId,
        permission,
        context
      );

      if (!hasPermission) {
        console.warn(`requirePermission: User ${userId} lacks permission '${permission}' in organization ${organizationId}`);
        return res.status(403).json({
          error: `Forbidden: You do not have the required permission: ${permission}`
        });
      }

      // Attach permission info to request for downstream use
      req.checkedPermission = {
        permission,
        organizationId,
        context
      };

      next();
    } catch (error) {
      console.error('requirePermission: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during permission check.' });
    }
  };
}

/**
 * Middleware to check if the authenticated user has any of the specified permissions.
 * @param {string[]} permissions - Array of permissions to check
 * @param {object} options - Additional options for permission checking
 */
export function requireAnyPermission(permissions, options = {}) {
  const { requireOrgContext = true, getContext } = options;

  return async (req, res, next) => {
    const userId = req.user?.id;
    let organizationId = null;

    if (!userId) {
      console.warn('requireAnyPermission: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      // Master admin bypasses all permission checks
      if (hasSystemAdminPrivileges(req.user.system_role, 'master')) {
        return next();
      }

      // Get organization context if required
      if (requireOrgContext) {
        organizationId = req.params.orgId || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];
        
        if (!organizationId) {
          console.warn('requireAnyPermission: Organization context required but not found in request.');
          return res.status(400).json({ error: 'Bad Request: Organization context required.' });
        }

        // Check if user is an organization admin - bypass permission checks for org admins
        // Query ALL roles (resilient to duplicate membership records)
        const { data: userRoles, error: roleError } = await supabase
          .from('user_roles')
          .select('*, roles!inner(slug, name)')
          .eq('user_id', userId)
          .eq('organization_id', organizationId);

        // Don't log successful permission checks to reduce spam (only log denials for security monitoring)

        // Grant access if ANY of the role records grant admin privileges
        if (!roleError && userRoles && userRoles.length > 0) {
          const adminRole = userRoles.find(ur => 
            ur.roles && (ur.roles.slug === 'admin' || ur.roles.slug === 'owner' || ur.roles.slug === 'law_firm_admin')
          );
          
          if (adminRole) {
            // Don't log successful admin role checks to reduce spam
            return next();
          }
        }
      }

      // Get additional context if provided
      const context = getContext ? getContext(req) : {};

      // Check if user has any of the permissions
      const permissionResults = await permissionService.hasPermissions(
        userId,
        organizationId,
        permissions,
        context
      );

      const hasAnyPermission = Object.values(permissionResults).some(result => result === true);

      if (!hasAnyPermission) {
        console.warn(`requireAnyPermission: User ${userId} lacks any of permissions [${permissions.join(', ')}] in organization ${organizationId}`);
        return res.status(403).json({
          error: `Forbidden: You do not have any of the required permissions: ${permissions.join(', ')}`
        });
      }

      // Attach permission info to request for downstream use
      req.checkedPermissions = {
        permissions,
        results: permissionResults,
        organizationId,
        context
      };

      next();
    } catch (error) {
      console.error('requireAnyPermission: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during permission check.' });
    }
  };
}

/**
 * Middleware to check if the authenticated user has all of the specified permissions.
 * @param {string[]} permissions - Array of permissions to check
 * @param {object} options - Additional options for permission checking
 */
export function requireAllPermissions(permissions, options = {}) {
  const { requireOrgContext = true, getContext } = options;

  return async (req, res, next) => {
    const userId = req.user?.id;
    let organizationId = null;

    if (!userId) {
      console.warn('requireAllPermissions: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      // Master admin bypasses all permission checks
      if (hasSystemAdminPrivileges(req.user.system_role, 'master')) {
        return next();
      }

      // Get organization context if required
      if (requireOrgContext) {
        organizationId = req.params.orgId || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];
        
        if (!organizationId) {
          console.warn('requireAllPermissions: Organization context required but not found in request.');
          return res.status(400).json({ error: 'Bad Request: Organization context required.' });
        }

        // Check if user is an organization admin - bypass permission checks for org admins
        // Query ALL roles (resilient to duplicate membership records)
        const { data: userRoles, error: roleError } = await supabase
          .from('user_roles')
          .select('*, roles!inner(slug, name)')
          .eq('user_id', userId)
          .eq('organization_id', organizationId);

        // Grant access if ANY of the role records grant admin privileges
        if (!roleError && userRoles && userRoles.length > 0) {
          const adminRole = userRoles.find(ur => 
            ur.roles && (ur.roles.slug === 'admin' || ur.roles.slug === 'owner' || ur.roles.slug === 'law_firm_admin')
          );
          
          if (adminRole) {
            // Don't log successful admin role checks to reduce spam
            return next();
          }
        }
      }

      // Get additional context if provided
      const context = getContext ? getContext(req) : {};

      // Check if user has all permissions
      const permissionResults = await permissionService.hasPermissions(
        userId,
        organizationId,
        permissions,
        context
      );

      const hasAllPermissions = Object.values(permissionResults).every(result => result === true);

      if (!hasAllPermissions) {
        const missingPermissions = permissions.filter(perm => !permissionResults[perm]);
        console.warn(`requireAllPermissions: User ${userId} lacks permissions [${missingPermissions.join(', ')}] in organization ${organizationId}`);
        return res.status(403).json({
          error: `Forbidden: You are missing required permissions: ${missingPermissions.join(', ')}`
        });
      }

      // Attach permission info to request for downstream use
      req.checkedPermissions = {
        permissions,
        results: permissionResults,
        organizationId,
        context
      };

      next();
    } catch (error) {
      console.error('requireAllPermissions: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during permission check.' });
    }
  };
}

/**
 * Middleware to validate organization context and ensure user has access.
 * This is useful for routes that need organization validation but don't require specific permissions.
 * @param {object} options - Options for organization validation
 * @param {boolean} options.allowMasterAdmin - Whether master admins bypass org membership check (default: true)
 */
export function validateOrganizationContext(options = {}) {
  const { allowMasterAdmin = true } = options;

  return async (req, res, next) => {
    const userId = req.user?.id;
    const organizationId = req.params.orgId || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];

    if (!userId) {
      console.warn('validateOrganizationContext: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    if (!organizationId) {
      console.warn('validateOrganizationContext: Organization ID not found in request.');
      return res.status(400).json({ error: 'Bad Request: Organization context required.' });
    }

    try {
      // Master admin bypasses organization membership check if allowed
      if (allowMasterAdmin && hasSystemAdminPrivileges(req.user.system_role, 'master')) {
        req.organizationContext = { organizationId, isMasterAdmin: true };
        return next();
      }

      // Check if user has roles in the organization (migrated from organization_memberships)
      const { data: membership, error: membershipError } = await supabase
        .from('user_roles')
        .select('*')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .maybeSingle();

      if (membershipError) {
        console.error(`validateOrganizationContext: Database error checking membership for user ${userId} in org ${organizationId}:`, membershipError.message);
        return res.status(500).json({ error: 'Internal server error while verifying organization access.' });
      }

      if (!membership) {
        console.warn(`validateOrganizationContext: User ${userId} is not a member of organization ${organizationId}.`);
        return res.status(403).json({ error: 'Forbidden: You do not have access to this organization.' });
      }

      // Attach organization context to request
      req.organizationContext = {
        organizationId,
        membershipRole: membership.role,
        isMasterAdmin: false
      };

      next();
    } catch (error) {
      console.error('validateOrganizationContext: Unexpected error:', error.message);
      return res.status(500).json({ error: 'Internal server error during organization validation.' });
    }
  };
}

/**
 * Convenience middleware for common permission patterns
 */

// User management permissions
export const requireUserCreate = requirePermission('users.create');
export const requireUserUpdate = requirePermission('users.update');
export const requireUserDelete = requirePermission('users.delete');
export const requireUserView = requirePermission('users.view');

// Role management permissions
export const requireRoleCreate = requirePermission('roles.create');
export const requireRoleUpdate = requirePermission('roles.update');
export const requireRoleDelete = requirePermission('roles.delete');
export const requireRoleView = requirePermission('roles.view');

// Campaign management permissions
export const requireCampaignCreate = requirePermission('campaigns.create');
export const requireCampaignUpdate = requirePermission('campaigns.update');
export const requireCampaignDelete = requirePermission('campaigns.delete');

// Portal access permissions
export const requirePortalAccess = requirePermission('portal.access');
export const requirePortalLeadView = requirePermission('portal.leads.view');
export const requirePortalLeadCreate = requirePermission('portal.leads.create');
export const requirePortalLeadUpdate = requirePermission('portal.leads.update');
export const requirePortalAnalytics = requirePermission('portal.analytics.view');

/**
 * Middleware to check if user has access to customer success portal
 * Checks both system role (admin) and portal permissions
 */
export async function requirePortalAccessCustom(req, res, next) {
  const userId = req.user?.id;

  if (!userId) {
    console.warn('requirePortalAccess: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }

  try {
    // Check if user has admin system role (auto grants portal access)
    if (hasSystemAdminPrivileges(req.user.system_role, 'admin')) {
      return next();
    }

    // Otherwise check for explicit portal permissions
    const organizationId = req.params.orgId || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];
    
    if (!organizationId) {
      console.warn('requirePortalAccess: Organization context required but not found in request.');
      return res.status(400).json({ error: 'Bad Request: Organization context required.' });
    }

    // Check if user has portal access permission
    const hasPermission = await permissionService.hasPermission(
      userId,
      organizationId,
      'portal.access'
    );

    if (!hasPermission) {
      console.warn(`requirePortalAccess: User ${userId} lacks portal access in organization ${organizationId}`);
      return res.status(403).json({
        error: 'Forbidden: You do not have access to the customer success portal'
      });
    }

    next();
  } catch (error) {
    console.error('requirePortalAccess: Unexpected error:', error.message);
    return res.status(500).json({ error: 'Internal server error during portal access check.' });
  }
}
export const requireCampaignView = requirePermission('campaigns.view');

// DID management permissions
export const requireDIDManage = requirePermission('dids.manage');
export const requireDIDView = requirePermission('dids.view');

// Billing permissions
export const requireBillingView = requirePermission('billing.view');
export const requireBillingManage = requirePermission('billing.manage');

// Organization management permissions
export const requireOrgUpdate = requirePermission('organization.update');

/**
 * Check if a user has a specific system permission (for organization-less users)
 * @param {string} userId - User ID
 * @param {string} permission - Permission to check (e.g., 'organization:create')
 * @returns {Promise<boolean>} Whether the user has the permission
 */
export async function requireSystemPermission(userId, permission) {
  try {
    // Get user's system role
    const { data: userProfile, error: userError } = await supabase
      .from('users')
      .select('system_role, status')
      .eq('id', userId)
      .single();

    if (userError || !userProfile) {
      console.warn(`requireSystemPermission: User ${userId} not found`);
      return false;
    }

    if (userProfile.status !== 'active') {
      console.warn(`requireSystemPermission: User ${userId} is not active`);
      return false;
    }

    // Use RBAC service to check system permissions
    return await rbacService.checkSystemPermission(userId, permission);

  } catch (error) {
    console.error('requireSystemPermission: Error checking permission:', error);
    return false;
  }
}
export const requireOrgView = requirePermission('organization.view');

/**
 * Middleware factory to require a user to have a specific system role
 * SUPPORTS MULTI-ROLE SYSTEM: Checks both user_system_roles table and legacy system_role column
 * @param {string|string[]} roles - Single role string or array of allowed roles
 * @returns {Function} Express middleware
 * 
 * @example
 * // Require user to be a prompt engineer
 * router.get('/prompts', authenticateToken, requireSystemRole('prompt_engineer'), async (req, res) => {...});
 * 
 * // Require user to have any of multiple roles
 * router.get('/admin', authenticateToken, requireSystemRole(['master_admin', 'admin']), async (req, res) => {...});
 */
export function requireSystemRole(roles) {
  // Normalize to array
  const allowedRoles = Array.isArray(roles) ? roles : [roles];

  return async (req, res, next) => {
    const userId = req.user?.id;

    if (!userId) {
      console.warn('requireSystemRole: No user ID found in request. Ensure authentication middleware runs first.');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    try {
      // Import UserRolesService (can't do at top level due to circular dependencies)
      const UserRolesService = (await import('../../domains/organizations/services/UserRolesService.js')).default;
      const userRolesService = new UserRolesService();

      // Check if user has any of the allowed roles
      const hasRole = await userRolesService.hasAnyRole(userId, allowedRoles);

      if (!hasRole) {
        console.warn(`requireSystemRole: User ${userId} does not have any of required roles: ${allowedRoles.join(', ')}`);
        return res.status(403).json({
          error: 'Forbidden: You do not have the required system role(s)',
          required: allowedRoles
        });
      }

      // User has required role - proceed
      next();

    } catch (error) {
      console.error('requireSystemRole: Error checking system role:', error);
      return res.status(500).json({ error: 'Internal server error during role check.' });
    }
  };
}
// middleware/chatbot-auth.js
import { createClient } from '@supabase/supabase-js';
import { DISABLE_AUTH_LOGS } from '../logging-config.js';

// --- Supabase Setup ---
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('CRITICAL: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not defined in environment variables. Chatbot auth middleware will be non-functional.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

/**
 * Middleware to authenticate a user for chatbot routes (sign-up process)
 * Does NOT require organization membership - suitable for users in sign-up flow
 * Populates `req.user` if authentication is successful
 */
export async function authenticateChatbotToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!DISABLE_AUTH_LOGS) {
    console.log('[ChatbotAuth] authenticateChatbotToken: Received Authorization Header:', authHeader);
  }
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
  if (!DISABLE_AUTH_LOGS) {
    console.log('[ChatbotAuth] authenticateChatbotToken: Extracted Token:', token);
  }

  if (!token) {
    // No token provided - allow anonymous access for sign-up flow
    // Set req.user to null to indicate anonymous user
    req.user = null;
    return next();
  }

  try {
    // Pre-flight check for server configuration
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return res.status(503).json({ success: false, error: 'Server configuration error: Authentication service not available.' });
    }

    const { data, error: authError } = await supabase.auth.getUser(token);
    if (!DISABLE_AUTH_LOGS) {
      console.log('[ChatbotAuth] authenticateChatbotToken: supabase.auth.getUser() data:', JSON.stringify(data, null, 2));
      console.log('[ChatbotAuth] authenticateChatbotToken: supabase.auth.getUser() authError:', JSON.stringify(authError, null, 2));
    }

    if (authError) {
      // Only log authentication errors if auth logs are enabled AND it's not a normal JWT expiration
      const isJWTExpiration = authError.code === 'bad_jwt' && authError.message && authError.message.toLowerCase().includes('expired');
      
      if (!DISABLE_AUTH_LOGS && !isJWTExpiration) {
        console.warn(`[ChatbotAuth] authenticateChatbotToken: supabase.auth.getUser() returned an error. Message: "${authError.message}". Status: ${authError.status}. Code: ${authError.code}. Full error: ${JSON.stringify(authError)}`);
      } else if (isJWTExpiration && !DISABLE_AUTH_LOGS) {
        console.log(`[ChatbotAuth] authenticateChatbotToken: JWT token expired (${authError.code})`);
      }

      // For chatbot routes, treat invalid tokens as anonymous users
      req.user = null;
      return next();
    }

    if (data && data.user) {
      req.user = data.user; // Attach user to request object
      if (!DISABLE_AUTH_LOGS) {
        console.log(`[ChatbotAuth] authenticateChatbotToken: User data attached to req.user: ${JSON.stringify(req.user.id)}`);
      }

      // Fetch additional user data from the 'users' table but don't fail if not found
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role, full_name, email')
        .eq('id', req.user.id)
        .single();

      if (dbError) {
        console.error(`[ChatbotAuth] authenticateChatbotToken: Database error fetching user ${req.user.id} profile:`, dbError.message);
        // Continue without additional profile data
      } else if (userProfile) {
        req.user.system_role = userProfile.system_role;
        req.user.full_name = userProfile.full_name;
        req.user.email = userProfile.email;
        if (!DISABLE_AUTH_LOGS) {
          console.log(`[ChatbotAuth] authenticateChatbotToken: Attached additional user data to req.user for user ${req.user.id}`);
        }
      }

      // Try to get organization membership but don't fail if not found
      const { data: orgMembership, error: orgError } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .limit(1)
        .maybeSingle();

      if (!orgError && orgMembership) {
        req.user.organization_id = orgMembership.organization_id;
        if (!DISABLE_AUTH_LOGS) {
          console.log(`[ChatbotAuth] authenticateChatbotToken: Found organization_id ${orgMembership.organization_id} for user ${req.user.id}`);
        }
      } else {
        // User doesn't have an organization yet - this is fine for sign-up flow
        req.user.organization_id = null;
        if (!DISABLE_AUTH_LOGS) {
          console.log(`[ChatbotAuth] authenticateChatbotToken: No organization found for user ${req.user.id} - sign-up flow`);
        }
      }

    } else {
      console.warn('[ChatbotAuth] authenticateChatbotToken: Token validated by Supabase but no user object returned. Full response data:', JSON.stringify(data));
      req.user = null;
    }
    
    next();
  } catch (error) {
    console.error(`[ChatbotAuth] authenticateChatbotToken: CAUGHT UNEXPECTED EXCEPTION. Name: ${error.name}, Message: "${error.message}". Status: ${error.status}. Code: ${error.code}. Stack: ${error.stack}. Full error: ${JSON.stringify(error)}`);
    
    // For chatbot routes, treat errors as anonymous users rather than failing
    req.user = null;
    next();
  }
}

/**
 * Middleware to require authentication for protected chatbot routes
 * Use this for routes that require a logged-in user
 */
export function requireChatbotAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required for this action'
    });
  }
  next();
}

export default { authenticateChatbotToken, requireChatbotAuth };
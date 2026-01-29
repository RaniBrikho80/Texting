import express from 'express';
import AuthService from '../services/AuthService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';

const router = express.Router();
const authService = new AuthService();

// Utility function for error handling
const handleError = (res, error, defaultMessage = 'An error occurred', statusCode = 500) => {
    logError('auth-routes', defaultMessage, { error: error.message });
    
    // Don't expose internal errors in production
    const message = process.env.NODE_ENV === 'production' 
        ? defaultMessage 
        : error.message || defaultMessage;
    
    return res.status(statusCode).json({
        success: false,
        error: message
    });
};

/**
 * POST /auth/signup
 * Public endpoint for user registration
 */
router.post('/signup', async (req, res) => {
    try {
        const { email, password, full_name, firstName, lastName, username, promoCode, promoSource, desiredPlan } = req.body;

        // Support both full_name and firstName/lastName combinations
        let fullName = full_name;
        if (!fullName && firstName && lastName) {
            fullName = `${firstName} ${lastName}`;
        } else if (!fullName && firstName) {
            fullName = firstName;
        }

        logInfo('auth-routes', 'Sign-up request received', { 
            email, 
            full_name: fullName,
            hasPromoCode: !!promoCode,
            promoSource: promoSource || null,
            desiredPlan: desiredPlan || null
        });

        // Validate required fields
        if (!email || !password || !fullName) {
            return res.status(400).json({
                success: false,
                error: 'Email, password, and full name (or firstName/lastName) are required'
            });
        }

        const result = await authService.signUp({
            email,
            password,
            full_name: fullName,
            username,
            promo_code: promoCode || null,
            promo_source: promoSource || null,
            desired_plan: desiredPlan || null
        });

        res.status(201).json(result);

    } catch (error) {
        if (error.message.includes('already exists')) {
            return handleError(res, error, 'User with this email already exists', 409);
        }
        if (error.message.includes('Invalid email format')) {
            return handleError(res, error, 'Invalid email format', 400);
        }
        if (error.message.includes('Password must be')) {
            return handleError(res, error, error.message, 400);
        }
        
        handleError(res, error, 'Sign-up failed', 500);
    }
});

/**
 * POST /auth/sign-up
 * Alternative endpoint for user registration (RESTful naming)
 */
router.post('/sign-up', async (req, res) => {
    try {
        const { email, password, full_name, firstName, lastName, username, promoCode, promoSource, desiredPlan } = req.body;

        // Support both full_name and firstName/lastName combinations
        let fullName = full_name;
        if (!fullName && firstName && lastName) {
            fullName = `${firstName} ${lastName}`;
        } else if (!fullName && firstName) {
            fullName = firstName;
        }

        logInfo('auth-routes', 'Sign-up request received', { 
            email, 
            full_name: fullName,
            hasPromoCode: !!promoCode,
            promoSource: promoSource || null,
            desiredPlan: desiredPlan || null
        });

        // Validate required fields
        if (!email || !password || !fullName) {
            return res.status(400).json({
                success: false,
                error: 'Email, password, and full name (or firstName/lastName) are required'
            });
        }

        const result = await authService.signUp({
            email,
            password,
            full_name: fullName,
            username,
            promo_code: promoCode || null,
            promo_source: promoSource || null,
            desired_plan: desiredPlan || null
        });

        res.status(201).json(result);

    } catch (error) {
        if (error.message.includes('already exists')) {
            return handleError(res, error, 'User with this email already exists', 409);
        }
        if (error.message.includes('Invalid email format')) {
            return handleError(res, error, 'Invalid email format', 400);
        }
        if (error.message.includes('Password must be')) {
            return handleError(res, error, error.message, 400);
        }
        
        handleError(res, error, 'Sign-up failed', 500);
    }
});

/**
 * POST /auth/signin
 * Public endpoint for user login
 */
router.post('/signin', async (req, res) => {
    try {
        const { email, password } = req.body;

        logInfo('auth-routes', 'Sign-in request received', { email });

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                error: 'Email and password are required'
            });
        }

        const result = await authService.signIn({
            email,
            password
        });

        res.status(200).json(result);

    } catch (error) {
        if (error.message.includes('Invalid email or password')) {
            return handleError(res, error, 'Invalid email or password', 401);
        }
        if (error.message.includes('verify your email')) {
            return handleError(res, error, 'Please verify your email address before signing in', 403);
        }
        if (error.message.includes('User profile not found')) {
            return handleError(res, error, 'User profile not found', 404);
        }
        
        handleError(res, error, 'Sign-in failed', 500);
    }
});

/**
 * POST /auth/login
 * Public endpoint for user login (alias for /signin to maintain frontend compatibility)
 */
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        logInfo('auth-routes', 'Login request received', { email });

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                error: 'Email and password are required'
            });
        }

        const result = await authService.signIn({
            email,
            password
        });

        res.status(200).json(result);

    } catch (error) {
        if (error.message.includes('Invalid email or password')) {
            return handleError(res, error, 'Invalid email or password', 401);
        }
        if (error.message.includes('verify your email')) {
            return handleError(res, error, 'Please verify your email address before signing in', 403);
        }
        if (error.message.includes('User profile not found')) {
            return handleError(res, error, 'User profile not found', 404);
        }
        
        handleError(res, error, 'Login failed', 500);
    }
});

/**
 * POST /auth/verify-email
 * Public endpoint for email verification
 */
router.post('/verify-email', async (req, res) => {
    try {
        const { token, type = 'signup' } = req.body;

        logInfo('auth-routes', 'Email verification request received', { type });

        if (!token) {
            return res.status(400).json({
                success: false,
                error: 'Verification token is required'
            });
        }

        const result = await authService.verifyEmail(token, type);

        res.status(200).json({
            success: true,
            message: 'Email verified successfully',
            user: result.user,
            session: result.session
        });

    } catch (error) {
        if (error.message.includes('Invalid or expired')) {
            return handleError(res, error, 'Invalid or expired verification token', 400);
        }
        
        handleError(res, error, 'Email verification failed', 500);
    }
});

/**
 * POST /auth/resend-verification
 * Public endpoint to resend verification email
 */
router.post('/resend-verification', async (req, res) => {
    try {
        const { email } = req.body;

        logInfo('auth-routes', 'Resend verification request received', { email });

        if (!email) {
            return res.status(400).json({
                success: false,
                error: 'Email is required'
            });
        }

        const result = await authService.resendVerification(email);

        res.status(200).json(result);

    } catch (error) {
        // Don't reveal if email exists or not for security
        res.status(200).json({
            success: true,
            message: 'If an account with this email exists, a verification email has been sent'
        });
    }
});

/**
 * POST /auth/forgot-password
 * Public endpoint to request password reset
 */
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;

        logInfo('auth-routes', 'Password reset request received', { email });

        if (!email) {
            return res.status(400).json({
                success: false,
                error: 'Email is required'
            });
        }

        const result = await authService.requestPasswordReset(email);

        res.status(200).json(result);

    } catch (error) {
        // Don't reveal if email exists or not for security
        res.status(200).json({
            success: true,
            message: 'If an account with this email exists, a password reset email has been sent'
        });
    }
});

/**
 * POST /auth/reset-password
 * Public endpoint to reset password with token
 */
router.post('/reset-password', async (req, res) => {
    try {
        const { token, new_password } = req.body;

        logInfo('auth-routes', 'Password reset with token request received');

        if (!token || !new_password) {
            return res.status(400).json({
                success: false,
                error: 'Reset token and new password are required'
            });
        }

        const result = await authService.resetPassword(token, new_password);

        res.status(200).json(result);

    } catch (error) {
        if (error.message.includes('Invalid or expired')) {
            return handleError(res, error, 'Invalid or expired reset token', 400);
        }
        if (error.message.includes('Password must be')) {
            return handleError(res, error, error.message, 400);
        }
        
        handleError(res, error, 'Password reset failed', 500);
    }
});

/**
 * POST /auth/signout
 * Public endpoint for user logout
 */
router.post('/signout', async (req, res) => {
    try {
        logInfo('auth-routes', 'Sign-out request received');

        const result = await authService.signOut();

        res.status(200).json(result);

    } catch (error) {
        handleError(res, error, 'Sign-out failed', 500);
    }
});

/**
 * POST /auth/refresh
 * Public endpoint to refresh session
 */
router.post('/refresh', async (req, res) => {
    try {
        const { refresh_token } = req.body;

        if (!refresh_token) {
            return res.status(400).json({
                success: false,
                error: 'Refresh token is required'
            });
        }

        const result = await authService.refreshSession(refresh_token);

        res.status(200).json(result);

    } catch (error) {
        if (error.message.includes('Invalid refresh token')) {
            return handleError(res, error, 'Invalid refresh token', 401);
        }
        
        handleError(res, error, 'Session refresh failed', 500);
    }
});

/**
 * GET /auth/me
 * Get current user session (requires valid session)
 */
router.get('/me', async (req, res) => {
    try {
        const result = await authService.getCurrentSession();

        if (!result.session) {
            return res.status(401).json({
                success: false,
                error: 'No active session'
            });
        }

        res.status(200).json({
            success: true,
            session: result.session
        });

    } catch (error) {
        handleError(res, error, 'Failed to get session', 500);
    }
});

/**
 * GET /auth/verification-status
 * Get current user's email verification status (requires valid session)
 */
router.get('/verification-status', authenticateToken, async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required'
            });
        }

        // For temporary tokens, we need to check the actual verification status
        // because the user might have verified since the token was created
        if (req.user.is_unverified) {
            try {
                logInfo('auth-routes', 'Processing temporary token verification check', {
                    userId: req.user.id,
                    email: req.user.email
                });

                // Use SQL query to directly check auth.users table for email verification
                const { data: authUserData, error: authError } = await authService.supabase
                    .rpc('get_auth_user_verification_status', { user_id_param: req.user.id });

                logInfo('auth-routes', 'Auth verification RPC result', {
                    userId: req.user.id,
                    rpcData: authUserData,
                    error: authError?.message || 'none'
                });

                // If RPC doesn't exist, fall back to direct auth.users query
                if (authError && authError.message.includes('function') && authError.message.includes('does not exist')) {
                    logInfo('auth-routes', 'RPC function not found, using direct auth.users query');
                    
                    const { data: directAuthUser, error: directAuthError } = await authService.supabase
                        .from('auth.users')
                        .select('email_confirmed_at')
                        .eq('id', req.user.id)
                        .single();
                    
                    logInfo('auth-routes', 'Direct auth.users query result', {
                        userId: req.user.id,
                        hasData: !!directAuthUser,
                        email_confirmed_at: directAuthUser?.email_confirmed_at || 'not found',
                        error: directAuthError?.message || 'none'
                    });

                    if (directAuthError) {
                        logWarn('auth-routes', 'Could not access auth.users directly, checking public users table');
                        
                        // Check public users table and look for any verification indicators
                        const { data: publicUser, error: publicUserError } = await authService.supabase
                            .from('users')
                            .select('status, updated_at')
                            .eq('id', req.user.id)
                            .single();
                        
                        logInfo('auth-routes', 'Public users table check result', {
                            userId: req.user.id,
                            publicUserFound: !!publicUser,
                            status: publicUser?.status || 'not found',
                            updated_at: publicUser?.updated_at || 'not found',
                            error: publicUserError?.message || 'none'
                        });
                        
                        if (publicUserError || !publicUser) {
                            return res.status(200).json({
                                success: true,
                                verified: false,
                                email_confirmed_at: null,
                                user: {
                                    id: req.user.id,
                                    email: req.user.email,
                                    status: 'pending_verification'
                                }
                            });
                        }
                        
                        const isVerified = publicUser.status === 'active';
                        return res.status(200).json({
                            success: true,
                            verified: isVerified,
                            email_confirmed_at: isVerified ? publicUser.updated_at : null,
                            user: {
                                id: req.user.id,
                                email: req.user.email,
                                status: publicUser.status
                            }
                        });
                    }

                    const isVerified = !!directAuthUser?.email_confirmed_at;
                    
                    logInfo('auth-routes', 'Direct verification status result', {
                        userId: req.user.id,
                        email: req.user.email,
                        isVerified,
                        email_confirmed_at: directAuthUser?.email_confirmed_at
                    });
                    
                    // If verified, update the public users table status
                    if (isVerified) {
                        logInfo('auth-routes', 'User is verified, updating public users table status');
                        
                        const { error: updateError } = await authService.supabase
                            .from('users')
                            .update({
                                status: 'active',
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', req.user.id)
                            .eq('status', 'pending_verification');
                        
                        if (updateError) {
                            logWarn('auth-routes', 'Could not update user status to active', {
                                userId: req.user.id,
                                error: updateError.message
                            });
                        } else {
                            logInfo('auth-routes', 'Successfully updated user status to active');
                        }
                    }
                    
                    return res.status(200).json({
                        success: true,
                        verified: isVerified,
                        email_confirmed_at: directAuthUser?.email_confirmed_at || null,
                        user: {
                            id: req.user.id,
                            email: req.user.email,
                            status: isVerified ? 'active' : 'pending_verification'
                        }
                    });
                }

                // If RPC worked, use its result
                const isVerified = authUserData && authUserData.length > 0 && !!authUserData[0]?.email_confirmed_at;
                const emailConfirmedAt = authUserData && authUserData.length > 0 ? authUserData[0]?.email_confirmed_at : null;
                
                logInfo('auth-routes', 'RPC verification status result', {
                    userId: req.user.id,
                    email: req.user.email,
                    isVerified,
                    emailConfirmedAt
                });
                
                // If verified, update the public users table status
                if (isVerified) {
                    const { error: updateError } = await authService.supabase
                        .from('users')
                        .update({
                            status: 'active',
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', req.user.id)
                        .eq('status', 'pending_verification');
                    
                    if (updateError) {
                        logWarn('auth-routes', 'Could not update user status to active', {
                            userId: req.user.id,
                            error: updateError.message
                        });
                    } else {
                        logInfo('auth-routes', 'Updated user status to active after email verification');
                    }
                }
                
                return res.status(200).json({
                    success: true,
                    verified: isVerified,
                    email_confirmed_at: emailConfirmedAt,
                    user: {
                        id: req.user.id,
                        email: req.user.email,
                        status: isVerified ? 'active' : 'pending_verification'
                    }
                });
                
            } catch (tempTokenError) {
                logError('auth-routes', 'Error checking verification for temporary token', {
                    userId: req.user.id,
                    error: tempTokenError.message,
                    stack: tempTokenError.stack
                });
                
                return res.status(200).json({
                    success: true,
                    verified: false,
                    email_confirmed_at: null,
                    user: {
                        id: req.user.id,
                        email: req.user.email,
                        status: 'pending_verification'
                    }
                });
            }
        }

        // For standard JWT tokens, check verification status with AuthService
        const authHeader = req.headers.authorization;
        const accessToken = authHeader.split(' ')[1];
        
        const result = await authService.getVerificationStatus(accessToken);
        
        res.status(200).json({
            success: true,
            verified: result.verified,
            email_confirmed_at: result.email_confirmed_at,
            user: result.user
        });

    } catch (error) {
        if (error.message.includes('Invalid or expired')) {
            return handleError(res, error, 'Invalid or expired token', 401);
        }
        if (error.message.includes('User not found')) {
            return handleError(res, error, 'User not found', 404);
        }
        
        handleError(res, error, 'Failed to get verification status', 500);
    }
});

/**
 * POST /auth/resend-verification-authenticated
 * Resend verification email using authentication token
 */
router.post('/resend-verification-authenticated', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                error: 'Authorization token required'
            });
        }

        const accessToken = authHeader.split(' ')[1];
        
        // Get user from token
        const { data: { user }, error } = await authService.publicSupabase.auth.getUser(accessToken);
        
        if (error || !user) {
            return res.status(401).json({
                success: false,
                error: 'Invalid or expired token'
            });
        }

        logInfo('auth-routes', 'Resend verification request received (authenticated)', {
            userId: user.id,
            email: user.email
        });

        const result = await authService.resendVerification(user.email);

        res.status(200).json(result);

    } catch (error) {
        // Always return success for security (don't reveal if user exists)
        res.status(200).json({
            success: true,
            message: 'Verification email sent successfully'
        });
    }
});

/**
 * POST /auth/clear-promo-flags
 * Clear promo signup flags after successful subscription
 * This prevents the user from being redirected to the promo plan page on future logins
 */
router.post('/clear-promo-flags', authenticateToken, async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required'
            });
        }

        logInfo('auth-routes', 'Clearing promo flags for user', { 
            userId: req.user.id,
            email: req.user.email 
        });

        const result = await authService.clearPromoFlags(req.user.id);

        res.status(200).json(result);

    } catch (error) {
        handleError(res, error, 'Failed to clear promo flags', 500);
    }
});

/**
 * GET /auth/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Auth service is healthy',
        timestamp: new Date().toISOString()
    });
});

export default router;
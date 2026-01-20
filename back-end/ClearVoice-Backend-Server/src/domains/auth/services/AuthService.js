import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

class AuthService {
    constructor() {
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const anonKey = process.env.SUPABASE_ANON_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        if (!anonKey) {
            throw new Error('SUPABASE_ANON_KEY must be set for public auth operations');
        }
        
        // Service role client for backend operations
        this.supabase = createClient(
            supabaseUrl,
            serviceRoleKey,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        // Public client for auth operations (uses anon key)
        this.publicSupabase = createClient(
            supabaseUrl,
            anonKey
        );
    }

    /**
     * Sign up a new user with email verification - Robust implementation with transaction handling
     * @param {Object} userData - User data
     * @param {string} userData.email - User email
     * @param {string} userData.password - User password
     * @param {string} userData.full_name - User full name
     * @param {string} [userData.username] - Optional username
     * @param {string} [userData.promo_code] - Optional promo code (e.g., FREEMONTH)
     * @param {string} [userData.promo_source] - Optional source of promo (e.g., promo-banner)
     * @param {string} [userData.desired_plan] - Optional desired plan (e.g., receptionist-starter)
     * @returns {Promise<Object>} Result with user data or error
     */
    async signUp({ email, password, full_name, username = null, promo_code = null, promo_source = null, desired_plan = null }) {
        try {
            logInfo('AuthService', 'Starting robust user sign-up process', { email, full_name });

            // Validate required fields
            if (!email || !password || !full_name) {
                throw new Error('Email, password, and full name are required');
            }

            // Validate email format
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                throw new Error('Invalid email format');
            }

            // Validate password strength
            if (password.length < 8) {
                throw new Error('Password must be at least 8 characters long');
            }

            // Clean up any orphaned auth records for this email first
            await this.cleanupOrphanedAuthUser(email.toLowerCase());

            // Pre-check for existing user (both auth and public tables)
            const existingUserCheck = await this.checkExistingUser(email.toLowerCase());
            if (existingUserCheck.exists) {
                throw new Error(`User with this email already exists: ${existingUserCheck.reason}`);
            }

            // Implement robust user creation with proper error handling
            return await this.createUserWithTransaction({ email, password, full_name, username, promo_code, promo_source, desired_plan });

        } catch (error) {
            logError('AuthService', 'Sign-up failed', { error: error.message, email });
            throw error;
        }
    }

    /**
     * Check for existing user in both auth and public tables
     * @param {string} email - Email to check
     * @returns {Promise<Object>} Check result
     */
    async checkExistingUser(email) {
        try {
            // Check public users table
            const { data: publicUser } = await this.supabase
                .from('users')
                .select('id, email, status')
                .eq('email', email)
                .single();

            if (publicUser) {
                return {
                    exists: true,
                    reason: 'user record exists',
                    location: 'public',
                    user: publicUser
                };
            }

            // Check auth users table for orphaned records
            const { data: authUsers } = await this.supabase
                .from('auth.users')
                .select('id, email, email_confirmed_at')
                .eq('email', email);

            if (authUsers && authUsers.length > 0) {
                return {
                    exists: true,
                    reason: 'orphaned auth record exists',
                    location: 'auth',
                    user: authUsers[0]
                };
            }

            return { exists: false };

        } catch (error) {
            logWarn('AuthService', 'Error checking existing user', { error: error.message, email });
            return { exists: false }; // Assume no conflict if check fails
        }
    }

    /**
     * Clean up orphaned auth user records for an email
     * @param {string} email - Email to clean up
     */
    async cleanupOrphanedAuthUser(email) {
        try {
            // Find orphaned auth users (auth.users records without corresponding public.users)
            const { data: orphanedAuthUsers } = await this.supabase
                .rpc('get_orphaned_auth_users_by_email', { email_param: email });

            if (orphanedAuthUsers && orphanedAuthUsers.length > 0) {
                logInfo('AuthService', 'Found orphaned auth records, cleaning up', {
                    email,
                    count: orphanedAuthUsers.length
                });

                // Delete orphaned auth users
                for (const orphanedUser of orphanedAuthUsers) {
                    try {
                        await this.supabase.auth.admin.deleteUser(orphanedUser.id);
                        logInfo('AuthService', 'Cleaned up orphaned auth user', {
                            userId: orphanedUser.id,
                            email
                        });
                    } catch (deleteError) {
                        logWarn('AuthService', 'Failed to delete orphaned auth user', {
                            userId: orphanedUser.id,
                            email,
                            error: deleteError.message
                        });
                    }
                }
            }
        } catch (error) {
            logWarn('AuthService', 'Error during orphaned auth user cleanup', {
                email,
                error: error.message
            });
            // Don't throw - this is a cleanup operation
        }
    }

    /**
     * Create user with robust transaction-like handling
     * @param {Object} userData - User data
     * @returns {Promise<Object>} Result
     */
    async createUserWithTransaction({ email, password, full_name, username, promo_code = null, promo_source = null, desired_plan = null }) {
        let authData = null;
        let userRecord = null;
        let rollbackRequired = false;

        try {
            // Step 1: Create auth user
            const { data: authResult, error: authError } = await this.publicSupabase.auth.signUp({
                email: email.toLowerCase(),
                password: password,
                options: {
                    data: {
                        full_name: full_name,
                        username: username,
                        system_role: 'user'
                    },
                    emailRedirectTo: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/verify`
                }
            });

            if (authError) {
                logError('AuthService', 'Supabase auth sign-up error', { error: authError });
                
                if (authError.message.includes('already registered')) {
                    throw new Error('User with this email already exists');
                }
                if (authError.message.includes('password')) {
                    throw new Error('Password does not meet requirements');
                }
                throw new Error(`Sign-up failed: ${authError.message}`);
            }

            if (!authResult.user) {
                throw new Error('Sign-up failed: No user returned from authentication service');
            }

            authData = authResult;
            rollbackRequired = true;

            // Determine if this is a promo signup
            const isPromoSignup = !!(promo_code || promo_source || desired_plan);

            // Step 2: Create public user record with UPSERT to handle race conditions
            const { data: publicUserResult, error: userError } = await this.supabase
                .from('users')
                .upsert({
                    id: authData.user.id,
                    email: email.toLowerCase(),
                    full_name: full_name,
                    username: username,
                    system_role: 'user',
                    status: 'pending_verification',
                    promo_code: promo_code,
                    promo_source: promo_source,
                    desired_plan: desired_plan,
                    promo_signup: isPromoSignup,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'id',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            if (userError) {
                logError('AuthService', 'Failed to create user record', {
                    error: userError,
                    errorMessage: userError.message,
                    errorCode: userError.code,
                    errorDetails: userError.details,
                    userId: authData.user.id,
                    email: email
                });
                throw new Error(`Failed to complete user registration: ${userError.message}`);
            }

            userRecord = publicUserResult;
            rollbackRequired = false; // Success - no rollback needed

            logInfo('AuthService', 'User signed up successfully with robust handling', {
                userId: authData.user.id,
                email: email,
                needsVerification: !authData.user.email_confirmed_at
            });

            return {
                success: true,
                user: {
                    id: authData.user.id,
                    email: email.toLowerCase(),
                    full_name: full_name,
                    username: username,
                    system_role: 'user',
                    status: 'pending_verification',
                    email_confirmed: !!authData.user.email_confirmed_at,
                    created_at: userRecord.created_at,
                    promo_signup: isPromoSignup,
                    desired_plan: desired_plan
                },
                message: authData.user.email_confirmed_at
                    ? 'Account created successfully'
                    : 'Account created successfully. Please check your email to verify your account.'
            };

        } catch (error) {
            // Rollback logic: Clean up auth user if public user creation failed
            if (rollbackRequired && authData?.user?.id) {
                try {
                    logInfo('AuthService', 'Rolling back auth user creation', {
                        userId: authData.user.id,
                        email
                    });
                    
                    await this.supabase.auth.admin.deleteUser(authData.user.id);
                    
                    logInfo('AuthService', 'Successfully rolled back auth user', {
                        userId: authData.user.id
                    });
                } catch (rollbackError) {
                    logError('AuthService', 'CRITICAL: Failed to rollback auth user - manual cleanup required', {
                        userId: authData.user.id,
                        email: email,
                        originalError: error.message,
                        rollbackError: rollbackError.message
                    });
                    // Don't overwrite the original error
                }
            }
            
            throw error;
        }
    }

    /**
     * Sign in a user
     * @param {Object} credentials - Login credentials
     * @param {string} credentials.email - User email
     * @param {string} credentials.password - User password
     * @returns {Promise<Object>} Result with user data and session
     */
    async signIn({ email, password }) {
        try {
            logInfo('AuthService', 'Starting user sign-in process', { email });

            if (!email || !password) {
                throw new Error('Email and password are required');
            }

            // Sign in with Supabase Auth - Handle unverified users specially
            const { data: authData, error: authError } = await this.publicSupabase.auth.signInWithPassword({
                email: email.toLowerCase(),
                password: password
            });

            // Handle unverified users - allow them to sign in but track verification status
            if (authError) {
                logWarn('AuthService', 'Sign-in attempt failed', { error: authError.message, email });
                
                if (authError.message.includes('Invalid login credentials')) {
                    throw new Error('Invalid email or password');
                }
                
                // If email not confirmed, we'll create a temporary session for unverified users
                if (authError.message.includes('Email not confirmed')) {
                    logInfo('AuthService', 'Allowing unverified user to sign in with limited access', { email });
                    
                    // Get user details from public.users table to create session for unverified user
                    const { data: userRecord, error: userError } = await this.supabase
                        .from('users')
                        .select('*')
                        .eq('email', email.toLowerCase())
                        .single();

                    if (userError || !userRecord) {
                        logError('AuthService', 'User record not found for unverified user', {
                            email,
                            error: userError
                        });
                        throw new Error('User account not found');
                    }

                    // Try to create a session using the service role key for unverified users
                    try {
                        const { data: sessionData, error: sessionError } = await this.supabase.auth.admin.generateLink({
                            type: 'magiclink',
                            email: email.toLowerCase()
                        });

                        if (sessionError) {
                            logWarn('AuthService', 'Could not generate session for unverified user, using temporary token', {
                                email,
                                error: sessionError.message
                            });
                            
                            // Create a temporary token for unverified users
                            const temporaryToken = `unverified_${userRecord.id}_${Date.now()}`;
                            
                            return {
                                success: true,
                                session: {
                                    access_token: temporaryToken,
                                    refresh_token: null,
                                    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
                                    expires_in: 86400, // 24 hours in seconds
                                    user_role: 'unverified'
                                },
                                user: {
                                    id: userRecord.id,
                                    email: userRecord.email,
                                    full_name: userRecord.full_name,
                                    username: userRecord.username,
                                    system_role: userRecord.system_role,
                                    status: userRecord.status,
                                    created_at: userRecord.created_at,
                                    last_login: userRecord.last_login,
                                    email_verified: false,
                                    needs_verification: true,
                                    promo_signup: userRecord.promo_signup || false,
                                    desired_plan: userRecord.desired_plan || null
                                }
                            };
                        }

                        // Use the generated session data if available
                        return {
                            success: true,
                            session: {
                                access_token: sessionData.properties?.access_token || `unverified_${userRecord.id}_${Date.now()}`,
                                refresh_token: sessionData.properties?.refresh_token || null,
                                expires_at: sessionData.properties?.expires_at || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                                expires_in: sessionData.properties?.expires_in || 86400,
                                user_role: 'unverified'
                            },
                            user: {
                                id: userRecord.id,
                                email: userRecord.email,
                                full_name: userRecord.full_name,
                                username: userRecord.username,
                                system_role: userRecord.system_role,
                                status: userRecord.status,
                                created_at: userRecord.created_at,
                                last_login: userRecord.last_login,
                                email_verified: false,
                                needs_verification: true,
                                promo_signup: userRecord.promo_signup || false,
                                desired_plan: userRecord.desired_plan || null
                            }
                        };

                    } catch (sessionCreationError) {
                        logWarn('AuthService', 'Failed to create session for unverified user, using fallback', {
                            email,
                            error: sessionCreationError.message
                        });
                        
                        // Fallback: Create a simple temporary token
                        const temporaryToken = `unverified_${userRecord.id}_${Date.now()}`;
                        
                        return {
                            success: true,
                            session: {
                                access_token: temporaryToken,
                                refresh_token: null,
                                expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                                expires_in: 86400,
                                user_role: 'unverified'
                            },
                            user: {
                                id: userRecord.id,
                                email: userRecord.email,
                                full_name: userRecord.full_name,
                                username: userRecord.username,
                                system_role: userRecord.system_role,
                                status: userRecord.status,
                                created_at: userRecord.created_at,
                                last_login: userRecord.last_login,
                                email_verified: false,
                                needs_verification: true,
                                promo_signup: userRecord.promo_signup || false,
                                desired_plan: userRecord.desired_plan || null
                            }
                        };
                    }
                }
                
                throw new Error(`Sign-in failed: ${authError.message}`);
            }

            if (!authData.user || !authData.session) {
                throw new Error('Sign-in failed: Invalid response from authentication service');
            }

            // Get user details from public.users table
            const { data: userRecord, error: userError } = await this.supabase
                .from('users')
                .select('*')
                .eq('id', authData.user.id)
                .single();

            if (userError || !userRecord) {
                logError('AuthService', 'User record not found after successful auth sign-in', { 
                    userId: authData.user.id, 
                    error: userError 
                });
                throw new Error('User profile not found');
            }

            // Update last login
            await this.supabase
                .from('users')
                .update({ last_login: new Date().toISOString() })
                .eq('id', authData.user.id);

            // Track email verification status
            const isEmailVerified = !!authData.user.email_confirmed_at;
            
            // Update status to active if verified and was pending_verification
            if (isEmailVerified && userRecord.status === 'pending_verification') {
                await this.supabase
                    .from('users')
                    .update({ status: 'active' })
                    .eq('id', authData.user.id);
                userRecord.status = 'active';
            }

            logInfo('AuthService', 'User signed in successfully', { 
                userId: authData.user.id, 
                email: email 
            });

            return {
                success: true,
                session: {
                    access_token: authData.session.access_token,
                    refresh_token: authData.session.refresh_token,
                    expires_at: authData.session.expires_at,
                    expires_in: authData.session.expires_in
                },
                user: {
                    id: userRecord.id,
                    email: userRecord.email,
                    full_name: userRecord.full_name,
                    username: userRecord.username,
                    system_role: userRecord.system_role,
                    status: userRecord.status,
                    created_at: userRecord.created_at,
                    last_login: userRecord.last_login,
                    email_verified: isEmailVerified,
                    needs_verification: !isEmailVerified,
                    promo_signup: userRecord.promo_signup || false,
                    desired_plan: userRecord.desired_plan || null
                }
            };

        } catch (error) {
            logError('AuthService', 'Sign-in failed', { error: error.message, email });
            throw error;
        }
    }

    /**
     * Verify email address
     * @param {string} token - Email verification token
     * @param {string} type - Token type (signup, recovery, etc.)
     * @returns {Promise<Object>} Result
     */
    async verifyEmail(token, type = 'signup') {
        try {
            logInfo('AuthService', 'Verifying email', { type });

            const { data, error } = await this.publicSupabase.auth.verifyOtp({
                token_hash: token,
                type: type
            });

            if (error) {
                logError('AuthService', 'Email verification failed', { error: error.message });
                throw new Error(`Email verification failed: ${error.message}`);
            }

            if (data.user) {
                // Update user status to active
                await this.supabase
                    .from('users')
                    .update({ status: 'active' })
                    .eq('id', data.user.id);

                logInfo('AuthService', 'Email verified successfully', { userId: data.user.id });
            }

            return {
                success: true,
                user: data.user,
                session: data.session
            };

        } catch (error) {
            logError('AuthService', 'Email verification failed', { error: error.message });
            throw error;
        }
    }

    /**
     * Resend verification email
     * @param {string} email - User email
     * @returns {Promise<Object>} Result
     */
    async resendVerification(email) {
        try {
            logInfo('AuthService', 'Resending verification email', { email });

            const { error } = await this.publicSupabase.auth.resend({
                type: 'signup',
                email: email.toLowerCase(),
                options: {
                    emailRedirectTo: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/verify`
                }
            });

            if (error) {
                logError('AuthService', 'Failed to resend verification email', { error: error.message, email });
                throw new Error(`Failed to resend verification email: ${error.message}`);
            }

            logInfo('AuthService', 'Verification email resent successfully', { email });

            return {
                success: true,
                message: 'Verification email sent successfully'
            };

        } catch (error) {
            logError('AuthService', 'Failed to resend verification email', { error: error.message, email });
            throw error;
        }
    }

    /**
     * Request password reset
     * @param {string} email - User email
     * @returns {Promise<Object>} Result
     */
    async requestPasswordReset(email) {
        try {
            logInfo('AuthService', 'Requesting password reset', { email });

            const { error } = await this.publicSupabase.auth.resetPasswordForEmail(
                email.toLowerCase(),
                {
                    redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/reset-password`
                }
            );

            if (error) {
                logError('AuthService', 'Failed to send password reset email', { error: error.message, email });
                throw new Error(`Failed to send password reset email: ${error.message}`);
            }

            logInfo('AuthService', 'Password reset email sent successfully', { email });

            return {
                success: true,
                message: 'Password reset email sent successfully'
            };

        } catch (error) {
            logError('AuthService', 'Failed to request password reset', { error: error.message, email });
            throw error;
        }
    }

    /**
     * Reset password with token
     * @param {string} token - Reset token
     * @param {string} newPassword - New password
     * @returns {Promise<Object>} Result
     */
    async resetPassword(token, newPassword) {
        try {
            logInfo('AuthService', 'Resetting password with token');

            if (!newPassword || newPassword.length < 8) {
                throw new Error('Password must be at least 8 characters long');
            }

            const { data, error } = await this.publicSupabase.auth.verifyOtp({
                token_hash: token,
                type: 'recovery'
            });

            if (error) {
                logError('AuthService', 'Invalid or expired reset token', { error: error.message });
                throw new Error('Invalid or expired reset token');
            }

            // Update password
            const { error: updateError } = await this.publicSupabase.auth.updateUser({
                password: newPassword
            });

            if (updateError) {
                logError('AuthService', 'Failed to update password', { error: updateError.message });
                throw new Error(`Failed to update password: ${updateError.message}`);
            }

            logInfo('AuthService', 'Password reset successfully', { userId: data.user?.id });

            return {
                success: true,
                message: 'Password reset successfully'
            };

        } catch (error) {
            logError('AuthService', 'Password reset failed', { error: error.message });
            throw error;
        }
    }

    /**
     * Sign out user
     * @returns {Promise<Object>} Result
     */
    async signOut() {
        try {
            const { error } = await this.publicSupabase.auth.signOut();

            if (error) {
                logError('AuthService', 'Sign-out failed', { error: error.message });
                throw new Error(`Sign-out failed: ${error.message}`);
            }

            logInfo('AuthService', 'User signed out successfully');

            return {
                success: true,
                message: 'Signed out successfully'
            };

        } catch (error) {
            logError('AuthService', 'Sign-out failed', { error: error.message });
            throw error;
        }
    }

    /**
     * Get current user session
     * @returns {Promise<Object>} Session data
     */
    async getCurrentSession() {
        try {
            const { data: { session }, error } = await this.publicSupabase.auth.getSession();

            if (error) {
                throw new Error(`Failed to get session: ${error.message}`);
            }

            return {
                success: true,
                session: session
            };

        } catch (error) {
            logError('AuthService', 'Failed to get current session', { error: error.message });
            throw error;
        }
    }

    /**
     * Refresh session
     * @param {string} refreshToken - Refresh token
     * @returns {Promise<Object>} New session data
     */
    async refreshSession(refreshToken) {
        try {
            const { data, error } = await this.publicSupabase.auth.refreshSession({
                refresh_token: refreshToken
            });

            if (error) {
                throw new Error(`Failed to refresh session: ${error.message}`);
            }

            return {
                success: true,
                session: data.session,
                user: data.user
            };

        } catch (error) {
            logError('AuthService', 'Failed to refresh session', { error: error.message });
            throw error;
        }
    }

    /**
     * Get user verification status
     * @param {string} accessToken - User access token
     * @returns {Promise<Object>} Verification status
     */
    async getVerificationStatus(accessToken) {
        try {
            // Set the session for this request
            const { data: { user }, error } = await this.publicSupabase.auth.getUser(accessToken);

            if (error) {
                logError('AuthService', 'Failed to get user for verification status', { error: error.message });
                throw new Error('Invalid or expired token');
            }

            if (!user) {
                throw new Error('User not found');
            }

            // Get user record from public.users table
            const { data: userRecord, error: userError } = await this.supabase
                .from('users')
                .select('status, email')
                .eq('id', user.id)
                .single();

            if (userError) {
                logError('AuthService', 'Failed to get user record for verification status', {
                    userId: user.id,
                    error: userError.message
                });
                throw new Error('User record not found');
            }

            const isVerified = !!user.email_confirmed_at;
            
            logInfo('AuthService', 'Verification status checked', {
                userId: user.id,
                verified: isVerified,
                status: userRecord.status
            });

            return {
                success: true,
                verified: isVerified,
                email_confirmed_at: user.email_confirmed_at,
                user: {
                    id: user.id,
                    email: user.email,
                    status: userRecord.status
                }
            };

        } catch (error) {
            logError('AuthService', 'Failed to get verification status', { error: error.message });
            throw error;
        }
    }

    /**
     * Clear promo signup flags for a user after successful subscription
     * @param {string} userId - The user ID to clear promo flags for
     * @returns {Promise<Object>} Result
     */
    async clearPromoFlags(userId) {
        try {
            logInfo('AuthService', 'Clearing promo flags for user', { userId });

            const { data, error } = await this.supabase
                .from('users')
                .update({
                    promo_signup: false,
                    promo_code: null,
                    promo_source: null,
                    desired_plan: null,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId)
                .select()
                .single();

            if (error) {
                logError('AuthService', 'Failed to clear promo flags', {
                    userId,
                    error: error.message
                });
                throw new Error(`Failed to clear promo flags: ${error.message}`);
            }

            logInfo('AuthService', 'Promo flags cleared successfully', { userId });

            return {
                success: true,
                message: 'Promo flags cleared successfully',
                user: {
                    id: data.id,
                    promo_signup: data.promo_signup,
                    desired_plan: data.desired_plan
                }
            };

        } catch (error) {
            logError('AuthService', 'Failed to clear promo flags', { error: error.message, userId });
            throw error;
        }
    }
}

export default AuthService;
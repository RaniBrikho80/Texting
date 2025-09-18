import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, Shield, User, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPasswordReset, setIsPasswordReset] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  
  // Signup state
  const [isSignup, setIsSignup] = useState(false);
  const [signupData, setSignupData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: ''
  });
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  
  // Email verification state
  const [isVerificationPending, setIsVerificationPending] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [verificationPolling, setVerificationPolling] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  
  const { signIn } = useAuth();
  const { clearOrganization } = useOrganization();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Clear any stale organization data before signing in
      clearOrganization();
      
      await signIn(email, password);
      const from = (location.state as any)?.from?.pathname || '/';
      navigate(from, { replace: true });
    } catch (error: any) {
      console.error('[Login] Sign in error:', error);
      
      // Handle timeout errors specifically
      if (error.message?.toLowerCase().includes('timeout') || error.message?.toLowerCase().includes('timed out')) {
        setError('Connection timed out. This may be due to network issues. Please try again.');
      } else if (error.message?.includes('Invalid login credentials')) {
        setError('Invalid email or password. Please check your credentials and try again.');
      } else if (error.message?.includes('Email not confirmed')) {
        setError('Please verify your email address before signing in.');
      } else if (error.message?.includes('Too many requests')) {
        setError('Too many login attempts. Please wait a moment and try again.');
      } else {
        setError(error.message || 'Sign in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    setIsAnimating(true);
    // Start fade-out, then swap content after animation completes
    setTimeout(() => {
      setIsPasswordReset(true);
      setIsAnimating(false);
    }, 300);
  };

  const handleCreateAccount = () => {
    setIsAnimating(true);
    // Start fade-out, then swap content after animation completes
    setTimeout(() => {
      setIsSignup(true);
      setIsPasswordReset(false);
      setIsAnimating(false);
    }, 300);
  };

  const handleBackToLogin = () => {
    setIsAnimating(true);
    // Start fade-out, then swap back to login after animation completes
    setTimeout(() => {
      setIsSignup(false);
      setIsPasswordReset(false);
      setIsVerificationPending(false);
      setIsVerified(false);
      setSignupSuccess(false);
      setResetSuccess(false);
      setIsAnimating(false);
      setError(null);
      // Reset form data
      setSignupData({
        firstName: '',
        lastName: '',
        email: '',
        password: ''
      });
    }, 300);
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSignupLoading(true);

    // Client-side validation
    if (!signupData.firstName.trim() || signupData.firstName.length < 2) {
      setError('First name must be at least 2 characters');
      setSignupLoading(false);
      return;
    }
    
    if (!signupData.lastName.trim() || signupData.lastName.length < 2) {
      setError('Last name must be at least 2 characters');
      setSignupLoading(false);
      return;
    }
    
    if (!signupData.email.trim() || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(signupData.email)) {
      setError('Please enter a valid email address');
      setSignupLoading(false);
      return;
    }
    
    if (!signupData.password.trim() || signupData.password.length < 8) {
      setError('Password must be at least 8 characters');
      setSignupLoading(false);
      return;
    }

    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/auth/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firstName: signupData.firstName.trim(),
          lastName: signupData.lastName.trim(),
          email: signupData.email.trim(),
          password: signupData.password
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Account creation failed');
      }

      if (result.success) {
        // Immediately sign in to get temporary token for verification polling
        try {
          const signinResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/auth/signin`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email: signupData.email.trim(),
              password: signupData.password
            })
          });

          if (signinResponse.ok) {
            const signinResult = await signinResponse.json();
            
            // Store the temporary token for verification polling
            if (signinResult.session?.access_token) {
              localStorage.setItem('jwt_token', signinResult.session.access_token);
              console.log('[Signup] Temporary token stored for verification polling');
            } else {
              console.warn('[Signup] No access token found in signin response:', signinResult);
            }
          } else {
            console.warn('[Signup] Auto-signin failed, but continuing with verification flow');
          }
        } catch (signinError) {
          console.warn('[Signup] Auto-signin error:', signinError);
          // Continue with verification flow even if auto-signin fails
        }

        setSignupSuccess(true);
        setVerificationEmail(signupData.email);
        
        // Transition to verification pending state
        setIsAnimating(true);
        setTimeout(() => {
          setIsVerificationPending(true);
          setIsSignup(false);
          setIsAnimating(false);
          startVerificationPolling(signupData.email);
        }, 300);
      } else {
        throw new Error(result.message || 'Account creation failed');
      }
    } catch (error: any) {
      setError(error.message || 'Account creation failed');
    } finally {
      setSignupLoading(false);
    }
  };

  const startVerificationPolling = (email: string) => {
    setVerificationPolling(true);
    
    const pollInterval = setInterval(async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        if (!token) {
          console.error('No token available for verification polling');
          clearInterval(pollInterval);
          setVerificationPolling(false);
          return;
        }

        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/auth/verification-status`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json'
            }
          }
        );
        
        if (response.ok) {
          const result = await response.json();
          
          if (result.verified) {
            clearInterval(pollInterval);
            setVerificationPolling(false);
            setIsVerified(true);
            setIsAnimating(true);
            setTimeout(() => {
              setIsVerificationPending(false);
              setIsAnimating(false);
            }, 300);
          }
        }
      } catch (error) {
        console.error('Error checking verification status:', error);
      }
    }, 5000); // Poll every 5 seconds
    
    // Stop polling after 10 minutes
    setTimeout(() => {
      clearInterval(pollInterval);
      setVerificationPolling(false);
    }, 600000);
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    
    try {
      const token = localStorage.getItem('jwt_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/auth/resend-verification`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: verificationEmail
        })
      });

      if (response.ok) {
        // Start 60-second cooldown
        setResendCooldown(60);
        const cooldownInterval = setInterval(() => {
          setResendCooldown(prev => {
            if (prev <= 1) {
              clearInterval(cooldownInterval);
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      }
    } catch (error) {
      console.error('Error resending verification email:', error);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetLoading(true);
    setError(null);

    try {
      // Simulate password reset API call
      await new Promise(resolve => setTimeout(resolve, 1500));
      setResetSuccess(true);
    } catch (error) {
      setError('Failed to send reset email. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-900">
      {/* Video Background */}
      <div className="absolute inset-0">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="w-full h-full object-cover"
        >
          <source
            src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/HeroVideoLojiqLoginVideo.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvSGVyb1ZpZGVvTG9qaXFMb2dpblZpZGVvLm1wNCIsImlhdCI6MTc1NzYwMDU4OCwiZXhwIjozMzY1OTM2NTg4fQ.sg6dV48P5IiGLVWCde9MJaT3NfYb3MdYaCLYgDtmToE"
            type="video/mp4"
          />
        </video>
      </div>

      {/* Logo */}
      <div className="absolute top-6 left-6 z-20">
        <img 
          src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/lojiq_logo_web.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvbG9qaXFfbG9nb193ZWIucG5nIiwiaWF0IjoxNzU1MDM1OTU0LCJleHAiOjMzNjMzNzE5NTR9.tLTNIrZByeIaT5co2gBc47TLOIPxb5LUAr1wjo_B41o"
          alt="Lojiq AI" 
          className="h-24 w-auto object-contain"
        />
      </div>

      {/* Login Form Container - Positioned at Bottom Right */}
      <div className="absolute inset-0 flex items-end justify-end p-8">
        <motion.div
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          className={`w-full max-w-sm bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-8 shadow-2xl
                     shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] 
                     ring-1 ring-white/10 backdrop-saturate-150
                     transition-opacity duration-300 ease-in-out ${isAnimating ? 'opacity-0' : 'opacity-100'}`}
        >
          {/* Form Header */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-white mb-2">
              {isPasswordReset ? 'Reset Password' : 
               isSignup ? 'Create your account' :
               isVerificationPending ? 'Check your email' :
               isVerified ? 'Email verified!' :
               'Welcome back'}
            </h1>
            <p className="text-slate-400">
              {isPasswordReset ? 'Enter your email to receive a reset link' :
               isSignup ? 'Join Lojiq to get started with AI voice solutions' :
               isVerificationPending ? 'We sent a verification link to your email' :
               isVerified ? 'Your email has been successfully verified' :
               'Sign in to your account to continue'}
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-lg text-red-300 text-sm"
            >
              {error}
            </motion.div>
          )}

          {/* Success Message for Password Reset */}
          {resetSuccess && isPasswordReset && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 p-4 bg-green-500/20 border border-green-500/30 rounded-lg text-green-300 text-sm"
            >
              Password reset email sent! Check your inbox for further instructions.
            </motion.div>
          )}

          {/* Conditional Form Rendering */}
          {isVerified ? (
            /* Email Verified Success */
            <div className="space-y-6 text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 200 }}
                className="mx-auto w-16 h-16 bg-gradient-to-r from-emerald-500 to-green-600 rounded-full flex items-center justify-center shadow-lg"
              >
                <CheckCircle2 className="w-8 h-8 text-white" />
              </motion.div>
              
              <div>
                <h3 className="text-lg font-semibold text-white mb-2">Email Verified Successfully!</h3>
                <p className="text-slate-400 mb-6">You can now sign in to your account</p>
              </div>

              <motion.button
                onClick={() => {
                  // Clear any stale organization data before navigating
                  clearOrganization();
                  navigate('/select-org');
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white 
                         rounded-xl font-semibold hover:from-cyan-400 hover:to-blue-400
                         shadow-[0_10px_40px_-10px_rgba(6,182,212,0.4)]
                         focus:outline-none focus:ring-2 focus:ring-blue-500/50
                         transition-all duration-200"
              >
                Continue to Sign In
              </motion.button>
            </div>
          ) : isVerificationPending ? (
            /* Email Verification Pending */
            <div className="space-y-6 text-center">
              <motion.div
                animate={{ rotate: verificationPolling ? 360 : 0 }}
                transition={{ duration: 2, repeat: verificationPolling ? Infinity : 0, ease: "linear" }}
                className="mx-auto w-16 h-16 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-lg"
              >
                <Clock className="w-8 h-8 text-white" />
              </motion.div>
              
              <div>
                <h3 className="text-lg font-semibold text-white mb-2">Verification Email Sent</h3>
                <p className="text-slate-400 mb-2">We sent a verification link to:</p>
                <p className="text-cyan-400 font-semibold">{verificationEmail}</p>
                <p className="text-slate-500 text-sm mt-4">
                  {verificationPolling ? 'Checking verification status...' : 'Click the link in your email to verify your account'}
                </p>
              </div>

              <div className="space-y-3">
                <motion.button
                  onClick={handleResendVerification}
                  disabled={resendCooldown > 0}
                  whileHover={{ scale: resendCooldown > 0 ? 1 : 1.02 }}
                  whileTap={{ scale: resendCooldown > 0 ? 1 : 0.98 }}
                  className="w-full py-3 bg-slate-700/50 hover:bg-slate-600/50 text-white 
                           rounded-xl font-semibold border border-slate-600/50 hover:border-slate-500/50
                           focus:outline-none focus:ring-2 focus:ring-slate-500/50
                           disabled:opacity-50 disabled:cursor-not-allowed
                           transition-all duration-200"
                >
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="w-5 h-5" />
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Email'}
                  </div>
                </motion.button>

                <button
                  onClick={handleBackToLogin}
                  className="text-sm text-slate-400 hover:text-white transition-colors duration-200"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          ) : isPasswordReset ? (
            /* Password Reset Form */
            <form onSubmit={handleResetSubmit} className="space-y-6">
              {/* Email Field */}
              <div>
                <label htmlFor="resetEmail" className="block text-sm font-medium text-slate-300 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    id="resetEmail"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Enter your email address"
                    required
                    className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                             focus:outline-none transition-all duration-200"
                  />
                </div>
              </div>

              {/* Send Reset Email Button */}
              <motion.button
                type="submit"
                disabled={resetLoading || resetSuccess}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white 
                         rounded-xl font-semibold hover:from-cyan-400 hover:to-blue-400
                         shadow-[0_10px_40px_-10px_rgba(6,182,212,0.4)]
                         focus:outline-none focus:ring-2 focus:ring-blue-500/50
                         disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-[0_15px_50px_-10px_rgba(6,182,212,0.6)]
                         transition-all duration-200 shadow-lg"
              >
                {resetLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Sending...
                  </div>
                ) : resetSuccess ? (
                  'Email Sent!'
                ) : (
                  'Send Reset Email'
                )}
              </motion.button>

              {/* Back to Login */}
              <div className="text-center">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="text-sm text-slate-400 hover:text-white transition-colors duration-200"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : isSignup ? (
            /* Signup Form */
            <form onSubmit={handleSignupSubmit} className="space-y-6">
              {/* Name Fields */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="firstName" className="block text-sm font-medium text-slate-300 mb-2">
                    First Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="firstName"
                      value={signupData.firstName}
                      onChange={(e) => setSignupData(prev => ({ ...prev, firstName: e.target.value }))}
                      placeholder="Enter first name"
                      required
                      className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                               focus:outline-none transition-all duration-200"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="lastName" className="block text-sm font-medium text-slate-300 mb-2">
                    Last Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="lastName"
                      value={signupData.lastName}
                      onChange={(e) => setSignupData(prev => ({ ...prev, lastName: e.target.value }))}
                      placeholder="Enter last name"
                      required
                      className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                               focus:outline-none transition-all duration-200"
                    />
                  </div>
                </div>
              </div>

              {/* Email Field */}
              <div>
                <label htmlFor="signupEmail" className="block text-sm font-medium text-slate-300 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    id="signupEmail"
                    value={signupData.email}
                    onChange={(e) => setSignupData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="Enter your email"
                    required
                    className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                             focus:outline-none transition-all duration-200"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <label htmlFor="signupPassword" className="block text-sm font-medium text-slate-300 mb-2">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="signupPassword"
                    value={signupData.password}
                    onChange={(e) => setSignupData(prev => ({ ...prev, password: e.target.value }))}
                    placeholder="Create a password (min. 8 characters)"
                    required
                    minLength={8}
                    className="w-full pl-12 pr-12 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                             focus:outline-none transition-all duration-200"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-white
                             transition-colors duration-200"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                
                {/* Password Strength Indicator */}
                {signupData.password && (
                  <div className="mt-2">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((level) => {
                        const strength = getPasswordStrength(signupData.password);
                        return (
                          <div
                            key={level}
                            className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                              level <= strength 
                                ? strength === 1 ? 'bg-red-500'
                                  : strength === 2 ? 'bg-amber-500'
                                  : strength === 3 ? 'bg-blue-500'
                                  : 'bg-emerald-500'
                                : 'bg-slate-600'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Password strength: {
                        getPasswordStrength(signupData.password) === 1 ? 'Weak' :
                        getPasswordStrength(signupData.password) === 2 ? 'Fair' :
                        getPasswordStrength(signupData.password) === 3 ? 'Good' :
                        'Strong'
                      }
                    </p>
                  </div>
                )}
              </div>

              {/* Create Account Button */}
              <motion.button
                type="submit"
                disabled={signupLoading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white 
                         rounded-xl font-semibold hover:from-cyan-400 hover:to-blue-400
                         shadow-[0_10px_40px_-10px_rgba(6,182,212,0.4)]
                         focus:outline-none focus:ring-2 focus:ring-blue-500/50
                         disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-[0_15px_50px_-10px_rgba(6,182,212,0.6)]
                         transition-all duration-200 shadow-lg"
              >
                {signupLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Creating Account...
                  </div>
                ) : (
                  'Create Account'
                )}
              </motion.button>

              {/* Footer Links */}
              <div className="text-center pt-4">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="text-sm text-slate-400 hover:text-white transition-colors duration-200"
                >
                  Already have an account? Sign in
                </button>
              </div>
            </form>
          ) : (
            /* Login Form */
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Email Field */}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    required
                    className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                             focus:outline-none transition-all duration-200"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-2">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full pl-12 pr-12 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20
                             focus:outline-none transition-all duration-200"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-white
                             transition-colors duration-200"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Sign In Button */}
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white 
                         rounded-xl font-semibold hover:from-cyan-400 hover:to-blue-400
                         shadow-[0_10px_40px_-10px_rgba(6,182,212,0.4)]
                         focus:outline-none focus:ring-2 focus:ring-blue-500/50
                         disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-[0_15px_50px_-10px_rgba(6,182,212,0.6)]
                         transition-all duration-200 shadow-lg"
              >
                {loading ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Signing in...
                  </div>
                ) : (
                  'Sign in'
                )}
              </motion.button>

              {/* Footer Links */}
              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-sm text-slate-400 hover:text-white transition-colors duration-200"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={handleCreateAccount}
                  className="text-sm text-slate-400 hover:text-white transition-colors duration-200"
                >
                  Create account
                </button>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </div>
  );
}

// Password strength calculation helper
function getPasswordStrength(password: string): number {
  let strength = 0;
  
  if (password.length >= 8) strength++;
  if (password.match(/[a-z]/) && password.match(/[A-Z]/)) strength++;
  if (password.match(/\d/)) strength++;
  if (password.match(/[^a-zA-Z\d]/)) strength++;
  
  return strength;
}
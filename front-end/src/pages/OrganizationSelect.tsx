import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search, Shield, Loader2, LogOut, Sparkles, Users, DollarSign, TrendingUp, Globe, Star, Zap, ArrowRight, Crown } from 'lucide-react';
import { useAuth, withTimeout } from '../lib/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { Organization } from '../types';
import { hasPortalAccess } from '../lib/portalAccessControl';

// Lazy load components for transition
const ProgressBar = React.lazy(() => import('../components/ProgressBar').then(module => ({ default: module.ProgressBar })));
const DashboardSkeleton = React.lazy(() => import('../components/DashboardSkeleton').then(module => ({ default: module.DashboardSkeleton })));

export function OrganizationSelect() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const { user, signOut, systemRole, isAdmin } = useAuth();
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const isMasterAdmin = systemRole === 'master_admin';
  const { organization, features, setOrganization, setFeatures, setFeaturesLoaded, setCurrentOrganizationId } = useOrganization();
  const [isExiting, setIsExiting] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [hoveredOrgId, setHoveredOrgId] = useState<string | null>(null);
  const [transitionProgress, setTransitionProgress] = useState(0);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const navigate = useNavigate();
  const isPromptEngineer = systemRole === 'prompt_engineer' || systemRole === 'master_admin';

  // Mouse tracking for parallax effect
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    fetchOrganizations();
  }, [user?.email]);

  const fetchOrganizations = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      const storedSystemRole = localStorage.getItem('system_role');
      
      console.log('[Organizations] Token status:', {
        hasToken: !!token,
        tokenLength: token?.length,
        systemRole: storedSystemRole
      });

      if (!token) {
        console.error('[Organizations] No JWT token found');
        navigate('/login');
        return;
      }

      console.log('[Organizations] Fetching organizations for user:', user?.email);

      const response = await withTimeout(
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/me`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'Cache-Control': 'no-cache',
            'Content-Type': 'application/json'
          }
        }),
        15000 // 15 second timeout
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Organizations] API Error:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText
        });
        throw new Error(`Failed to fetch organizations: ${response.status} - ${errorText}`);
      }

      // Get response text first for debugging
      const responseText = await response.text();
      console.log('[Organizations] Raw response:', responseText);

      // Parse JSON response
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        console.error('[Organizations] Failed to parse response:', e);
        throw new Error('Invalid response format from server');
      }

      console.log('[Organizations] Received data:', data);

      // Extract organizations from response
      const orgs = data.map(item => ({
        id: item.id,
        name: item.name,
        industry: item.industry,
        description: item.description,
        organization_type: item.organization_type,
        logo_url: item.logo_url,
        video_logo_url: item.video_logo_url,
        status: item.status,
        created_at: item.created_at,
        updated_at: item.updated_at,
        is_development_org: item.is_development_org
      }));

      // Deduplicate organizations by ID (in case user has multiple roles in same org)
      const uniqueOrgs = orgs.filter((org, index, self) => 
        index === self.findIndex(o => o.id === org.id)
      );

      setOrganizations(uniqueOrgs);

    } catch (error) {
      console.error('Error fetching organizations:', error);
      setError(error instanceof Error ? error.message : 'Failed to load organizations');
    } finally {
      // Add 500ms delay to show loading screen longer
      setTimeout(() => {
        setLoading(false);
      }, 500);
    }
  };
  const handleOrganizationSelect = async (org: Organization) => {
    // Define clickHandler outside try-catch so it's accessible in catch block
    const clickHandler = (e: Event) => e.preventDefault();
    
    try {
      // Check if organization is active (approved)
      if (org.status !== 'active') {
        if (org.status === 'pending_approval') {
          setError(`Organization "${org.name}" is awaiting approval. Please wait for administrative review.`);
        } else if (org.status === 'rejected') {
          setError(`Organization "${org.name}" was rejected. Please contact support for more information.`);
        } else {
          setError(`Organization "${org.name}" is not available. Status: ${org.status}`);
        }
        return;
      }
      
      // Immediately reset features state to prevent stale feature-gated items
      // This fixes the race condition where nav shows old org's features during transition
      setFeaturesLoaded(false);
      setFeatures([]);
      
      // Immediate visual feedback
      setIsClicked(true);
      setSelectedOrg(org);
      
      // Disable further clicks
      document.addEventListener('click', clickHandler, true);
      
      // Phase 1: Progress bar animation to 60%
      setTransitionProgress(60);
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // Phase 2: Blur background and show skeleton
      setShowSkeleton(true);
      setTransitionProgress(90);
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const token = localStorage.getItem('jwt_token');
      console.log('[Organization] Token status:', {
        hasToken: !!token,
        tokenLength: token?.length
      });

      if (!token) {
        console.error('[Organization] No JWT token found');
        navigate('/login');
        return;
      }

      console.log('[Organization] Selected organization:', {
        id: org.id,
        name: org.name,
        type: org.organization_type
      });

      // Fetch features for the selected organization from API
      // Import axios at the top of the file
      const { default: axios } = await import('../lib/axiosConfig');
      
      const featuresResponse = await withTimeout(
        axios.get(`/api/v1/organizations/${org.id}/features`, {
          headers: {
            'X-Organization-ID': org.id
          }
        }),
        12000 // 12 second timeout for features fetch
      );

      const features = featuresResponse.data;
      console.log('[Organization] Features response:', {
        raw: features,
        processed: Array.isArray(features) ? features : []
      });

      // Extract feature keys from the array response
      const enabledFeatures = Array.isArray(features) ? features.map(f => f.feature_key) : [];
      console.log('[Organization] Setting enabled features:', enabledFeatures);

      // Phase 3: Complete progress bar
      setTransitionProgress(100);
      await new Promise(resolve => setTimeout(resolve, 200));
      
      // Reset scroll position before navigation
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      
      // Navigate immediately
      setOrganization(org);
      setFeatures(enabledFeatures);
      setFeaturesLoaded(true);
      setCurrentOrganizationId(org.id);
      
      // Set flag to prevent route restoration
      sessionStorage.setItem('justSelectedOrg', 'true');
      
      navigate('/dashboard');

    } catch (error) {
      console.error('[Organization] Error selecting organization:', {
        error,
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      setError(error instanceof Error ? error.message : 'Failed to load organization features');
      
      // Reset state on error
      setIsClicked(false);
      setTransitionProgress(0);
      setShowSkeleton(false);
      setFeaturesLoaded(false);
      setFeatures([]);
      
      // Re-enable clicks
      document.removeEventListener('click', clickHandler, true);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch (error) {
      console.error('Error signing out:', error);
      setError('Failed to sign out');
    }
  };

  const filteredOrganizations = organizations.filter(org =>
    (org.name || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Debug log current organization and features
  useEffect(() => {
    console.log('[Organization] Current state:', {
      organization,
      features,
      organizationsCount: organizations.length
    });
  }, [organization, features, organizations]);

  // Auto-redirect for single organization users
  useEffect(() => {
    // Only auto-redirect if:
    // 1. Not currently loading
    // 2. No organization selected yet
    // 3. No error state
    // 4. Exactly 1 organization available
    // 5. That organization is active
    if (!loading && !selectedOrg && !error && organizations.length === 1) {
      const singleOrg = organizations[0];
      
      // Only auto-select if organization is active
      if (singleOrg.status === 'active') {
        console.log('[Organization] Auto-selecting single organization:', singleOrg.name);
        handleOrganizationSelect(singleOrg);
      } else {
        console.log('[Organization] Single organization found but not active:', {
          name: singleOrg.name,
          status: singleOrg.status
        });
      }
    }
  }, [loading, organizations, selectedOrg, error]);

  // Show loading state while checking admin status
  if (loading && !selectedOrg) {
    return (
      <AnimatePresence mode="wait">
        <motion.div 
          key="org-loading-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen flex items-center justify-center bg-black relative overflow-hidden"
        >
          <motion.video
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 w-full h-full object-contain sm:object-cover"
            src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/shortened_lojiq_loading_screen.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3Mvc2hvcnRlbmVkX2xvamlxX2xvYWRpbmdfc2NyZWVuLm1wNCIsImlhdCI6MTc1Nzk2MjUwNiwiZXhwIjozMzY2Mjk4NTA2fQ.krgLrrIX2QGfcMAJ8NWDnfuMHe_y3gKJqMKSUlEBZfA"
            autoPlay
            loop
            muted
            playsInline
          />
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.4 }}
            className="relative z-10 text-white text-lg font-semibold"
          >
            {/* You can add a small loading text or logo here if desired */}
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <>
      {/* Progress Bar */}
      {transitionProgress > 0 && (
        <React.Suspense fallback={null}>
          <ProgressBar progress={transitionProgress} />
        </React.Suspense>
      )}
      
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
      >
      {/* Background Blur Overlay */}
      {showSkeleton && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, backdropFilter: "blur(8px)" }}
          transition={{ duration: 0.4 }}
          className="absolute inset-0 bg-white/20 z-40"
        />
      )}
      
      {/* Floating particles background */}
      <div className={`absolute inset-0 overflow-hidden ${showSkeleton ? 'opacity-30' : ''} transition-opacity duration-400`}>
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.1, 0.6, 0.1],
              scale: [1, 2, 1]
            }}
            transition={{
              duration: 6 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 8,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      {/* Premium Header */}
      <motion.header 
        initial={{ opacity: 0, y: -50 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="fixed top-0 left-0 right-0 bg-black/20 backdrop-blur-xl border-b border-white/10 z-50"
      >
        <div className="px-4 sm:px-8 py-4 sm:py-6">
          <div className="flex items-center justify-between">
            {/* Premium Logo */}
            <motion.div 
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="flex items-center gap-2 sm:gap-4"
            >
              <img 
                src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/lojiq_logo_web.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvbG9qaXFfbG9nb193ZWIucG5nIiwiaWF0IjoxNzU0ODA0NDUyLCJleHAiOjIyMjc4NDQ0NTJ9.OL-WjWNPqNHN4KZBIhq_zp-Rz0d9KWzC0z8J3jB7dZM" 
                alt="Lojiq AI" 
               className="h-10 sm:h-16 w-auto object-contain"
              />
            </motion.div>
            
            {/* Action Buttons */}
            <motion.div 
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="flex items-center flex-wrap gap-2 sm:gap-4"
            >
              {isMasterAdmin && (
                <motion.button
                  onClick={() => navigate('/master-admin')}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-purple-500/20 hover:bg-purple-500/30 
                           text-purple-200 hover:text-white border border-purple-400/30 hover:border-purple-400/50
                           rounded-lg sm:rounded-xl backdrop-blur-sm transition-all duration-300
                           shadow-lg hover:shadow-purple-500/25 text-xs sm:text-base"
                >
                  <span className="font-medium hidden sm:block">Master Admin</span>
                  <span className="font-medium sm:hidden">Admin</span>
                </motion.button>
              )}
              
              {hasPortalAccess(user) && (
                <motion.button
                  onClick={() => navigate('/portal')}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-indigo-500/20 hover:bg-indigo-500/30 
                           text-indigo-200 hover:text-white border border-indigo-400/30 hover:border-indigo-400/50
                           rounded-lg sm:rounded-xl backdrop-blur-sm transition-all duration-300
                           shadow-lg hover:shadow-indigo-500/25 text-xs sm:text-base"
                >
                  <span className="font-medium hidden sm:block">Client Portal</span>
                  <span className="font-medium sm:hidden">Portal</span>
                </motion.button>
              )}
              
              {isPromptEngineer && (
                <motion.button
                  onClick={() => navigate('/prompt-engineer')}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-green-500/20 hover:bg-green-500/30 
                           text-green-200 hover:text-white border border-green-400/30 hover:border-green-400/50
                           rounded-lg sm:rounded-xl backdrop-blur-sm transition-all duration-300
                           shadow-lg hover:shadow-green-500/25 text-xs sm:text-base"
                >
                  <span className="font-medium hidden sm:block">Prompt Engineer</span>
                  <span className="font-medium sm:hidden">Prompts</span>
                </motion.button>
              )}
              
              {isMasterAdmin && (
                <motion.button
                  onClick={() => navigate('/staff-support')}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-cyan-500/20 hover:bg-cyan-500/30 
                           text-cyan-200 hover:text-white border border-cyan-400/30 hover:border-cyan-400/50
                           rounded-lg sm:rounded-xl backdrop-blur-sm transition-all duration-300
                           shadow-lg hover:shadow-cyan-500/25 text-xs sm:text-base"
                >
                  <span className="font-medium hidden sm:block">Staff Support</span>
                  <span className="font-medium sm:hidden">Support</span>
                </motion.button>
              )}
              
              <motion.button
                onClick={handleSignOut}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-red-500/20 hover:bg-red-500/30 
                         text-red-200 hover:text-white border border-red-400/30 hover:border-red-400/50
                         rounded-lg sm:rounded-xl backdrop-blur-sm transition-all duration-300
                         shadow-lg hover:shadow-red-500/25 text-xs sm:text-base"
              >
                <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="font-medium hidden sm:block">Sign Out</span>
              </motion.button>
            </motion.div>
          </div>
        </div>
      </motion.header>

      {/* Hero Section */}
      <div className="relative z-10 pt-28 sm:pt-32 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          {/* Hero Title */}
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="text-center mb-8"
          >
            <motion.h1 
              className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4 leading-tight"
              style={{
                background: `linear-gradient(135deg, 
                  #ffffff 0%, 
                  #e0e7ff 25%, 
                  #c7d2fe 50%, 
                  #a5b4fc 75%, 
                  #8b5cf6 100%
                )`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}
              animate={{
                backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
              }}
              transition={{
                duration: 8,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              Select Your Organization
            </motion.h1>

            {/* Floating action indicators */}
            <motion.div 
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.6, duration: 0.6, type: "spring" }}
              className="flex items-center justify-center gap-8 mt-6"
            >
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8, duration: 0.6 }}
                className="flex items-center gap-3 px-4 py-2 bg-white/5 backdrop-blur-sm 
                         rounded-full border border-white/10"
              >
                <div className="w-6 h-6 rounded-full bg-gradient-to-r from-blue-400 to-cyan-400 
                              flex items-center justify-center">
                  <Users className="w-3 h-3 text-white" />
                </div>
                <span className="text-white/80 font-medium text-sm">{organizations.length} Organizations</span>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* Premium Search Bar */}
          <motion.div 
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.5, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl mx-auto mb-12"
          >
            <div className="relative group">
              {/* Glow effect */}
              <div className="absolute -inset-1 bg-gradient-to-r from-blue-500/50 via-purple-500/50 to-cyan-500/50 
                           rounded-full blur-lg opacity-0 group-hover:opacity-100 group-focus-within:opacity-100
                           transition-all duration-500" />
              
              <div className="relative bg-white/10 backdrop-blur-xl border border-white/20 
                           rounded-full p-2 shadow-2xl">
                <div className="flex items-center gap-2 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4">
                  <motion.div
                    animate={{ rotate: searchQuery ? 360 : 0 }}
                    transition={{ duration: 0.6, ease: "easeInOut" }}
                  >
                    <Search className="w-5 h-5 sm:w-6 sm:h-6 text-white/60" />
                  </motion.div>
                  
                  <input
                    type="text"
                    placeholder="Search organizations..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="flex-1 bg-transparent text-white placeholder-white/50 text-sm sm:text-lg font-medium
                             outline-none border-none"
                  />
                  
                  {searchQuery && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="px-2 sm:px-3 py-1 bg-white/20 text-white/80 rounded-full text-xs sm:text-sm font-medium"
                    >
                      {filteredOrganizations.length} found
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-2xl mx-auto mb-12 p-6 bg-red-500/10 backdrop-blur-sm border border-red-400/30 
                       rounded-2xl text-center"
            >
              <p className="text-red-200 text-lg">{error}</p>
            </motion.div>
          )}

          {/* Premium Organization Grid */}
          <div className="max-w-6xl mx-auto">
            <AnimatePresence mode="popLayout">
              <motion.div 
                layout
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 lg:gap-8"
              >
                {filteredOrganizations.map((org, index) => {
                  const isSelectedOrg = selectedOrg?.id === org.id;
                  
                  return (
                  <motion.div
                    key={org.id}
                    layout
                    initial={{ opacity: 0, y: 60, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -60, scale: 0.8 }}
                    transition={{ 
                      duration: 0.6, 
                      delay: index * 0.1,
                      ease: [0.22, 1, 0.36, 1] 
                    }}
                    whileHover={{ 
                      y: -8, 
                      scale: 1.02,
                      transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
                    }}
                    whileTap={{ scale: 0.98 }}
                    onHoverStart={() => setHoveredOrgId(org.id)}
                    onHoverEnd={() => setHoveredOrgId(null)}
                    onClick={() => !isClicked && handleOrganizationSelect(org)}
                    className="group cursor-pointer relative"
                    style={{ 
                      pointerEvents: isClicked ? 'none' : 'auto',
                      opacity: isClicked && !isSelectedOrg ? 0.5 : 1
                    }}
                  >
                    {/* Card glow effect */}
                    <div className={`absolute -inset-2 rounded-3xl blur-xl transition-all duration-500 ${
                      isSelectedOrg 
                        ? 'bg-gradient-to-r from-blue-500/40 via-purple-500/40 to-cyan-500/40'
                        : 'bg-gradient-to-r from-blue-500/0 via-purple-500/0 to-cyan-500/0 group-hover:from-blue-500/20 group-hover:via-purple-500/20 group-hover:to-cyan-500/20'
                    }`} />
                    
                    {/* Main Card */}
                    <div className={`relative bg-white/5 backdrop-blur-xl border rounded-3xl p-8 h-80
                                  shadow-2xl transition-all duration-500 overflow-hidden ${
                      isSelectedOrg
                        ? 'border-white/30 shadow-blue-500/30 ring-2 ring-blue-400/50'
                        : 'border-white/10 group-hover:border-white/20 group-hover:shadow-purple-500/20'
                    }`}>
                      
                      {/* Card background pattern */}
                      <div className="absolute inset-0 opacity-5">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-blue-400 to-transparent rounded-full" />
                        <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-purple-400 to-transparent rounded-full" />
                      </div>

                      {/* Organization Icon */}
                      <motion.div 
                        className="relative z-10 mb-6 flex justify-center"
                        animate={hoveredOrgId === org.id ? { 
                          scale: [1, 1.1, 1]
                        } : {}}
                        transition={{ duration: 0.6, ease: "easeInOut" }}
                      >
                        <div className="relative">
                          <div className="w-20 h-20 bg-gradient-to-br from-white/20 to-white/5 backdrop-blur-sm
                                       rounded-2xl border border-white/20 flex items-center justify-center
                                       shadow-xl group-hover:shadow-2xl transition-all duration-500">
                            {org.logo_url ? (
                              <img 
                                src={org.logo_url}
                                alt={`${org.name} logo`}
                                className="w-16 h-16 object-contain transition-all duration-300
                                         group-hover:scale-110"
                                onError={(e) => {
                                  // Fallback to building icon if logo fails to load
                                  e.currentTarget.style.display = 'none';
                                  const fallbackIcon = e.currentTarget.nextElementSibling;
                                  if (fallbackIcon) {
                                    fallbackIcon.style.display = 'block';
                                  }
                                }}
                              />
                            ) : null}
                            <motion.div
                              animate={hoveredOrgId === org.id && !org.logo_url ? {
                                rotateY: [0, 180, 360]
                              } : {}}
                              transition={{ duration: 1.5, ease: "easeInOut" }}
                              className={`${org.logo_url ? 'hidden' : 'block'}`}
                              style={{ display: org.logo_url ? 'none' : 'block' }}
                            >
                              <img 
                                src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/lojiq_logo_web.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvbG9qaXFfbG9nb193ZWIucG5nIiwiaWF0IjoxNzU1MDM1OTU0LCJleHAiOjMzNjMzNzE5NTR9.tLTNIrZByeIaT5co2gBc47TLOIPxb5LUAr1wjo_B41o"
                                alt="Lojiq AI"
                                className="w-10 h-10 object-contain opacity-90 group-hover:opacity-100 
                                         transition-opacity duration-300"
                              />
                            </motion.div>
                          </div>
                          
                          {/* Status indicator */}
                          <motion.div
                            animate={{
                              scale: org.status === 'active' ? [1, 1.2, 1] : 1,
                              opacity: org.status === 'active' ? [0.8, 1, 0.8] : 0.6
                            }}
                            transition={{
                              duration: 2,
                              repeat: org.status === 'active' ? Infinity : 0
                            }}
                            className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-white/20
                              ${org.status === 'active' ? 'bg-emerald-400' : 
                                org.status === 'suspended' ? 'bg-red-400' : 'bg-amber-400'}`}
                          />
                        </div>
                      </motion.div>

                      {/* Organization Info */}
                      <div className="relative z-10 text-center space-y-4">
                        <motion.h3 
                          className="text-2xl font-bold text-white group-hover:text-blue-100 
                                   transition-colors duration-300"
                          animate={hoveredOrgId === org.id ? { scale: [1, 1.05, 1] } : {}}
                          transition={{ duration: 0.6 }}
                        >
                          {org.name || 'Unnamed Organization'}
                        </motion.h3>
                        
                        <div className="space-y-3">
                          {org.industry && (
                            <div className="px-4 py-2 bg-white/10 backdrop-blur-sm rounded-full 
                                         border border-white/20 inline-block">
                              <span className="text-white/80 text-sm font-medium">{org.industry}</span>
                            </div>
                          )}
                        </div>
                        
                      </div>

                      {/* Enter Button - Bottom Right Corner */}
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8, x: 10, y: 10 }}
                        animate={{ 
                          opacity: hoveredOrgId === org.id ? 1 : 0,
                          scale: hoveredOrgId === org.id ? 1 : 0.8,
                          x: hoveredOrgId === org.id ? 0 : 10,
                          y: hoveredOrgId === org.id ? 0 : 10
                        }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute bottom-4 right-4 z-20"
                      >
                        <div className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500/20 to-purple-500/20 
                                     backdrop-blur-sm rounded-full border border-white/30 shadow-lg">
                          <span className="text-white font-medium text-sm">Enter</span>
                          <ArrowRight className="w-4 h-4 text-white" />
                        </div>
                      </motion.div>

                      {/* Ripple effect on click */}
                      <motion.div
                        className="absolute inset-0 rounded-3xl"
                        initial={{ scale: 0, opacity: 0.5 }}
                        animate={hoveredOrgId === org.id ? { 
                          scale: [0, 1.5], 
                          opacity: [0.3, 0] 
                        } : {}}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        style={{
                          background: 'radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%)'
                        }}
                      />
                    </div>
                  </motion.div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
            
            {filteredOrganizations.length === 0 && searchQuery && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-20"
              >
                <div className="w-24 h-24 bg-white/10 backdrop-blur-sm rounded-3xl 
                             flex items-center justify-center mx-auto mb-6 border border-white/20">
                  <Search className="w-12 h-12 text-white/40" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">No matches found</h3>
                <p className="text-white/60 text-lg">
                  Try adjusting your search terms
                </p>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {/* Ambient lighting effects */}
      <div className="fixed inset-0 pointer-events-none">
        <motion.div
          className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
          style={{
            background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
          }}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.1, 0.3, 0.1]
          }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        />
        
        <motion.div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
          style={{
            background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
          }}
          animate={{
            scale: [1.2, 1, 1.2],
            opacity: [0.15, 0.25, 0.15]
          }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      {/* Bottom decoration */}
      <div className="fixed bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-slate-900/50 to-transparent pointer-events-none" />
      
      {/* Skeleton Overlay */}
      {showSkeleton && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="fixed inset-0 z-50"
        >
          <React.Suspense fallback={null}>
            <DashboardSkeleton />
          </React.Suspense>
        </motion.div>
      )}
    </motion.div>
    </>
  );
}
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { LogOut, Menu, X, Building2, Shield, UserCircle, Ticket } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { DashboardNav } from './DashboardNav';
import { motion, AnimatePresence } from 'framer-motion';
import SupportChatWidget from './SupportChatWidget';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../contexts/ThemeContext';
import { NotificationBell } from './NotificationBell';
import { TicketHistoryPanel } from './TicketHistoryPanel';
import { useNavigationGuard } from '../contexts/WizardNavigationContext';
import { WizardNavigationConfirmDialog } from './WizardNavigationConfirmDialog';

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, signOut, isAdmin, systemRole } = useAuth();
  
  // Staff notification bell should only show for lojiq staff (master_admin or prompt_engineer)
  // NOT for organization admins
  const isLojiqStaff = systemRole === 'master_admin' || systemRole === 'prompt_engineer';
  const location = useLocation();
  const navigate = useNavigate();
  const { organization } = useOrganization();
  const { theme } = useTheme();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [showTicketHistory, setShowTicketHistory] = useState(false);
  const { guardNavigation } = useNavigationGuard();
  
  // Initialize organizations count from cache to prevent flickering on navigation
  const [organizationsCount, setOrganizationsCount] = useState<number>(() => {
    const cached = localStorage.getItem('organizationsCount');
    return cached ? parseInt(cached, 10) : 1;
  });
  
  // Logo URLs - switch based on theme
  const logoUrl = theme === 'light'
    ? 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/lojiq_logo_black.png'
    : 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/lojiq_logo_web.png';

  // Mouse tracking for parallax effects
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

  // Route persistence logic
  useEffect(() => {
    // Save route when it changes
    if (user && organization && !location.pathname.match(/^\/(login|select-org|master-admin|admin)$/)) {
      localStorage.setItem('lastVisitedRoute', location.pathname);
    }
  }, [location.pathname, user, organization]);

  // Restore route on mount
  useEffect(() => {
    // Don't restore routes if we just came from organization selection
    const isComingFromOrgSelect = document.referrer.includes('/select-org') || 
                                  sessionStorage.getItem('justSelectedOrg') === 'true';
    
    // Reset scroll position if coming from org selection
    if (isComingFromOrgSelect) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    
    if (isComingFromOrgSelect) {
      sessionStorage.removeItem('justSelectedOrg');
      return;
    }
    
    const lastRoute = localStorage.getItem('lastVisitedRoute');
    
    // Only restore route if:
    // 1. User is authenticated
    // 2. Organization is selected
    // 3. We have a saved route
    // 4. Current path is default route (excluding overview-dashboard to prevent immediate redirects)
    if (user && organization && lastRoute && (location.pathname === '/' || location.pathname === '/dashboard')) {
      navigate(lastRoute, { replace: true });
    } else if (user && organization && (location.pathname === '/' || location.pathname === '/dashboard')) {
      // If no saved route but user is authenticated and has an organization, go to overview dashboard
      navigate('/overview-dashboard', { replace: true });
    }
  }, [user, organization, navigate]);

  // Fetch organizations count to determine if we should show the Organizations button
  // Only fetch once per user session, not on every navigation
  useEffect(() => {
    const fetchOrganizationsCount = async () => {
      if (!user) return;

      // Check if we already have a cached count for this user
      const cachedUserId = localStorage.getItem('organizationsCountUserId');
      const cachedCount = localStorage.getItem('organizationsCount');
      
      // If we have a valid cached count for this user, use it and skip the fetch
      if (cachedUserId === user.email && cachedCount) {
        const count = parseInt(cachedCount, 10);
        if (count !== organizationsCount) {
          setOrganizationsCount(count);
        }
        return;
      }

      try {
        const token = localStorage.getItem('jwt_token');
        if (!token) {
          setOrganizationsCount(1);
          localStorage.setItem('organizationsCount', '1');
          localStorage.setItem('organizationsCountUserId', user.email || '');
          return;
        }

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/me`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'Content-Type': 'application/json'
          }
        });

        if (response.ok) {
          const organizations = await response.json();
          
          // Deduplicate organizations by ID (in case user has multiple roles in same org)
          const uniqueOrgs = Array.isArray(organizations) 
            ? organizations.filter((org: { id: string }, index: number, self: { id: string }[]) => 
                index === self.findIndex(o => o.id === org.id)
              )
            : [];
          
          // Filter for only ACTIVE organizations
          const activeUniqueOrgs = uniqueOrgs.filter((org: { status: string }) => org.status === 'active');
          
          setOrganizationsCount(activeUniqueOrgs.length);
          
          // Cache the count and user ID to prevent re-fetching on navigation
          localStorage.setItem('organizationsCount', activeUniqueOrgs.length.toString());
          localStorage.setItem('organizationsCountUserId', user.email || '');
          
          console.log('[DashboardLayout] Organizations count:', {
            total: organizations.length,
            unique: uniqueOrgs.length,
            activeUnique: activeUniqueOrgs.length
          });
        } else {
          console.warn('[DashboardLayout] Non-OK response when fetching organizations:', response.status);
          setOrganizationsCount(1);
          localStorage.setItem('organizationsCount', '1');
          localStorage.setItem('organizationsCountUserId', user.email || '');
        }
      } catch (error) {
        console.error('[DashboardLayout] Error fetching organizations count:', error);
        // Keep existing cached value if available, otherwise default to 1
        if (!cachedCount) {
          setOrganizationsCount(1);
        }
      }
    };

    fetchOrganizationsCount();
  }, [user?.email]); // Only re-run when user email changes (i.e., login/logout)

  const sidebarVariants = {
    open: {
      x: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30
      }
    },
    closed: {
      x: "-100%",
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30
      }
    }
  };

  const overlayVariants = {
    open: {
      opacity: 1,
      transition: {
        duration: 0.3
      }
    },
    closed: {
      opacity: 0,
      transition: {
        duration: 0.3
      }
    }
  };

  return (
    <div className="min-h-screen overflow-x-visible overflow-y-hidden flex relative dashboard-layout-bg"
         style={{
           backgroundBlendMode: 'normal',
           transition: 'background-color 250ms ease-out'
         }}>
      
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 dashboard-particle rounded-full"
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

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
          transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`,
          zIndex: 0
        }}
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.1, 0.3, 0.1]
        }}
        transition={{
          duration: 8,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
          transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`,
          zIndex: 0
        }}
        animate={{
          scale: [1.2, 1, 1.2],
          opacity: [0.15, 0.25, 0.15]
        }}
        transition={{
          duration: 10,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />

      {/* Desktop Sidebar */}
      <motion.nav 
        className="hidden lg:flex fixed top-0 left-0 bottom-0 w-80 z-50 flex-col overflow-x-visible overflow-y-hidden min-h-0
                 dashboard-sidebar backdrop-blur-xl border-r
                 shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
        initial={{ x: 0 }}
        animate={{ x: 0 }}
      >
        {/* Sidebar Header */}
        <div className="flex-none pt-4 px-6 pb-4 border-b dashboard-sidebar-header backdrop-blur-sm">
          <motion.div 
            className="flex items-center justify-start gap-4 mb-2"
          >
            <img 
              src={logoUrl}
              alt="Lojiq AI" 
              className="h-16 w-auto object-contain hover:scale-105 transition-transform duration-300"
            />
          </motion.div>
          
          {/* Organization Info */}
          <div className="relative">
            <div className="dashboard-org-card backdrop-blur-sm rounded-xl p-3 border
                          shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                          transition-all duration-300">
              <div className="text-center">
                {organization?.video_logo_url ? (
                  <motion.video 
                    src={organization.video_logo_url}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="h-10 mx-auto object-contain transition-all duration-300 rounded-lg mb-2"
                    whileHover={{ scale: 1.05 }}
                  />
                ) : organization?.logo_url ? (
                  <motion.img 
                    src={organization.logo_url}
                    alt={organization.name}
                    className="h-10 mx-auto object-contain transition-all duration-300 hover:scale-105 mb-2"
                    whileHover={{ scale: 1.05 }}
                  />
                ) : (
                  <motion.div 
                    className="w-10 h-10 mx-auto mb-2 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                             rounded-xl flex items-center justify-center border border-blue-400/30"
                    whileHover={{ scale: 1.05, rotate: 5 }}
                  >
                    <Building2 className="w-5 h-5 text-blue-400" />
                  </motion.div>
                )}
                
                <h1 className="text-base font-bold text-theme-primary mb-1 tracking-tight">
                  {organization?.name || 'Demo Organization'}
                </h1>
                <p className="text-xs text-theme-tertiary capitalize">
                  {organization?.industry?.replace('_', ' ') || 'Enterprise'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <div 
          className="flex-1 min-h-0 overflow-y-auto overflow-x-visible scrollbar-none p-2" 
          key={organization?.id}
        >
          <DashboardNav />
        </div>

        {/* Sidebar Footer - Action Buttons */}
        <div className="flex-none p-3 border-t dashboard-sidebar-header backdrop-blur-sm space-y-2">
          {/* Profile, Organizations, Notifications and Theme Icons Section */}
          <div className="flex items-center justify-center gap-3 mb-3 pb-3 border-b border-theme">
            <motion.button
              onClick={() => guardNavigation(() => navigate('/profile'))}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
              aria-label="User Profile"
              title="User Profile"
            >
              <UserCircle className="w-5 h-5 text-theme-nav group-hover:text-blue-400 transition-colors" />
            </motion.button>
            {organizationsCount > 1 && (
              <motion.button
                onClick={() => guardNavigation(() => navigate('/select-org'))}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
                aria-label="Switch Organization"
                title="Switch Organization"
              >
                <Building2 className="w-5 h-5 text-theme-nav group-hover:text-emerald-400 transition-colors" />
              </motion.button>
            )}
            <motion.button
              onClick={() => setShowTicketHistory(true)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
              aria-label="Support History"
              title="Support History"
            >
              <Ticket className="w-5 h-5 text-theme-nav group-hover:text-purple-400 transition-colors" />
            </motion.button>
            {isLojiqStaff && <NotificationBell />}
            <ThemeToggle />
          </div>
          
          {isAdmin && (
            <button
              onClick={() => guardNavigation(() => navigate('/admin'))}
              className="w-full flex items-center gap-3 px-4 py-2.5 sidebar-action--admin
                       rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                       backdrop-blur-sm font-medium border"
            >
              <Shield className="w-5 h-5" />
              <span>Admin Panel</span>
            </button>
          )}
          
          <button
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 sidebar-action--danger
                     rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                     backdrop-blur-sm font-medium border"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </motion.nav>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 
                    dashboard-sidebar backdrop-blur-xl border-b
                    shadow-[0_8px_32px_rgba(0,0,0,0.3)]">
        <div className="px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center justify-between">
            <motion.button
              onClick={() => setIsSidebarOpen(true)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2 sm:p-3 text-theme-nav hover:text-theme-primary rounded-lg sm:rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700/50
                       transition-all duration-200"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
            </motion.button>
            
            <motion.div 
              className="flex items-center gap-2 sm:gap-3 min-w-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
            >
              {organization?.logo_url ? (
                <img 
                  src={organization.logo_url}
                  alt={organization.name}
                  className="h-6 sm:h-8 w-auto object-contain flex-shrink-0"
                />
              ) : (
                <div className="w-6 h-6 sm:w-8 sm:h-8 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                             rounded-md sm:rounded-lg flex items-center justify-center border border-blue-400/30 flex-shrink-0">
                  <Building2 className="w-3 h-3 sm:w-4 sm:h-4 text-blue-400" />
                </div>
              )}
              <span className="hidden sm:block text-sm sm:text-base text-theme-primary font-semibold truncate">
                {organization?.name || 'Demo Organization'}
              </span>
            </motion.div>
            
            <div className="w-8 sm:w-12 flex-shrink-0" /> {/* Spacer for balance */}
          </div>
        </div>
      </div>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            {/* Overlay */}
            <motion.div
              variants={overlayVariants}
              initial="closed"
              animate="open"
              exit="closed"
              className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
              onClick={() => setIsSidebarOpen(false)}
            />
            
            {/* Mobile Sidebar */}
            <motion.nav
              variants={sidebarVariants}
              initial="closed"
              animate="open"
              exit="closed"
              className="lg:hidden fixed top-0 left-0 bottom-0 w-80 z-50 flex flex-col overflow-x-visible overflow-y-hidden min-h-0
                       dashboard-sidebar backdrop-blur-xl border-r
                       shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
            >
              {/* Mobile Sidebar Header */}
              <div className="flex-none pt-4 px-6 pb-4 border-b dashboard-sidebar-header backdrop-blur-sm">
                <div className="flex items-center justify-between mb-6">
                  <motion.img 
                    src={logoUrl}
                    alt="Lojiq AI" 
                    className="h-12 w-auto object-contain"
                    whileHover={{ scale: 1.05 }}
                  />
                  <motion.button
                    onClick={() => setIsSidebarOpen(false)}
                    whileHover={{ scale: 1.05, rotate: 90 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-3 text-theme-nav hover:text-theme-primary rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700/50
                             transition-all duration-200"
                  >
                    <X className="w-6 h-6" />
                  </motion.button>
                </div>
                
                {/* Mobile Organization Info */}
                <div className="dashboard-org-card backdrop-blur-sm rounded-xl p-3 border">
                  <div className="text-center">
                    {organization?.video_logo_url ? (
                      <video 
                        src={organization.video_logo_url}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="h-8 mx-auto object-contain rounded-lg mb-2"
                      />
                    ) : organization?.logo_url ? (
                      <img 
                        src={organization.logo_url}
                        alt={organization.name}
                        className="h-8 mx-auto object-contain mb-2"
                      />
                    ) : (
                      <div className="w-8 h-8 mx-auto mb-2 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                   rounded-lg flex items-center justify-center border border-blue-400/30">
                        <Building2 className="w-4 h-4 text-blue-400" />
                      </div>
                    )}
                    
                    <h1 className="text-sm font-bold text-theme-primary mb-1">
                      {organization?.name || 'Demo Organization'}
                    </h1>
                    <p className="text-xs text-theme-tertiary capitalize leading-tight">
                      {organization?.industry?.replace('_', ' ') || 'Enterprise'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Mobile Navigation Items */}
              <div 
                className="flex-1 min-h-0 overflow-y-auto overflow-x-visible scrollbar-none p-3"
              >
                <DashboardNav 
                  onItemClick={() => setIsSidebarOpen(false)} 
                />
              </div>

              {/* Mobile Sidebar Footer */}
              <div className="flex-none p-4 border-t dashboard-sidebar-header backdrop-blur-sm space-y-2">
                {/* Profile, Organizations, Notifications and Theme Icons Section */}
                <div className="flex items-center justify-center gap-3 mb-3 pb-3 border-b border-theme">
                  <motion.button
                    onClick={() => guardNavigation(() => {
                      navigate('/profile');
                      setIsSidebarOpen(false);
                    })}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
                    aria-label="User Profile"
                    title="User Profile"
                  >
                    <UserCircle className="w-5 h-5 text-theme-nav group-hover:text-blue-400 transition-colors" />
                  </motion.button>
                  {organizationsCount > 1 && (
                    <motion.button
                      onClick={() => guardNavigation(() => {
                        navigate('/select-org');
                        setIsSidebarOpen(false);
                      })}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
                      aria-label="Switch Organization"
                      title="Switch Organization"
                    >
                      <Building2 className="w-5 h-5 text-theme-nav group-hover:text-emerald-400 transition-colors" />
                    </motion.button>
                  )}
                  <motion.button
                    onClick={() => {
                      setShowTicketHistory(true);
                      setIsSidebarOpen(false);
                    }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-2.5 rounded-lg theme-toggle border transition-all duration-300 group"
                    aria-label="Support History"
                    title="Support History"
                  >
                    <Ticket className="w-5 h-5 text-theme-nav group-hover:text-purple-400 transition-colors" />
                  </motion.button>
                  {isLojiqStaff && <NotificationBell />}
                  <ThemeToggle />
                </div>
                
                {isAdmin && (
                  <button
                    onClick={() => guardNavigation(() => {
                      navigate('/admin');
                      setIsSidebarOpen(false);
                    })}
                    className="w-full flex items-center gap-3 px-4 py-3 sidebar-action--admin
                             rounded-xl transition-all duration-200 font-medium border"
                  >
                    <Shield className="w-5 h-5" />
                    <span>Admin Panel</span>
                  </button>
                )}
                
                <button
                  onClick={async () => {
                    await signOut();
                    navigate('/login');
                    setIsSidebarOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 sidebar-action--danger
                           rounded-xl transition-all duration-200 font-medium border"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 lg:ml-80 lg:pt-0 pt-20 overflow-y-auto relative z-10">
        {/* Hidden video preloader for smooth organization selection transitions */}
        <video
          src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/shortened_lojiq_loading_screen.mp4"
          preload="auto"
          muted
          style={{ display: 'none' }}
          aria-hidden="true"
        />
        <div className="min-h-screen">
          {children}
        </div>
      </main>

      {/* Support Chat Widget */}
      <SupportChatWidget />

      {/* Ticket History Panel */}
      <TicketHistoryPanel 
        isOpen={showTicketHistory} 
        onClose={() => setShowTicketHistory(false)} 
      />

      {/* Wizard Navigation Warning Dialog */}
      <WizardNavigationConfirmDialog />
    </div>
  );
}
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, History, PieChart, UserCog, Phone, CreditCard, Plug, Bell } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { CallHistory } from '../components/CallHistory';
import { BillingManagement } from '../components/BillingManagement';
import { DIDManagement } from '../components/DIDManagement';
import { ReportingDashboard } from '../components/ReportingDashboard';
import { UserManagement } from '../components/UserManagement';
import { IntegrationsHub } from '../components/IntegrationsHub';
import { NotificationSettings } from '../components/NotificationSettings';
import { AccessDenied } from '../components/AccessDenied';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { AdminSurface } from '../components/AdminSurface';

// Define sidebar items for the admin panel
const sidebarItems = [
  { 
    icon: History, 
    label: 'Call History',
    description: 'View and analyze past calls',
    gradient: 'from-purple-500 to-indigo-500'
  },
  { 
    icon: CreditCard, 
    label: 'Billing',
    description: 'Manage billing and payments',
    gradient: 'from-purple-500 to-indigo-500'
  },
  { 
    icon: Phone, 
    label: 'Phone Numbers',
    description: 'Manage DID inventory',
    gradient: 'from-purple-500 to-indigo-500'
  },
  {
    icon: UserCog,
    label: 'Users',
    description: 'Manage users and roles',
    gradient: 'from-purple-500 to-indigo-500'
  },
  { 
    icon: PieChart, 
    label: 'Reports',
    description: 'Analytics and insights',
    gradient: 'from-purple-500 to-indigo-500'
  },
  {
    icon: Plug,
    label: 'Integrations',
    description: 'Connect external services',
    gradient: 'from-purple-500 to-indigo-500'
  },
  {
    icon: Bell,
    label: 'Notifications',
    description: 'Configure alert settings',
    gradient: 'from-purple-500 to-indigo-500'
  }
];

interface AdminPanelProps {
  onSectionChange?: (section: string) => void;
}


export function AdminPanel({ onSectionChange }: AdminPanelProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isExiting, setIsExiting] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  
  // Check if a specific tab was requested via navigation state
  const locationState = location.state as { tab?: string; openAddFundsModal?: boolean } | null;
  const requestedTab = locationState?.tab;
  const openAddFundsModal = locationState?.openAddFundsModal || false;
  const [activeSection, setActiveSection] = useState(requestedTab || 'Call History');
  
  // Track tab visit counts to force remounting (fresh data + loading skeleton on every visit)
  const tabVisitCounts = useRef<Record<string, number>>({
    'Call History': 0,
    'Billing': 0,
    'Users': 0,
    'Phone Numbers': 0,
    'Reports': 0,
    'Notifications': 0,
    'Integrations': 0
  });
  
  const { isAdmin, adminLoading } = useAuth();
  const { organization } = useOrganization();
  const isVisible = useRef(true);
  const bottomTabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Handle visibility change
    const handleVisibilityChange = () => {
      isVisible.current = document.visibilityState === 'visible';
    };

    // Handle scroll for sidebar shadow effect
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 0);
    };

    // Handle browser back button
    const handlePopState = () => {
      if (isVisible.current) {
        setIsExiting(true);
        setTimeout(() => navigate('/'), 250);
      }
    };

    // Add event listeners (only once)
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('scroll', handleScroll);
    
    // Set initial values
    isVisible.current = document.visibilityState === 'visible';
    
    // Trigger entry animation after mount
    requestAnimationFrame(() => setIsLoaded(true));

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [navigate]);

  // Scroll to top whenever user switches tabs
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }, [activeSection]);

  // Auto-scroll bottom tab bar to show active tab
  useEffect(() => {
    if (bottomTabsRef.current) {
      const activeIndex = sidebarItems.findIndex(item => item.label === activeSection);
      const tabButtons = bottomTabsRef.current.querySelectorAll('button');
      if (tabButtons[activeIndex]) {
        const button = tabButtons[activeIndex] as HTMLElement;
        const container = bottomTabsRef.current;
        const scrollLeft = button.offsetLeft - (container.clientWidth / 2) + (button.offsetWidth / 2);
        container.scrollTo({ left: scrollLeft, behavior: 'smooth' });
      }
    }
  }, [activeSection]);

  const handleReturn = () => {
    setIsExiting(true);
    setTimeout(() => navigate('/'), 250);
  };

  const handleSectionChange = (section: string) => {
    // Increment visit count to force remount (fresh data + loading skeleton)
    tabVisitCounts.current[section] = (tabVisitCounts.current[section] || 0) + 1;
    setActiveSection(section);
    onSectionChange?.(section);
  };

  // Show loading state while checking admin status
  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center admin-surface">
        <div className="w-8 h-8 border-t-2 border-b-2 border-blue-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Show access denied if user is not an admin
  if (!isAdmin) {
    return <AccessDenied message={`You must be an admin of ${organization?.name || 'this organization'} to access this page.`} />;
  }

  return (
    <>
    <div className="min-h-screen relative pb-[env(safe-area-inset-bottom)] admin-surface">
      {/* Floating particles background - Dark theme only */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none dark:block hidden">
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

      {/* Ambient lighting effects - Dark theme only */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl dark:block hidden"
        style={{ background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)` }}
        animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.3, 0.1] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl dark:block hidden"
        style={{ background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)` }}
        animate={{ scale: [1.2, 1, 1.2], opacity: [0.15, 0.25, 0.15] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Sidebar */}
      <nav className={`hidden md:flex fixed top-0 left-0 bottom-0 w-72 z-50 transition-all duration-200 
                      bg-[#F5F0EA] dark:bg-slate-800/50 dark:backdrop-blur-xl border-r border-slate-300 dark:border-slate-700/50 ${
        isScrolled ? 'shadow-[1px_0_3px_rgba(0,0,0,0.05)]' : ''
      }`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-3 border-b border-slate-300 dark:border-slate-600/50">
            <div className="w-full aspect-video rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-700/50 relative">
              <video
                src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/adminpanelvideo.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                className="absolute top-0 left-0 w-full h-full object-cover [image-rendering:auto]"
              />
            </div>
          </div>
          
          {/* Navigation Items */}
          <div className="flex-1 p-4 space-y-2 overflow-y-auto">
            {sidebarItems.map((item) => (
              <motion.button
                key={item.label}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`nav-item w-full ${
                  activeSection === item.label 
                    ? activeSection === 'Outbound' 
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg ring-2 ring-purple-300/40'
                      : `bg-gradient-to-r ${item.gradient} text-white shadow-lg`
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-300/50 dark:hover:bg-slate-700/50 font-semibold'
                }`}
                onClick={() => handleSectionChange(item.label)}
              >
                <div className="flex items-center space-x-3">
                  <item.icon className={`w-5 h-5 ${
                    activeSection === item.label ? 'text-white' : 'text-slate-600 dark:text-slate-500'
                  }`} />
                  <div className="flex flex-col items-start">
                    <span className="font-medium">{item.label}</span>
                    <span className={`text-xs ${
                      activeSection === item.label ? 'text-white/80' : 'text-slate-500 dark:text-slate-500'
                    }`}>
                      {item.description}
                    </span>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </nav>

      {/* Top Bar */}
      <div className="fixed top-0 left-0 right-0 bg-[#F5F0EA] dark:bg-slate-900/80 dark:backdrop-blur-xl border-b border-slate-300 dark:border-slate-700/50 shadow-xl z-40 md:pl-72">
        <div className="px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16">
            {/* Mobile Title - Only show on mobile */}
            <span className="md:hidden text-base font-bold text-slate-900 dark:text-white">Admin Panel</span>
            {/* Desktop spacer */}
            <div className="hidden md:block" />
          
            {/* Return to Dashboard Button - Mobile Optimized */}
            <button
              onClick={handleReturn}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 
                       text-slate-700 dark:text-slate-300 bg-slate-300/50 dark:bg-slate-700/50 
                       hover:bg-slate-400/50 dark:hover:bg-slate-600/50 hover:text-slate-900 dark:hover:text-white 
                       border border-slate-400 dark:border-slate-600/50 hover:border-slate-500 dark:hover:border-slate-500/50 
                       rounded-lg transition-all duration-200 shadow-lg hover:shadow-xl
                       backdrop-blur-sm font-medium text-xs sm:text-sm"
            >
              <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden min-[400px]:inline">Dashboard</span>
              <span className="min-[400px]:hidden">Back</span>
            </button>
          </div>
        </div>
      </div>
      
      {/* Mobile Bottom Tab Bar - Scrollable */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#F5F0EA] dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-300 dark:border-slate-700/50 shadow-[0_-4px_20px_rgba(0,0,0,0.15)]">
        <div className="relative">
          {/* Left fade gradient - indicates more content on left */}
          <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#F5F0EA] via-[#F5F0EA]/80 dark:from-slate-900 dark:via-slate-900/80 to-transparent z-10 pointer-events-none" />
          {/* Right fade gradient with chevron indicator */}
          <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[#F5F0EA] via-[#F5F0EA]/80 dark:from-slate-900 dark:via-slate-900/80 to-transparent z-10 pointer-events-none flex items-center justify-end pr-1">
            <motion.div 
              animate={{ x: [0, 3, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
              className="text-slate-400 dark:text-slate-500"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </motion.div>
          </div>
          
          <div 
            ref={bottomTabsRef}
            className="flex overflow-x-auto scrollbar-hide gap-1 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {sidebarItems.map((item) => (
              <button
                key={item.label}
                onClick={() => handleSectionChange(item.label)}
                className={`flex-shrink-0 flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all duration-200 min-w-[4.5rem]
                  ${activeSection === item.label 
                    ? `bg-gradient-to-r ${item.gradient} text-white shadow-lg` 
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-700/50'
                  }`}
              >
                <item.icon className={`w-5 h-5 mb-0.5 ${activeSection === item.label ? 'text-white' : ''}`} />
                <span className={`text-[10px] font-medium leading-tight text-center whitespace-nowrap ${activeSection === item.label ? 'text-white' : ''}`}>
                  {item.label === 'Phone Numbers' ? 'Phone' : item.label === 'Notifications' ? 'Alerts' : item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content Area - Apply animations here instead of root */}
      <div className={`pt-16 sm:pt-20 px-1.5 sm:px-4 md:px-0 md:pt-16 md:ml-72 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8
                      transition-all duration-300 ease-out
                      ${isLoaded ? 'opacity-100 translate-x-0 scale-100' : 'opacity-0 translate-x-8 scale-98'}
                      ${isExiting ? 'opacity-0 -translate-x-8 scale-98' : ''}`}>
        <main className="flex-1 w-full">
          <AnimatePresence mode="wait">
            {/* Call History Section */}
            {activeSection === 'Call History' && (
              <motion.div
                key={`call-history-${tabVisitCounts.current['Call History']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <CallHistory />
                </AdminSurface>
              </motion.div>
            )}

            {/* Billing Section */}
            {activeSection === 'Billing' && (
              <motion.div
                key={`billing-${tabVisitCounts.current['Billing']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface>
                  <BillingManagement 
                    organization={organization}
                    openAddFundsModal={openAddFundsModal}
                  />
                </AdminSurface>
              </motion.div>
            )}

            {/* Users Section */}
            {activeSection === 'Users' && (
              <motion.div
                key={`users-${tabVisitCounts.current['Users']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <UserManagement />
                </AdminSurface>
              </motion.div>
            )}

            {/* Phone Numbers Section */}
            {activeSection === 'Phone Numbers' && (
              <motion.div
                key={`phone-numbers-${tabVisitCounts.current['Phone Numbers']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <DIDManagement />
                </AdminSurface>
              </motion.div>
            )}

            {/* Reports Section */}
            {activeSection === 'Reports' && (
              <motion.div
                key={`reports-${tabVisitCounts.current['Reports']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <ReportingDashboard />
                </AdminSurface>
              </motion.div>
            )}

            {/* Integrations Section */}
            {activeSection === 'Integrations' && (
              <motion.div
                key={`integrations-${tabVisitCounts.current['Integrations']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <IntegrationsHub />
                </AdminSurface>
              </motion.div>
            )}

            {/* Notifications Section */}
            {activeSection === 'Notifications' && (
              <motion.div
                key={`notifications-${tabVisitCounts.current['Notifications']}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <AdminSurface className="max-w-[1400px] mx-auto">
                  <NotificationSettings />
                </AdminSurface>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
        
      </div>
      
    </div>
    </>
  );
}
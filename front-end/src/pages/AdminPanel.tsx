import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, ChevronLeft, Menu, X, PhoneCall, PhoneIncoming, History, Users2, PieChart, Settings, UserCog, Phone, CreditCard, Loader2, RefreshCcw, Building2, Shield, Activity, DollarSign } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { CallHistory } from '../components/CallHistory';
import { DemoModeOverlay } from '../components/DemoModeOverlay';
import { BillingManagement } from '../components/BillingManagement';
import { DIDManagement } from '../components/DIDManagement';
import { ReportingDashboard } from '../components/ReportingDashboard';
import { UserManagement } from '../components/UserManagement';
import { AccessDenied } from '../components/AccessDenied';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import SystemOverview from './MasterAdmin/Dashboard/SystemOverview';
import CreateOrganizationWizard from './MasterAdmin/Organizations/CreateOrganizationWizard';
import OrganizationsList from './MasterAdmin/Organizations/OrganizationsList';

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
  }
];

interface AdminPanelProps {
  onSectionChange?: (section: string) => void;
}

const mobileNavItems = [
  { 
    icon: History, 
    label: 'Call History',
    description: 'View and analyze past calls',
    gradient: 'from-purple-500 to-pink-500'
  },
  { 
    icon: Users2, 
    label: 'Leads',
    description: 'Upload and manage leads',
    gradient: 'from-emerald-500 to-teal-500'
  },
  { 
    icon: PieChart, 
    label: 'Reports',
    description: 'Analytics and insights',
    gradient: 'from-rose-500 to-red-500'
  }
  ,
  {
    icon: UserCog, 
    label: 'Users',
    description: 'Manage users and roles',
    gradient: 'from-purple-500 to-indigo-500'
  }
];

export function AdminPanel({ onSectionChange }: AdminPanelProps) {
  const navigate = useNavigate();
  const [isExiting, setIsExiting] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('Call History');
  
  const { isAdmin, adminLoading, isMasterAdmin } = useAuth();
  const { organization } = useOrganization();
  const isVisible = useRef(true);

  useEffect(() => {
    // Handle visibility change
    const handleVisibilityChange = () => {
      isVisible.current = document.visibilityState === 'visible';
    };

    // Handle scroll for sidebar shadow effect
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 0);
    };

    window.addEventListener('scroll', handleScroll);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    isVisible.current = document.visibilityState === 'visible';

    // Trigger entry animation after mount
    requestAnimationFrame(() => setIsLoaded(true));

    // Handle browser back button
    const handlePopState = () => {
      if (isVisible.current) {
        setIsExiting(true);
        setTimeout(() => navigate('/'), 250);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('scroll', handleScroll);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [navigate]);

  const handleReturn = () => {
    setIsExiting(true);
    setTimeout(() => navigate('/'), 250);
  };

  const handleSectionChange = (section: string) => {
    setActiveSection(section);
    onSectionChange?.(section);
  };

  // Show loading state while checking admin status
  if (adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-t-2 border-b-2 border-blue-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Show access denied if user is not an admin
  if (!isAdmin) {
    return <AccessDenied message={`You must be an admin of ${organization?.name || 'this organization'} to access this page.`} />;
  }

  return (
    <div className={`min-h-screen relative overflow-hidden transition-all duration-300 ease-out
                    ${isLoaded ? 'opacity-100 translate-x-0 scale-100' : 'opacity-0 translate-x-8 scale-98'}
                    ${isExiting ? 'opacity-0 -translate-x-8 scale-98' : ''}
                    pb-[env(safe-area-inset-bottom)]`}
         style={{
           background: `
             radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
           `
         }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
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

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)` }}
        animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.3, 0.1] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
        style={{ background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)` }}
        animate={{ scale: [1.2, 1, 1.2], opacity: [0.15, 0.25, 0.15] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Sidebar */}
      <nav className={`hidden md:flex fixed top-0 left-0 bottom-0 w-72 z-50 transition-all duration-200 
                      bg-slate-800/50 backdrop-blur-xl border-r border-slate-700/50 ${
        isScrolled ? 'shadow-[1px_0_3px_rgba(0,0,0,0.05)]' : ''
      }`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-6 border-b border-slate-600/50">
            <div className="w-full h-24 rounded-lg overflow-hidden bg-slate-800/50 border border-slate-700/50 relative">
              <video
                src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/adminpanelvideo.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvYWRtaW5wYW5lbHZpZGVvLm1wNCIsImlhdCI6MTc1Mjk3OTcwNCwiZXhwIjoxOTEwNjU5NzA0fQ._sDF64Qt90fka3p7zLo_hcWMueFUBQNE937LyuuYYk8"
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
            {/* Master Admin Section */}
            {isMasterAdmin && (
              <>
                <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Master Admin
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`nav-item w-full ${
                    activeSection === 'System Overview'
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                  }`}
                  onClick={() => {
                    setActiveSection('System Overview');
                    onSectionChange?.('System Overview');
                  }}
                >
                  <div className="flex items-center space-x-3">
                    <Activity className={`w-5 h-5 ${
                      activeSection === 'System Overview' ? 'text-white' : 'text-slate-500'
                    }`} />
                    <div className="flex flex-col items-start">
                      <span className="font-medium">System Overview</span>
                      <span className={`text-xs ${
                        activeSection === 'System Overview' ? 'text-white/80' : 'text-slate-500'
                      }`}>
                        Master control center
                      </span>
                    </div>
                  </div>
                </motion.button>
                
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`nav-item w-full ${
                    activeSection === 'Organizations'
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                  }`}
                  onClick={() => {
                    setActiveSection('Organizations');
                    onSectionChange?.('Organizations');
                  }}
                >
                  <div className="flex items-center space-x-3">
                    <Building2 className={`w-5 h-5 ${
                      activeSection === 'Organizations' ? 'text-white' : 'text-slate-500'
                    }`} />
                    <div className="flex flex-col items-start">
                      <span className="font-medium">Organizations</span>
                      <span className={`text-xs ${
                        activeSection === 'Organizations' ? 'text-white/80' : 'text-slate-500'
                      }`}>
                        Manage all orgs
                      </span>
                    </div>
                  </div>
                </motion.button>
                
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`nav-item w-full ${
                    activeSection === 'Create Organization'
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                  }`}
                  onClick={() => {
                    setActiveSection('Create Organization');
                    onSectionChange?.('Create Organization');
                  }}
                >
                  <div className="flex items-center space-x-3">
                    <Shield className={`w-5 h-5 ${
                      activeSection === 'Create Organization' ? 'text-white' : 'text-slate-500'
                    }`} />
                    <div className="flex flex-col items-start">
                      <span className="font-medium">Create Org</span>
                      <span className={`text-xs ${
                        activeSection === 'Create Organization' ? 'text-white/80' : 'text-slate-500'
                      }`}>
                        Add new organization
                      </span>
                    </div>
                  </div>
                </motion.button>
                
                <div className="my-2 border-t border-slate-700/50" />
                <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Organization Admin
                </div>
              </>
            )}
            
            {/* Regular Admin Items */}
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
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                }`}
                onClick={() => {
                  setActiveSection(item.label);
                  onSectionChange?.(item.label);
                }}
              >
                <div className="flex items-center space-x-3">
                  <item.icon className={`w-5 h-5 ${
                    activeSection === item.label ? 'text-white' : 'text-slate-500'
                  }`} />
                  <div className="flex flex-col items-start">
                    <span className="font-medium">{item.label}</span>
                    <span className={`text-xs ${
                      activeSection === item.label ? 'text-white/80' : 'text-slate-500'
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
      <div className="fixed top-0 left-0 right-0 bg-slate-900/80 backdrop-blur-xl border-b border-slate-700/50 shadow-xl z-40 md:pl-72">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              {/* Mobile Menu Button */}
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden p-2 text-slate-400 hover:text-white focus:outline-none"
              >
                {isMobileMenuOpen ? (
                  <X className="w-6 h-6" />
                ) : (
                  <Menu className="w-6 h-6" />
                )}
              </button>
              
              {/* Mobile Title - Only show on mobile */}
              <span className="md:hidden text-lg font-bold text-white">Admin Panel</span>
            </div>
          
            {/* Return to Dashboard Button - Far Right */}
            <button
              onClick={handleReturn}
              className="flex items-center gap-3 px-4 py-2.5 text-slate-300 bg-slate-700/50 
                       hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                       rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                       backdrop-blur-sm font-medium"
            >
              <Home className="w-5 h-5" />
              <span>Return to Dashboard</span>
            </button>
          </div>
        </div>
      </div>
      
      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-slate-700/50 bg-slate-800/95 backdrop-blur-xl
                      max-h-[70vh] overflow-y-auto">
          <div className="p-4 space-y-2">
            {mobileNavItems.map((item) => (
              <motion.button
                key={item.label}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`w-full flex items-center gap-3 p-4 rounded-xl text-left
                          transition-all duration-200 bg-gradient-to-r ${item.gradient}
                          text-white shadow-sm hover:shadow-md active:scale-[0.98]
                          ${activeSection === item.label ? 'ring-2 ring-white/50' : ''}`}
                onClick={() => {
                  setActiveSection(item.label);
                  setIsMobileMenuOpen(false);
                }}
              >
                <item.icon className="w-5 h-5" />
                <div>
                  <div className="font-medium">{item.label}</div>
                  <div className="text-sm opacity-90">{item.description}</div>
                </div>
              </motion.button>
            ))}
            
            <div className="h-px bg-slate-600/50 my-2" />
            
            <motion.button
              onClick={() => {
                handleReturn();
                setIsMobileMenuOpen(false);
              }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full flex items-center gap-3 p-4 rounded-xl text-left
                        bg-gradient-to-r from-blue-600 to-indigo-600 
                        text-white hover:from-blue-700 hover:to-indigo-700
                        border border-blue-400/50
                        transition-all duration-200 active:scale-[0.98]"
            >
              <Home className="w-5 h-5" />
              <div>
                <div className="font-medium">Return to Dashboard</div>
                <div className="text-sm text-blue-100/80">Exit admin panel</div>
              </div>
            </motion.button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="pt-16 px-4 md:px-0 md:ml-72 pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <main className="flex-1 w-full">
          {/* Call History Section */}
          {activeSection === 'Call History' && (
            <div>
              <CallHistory />
            </div>
          )}

          {/* Billing Section */}
          {activeSection === 'Billing' && (
            <div className="space-y-6">
              <BillingManagement 
                organization={organization} 
              />
            </div>
          )}

          {/* Users Section */}
          {activeSection === 'Users' && (
            <div className="space-y-6">
              <UserManagement />
            </div>
          )}

          {/* Phone Numbers Section */}
          {activeSection === 'Phone Numbers' && (
            <div className="space-y-6">
              <DIDManagement />
            </div>
          )}

          {/* Reports Section */}
          {activeSection === 'Reports' && (
            <div className="space-y-6">
              <ReportingDashboard />
            </div>
          )}
        </main>
        
      </div>
      
    </div>
  );
}
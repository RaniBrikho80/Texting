import { useState, useEffect } from 'react';
import { Outlet, useLocation, Link } from 'react-router-dom';
import { BarChart3, Calendar, GitBranch, LogOut, ArrowLeft, Users, ShieldAlert, PhoneIncoming } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { motion } from 'framer-motion';
import { hasPortalAccess, getPortalAccessDeniedMessage } from '../../lib/portalAccessControl';
import { ThemeToggle } from '../ThemeToggle';

const sidebarItems = [
  {
    id: 'pipeline',
    label: 'Pipeline',
    description: 'Manage your client success pipeline',
    icon: GitBranch,
    path: '/portal',
    gradient: 'from-purple-500 to-indigo-500'
  },
  {
    id: 'crm',
    label: 'CRM',
    description: 'Client relationship management',
    icon: Users,
    path: '/portal/crm',
    gradient: 'from-blue-500 to-cyan-500'
  },
  {
    id: 'my-day',
    label: 'My Day',
    description: 'Today\'s tasks and activities',
    icon: Calendar,
    path: '/portal/my-day',
    gradient: 'from-emerald-500 to-teal-500'
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Performance insights and metrics',
    icon: BarChart3,
    path: '/portal/analytics',
    gradient: 'from-amber-500 to-orange-500'
  },
  {
    id: 'inbound-leads',
    label: 'Inbound Leads',
    description: 'Sales leads from public support line',
    icon: PhoneIncoming,
    path: '/portal/inbound-leads',
    gradient: 'from-rose-500 to-pink-500'
  }
];

export function PortalLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  
  // Check portal access
  const userHasAccess = hasPortalAccess(user);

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

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        duration: 0.6,
        staggerChildren: 0.1
      }
    }
  };

  const sidebarVariants = {
    hidden: { x: -320 },
    visible: { 
      x: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  // If user doesn't have access, show access denied screen
  if (!userHasAccess) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 [data-theme='light']:from-gray-100 [data-theme='light']:via-gray-50 [data-theme='light']:to-gray-100">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-md w-full mx-4"
        >
          <div className="surface-card backdrop-blur-xl rounded-2xl border border-theme p-8 shadow-2xl">
            <div className="flex flex-col items-center text-center space-y-6">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
                className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center"
              >
                <ShieldAlert className="w-10 h-10 text-red-400" />
              </motion.div>
              
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-theme-primary">Access Denied</h1>
                <p className="text-theme-secondary">
                  {getPortalAccessDeniedMessage()}
                </p>
              </div>

              <button
                onClick={() => navigate('/dashboard')}
                className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl 
                         font-semibold transition-all duration-200 shadow-lg hover:shadow-blue-500/25"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="h-screen flex overflow-hidden relative"
      style={{
        background: `
          radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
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
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
          transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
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
          transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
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

      {/* Premium Sidebar */}
      <motion.div 
        className="w-80 bg-slate-800/50 backdrop-blur-xl border-r border-slate-700/50 flex flex-col 
                 shadow-[0_8px_32px_rgba(0,0,0,0.3)] relative z-10"
        variants={sidebarVariants}
        initial="hidden"
        animate="visible"
      >
        {/* Enhanced Header */}
        <div className="p-6 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm flex-shrink-0">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3 mb-4"
          >
            <motion.img 
              src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/lojiq_logo_web.png"
              alt="Lojiq AI" 
              className="h-16 w-auto object-contain"
              whileHover={{ scale: 1.05 }}
              transition={{ type: "spring", stiffness: 300 }}
            />
          </motion.div>
          
          {/* Portal Info */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="relative"
          >
            <div className="bg-slate-700/30 backdrop-blur-sm rounded-lg p-3 border border-slate-600/50
                          shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                          transition-all duration-300">
              <div className="flex items-center gap-3">
                <motion.div 
                  className="w-10 h-10 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                           rounded-lg flex items-center justify-center border border-purple-400/30"
                  whileHover={{ scale: 1.05, rotate: 5 }}
                >
                  <GitBranch className="w-5 h-5 text-purple-400" />
                </motion.div>
                <div>
                  <h1 className="text-lg font-bold text-white tracking-tight">
                    Client Success
                  </h1>
                  <p className="text-xs text-slate-400">
                    Portal
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Premium Navigation */}
        <motion.nav 
          className="flex-1 p-6 space-y-2 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent"
          variants={containerVariants}
        >
          {sidebarItems.map((item) => {
            const isActive = location.pathname === item.path || 
              (item.path === '/portal' && location.pathname === '/portal');
            const Icon = item.icon;
            
            return (
              <motion.div key={item.id} variants={itemVariants}>
                <Link
                  to={item.path}
                  className={`group relative flex items-center gap-3 px-4 py-3 rounded-xl 
                            transition-all duration-300 overflow-hidden ${
                    isActive 
                      ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow-lg shadow-purple-500/25 border border-purple-400/50' 
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50 hover:border-slate-600/50 border border-transparent'
                  }`}
                >
                  {/* Active state background glow */}
                  {isActive && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-indigo-500/20 rounded-xl"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}

                  {/* Navigation Icon */}
                  <motion.div
                    className={`relative z-10 w-10 h-10 rounded-lg flex items-center justify-center
                              ${isActive 
                                ? 'bg-white/20 text-white' 
                                : 'bg-slate-700/50 text-slate-400 group-hover:bg-slate-600/50 group-hover:text-white'
                              } transition-all duration-300`}
                    whileHover={{ rotate: isActive ? 0 : 5 }}
                    transition={{ type: "spring", stiffness: 300 }}
                  >
                    <Icon className="w-5 h-5" />
                  </motion.div>
                  
                  {/* Navigation Text */}
                  <div className="relative z-10 flex-1">
                    <div className={`font-semibold text-base ${isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'} 
                                   transition-colors duration-300`}>
                      {item.label}
                    </div>
                    <div className={`text-xs ${isActive ? 'text-purple-100' : 'text-slate-500 group-hover:text-slate-400'} 
                                   transition-colors duration-300 leading-tight`}>
                      {item.description}
                    </div>
                  </div>

                  {/* Active indicator */}
                  {isActive && (
                    <motion.div
                      className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-white rounded-full shadow-lg"
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    />
                  )}

                  {/* Hover shine effect */}
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                             rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    initial={{ x: '-100%' }}
                    whileHover={{ x: '100%' }}
                    transition={{ duration: 0.6, ease: "easeInOut" }}
                  />
                </Link>
              </motion.div>
            );
          })}
        </motion.nav>

        {/* Premium Footer */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="p-4 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm space-y-2 flex-shrink-0"
        >
          {/* Theme Toggle */}
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-sm text-slate-400">Theme</span>
            <ThemeToggle />
          </div>
          
          <motion.button
            onClick={() => navigate('/select-org')}
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            className="w-full flex items-center gap-2 px-3 py-2.5 text-slate-300 bg-slate-700/50 
                     hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                     rounded-lg transition-all duration-200 shadow-lg hover:shadow-xl
                     backdrop-blur-sm font-medium text-sm group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span>Back to Organizations</span>
          </motion.button>
          
          <motion.button
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            className="w-full flex items-center gap-2 px-3 py-2.5 text-red-300 bg-red-500/20 
                     hover:bg-red-500/30 hover:text-white border border-red-400/30 hover:border-red-400/50 
                     rounded-lg transition-all duration-200 shadow-lg hover:shadow-xl
                     backdrop-blur-sm font-medium text-sm group"
          >
            <LogOut className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            <span>Sign Out</span>
          </motion.button>
        </motion.div>
      </motion.div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-transparent relative z-10">
          <Outlet />
        </main>
      </div>
    </motion.div>
  );
}
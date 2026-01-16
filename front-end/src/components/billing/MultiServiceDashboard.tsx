import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CreditCard, Loader2, Sparkles, ExternalLink, Wallet } from 'lucide-react';
import { ServiceTabNavigation } from './ServiceTabNavigation';
import { ReceptionistDashboard } from './ReceptionistDashboard';
import { OutboundComingSoon } from './OutboundComingSoon';
import { CustomAgentsComingSoon } from './CustomAgentsComingSoon';
import EnterpriseBillingDashboard from './EnterpriseBillingDashboard';
import { usePlanDetection } from '../../hooks/usePlanDetection';
import { useOrganization } from '../../lib/context';
import axios from '../../lib/axiosConfig';

export function MultiServiceDashboard() {
  const { organization } = useOrganization();
  const [activeTab, setActiveTab] = useState<'receptionist' | 'outbound' | 'custom-agents'>('receptionist');
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [portalLoading, setPortalLoading] = useState(false);

  const {
    planOverview,
    loading,
    error,
    refetch
  } = usePlanDetection(organization?.id || '');

  // Extract enterprise status from planOverview
  // Only set isEnterprise if we actually have plan data to avoid flash of wrong dashboard
  const isEnterprise = planOverview?.organization?.organization_type === 'enterprise';
  const hasLoadedPlan = !!planOverview;

  const openBillingPortal = async () => {
    if (!organization?.id) return;
    
    setPortalLoading(true);
    try {
      const response = await axios.post('/api/v1/billing/create-portal-session', {
        return_url: window.location.href
      }, {
        headers: { 'X-Organization-ID': organization.id }
      });
      
      if (response.data.success && response.data.url) {
        window.open(response.data.url, '_blank');
      }
    } catch (error: any) {
      console.error('Failed to open billing portal:', error);
      alert(error.response?.data?.error || 'Failed to open payment settings. Please try again.');
    } finally {
      setPortalLoading(false);
    }
  };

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

  const pageVariants = {
    initial: { opacity: 0, y: 20, scale: 0.98 },
    animate: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      y: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const cardVariants = {
    initial: { opacity: 0, y: 20, scale: 0.95 },
    animate: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const tabContentVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { 
      opacity: 1, 
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0, 
      x: -20,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  if (!organization) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">No Organization Selected</h3>
          <p className="text-slate-400">Please select an organization to view billing information</p>
        </div>
      </div>
    );
  }

  // While loading plan data, show minimal skeleton to prevent flash between dashboards
  if (loading && !hasLoadedPlan) {
    return (
      <motion.div
        variants={pageVariants}
        initial="initial"
        animate="animate"
        className="min-h-screen relative overflow-hidden p-6 billing-ambient-bg"
        style={{
          '--mouse-gradient': `radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%)`
        } as React.CSSProperties}
      >
        <div className="relative z-10 max-w-7xl mx-auto">
          {/* Minimal skeleton - just page structure */}
          <div className="billing-surface backdrop-blur-xl border admin-border rounded-3xl p-8 mb-8">
            <div className="flex items-center gap-6">
              <div className="w-20 h-20 billing-card rounded-3xl animate-pulse"></div>
              <div className="flex-1">
                <div className="h-8 billing-card rounded w-64 mb-2 animate-pulse"></div>
                <div className="h-4 billing-card rounded w-96 animate-pulse"></div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <div className="billing-surface border admin-border rounded-2xl p-6 h-32 animate-pulse"></div>
            <div className="billing-surface border admin-border rounded-2xl p-6 h-32 animate-pulse"></div>
            <div className="billing-surface border admin-border rounded-2xl p-6 h-32 animate-pulse"></div>
          </div>
        </div>
      </motion.div>
    );
  }

  // Show enterprise dashboard for enterprise organizations (progressive loading handled internally)
  if (isEnterprise) {
    return (
      <motion.div
        variants={pageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="min-h-screen relative overflow-hidden p-6 billing-ambient-bg"
        style={{
          '--mouse-gradient': `radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%)`
        } as React.CSSProperties}
      >
        <div className="relative z-10 max-w-7xl mx-auto">
          <EnterpriseBillingDashboard />
        </div>
      </motion.div>
    );
  }

  // Show regular multi-service dashboard for non-enterprise organizations
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden p-6 billing-ambient-bg"
      style={{
        '--mouse-gradient': `radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%)`
      } as React.CSSProperties}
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

      <div className="relative z-10 max-w-7xl mx-auto">
        {/* Header */}
        <motion.div 
          variants={cardVariants}
          className="billing-surface backdrop-blur-xl border admin-border rounded-xl sm:rounded-2xl lg:rounded-3xl p-4 sm:p-6 lg:p-8 mb-4 sm:mb-6 lg:mb-8
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)] sm:shadow-[0_12px_40px_rgba(0,0,0,0.4)]"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                className="relative flex-shrink-0"
              >
                <div className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-600 
                             rounded-xl sm:rounded-2xl lg:rounded-3xl flex items-center justify-center
                             shadow-[0_8px_20px_rgba(79,70,229,0.3)] sm:shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                             border border-white/20 sm:border-2">
                  <CreditCard className="w-6 h-6 sm:w-8 sm:h-8 lg:w-10 lg:h-10 text-white" />
                </div>
                <motion.div
                  animate={{
                    scale: [1, 1.2, 1],
                    rotate: [0, 10, -10, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    repeatDelay: 3
                  }}
                  className="absolute -top-1 -right-1 sm:-top-2 sm:-right-2 w-5 h-5 sm:w-6 sm:h-6 lg:w-8 lg:h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                           rounded-full flex items-center justify-center shadow-md sm:shadow-lg"
                >
                  <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-white" />
                </motion.div>
              </motion.div>
              <div className="min-w-0">
                <motion.h1 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="text-xl sm:text-2xl lg:text-4xl font-bold mb-1 sm:mb-2 leading-tight"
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
                >
                  Multi-Service Billing
                </motion.h1>
                <motion.p 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.4 }}
                  className="text-sm sm:text-base lg:text-lg text-blue-100/80 font-light leading-relaxed truncate"
                >
                  <span className="hidden sm:inline">{organization.name} • </span>
                  <span className="sm:hidden">{organization.name}</span>
                  <span className="hidden lg:inline"> • Comprehensive service management</span>
                </motion.p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-3">
              <motion.button
                onClick={openBillingPortal}
                disabled={portalLoading}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 lg:px-5 py-1.5 sm:py-2 lg:py-3
                         bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700
                         text-white rounded-lg sm:rounded-xl transition-all duration-200 
                         shadow-md sm:shadow-lg hover:shadow-xl disabled:opacity-50 font-medium text-sm sm:text-base"
              >
                {portalLoading ? (
                  <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                ) : (
                  <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
                <span className="hidden sm:inline">Manage Payment</span>
                <span className="sm:hidden">Payment</span>
                <ExternalLink className="w-3 h-3 sm:w-4 sm:h-4 opacity-70" />
              </motion.button>

              <motion.button
                onClick={refetch}
                disabled={loading}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 lg:px-6 py-1.5 sm:py-2 lg:py-3 billing-muted 
                         hover:billing-skeleton text-slate-300 hover:text-white 
                         border admin-border hover:admin-border 
                         rounded-lg sm:rounded-xl transition-all duration-200 shadow-md sm:shadow-lg hover:shadow-xl
                         disabled:opacity-50 font-medium text-sm sm:text-base"
              >
                <motion.div
                  animate={{ rotate: loading ? 360 : 0 }}
                  transition={{ duration: 1, repeat: loading ? Infinity : 0, ease: "linear" }}
                >
                  <Loader2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </motion.div>
                <span className="hidden sm:inline">Refresh</span>
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Service Tab Navigation */}
        <ServiceTabNavigation 
          activeTab={activeTab}
          onTabChange={setActiveTab}
          availableServices={planOverview?.ui_configuration?.available_services || ['receptionist']}
        />

        {/* Error Display */}
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                     text-red-300 rounded-2xl backdrop-blur-sm shadow-lg mb-8"
          >
            <AlertCircle className="w-6 h-6 flex-shrink-0" />
            <p className="text-base font-medium">{error}</p>
            <motion.button
              onClick={refetch}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="ml-auto px-4 py-2 bg-red-500/30 hover:bg-red-500/40 text-red-200 
                       rounded-lg transition-colors font-medium"
            >
              Retry
            </motion.button>
          </motion.div>
        )}

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            variants={tabContentVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {activeTab === 'receptionist' && (
              <ReceptionistDashboard 
                organizationId={organization.id}
                planOverview={planOverview}
              />
            )}
            {activeTab === 'outbound' && (
              <OutboundComingSoon organizationId={organization.id} />
            )}
            {activeTab === 'custom-agents' && (
              <CustomAgentsComingSoon organizationId={organization.id} />
            )}
          </motion.div>
        </AnimatePresence>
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
    </motion.div>
  );
}
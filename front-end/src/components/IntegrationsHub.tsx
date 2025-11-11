import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Plug, Settings, Activity } from 'lucide-react';
import { SalesforceIntegration } from './integrations/SalesforceIntegration';
import { VicidialIntegration } from './integrations/VicidialIntegration';
import IntegrationsSkeleton from './IntegrationsSkeleton';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1],
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

export function IntegrationsHub() {
  const [activeTab, setActiveTab] = useState<'available' | 'settings'>('available');
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);

  console.log('[IntegrationsHub] Component rendered, activeTab:', activeTab);
  
  // Simulate initial load with skeleton
  useEffect(() => {
    setShowContent(false);
    setLoading(true);
    
    // Simulate brief loading period for consistent UX
    const timer = setTimeout(() => {
      setLoading(false);
      setTimeout(() => setShowContent(true), 50);
    }, 800);
    
    return () => clearTimeout(timer);
  }, []);

  const handleTabClick = (tab: 'available' | 'settings') => {
    console.log('[IntegrationsHub] Tab clicked:', tab);
    setActiveTab(tab);
  };

  // Show skeleton on initial load
  if (loading) {
    return <IntegrationsSkeleton />;
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate={showContent ? "visible" : "hidden"}
      className="space-y-6"
      style={{ pointerEvents: 'auto', position: 'relative', zIndex: 1 }}
    >
      {/* Header */}
      <div className="admin-card rounded-xl p-6 border admin-border shadow-xl">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-purple-500/20 rounded-lg">
            <Plug className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Integrations</h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm">Connect external services to enhance your AI agents</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b admin-border">
        <button
          onClick={() => handleTabClick('available')}
          onMouseDown={(e) => console.log('[IntegrationsHub] Available tab mousedown', e)}
          type="button"
          className={`px-4 py-2 font-medium transition-all cursor-pointer ${
            activeTab === 'available'
              ? 'text-purple-400 border-b-2 border-purple-400'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-300'
          }`}
          style={{ pointerEvents: 'auto', zIndex: 10 }}
        >
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4" />
            Available Integrations
          </div>
        </button>
        <button
          onClick={() => handleTabClick('settings')}
          onMouseDown={(e) => console.log('[IntegrationsHub] Settings tab mousedown', e)}
          type="button"
          className={`px-4 py-2 font-medium transition-all cursor-pointer ${
            activeTab === 'settings'
              ? 'text-purple-400 border-b-2 border-purple-400'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-300'
          }`}
          style={{ pointerEvents: 'auto', zIndex: 10 }}
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            Configuration
          </div>
        </button>
      </div>

      {/* Content */}
      <div className="space-y-4">
        {activeTab === 'available' && (
          <motion.div
            variants={itemVariants}
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            <SalesforceIntegration />
            <VicidialIntegration />
            
            {/* Placeholder for future integrations */}
            <div className="admin-card rounded-xl p-6 border admin-border opacity-50">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 admin-muted rounded-lg">
                  <Activity className="w-5 h-5 text-slate-500" />
                </div>
                <h3 className="text-lg font-semibold text-slate-600 dark:text-slate-400">More Coming Soon</h3>
              </div>
              <p className="text-slate-600 dark:text-slate-500 text-sm">
                Additional integrations will be available here
              </p>
            </div>
          </motion.div>
        )}

        {activeTab === 'settings' && (
          <motion.div
            variants={itemVariants}
          >
            <div className="admin-card rounded-xl p-6 border admin-border">
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                Select an integration from the Available Integrations tab to configure it
              </p>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

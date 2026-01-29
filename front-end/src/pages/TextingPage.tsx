import { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Shield, ClipboardCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { DashboardLayout } from '../components/DashboardLayout';
import { useTheme } from '../contexts/ThemeContext';
import { DripCampaignsManager } from '../components/texting/DripCampaignsManager';
import { AIJourneysManager } from '../components/texting/AIJourneysManager';
import { TextingConversationsPanel } from '../components/texting/TextingConversationsPanel';
import { A2PComplianceWizard } from '../components/texting/A2PComplianceWizard';
import { DNCManagementPanel } from '../components/texting/DNCManagementPanel';
import { CampaignDeliveryControlCenter } from '../components/texting/CampaignDeliveryControlCenter';
import { SMSAnalyticsDashboard } from '../components/texting/SMSAnalyticsDashboard';

type Tab = 'campaigns' | 'schedule' | 'conversations' | 'analytics' | 'settings';
type CampaignSubTab = 'drip' | 'ai-journeys';
type SettingsSubTab = 'compliance' | 'dnc';

export function TextingPage() {
  const { theme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('campaigns');
  const [campaignSubTab, setCampaignSubTab] = useState<CampaignSubTab>('ai-journeys');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('compliance');

  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/texting/schedule')) {
      setActiveTab('schedule');
    } else if (path.includes('/texting/campaigns')) {
      setActiveTab('campaigns');
      if (path.includes('/texting/campaigns/drip')) {
        setCampaignSubTab('drip');
      } else {
        setCampaignSubTab('ai-journeys');
      }
    } else if (path.includes('/texting/conversations')) {
      setActiveTab('conversations');
    } else if (path.includes('/texting/analytics')) {
      setActiveTab('analytics');
    } else if (path.includes('/texting/settings')) {
      setActiveTab('settings');
      if (path.includes('/texting/settings/dnc')) {
        setSettingsSubTab('dnc');
      } else {
        setSettingsSubTab('compliance');
      }
    }
  }, [location.pathname]);

  const pageVariants = {
    initial: { opacity: 0, x: 20, scale: 0.98 },
    animate: { 
      opacity: 1, 
      x: 0, 
      scale: 1,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    },
    exit: { opacity: 0, x: -20, scale: 0.98, transition: { duration: 0.3 } }
  };

  const particles = useMemo(() => 
    Array.from({ length: 30 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      duration: 6 + Math.random() * 4,
      delay: Math.random() * 8,
    }))
  , []);

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden"
      style={{
        background: theme === 'dark'
          ? `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)`
          : `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.08) 0%, transparent 50%),
             linear-gradient(135deg, #F5F0EA 0%, #EAE1D8 25%, #E5DBD1 50%, #EAE1D8 75%, #F5F0EA 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.06) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.06) 0%, transparent 50%)`,
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className={`absolute w-1 h-1 rounded-full ${theme === 'dark' ? 'bg-white/10' : 'bg-indigo-500/15'}`}
            style={{ left: `${particle.left}%`, top: `${particle.top}%` }}
            animate={{ y: [0, -30, 0], opacity: [0.1, 0.6, 0.1], scale: [1, 2, 1] }}
            transition={{
              duration: particle.duration,
              repeat: Infinity,
              delay: particle.delay,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      <DashboardLayout>
        <div className="px-6 py-10 lg:pl-28 relative z-10">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-4 mb-8"
            >
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{
                  delay: 0.2,
                  duration: 0.5,
                  type: "spring",
                  stiffness: 200,
                  damping: 15,
                }}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center 
                         shadow-lg hover:shadow-xl transition-all duration-300
                         ${theme === 'dark' ? 'bg-slate-700/50' : 'bg-slate-200/70'}`}
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/megaphone%20(2).png"
                  alt="AI Texting Icon"
                  className="w-8 h-8"
                />
              </motion.div>

              <div>
                <motion.h1
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="text-3xl font-bold leading-tight text-theme-primary"
                >
                  AI Texting
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.4 }}
                  className="mt-1 text-theme-secondary"
                >
                  Automate and manage text message campaigns with AI
                </motion.p>
              </div>
            </motion.div>

            {/* Tab Navigation */}
            <div className={`mb-6 border-b ${theme === 'dark' ? 'border-slate-700/40' : 'border-slate-300/60'}`}>
              <nav className="flex space-x-8">
                <button
                  onClick={() => navigate('/texting/campaigns')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'campaigns'
                      ? 'border-orange-400 text-orange-400'
                      : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Campaigns
                </button>
                <button
                  onClick={() => navigate('/texting/schedule')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'schedule'
                      ? 'border-orange-400 text-orange-400'
                      : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Schedule
                </button>
                <button
                  onClick={() => navigate('/texting/conversations')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'conversations'
                      ? 'border-orange-400 text-orange-400'
                      : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Conversations
                </button>
                <button
                  onClick={() => navigate('/texting/analytics')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'analytics'
                      ? 'border-orange-400 text-orange-400'
                      : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Analytics
                </button>
                <button
                  onClick={() => navigate('/texting/settings')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'settings'
                      ? 'border-orange-400 text-orange-400'
                      : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Settings
                </button>
              </nav>
            </div>

            {/* Tab Content */}
            <div>
              {activeTab === 'campaigns' && (
                <div className="space-y-6">
                  {/* Campaigns Sub-tabs - Creative Styling */}
                  <div className="flex gap-4">
                    <motion.button
                      onClick={() => navigate('/texting/campaigns/ai-journeys')}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`relative px-6 py-3 rounded-xl font-medium text-sm transition-all duration-300 overflow-hidden ${
                        campaignSubTab === 'ai-journeys'
                          ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-lg shadow-orange-500/25'
                          : theme === 'dark' ? 'bg-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-700/50' : 'bg-slate-200/70 text-slate-600 hover:text-slate-800 hover:bg-slate-300/70'
                      }`}
                    >
                      {campaignSubTab === 'ai-journeys' && (
                        <motion.div
                          layoutId="campaignTab"
                          className="absolute inset-0 bg-gradient-to-r from-orange-500/20 to-amber-500/20 rounded-xl"
                          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2">
                        <motion.span 
                          className="w-2 h-2 rounded-full bg-orange-400"
                          animate={campaignSubTab === 'ai-journeys' ? { 
                            boxShadow: ['0 0 0 0 rgba(251, 146, 60, 0)', '0 0 8px 2px rgba(251, 146, 60, 0.6)', '0 0 0 0 rgba(251, 146, 60, 0)']
                          } : {}}
                          transition={{ duration: 2, repeat: Infinity }}
                        />
                        AI Journeys
                        {campaignSubTab !== 'ai-journeys' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-orange-500/20 text-orange-400 rounded">New</span>
                        )}
                      </span>
                      <span className={`relative z-10 block text-xs mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>AI-powered conversations</span>
                    </motion.button>

                    <motion.button
                      onClick={() => navigate('/texting/campaigns/drip')}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`relative px-6 py-3 rounded-xl font-medium text-sm transition-all duration-300 overflow-hidden ${
                        campaignSubTab === 'drip'
                          ? 'bg-gradient-to-r from-slate-700 to-slate-600 text-white shadow-lg'
                          : theme === 'dark' ? 'bg-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-700/50' : 'bg-slate-200/70 text-slate-600 hover:text-slate-800 hover:bg-slate-300/70'
                      }`}
                    >
                      {campaignSubTab === 'drip' && (
                        <motion.div
                          layoutId="campaignTab"
                          className="absolute inset-0 bg-gradient-to-r from-slate-600/50 to-slate-500/50 rounded-xl"
                          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                        Drip Campaigns
                      </span>
                      <span className={`relative z-10 block text-xs mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>Template-based sequences</span>
                    </motion.button>
                  </div>

                  {/* Campaigns Content */}
                  {campaignSubTab === 'drip' && <DripCampaignsManager />}
                  {campaignSubTab === 'ai-journeys' && <AIJourneysManager />}
                </div>
              )}
              {activeTab === 'schedule' && <CampaignDeliveryControlCenter />}
              {activeTab === 'conversations' && <TextingConversationsPanel />}
              {activeTab === 'analytics' && <SMSAnalyticsDashboard />}
              {activeTab === 'settings' && (
                <div className="space-y-6">
                  {/* Settings Sub-tabs */}
                  <div className={`border-b ${theme === 'dark' ? 'border-slate-700/40' : 'border-slate-300/60'}`}>
                    <nav className="flex space-x-6">
                      <button
                        onClick={() => navigate('/texting/settings')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          settingsSubTab === 'compliance'
                            ? 'border-emerald-400 text-emerald-400'
                            : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200' : 'border-transparent text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        <ClipboardCheck className="w-4 h-4 inline mr-2" />
                        A2P Compliance
                      </button>
                      <button
                        onClick={() => navigate('/texting/settings/dnc')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          settingsSubTab === 'dnc'
                            ? 'border-emerald-400 text-emerald-400'
                            : theme === 'dark' ? 'border-transparent text-slate-400 hover:text-slate-200' : 'border-transparent text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        <Shield className="w-4 h-4 inline mr-2" />
                        DNC List
                      </button>
                    </nav>
                  </div>

                  {/* Settings Content */}
                  {settingsSubTab === 'compliance' && <A2PComplianceWizard />}
                  {settingsSubTab === 'dnc' && <DNCManagementPanel />}
                </div>
              )}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </motion.div>
  );
}

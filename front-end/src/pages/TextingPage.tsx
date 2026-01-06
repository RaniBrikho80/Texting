import { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Zap, Settings, Shield, Sparkles, Calendar, BarChart3, ClipboardCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { DashboardLayout } from '../components/DashboardLayout';
import { DripCampaignsManager } from '../components/texting/DripCampaignsManager';
import { SuperChargedVoiceCampaigns } from '../components/texting/SuperChargedVoiceCampaigns';
import { TextingConversationsPanel } from '../components/texting/TextingConversationsPanel';
import { A2PComplianceWizard } from '../components/texting/A2PComplianceWizard';
import { DNCManagementPanel } from '../components/texting/DNCManagementPanel';
import { SMSScheduledCampaignsManager } from '../components/texting/SMSScheduledCampaignsManager';
import { SMSAnalyticsDashboard } from '../components/texting/SMSAnalyticsDashboard';

type Tab = 'campaigns' | 'schedule' | 'conversations' | 'analytics' | 'settings';
type CampaignSubTab = 'supercharged' | 'drip';
type SettingsSubTab = 'compliance' | 'dnc';

export function TextingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('campaigns');
  const [campaignSubTab, setCampaignSubTab] = useState<CampaignSubTab>('drip');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('compliance');

  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/texting/schedule')) {
      setActiveTab('schedule');
    } else if (path.includes('/texting/campaigns')) {
      setActiveTab('campaigns');
      if (path.includes('/texting/campaigns/supercharged')) {
        setCampaignSubTab('supercharged');
      } else {
        setCampaignSubTab('drip');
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
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `,
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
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
                className="w-12 h-12 bg-slate-700/50 
                         rounded-2xl flex items-center justify-center 
                         shadow-lg
                         hover:shadow-xl
                         transition-all duration-300"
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
                  className="text-3xl font-bold leading-tight text-white"
                >
                  AI Texting
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.4 }}
                  className="mt-1 text-white/70"
                >
                  Automate and manage text message campaigns with AI
                </motion.p>
              </div>
            </motion.div>

            {/* Tab Navigation */}
            <div className="mb-6 border-b border-slate-700/40">
              <nav className="flex space-x-8">
                <button
                  onClick={() => navigate('/texting/campaigns')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'campaigns'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Zap className="w-4 h-4 inline mr-2" />
                  Campaigns
                </button>
                <button
                  onClick={() => navigate('/texting/schedule')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'schedule'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Calendar className="w-4 h-4 inline mr-2" />
                  Schedule
                </button>
                <button
                  onClick={() => navigate('/texting/conversations')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'conversations'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 inline mr-2" />
                  Conversations
                </button>
                <button
                  onClick={() => navigate('/texting/analytics')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'analytics'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 inline mr-2" />
                  Analytics
                </button>
                <button
                  onClick={() => navigate('/texting/settings')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'settings'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Settings className="w-4 h-4 inline mr-2" />
                  Settings
                </button>
              </nav>
            </div>

            {/* Tab Content */}
            <div>
              {activeTab === 'campaigns' && (
                <div className="space-y-6">
                  {/* Campaigns Sub-tabs */}
                  <div className="border-b border-slate-700/40">
                    <nav className="flex space-x-6">
                      <button
                        onClick={() => navigate('/texting/campaigns')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          campaignSubTab === 'drip'
                            ? 'border-purple-400 text-purple-400'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Zap className="w-4 h-4 inline mr-2" />
                        Drip Campaigns
                      </button>
                      <button
                        onClick={() => navigate('/texting/campaigns/supercharged')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          campaignSubTab === 'supercharged'
                            ? 'border-purple-400 text-purple-400'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Sparkles className="w-4 h-4 inline mr-2" />
                        SuperCharged Voice Campaigns
                      </button>
                    </nav>
                  </div>

                  {/* Campaigns Content */}
                  {campaignSubTab === 'supercharged' && <SuperChargedVoiceCampaigns />}
                  {campaignSubTab === 'drip' && <DripCampaignsManager />}
                </div>
              )}
              {activeTab === 'schedule' && <SMSScheduledCampaignsManager />}
              {activeTab === 'conversations' && <TextingConversationsPanel />}
              {activeTab === 'analytics' && <SMSAnalyticsDashboard />}
              {activeTab === 'settings' && (
                <div className="space-y-6">
                  {/* Settings Sub-tabs */}
                  <div className="border-b border-slate-700/40">
                    <nav className="flex space-x-6">
                      <button
                        onClick={() => navigate('/texting/settings')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          settingsSubTab === 'compliance'
                            ? 'border-emerald-400 text-emerald-400'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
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
                            : 'border-transparent text-slate-400 hover:text-slate-200'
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

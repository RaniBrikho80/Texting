import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { DashboardLayout } from '../components/DashboardLayout';
import { AIReceptionists } from '../components/AIReceptionists';
import { CustomAgentsTab } from '../components/CustomAgentsTab';
import VoicemailTab from '../components/VoicemailTab';
import { FirstTimeSetupTutorial } from '../components/subscription/FirstTimeSetupTutorial';
import { Headphones, Sparkles, Bot, Crown, Voicemail } from 'lucide-react';
import { useOrganization } from '../lib/context';

type TabType = 'receptionists' | 'custom-agents' | 'voicemails';

export function InboundCallingPage() {
  const { organization } = useOrganization();
  const [showTutorial, setShowTutorial] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('receptionists');
  
  useEffect(() => {
    const isFirstTime = localStorage.getItem('lojiq_first_time_setup') === 'true';
    const setupService = localStorage.getItem('lojiq_setup_service');
    if (isFirstTime && setupService === 'receptionist') {
      setShowTutorial(true);
    }
  }, []);

  const pageVariants = {
    initial: { 
      opacity: 0,
      x: 20,
      scale: 0.98
    },
    animate: { 
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      x: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const tabs = [
    {
      id: 'receptionists' as TabType,
      label: 'AI Receptionists',
      icon: Headphones,
      description: 'Professional call handling',
      gradient: 'from-indigo-500 to-purple-600'
    },
    {
      id: 'custom-agents' as TabType,
      label: 'Custom Agents',
      icon: Sparkles,
      description: 'Tailored AI experiences',
      gradient: 'from-amber-500 to-orange-600',
      isPremium: true
    },
    {
      id: 'voicemails' as TabType,
      label: 'Voicemails',
      icon: Voicemail,
      description: 'All voicemail messages',
      gradient: 'from-orange-500 to-red-600'
    }
  ];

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
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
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

      <DashboardLayout>
        <div className="px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Tab Navigation */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-6"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                  <Bot className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-white">Inbound AI Agents</h1>
                  <p className="text-slate-400 text-sm">Intelligent agents that handle your incoming calls</p>
                </div>
              </div>
            </div>

            {/* Tab Buttons */}
            <div className="flex gap-2 p-1.5 bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 w-fit">
              {tabs.map((tab) => (
                <motion.button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`relative flex items-center gap-2 px-4 sm:px-6 py-3 rounded-xl font-medium transition-all duration-300 ${
                    activeTab === tab.id
                      ? 'text-white shadow-lg'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {/* Active background */}
                  {activeTab === tab.id && (
                    <motion.div
                      layoutId="activeTabBg"
                      className={`absolute inset-0 bg-gradient-to-r ${tab.gradient} rounded-xl`}
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  
                  <span className="relative z-10 flex items-center gap-2">
                    <tab.icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.id === 'receptionists' ? 'Receptionist' : 'Custom'}</span>
                    
                    {/* Premium badge */}
                    {tab.isPremium && (
                      <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        activeTab === tab.id 
                          ? 'bg-white/20 text-white' 
                          : 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-400 border border-amber-500/30'
                      }`}>
                        <Crown className="w-2.5 h-2.5" />
                        Pro
                      </span>
                    )}
                  </span>
                </motion.button>
              ))}
            </div>
          </motion.div>

          {/* Tab Content */}
          <AnimatePresence mode="wait">
            {activeTab === 'receptionists' && (
              <motion.div
                key="receptionists"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
              >
                <AIReceptionists />
              </motion.div>
            )}
            {activeTab === 'custom-agents' && (
              <motion.div
                key="custom-agents"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
              >
                <CustomAgentsTab />
              </motion.div>
            )}
            {activeTab === 'voicemails' && organization && (
              <motion.div
                key="voicemails"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
              >
                <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl flex items-center justify-center">
                      <Voicemail className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-white">All Voicemails</h2>
                      <p className="text-slate-400 text-sm">Voicemails from all AI agents in your organization</p>
                    </div>
                  </div>
                  <VoicemailTab organizationId={organization.id} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </DashboardLayout>
      
      {showTutorial && (
        <FirstTimeSetupTutorial onClose={() => setShowTutorial(false)} />
      )}
    </motion.div>
  );
}

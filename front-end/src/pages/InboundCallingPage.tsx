import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { DashboardLayout } from '../components/DashboardLayout';
import { AIReceptionists } from '../components/AIReceptionists';
import { CustomAgentsTab } from '../components/CustomAgentsTab';
import { FirstTimeSetupTutorial } from '../components/subscription/FirstTimeSetupTutorial';
import { VoicemailModal } from '../components/VoicemailModal';
import { Headphones, Sparkles, Bot, Voicemail } from 'lucide-react';
import { preloadVoiceVideos } from '../utils/videoPreloader';
import { useTheme } from '../contexts/ThemeContext';

type TabType = 'receptionists' | 'custom-agents';

export function InboundCallingPage() {
  const { theme } = useTheme();
  const [showTutorial, setShowTutorial] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('receptionists');
  const [showAllVoicemails, setShowAllVoicemails] = useState(false);
  
  useEffect(() => {
    const isFirstTime = localStorage.getItem('lojiq_first_time_setup') === 'true';
    const setupService = localStorage.getItem('lojiq_setup_service');
    if (isFirstTime && setupService === 'receptionist') {
      setShowTutorial(true);
    }
  }, []);

  useEffect(() => {
    preloadVoiceVideos();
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
        background: theme === 'dark'
          ? `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)`
          : `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.08) 0%, transparent 50%),
             linear-gradient(135deg, #F5F0EA 0%, #EAE1D8 25%, #E5DBD1 50%, #EAE1D8 75%, #F5F0EA 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.06) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.06) 0%, transparent 50%)`
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className={`absolute w-1 h-1 rounded-full ${theme === 'dark' ? 'bg-white/10' : 'bg-indigo-500/15'}`}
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
                  <h1 className="text-2xl sm:text-3xl font-bold text-theme-primary">Inbound AI Agents</h1>
                  <p className="text-theme-secondary text-sm">Intelligent agents that handle your incoming calls</p>
                </div>
              </div>
            </div>

            {/* Tab Buttons with Voicemail Access */}
            <div className="flex items-center justify-between gap-4">
              <div className={`flex gap-2 p-1.5 backdrop-blur-xl rounded-2xl w-fit ${theme === 'dark' ? 'bg-slate-800/50 border border-slate-700/50' : 'bg-white/70 border border-slate-200/70'}`}>
                {tabs.map((tab) => (
                  <motion.button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={`relative flex items-center gap-2 px-4 sm:px-6 py-3 rounded-xl font-medium transition-all duration-300 ${
                      activeTab === tab.id
                        ? 'text-white shadow-lg'
                        : theme === 'dark' ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-800'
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
                      
                    </span>
                  </motion.button>
                ))}
              </div>

              {/* Unified Voicemail Access Button */}
              <motion.button
                onClick={() => setShowAllVoicemails(true)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`w-10 h-10 sm:w-11 sm:h-11 backdrop-blur-xl rounded-xl 
                         flex items-center justify-center hover:text-purple-400 hover:border-purple-500/50
                         transition-all duration-200 group
                         ${theme === 'dark' ? 'bg-slate-800/50 border border-slate-700/50 text-slate-400' : 'bg-white/70 border border-slate-200/70 text-slate-500'}`}
                title="View all voicemails"
              >
                <Voicemail className="w-5 h-5 group-hover:scale-110 transition-transform" />
              </motion.button>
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
          </AnimatePresence>
        </div>
      </DashboardLayout>
      
      {showTutorial && (
        <FirstTimeSetupTutorial onClose={() => setShowTutorial(false)} />
      )}

      {/* Unified Voicemail Modal - Shows all voicemails across all agents */}
      <AnimatePresence>
        {showAllVoicemails && (
          <VoicemailModal
            isOpen={showAllVoicemails}
            onClose={() => setShowAllVoicemails(false)}
            showAllAgents={true}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

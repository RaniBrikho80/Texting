import React from 'react';
import { motion } from 'framer-motion';
import { Bot, Megaphone, PhoneIncoming, Sparkles } from 'lucide-react';

interface ServiceTab {
  id: 'receptionist' | 'outbound' | 'custom-agents';
  label: string;
  icon: React.ComponentType<any>;
  description: string;
  status: 'active' | 'coming_soon';
  gradient: string;
}

interface ServiceTabNavigationProps {
  activeTab: 'receptionist' | 'outbound' | 'custom-agents';
  onTabChange: (tab: 'receptionist' | 'outbound' | 'custom-agents') => void;
  availableServices: string[];
}

export function ServiceTabNavigation({ 
  activeTab, 
  onTabChange, 
  availableServices 
}: ServiceTabNavigationProps) {
  const tabs: ServiceTab[] = [
    {
      id: 'receptionist',
      label: 'AI Receptionist',
      icon: PhoneIncoming,
      description: 'Call handling and screening',
      status: availableServices.includes('receptionist') ? 'active' : 'coming_soon',
      gradient: 'from-blue-500 to-indigo-600'
    },
    {
      id: 'outbound',
      label: 'Outbound Campaigns',
      icon: Megaphone,
      description: 'Lead generation calls',
      status: availableServices.includes('outbound') ? 'active' : 'coming_soon',
      gradient: 'from-purple-500 to-violet-600'
    },
    {
      id: 'custom-agents',
      label: 'Custom Agents',
      icon: Bot,
      description: 'Specialized AI agents',
      status: availableServices.includes('custom-agents') ? 'active' : 'coming_soon',
      gradient: 'from-emerald-500 to-teal-600'
    }
  ];

  return (
    <motion.div 
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-lg sm:rounded-2xl p-1.5 sm:p-2 mb-4 sm:mb-8"
    >
      <nav className="flex flex-col sm:flex-row gap-1.5 sm:gap-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const isComingSoon = tab.status === 'coming_soon';
          
          return (
            <motion.button
              key={tab.id}
              onClick={() => !isComingSoon && onTabChange(tab.id)}
              disabled={isComingSoon}
              whileHover={!isComingSoon ? { scale: 1.02 } : {}}
              whileTap={!isComingSoon ? { scale: 0.98 } : {}}
              className={`flex-1 flex items-center gap-2 sm:gap-3 px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 lg:py-4 rounded-md sm:rounded-xl font-semibold text-sm sm:text-base transition-all duration-300 relative overflow-hidden
                       ${isActive 
                         ? `bg-gradient-to-r ${tab.gradient} text-white shadow-lg` 
                         : isComingSoon
                           ? 'text-slate-500 cursor-not-allowed bg-slate-700/30'
                           : 'text-slate-400 hover:text-white hover:bg-slate-700/30'
                       }`}
            >
              {/* Active background effect */}
              {isActive && (
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                />
              )}
              
              <div className="relative z-10 flex items-center gap-2 sm:gap-3 w-full">
                <motion.div
                  animate={isActive ? { scale: [1, 1.1, 1] } : {}}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="flex-shrink-0"
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                </motion.div>
                
                <div className="flex-1 text-left min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="text-xs sm:text-sm lg:text-base truncate">{tab.label}</span>
                    {isComingSoon && (
                      <span className="hidden sm:inline-flex items-center px-1.5 sm:px-2 py-0.5 sm:py-1 bg-amber-500/20 text-amber-400 border border-amber-400/50 rounded-full text-[10px] sm:text-xs font-medium whitespace-nowrap">
                        Soon
                      </span>
                    )}
                  </div>
                  <div className={`text-[10px] sm:text-xs ${isActive ? 'text-white/70 sm:text-white/80' : 'text-slate-500'} hidden sm:block`}>
                    {tab.description}
                  </div>
                </div>
              </div>
              
              {/* Shimmer effect for active tab */}
              {isActive && (
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                  animate={{
                    x: ['-100%', '100%'],
                    opacity: [0, 0.6, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    repeatDelay: 4,
                    ease: "easeInOut"
                  }}
                />
              )}
            </motion.button>
          );
        })}
      </nav>
    </motion.div>
  );
}
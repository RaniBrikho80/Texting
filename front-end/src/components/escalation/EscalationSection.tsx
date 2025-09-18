import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Plus, CheckCircle2, Edit2, Sparkles } from 'lucide-react';
import { EscalationChatInterface } from './EscalationChatInterface';
import { EscalationSummary } from '../../types/escalation-chat.types';

interface EscalationSectionProps {
  userId: string;
  organizationId: string;
  onEscalationComplete: (summary: EscalationSummary) => void;
  escalationData?: EscalationSummary | null;
}

export const EscalationSection: React.FC<EscalationSectionProps> = ({ 
  userId, 
  organizationId, 
  onEscalationComplete,
  escalationData = null
}) => {
  const [showChatInterface, setShowChatInterface] = useState(false);
  const [escalationSummary, setEscalationSummary] = useState<EscalationSummary | null>(escalationData);

  const handleStartAIConfiguration = () => {
    setShowChatInterface(true);
  };

  const handleChatComplete = (summary: EscalationSummary) => {
    setEscalationSummary(summary);
    setShowChatInterface(false);
    onEscalationComplete(summary);
  };

  const handleChatClose = () => {
    setShowChatInterface(false);
  };

  const handleReconfigure = () => {
    setEscalationSummary(null);
    setShowChatInterface(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-400" />
            Escalation Phrases
          </h3>
          <p className="text-sm text-slate-400">
            Configure when to escalate calls to human agents
          </p>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {!escalationSummary ? (
          // AI Configuration CTA
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="bg-gradient-to-br from-blue-500/10 to-purple-500/10 border border-blue-500/20 
                     rounded-2xl p-8 text-center backdrop-blur-sm shadow-lg hover:shadow-xl
                     hover:from-blue-500/20 hover:to-purple-500/20 transition-all duration-300"
          >
            <div className="space-y-6">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.6, type: "spring", stiffness: 200 }}
                className="mx-auto relative"
              >
                <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                  <Brain className="w-10 h-10 text-white" />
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
                  className="absolute -top-2 -right-2 w-6 h-6 bg-gradient-to-r from-cyan-400 to-blue-500 
                           rounded-full flex items-center justify-center shadow-lg"
                >
                  <Sparkles className="w-3 h-3 text-white" />
                </motion.div>
              </motion.div>
              
              <div className="space-y-4">
                <motion.h4 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                  className="text-2xl font-bold text-white"
                >
                  Let AI Create Your Escalation Rules
                </motion.h4>
                <motion.p 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                  className="text-slate-300 max-w-md mx-auto leading-relaxed"
                >
                  Our AI specialist will have a conversation with you to understand your 
                  business and automatically generate intelligent escalation scenarios.
                </motion.p>
              </div>

              <motion.button
                onClick={handleStartAIConfiguration}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="
                  inline-flex items-center gap-3 px-8 py-4 
                  bg-gradient-to-r from-blue-600 to-purple-600 
                  text-white font-semibold rounded-xl
                  hover:from-blue-500 hover:to-purple-500
                  transition-all duration-200 shadow-lg hover:shadow-xl
                  transform hover:-translate-y-0.5
                "
              >
                <Brain className="w-5 h-5" />
                Start AI Configuration
              </motion.button>

              <motion.p 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.7 }}
                className="text-xs text-slate-500"
              >
                This usually takes 2-3 minutes and creates more intelligent rules
              </motion.p>
            </div>
          </motion.div>
        ) : (
          // Summary Display
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.5 }}
            className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6 space-y-6 backdrop-blur-sm shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200 }}
                  className="w-10 h-10 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-lg"
                >
                  <CheckCircle2 className="w-5 h-5 text-white" />
                </motion.div>
                <div>
                  <h4 className="font-bold text-white">AI-Generated Escalation Rules</h4>
                  <p className="text-sm text-slate-400">{escalationSummary.total_scenarios} scenarios configured</p>
                </div>
              </div>
              
              <motion.button
                onClick={handleReconfigure}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 
                         px-3 py-1.5 rounded-lg hover:bg-blue-500/20 transition-all duration-200"
              >
                <Edit2 className="w-3 h-3" />
                Reconfigure
              </motion.button>
            </div>

            {/* Business Context */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-slate-700/50 rounded-xl p-4 border border-slate-600/50"
            >
              <h5 className="font-semibold text-white mb-2 flex items-center gap-2">
                <div className="w-4 h-4 bg-blue-400 rounded-full" />
                Business Context
              </h5>
              <p className="text-sm text-slate-300 leading-relaxed">{escalationSummary.business_context}</p>
            </motion.div>

            {/* Scenarios Preview */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="space-y-3"
            >
              <h5 className="font-semibold text-white flex items-center gap-2">
                <div className="w-4 h-4 bg-purple-400 rounded-full" />
                Escalation Scenarios
              </h5>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {escalationSummary.scenarios.slice(0, 4).map((scenario, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 * index + 0.5 }}
                    className="bg-slate-700/30 rounded-lg p-3 border border-slate-600/30 hover:border-slate-500/50 transition-colors"
                  >
                    <h6 className="font-medium text-blue-400 text-sm mb-1">{scenario.scenario}</h6>
                    <p className="text-slate-300 text-xs mb-2 leading-relaxed">{scenario.reasoning}</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">Urgency:</span>
                        <div className="flex gap-1">
                          {[...Array(5)].map((_, i) => (
                            <div
                              key={i}
                              className={`w-1.5 h-1.5 rounded-full ${
                                i < scenario.urgency_level ? 'bg-orange-400' : 'bg-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs text-slate-400">{scenario.urgency_level}/5</span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              {escalationSummary.scenarios.length > 4 && (
                <p className="text-xs text-slate-500 text-center">
                  +{escalationSummary.scenarios.length - 4} more scenarios configured
                </p>
              )}
            </motion.div>

            {/* Overall Guidance */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="bg-gradient-to-br from-purple-500/20 to-indigo-500/20 border border-purple-400/50 rounded-xl p-4"
            >
              <h5 className="font-semibold text-white mb-2 flex items-center gap-2">
                <div className="w-4 h-4 bg-purple-400 rounded-full" />
                AI Guidance Summary
              </h5>
              <p className="text-slate-300 text-sm leading-relaxed">{escalationSummary.overall_guidance}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat Interface Modal */}
      <AnimatePresence>
        {showChatInterface && (
          <EscalationChatInterface
            userId={userId}
            organizationId={organizationId}
            onClose={handleChatClose}
            onComplete={handleChatComplete}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Brain, Target, AlertCircle, Star } from 'lucide-react';
import { EscalationSummary } from '../../types/escalation-chat.types';
import { LoadingDots } from './LoadingDots';

interface EscalationSummaryViewProps {
  summary: EscalationSummary;
}

export const EscalationSummaryView: React.FC<EscalationSummaryViewProps> = ({ summary }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex-1 p-6 space-y-6 overflow-y-auto"
    >
      {/* Success Header */}
      <div className="text-center space-y-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
          className="mx-auto w-16 h-16 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center shadow-lg"
        >
          <CheckCircle2 size={32} className="text-white" />
        </motion.div>
        
        <div>
          <h3 className="text-2xl font-bold text-white mb-2">
            Escalation Rules Generated!
          </h3>
          <p className="text-slate-400 leading-relaxed">
            Your AI receptionist now knows when to escalate calls intelligently
          </p>
        </div>
      </div>

      {/* Quick Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="grid grid-cols-3 gap-4"
      >
        <div className="text-center p-4 bg-slate-800/50 rounded-xl border border-slate-700/50">
          <div className="text-2xl font-bold text-blue-400 mb-1">
            {summary.total_scenarios}
          </div>
          <div className="text-slate-400 text-sm">Scenarios</div>
        </div>
        <div className="text-center p-4 bg-slate-800/50 rounded-xl border border-slate-700/50">
          <div className="text-lg font-bold text-emerald-400 mb-1">
            Smart
          </div>
          <div className="text-slate-400 text-sm">Detection</div>
        </div>
        <div className="text-center p-4 bg-slate-800/50 rounded-xl border border-slate-700/50">
          <div className="text-2xl font-bold text-purple-400 mb-1">AI</div>
          <div className="text-slate-400 text-sm">Powered</div>
        </div>
      </motion.div>

      {/* Business Context */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
            <Brain className="w-4 h-4 text-white" />
          </div>
          <h4 className="font-semibold text-white">Business Context</h4>
        </div>
        <p className="text-slate-300 leading-relaxed">{summary.business_context}</p>
      </motion.div>

      {/* Escalation Scenarios */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
        className="space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg flex items-center justify-center">
            <Target className="w-4 h-4 text-white" />
          </div>
          <h4 className="font-semibold text-white">Escalation Scenarios</h4>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {summary.scenarios.map((scenario, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 * index + 1 }}
              className="bg-slate-700/50 rounded-lg p-4 border border-slate-600/30"
            >
              <h5 className="font-medium text-blue-400 text-sm mb-2">{scenario.scenario}</h5>
              <p className="text-slate-300 text-xs mb-3 leading-relaxed">{scenario.reasoning}</p>
              
              {/* Trigger indicators */}
              <div className="mb-3">
                <div className="text-xs text-slate-400 mb-1">Trigger Words:</div>
                <div className="flex flex-wrap gap-1">
                  {scenario.trigger_indicators.slice(0, 3).map((trigger, i) => (
                    <span
                      key={i}
                      className="inline-block px-2 py-1 bg-slate-600/50 text-slate-300 text-xs rounded-full"
                    >
                      "{trigger}"
                    </span>
                  ))}
                  {scenario.trigger_indicators.length > 3 && (
                    <span className="text-xs text-slate-400">
                      +{scenario.trigger_indicators.length - 3} more
                    </span>
                  )}
                </div>
              </div>
              
              {/* Urgency level */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Urgency Level:</span>
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.1 * i + 1.2 }}
                      className={`w-2 h-2 rounded-full ${
                        i < scenario.urgency_level ? 'bg-orange-400' : 'bg-slate-600'
                      }`}
                    />
                  ))}
                  <span className="text-xs text-slate-300 ml-1">
                    {scenario.urgency_level}/5
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Guidance */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.0 }}
        className="bg-gradient-to-br from-purple-500/20 to-indigo-500/20 border border-purple-400/50 rounded-xl p-6"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg flex items-center justify-center">
            <Star className="w-4 h-4 text-white" />
          </div>
          <h4 className="font-semibold text-white">AI Guidance</h4>
        </div>
        <p className="text-slate-300 leading-relaxed">{summary.overall_guidance}</p>
      </motion.div>

      {/* Integration Status */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
        className="text-center space-y-3"
      >
        <div className="flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-400" />
          <span className="text-sm text-slate-300 font-medium">
            Rules integrated with receptionist configuration
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Returning to wizard in a moment...
        </p>
        <LoadingDots />
      </motion.div>
    </motion.div>
  );
};
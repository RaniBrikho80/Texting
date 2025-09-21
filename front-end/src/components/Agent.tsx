import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Image, FileSpreadsheet, Layout, BarChart2, MoreHorizontal, Mic, Plus, Clock, ChevronRight, Lock, Sparkles, Edit3, FileText, Code, Globe, Presentation, Send, Bot, Zap, Brain } from 'lucide-react';
import { DashboardLayout } from './DashboardLayout';
import { useAuth } from '../lib/auth';

export function Agent() {
  const [inputValue, setInputValue] = useState('');
  const { user } = useAuth();
  const firstName = user?.user_metadata?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'there';

  // Sample conversation history styled for dark theme
  const conversations = [
    { id: 1, title: 'Legal Document Analysis', time: '2h ago', preview: 'Analyzed contract terms and identified...', status: 'completed' },
    { id: 2, title: 'Client Intake Automation', time: '5h ago', preview: 'Setup automated intake forms with...', status: 'completed' },
    { id: 3, title: 'Case Research Summary', time: '1d ago', preview: 'Compiled research on precedent cases...', status: 'completed' },
    { id: 4, title: 'Deposition Preparation', time: '2d ago', preview: 'Generated questions based on case...', status: 'completed' },
    { id: 5, title: 'Billing Report Generation', time: '3d ago', preview: 'Created detailed billing summaries...', status: 'completed' },
    { id: 6, title: 'Court Filing Assistant', time: '4d ago', preview: 'Prepared filing documents for...', status: 'completed' },
    { id: 7, title: 'Client Communication Draft', time: '5d ago', preview: 'Drafted response letters to client...', status: 'completed' },
  ];

  return (
    <DashboardLayout>
      <div className="relative min-h-screen bg-slate-900">
        {/* Main Interface (Dark Theme Manus-inspired) */}
        <div className="flex h-screen">
          {/* Sidebar with Conversation History */}
          <div className="w-80 bg-slate-800/50 backdrop-blur-xl border-r border-slate-700/50 overflow-y-auto">
            <div className="p-4">
              <motion.button 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center justify-between px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/25 transition-all duration-300"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Plus className="w-5 h-5" />
                  New Agent Task
                </span>
                <span className="text-xs text-purple-200 bg-purple-700/30 px-2 py-0.5 rounded">Ctrl+N</span>
              </motion.button>
            </div>

            <div className="px-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <Clock className="w-4 h-4" />
                <span className="font-medium">Recent Sessions</span>
              </div>
            </div>

            <div className="space-y-1 px-2">
              {conversations.map((conv, index) => (
                <motion.button
                  key={conv.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="w-full text-left px-3 py-3 rounded-lg hover:bg-slate-700/50 transition-all duration-200 group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="text-sm font-medium text-slate-200 truncate group-hover:text-white transition-colors">
                        {conv.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-1">
                        {conv.preview}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-xs text-slate-500">{conv.time}</span>
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>

            {/* Bottom section */}
            <div className="border-t border-slate-700/50 mt-6 p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">AI Model</span>
                  <span className="text-purple-400">GPT-4 Turbo</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Credits Used</span>
                  <span className="text-slate-400">2,847 / 10,000</span>
                </div>
                <div className="w-full bg-slate-700/50 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-gradient-to-r from-purple-500 to-pink-500 h-full" style={{width: '28%'}}></div>
                </div>
              </div>
            </div>
          </div>

          {/* Main Chat Area */}
          <div className="flex-1 flex flex-col items-center justify-center px-8 relative overflow-hidden">
            {/* Animated Background Elements */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <motion.div
                className="absolute top-20 right-20 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl"
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.3, 0.5, 0.3],
                }}
                transition={{
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              />
              <motion.div
                className="absolute bottom-20 left-20 w-96 h-96 bg-pink-500/10 rounded-full blur-3xl"
                animate={{
                  scale: [1.2, 1, 1.2],
                  opacity: [0.3, 0.5, 0.3],
                }}
                transition={{
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 1
                }}
              />
            </div>

            <div className="w-full max-w-3xl relative z-10">
              {/* AI Agent Header */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-8"
              >
                <motion.div
                  className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl mb-4 shadow-lg shadow-purple-500/25"
                  animate={{
                    rotate: [0, 5, -5, 5, 0],
                  }}
                  transition={{
                    duration: 6,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <Bot className="w-10 h-10 text-white" />
                </motion.div>
                <h1 className="text-3xl font-normal text-white mb-2">
                  Hello {firstName} 👋
                </h1>
                <p className="text-xl text-slate-400">What can your AI assistant help with today?</p>
              </motion.div>

              {/* Input Area with Lojiq Styling */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="relative"
              >
                <textarea
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Ask me to research cases, draft documents, analyze contracts, or automate workflows..."
                  className="w-full px-6 py-4 pr-14 text-slate-200 bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-xl resize-none focus:outline-none focus:border-purple-500/50 focus:shadow-lg focus:shadow-purple-500/10 transition-all duration-300 placeholder-slate-500"
                  rows={4}
                  style={{ minHeight: '120px' }}
                />
                <div className="absolute right-4 bottom-4 flex items-center gap-2">
                  <motion.button 
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    className="p-2 text-slate-400 hover:text-purple-400 transition-colors"
                  >
                    <Mic className="w-5 h-5" />
                  </motion.button>
                  <motion.button 
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    className="p-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg hover:shadow-lg hover:shadow-purple-500/25 transition-all"
                  >
                    <Send className="w-5 h-5" />
                  </motion.button>
                </div>
              </motion.div>

              {/* Quick Action Cards - Lojiq Style */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="grid grid-cols-3 gap-4 mt-8"
              >
                {[
                  { icon: FileText, label: 'Document Draft', desc: 'Legal docs & contracts', color: 'from-blue-600 to-indigo-600' },
                  { icon: Brain, label: 'Case Research', desc: 'Precedent analysis', color: 'from-purple-600 to-pink-600' },
                  { icon: Zap, label: 'Automation', desc: 'Workflow builder', color: 'from-green-600 to-emerald-600' },
                ].map((action, index) => (
                  <motion.button
                    key={action.label}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 + index * 0.1 }}
                    whileHover={{ scale: 1.05, y: -5 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-4 bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-xl hover:border-purple-500/50 hover:shadow-lg hover:shadow-purple-500/10 transition-all duration-300 group"
                  >
                    <div className={`w-12 h-12 bg-gradient-to-br ${action.color} rounded-lg flex items-center justify-center mb-3 group-hover:shadow-lg transition-all`}>
                      <action.icon className="w-6 h-6 text-white" />
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-medium text-white">{action.label}</div>
                      <div className="text-xs text-slate-500 mt-1">{action.desc}</div>
                    </div>
                  </motion.button>
                ))}
              </motion.div>

              {/* Capabilities Showcase */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="flex items-center justify-center gap-6 mt-8"
              >
                {['Web Browse', 'Code Gen', 'Data Analysis', 'Multi-modal'].map((cap) => (
                  <div key={cap} className="flex items-center gap-2 text-xs text-slate-500">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                    <span>{cap}</span>
                  </div>
                ))}
              </motion.div>
            </div>
          </div>
        </div>

        {/* Coming Soon Overlay - Smaller and More Transparent */}
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-8 max-w-sm w-full mx-4 shadow-2xl"
            >
              <div className="text-center">
                {/* Animated Icon */}
                <motion.div
                  className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 rounded-xl mb-4 shadow-lg shadow-purple-500/25"
                  animate={{ 
                    rotate: [0, 10, -10, 10, 0],
                    scale: [1, 1.05, 1, 1.05, 1]
                  }}
                  transition={{ 
                    duration: 4,
                    repeat: Infinity,
                    repeatType: "loop"
                  }}
                >
                  <Sparkles className="w-8 h-8 text-white" />
                </motion.div>

                <h2 className="text-2xl font-bold text-white mb-2">
                  AI Agent Coming Soon
                </h2>
                
                <p className="text-slate-400 text-sm mb-6 leading-relaxed">
                  We're building something amazing! Our AI Agent powered by advanced language models will be available soon.
                </p>

                <div className="space-y-2 mb-6">
                  <div className="flex items-center gap-2 text-left text-xs text-slate-400">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                    <span>Natural language task execution</span>
                  </div>
                  <div className="flex items-center gap-2 text-left text-xs text-slate-400">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                    <span>Web browsing & research capabilities</span>
                  </div>
                  <div className="flex items-center gap-2 text-left text-xs text-slate-400">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                    <span>Code generation & automation</span>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="px-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-lg hover:shadow-lg hover:shadow-purple-500/25 transition-all duration-300"
                  onClick={() => window.history.back()}
                >
                  Go Back
                </motion.button>

                <p className="text-xs text-slate-500 mt-4">
                  Expected launch: Q1 2025
                </p>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>
    </DashboardLayout>
  );
}
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Sparkles, Brain, Zap, ArrowRight, Settings, Activity, MessageSquare, Code, Globe } from 'lucide-react';
import { DashboardLayout } from './DashboardLayout';

export function Agent() {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <DashboardLayout>
      <div className="min-h-screen">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto"
      >
        {/* Header */}
        <div className="mb-8">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-4 mb-4"
          >
            <motion.div
              whileHover={{ rotate: 360 }}
              transition={{ duration: 0.5 }}
              className="w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl flex items-center justify-center shadow-lg"
            >
              <Bot className="w-8 h-8 text-white" />
            </motion.div>
            <div>
              <h1 className="text-3xl font-bold text-white">AI Agent</h1>
              <p className="text-slate-400">Intelligent automation and task management</p>
            </div>
          </motion.div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-8 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview', icon: Activity },
            { id: 'tasks', label: 'Tasks', icon: Zap },
            { id: 'chat', label: 'Chat', icon: MessageSquare },
            { id: 'workflows', label: 'Workflows', icon: Code },
            { id: 'settings', label: 'Settings', icon: Settings }
          ].map((tab) => (
            <motion.button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-purple-600 text-white shadow-lg'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </motion.button>
          ))}
        </div>

        {/* Main Content Area */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="bg-slate-800/50 rounded-2xl border border-slate-700/50 p-8"
        >
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Status Card */}
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className="bg-gradient-to-br from-green-600/20 to-emerald-600/20 rounded-xl p-6 border border-green-500/30"
                >
                  <div className="flex items-center justify-between mb-4">
                    <Activity className="w-8 h-8 text-green-400" />
                    <span className="text-xs text-green-400 font-medium px-2 py-1 bg-green-500/20 rounded-full">
                      Active
                    </span>
                  </div>
                  <h3 className="text-white font-semibold text-lg mb-1">Agent Status</h3>
                  <p className="text-green-400 text-sm">Online and ready</p>
                </motion.div>

                {/* Tasks Completed */}
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className="bg-gradient-to-br from-blue-600/20 to-indigo-600/20 rounded-xl p-6 border border-blue-500/30"
                >
                  <div className="flex items-center justify-between mb-4">
                    <Zap className="w-8 h-8 text-blue-400" />
                    <span className="text-2xl font-bold text-white">0</span>
                  </div>
                  <h3 className="text-white font-semibold text-lg mb-1">Tasks Completed</h3>
                  <p className="text-blue-400 text-sm">Today's automation count</p>
                </motion.div>

                {/* Intelligence Level */}
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className="bg-gradient-to-br from-purple-600/20 to-pink-600/20 rounded-xl p-6 border border-purple-500/30"
                >
                  <div className="flex items-center justify-between mb-4">
                    <Brain className="w-8 h-8 text-purple-400" />
                    <span className="text-xs text-purple-400 font-medium px-2 py-1 bg-purple-500/20 rounded-full">
                      Advanced
                    </span>
                  </div>
                  <h3 className="text-white font-semibold text-lg mb-1">Intelligence</h3>
                  <p className="text-purple-400 text-sm">Multi-modal capabilities</p>
                </motion.div>
              </div>

              {/* Capabilities Section */}
              <div className="mt-8">
                <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-yellow-400" />
                  Agent Capabilities
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { title: 'Web Browsing', desc: 'Search and extract information from the internet', icon: Globe },
                    { title: 'Code Generation', desc: 'Write and debug code in multiple languages', icon: Code },
                    { title: 'Task Automation', desc: 'Execute complex workflows automatically', icon: Zap },
                    { title: 'Natural Language', desc: 'Understand and respond in conversational style', icon: MessageSquare }
                  ].map((capability, index) => (
                    <motion.div
                      key={capability.title}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className="flex items-start gap-4 p-4 bg-slate-700/30 rounded-lg border border-slate-600/50 hover:bg-slate-700/50 transition-colors"
                    >
                      <capability.icon className="w-5 h-5 text-purple-400 mt-1" />
                      <div>
                        <h3 className="text-white font-medium">{capability.title}</h3>
                        <p className="text-slate-400 text-sm mt-1">{capability.desc}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-8">
                <h2 className="text-xl font-semibold text-white mb-4">Quick Actions</h2>
                <div className="flex flex-wrap gap-3">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Start New Chat
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors"
                  >
                    <Zap className="w-4 h-4" />
                    Create Task
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors"
                  >
                    <Code className="w-4 h-4" />
                    View Workflows
                  </motion.button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tasks' && (
            <div className="text-center py-12">
              <Zap className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">No Active Tasks</h3>
              <p className="text-slate-400 mb-6">Create your first automated task to get started</p>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors inline-flex items-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Create New Task
              </motion.button>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="text-center py-12">
              <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">Agent Chat Interface</h3>
              <p className="text-slate-400 mb-6">Chat interface will be integrated here</p>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors inline-flex items-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Start Conversation
              </motion.button>
            </div>
          )}

          {activeTab === 'workflows' && (
            <div className="text-center py-12">
              <Code className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">Workflow Automation</h3>
              <p className="text-slate-400 mb-6">Design and manage automated workflows</p>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors inline-flex items-center gap-2"
              >
                <Code className="w-4 h-4" />
                Create Workflow
              </motion.button>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              <h3 className="text-xl font-semibold text-white mb-4">Agent Configuration</h3>
              <div className="space-y-4">
                <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-white font-medium">Model Selection</span>
                    <span className="text-slate-400 text-sm">GPT-4 Turbo</span>
                  </div>
                  <p className="text-slate-500 text-sm">Choose the AI model for agent operations</p>
                </div>
                <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-white font-medium">Response Style</span>
                    <span className="text-slate-400 text-sm">Professional</span>
                  </div>
                  <p className="text-slate-500 text-sm">Adjust how the agent communicates</p>
                </div>
                <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-white font-medium">Auto-execution</span>
                    <span className="text-slate-400 text-sm">Enabled</span>
                  </div>
                  <p className="text-slate-500 text-sm">Allow agent to execute tasks automatically</p>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </div>
    </DashboardLayout>
  );
}
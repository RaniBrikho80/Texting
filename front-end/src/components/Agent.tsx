import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Image, FileSpreadsheet, Layout, BarChart2, MoreHorizontal, Mic, Plus, Clock, ChevronRight, Lock, Sparkles, Edit3, FileText, Code, Globe, Presentation } from 'lucide-react';
import { DashboardLayout } from './DashboardLayout';
import { useAuth } from '../lib/auth';

export function Agent() {
  const [inputValue, setInputValue] = useState('');
  const { user } = useAuth();
  const firstName = user?.user_metadata?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'there';

  // Sample conversation history (for sidebar)
  const conversations = [
    { id: 1, title: 'How to Quickly Create a W...', time: '10/1', preview: 'Your website is ready to go!' },
    { id: 2, title: 'Next AI-Based SaaS Product I...', time: '9/30', preview: 'I have completed the competitive...' },
    { id: 3, title: 'How to Replicate Localcent...', time: '9/29', preview: 'I built your medical chatbot prototype...' },
    { id: 4, title: 'Printable PDF Template for...', time: '9/11', preview: 'Here is the formatted PDF document...' },
    { id: 5, title: 'Design Futuristic NFT Icons f...', time: '9/9', preview: 'Created five futuristic icon concepts...' },
    { id: 6, title: 'Invoice Request for Gatsby C...', time: '9/9', preview: 'Done! I\'ve updated the invoice with...' },
    { id: 7, title: 'Futuristic 3D Holographic Mo...', time: '9/9', preview: 'Perfect, I\'ve created an extended versi...' },
    { id: 8, title: 'How to Get the Lojiq Logo Fr...', time: '9/5', preview: 'I\'ve created 2 professional Lojiq logo...' },
    { id: 9, title: 'Junior Developer Guide: Mar...', time: '9/5', preview: 'Perfect! I\'ve compiled the junior leve...' },
    { id: 10, title: 'Create PDF with QR Code for...', time: '9/2', preview: 'Done! I\'ve created the A4 PDF with...' },
  ];

  return (
    <DashboardLayout>
      <div className="relative min-h-screen bg-gray-50">
        {/* Main Interface (Manus-style) */}
        <div className="flex h-screen">
          {/* Sidebar with Conversation History */}
          <div className="w-72 bg-white border-r border-gray-200 overflow-y-auto">
            <div className="p-4">
              <button className="w-full flex items-center justify-between px-4 py-3 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors">
                <span className="flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  New task
                </span>
                <span className="text-xs text-gray-400">Ctrl E</span>
              </button>
            </div>

            <div className="px-4 pb-2">
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Clock className="w-3 h-3" />
                <span className="font-medium">Recent</span>
              </div>
            </div>

            <div className="space-y-0.5">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  className="w-full text-left px-4 py-2.5 hover:bg-gray-50 transition-colors group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="text-sm font-medium text-gray-900 truncate">
                        {conv.title}
                      </div>
                      <div className="text-xs text-gray-500 truncate mt-0.5">
                        {conv.preview}
                      </div>
                    </div>
                    <span className="text-xs text-gray-400 flex-shrink-0">{conv.time}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Bottom section */}
            <div className="border-t border-gray-200 mt-4 p-4">
              <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg transition-colors">
                <Plus className="w-4 h-4" />
                <span>Share Lojiq with a friend</span>
              </button>
              <div className="text-xs text-gray-500 mt-3">
                Get 500 credits each
              </div>
            </div>
          </div>

          {/* Main Chat Area */}
          <div className="flex-1 flex flex-col items-center justify-center px-8">
            <div className="w-full max-w-3xl">
              {/* Greeting */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-8"
              >
                <h1 className="text-3xl font-normal text-gray-800 mb-2">
                  Hello {firstName}
                </h1>
                <p className="text-xl text-gray-600">What can I do for you?</p>
              </motion.div>

              {/* Input Area */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="relative"
              >
                <textarea
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Assign a task or ask anything"
                  className="w-full px-6 py-4 pr-14 text-gray-700 bg-white border border-gray-300 rounded-xl resize-none focus:outline-none focus:border-gray-400 transition-colors"
                  rows={3}
                  style={{ minHeight: '100px' }}
                />
                <button className="absolute right-4 bottom-4 p-2 text-gray-400 hover:text-gray-600 transition-colors">
                  <Mic className="w-5 h-5" />
                </button>
              </motion.div>

              {/* Action Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex items-center justify-center gap-3 mt-6"
              >
                {[
                  { icon: Image, label: 'Image' },
                  { icon: Presentation, label: 'Slides' },
                  { icon: Globe, label: 'Webpage' },
                  { icon: FileSpreadsheet, label: 'Spreadsheet' },
                  { icon: BarChart2, label: 'Visualization' },
                ].map((action) => (
                  <button
                    key={action.label}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <action.icon className="w-4 h-4" />
                    <span>{action.label}</span>
                  </button>
                ))}
                <button className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                  <MoreHorizontal className="w-4 h-4" />
                  <span>More</span>
                </button>
              </motion.div>

              {/* Explore Link */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-center mt-8"
              >
                <button className="inline-flex items-center gap-2 text-sm text-purple-600 hover:text-purple-700 transition-colors">
                  <span>Explore what's in Lojiq Plus</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </motion.div>
            </div>

            {/* Bottom Actions */}
            <div className="absolute bottom-6 right-6 flex items-center gap-3">
              <button className="text-gray-400 hover:text-gray-600 transition-colors">
                <Edit3 className="w-5 h-5" />
              </button>
              <select className="text-sm text-gray-600 bg-transparent border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:border-gray-400">
                <option>Quality</option>
                <option>Fast</option>
                <option>Balanced</option>
              </select>
            </div>
          </div>
        </div>

        {/* Coming Soon Overlay */}
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", duration: 0.5 }}
              className="bg-white rounded-2xl p-12 max-w-md w-full mx-4 shadow-2xl"
            >
              <div className="text-center">
                {/* Animated Icon */}
                <motion.div
                  className="inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-purple-500 to-pink-500 rounded-2xl mb-6"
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
                  <Sparkles className="w-12 h-12 text-white" />
                </motion.div>

                <h2 className="text-3xl font-bold text-gray-900 mb-3">
                  AI Agent Coming Soon
                </h2>
                
                <p className="text-gray-600 mb-8 leading-relaxed">
                  We're building something amazing! Our AI Agent powered by advanced language models will be available soon.
                </p>

                <div className="space-y-4">
                  <div className="flex items-center justify-center gap-3 text-left bg-gray-50 rounded-lg p-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-sm text-gray-700">Natural language task execution</span>
                  </div>
                  <div className="flex items-center justify-center gap-3 text-left bg-gray-50 rounded-lg p-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-sm text-gray-700">Web browsing & research capabilities</span>
                  </div>
                  <div className="flex items-center justify-center gap-3 text-left bg-gray-50 rounded-lg p-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-sm text-gray-700">Code generation & automation</span>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="mt-8 px-8 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-xl hover:shadow-lg transition-all duration-300"
                  onClick={() => window.history.back()}
                >
                  Go Back
                </motion.button>

                <p className="text-xs text-gray-500 mt-6">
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
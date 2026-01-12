import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, MoreVertical, Play, Pause, Trash2, Edit3, Eye } from 'lucide-react';

interface AIJourney {
  id: string;
  name: string;
  goal: string;
  status: 'draft' | 'active' | 'paused' | 'completed';
  stepsCount: number;
  leadsEnrolled: number;
  messagesDelivered: number;
  responseRate: number;
  createdAt: string;
}

export function AIJourneysManager() {
  const [journeys] = useState<AIJourney[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const filteredJourneys = useMemo(() => {
    if (!searchQuery) return journeys;
    return journeys.filter(j => 
      j.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.goal.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [journeys, searchQuery]);

  const particles = useMemo(() => 
    Array.from({ length: 20 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      duration: 4 + Math.random() * 3,
      delay: Math.random() * 5,
    }))
  , []);

  return (
    <div className="space-y-6">
      {/* Header with Search and Create */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-white">AI Journeys</h2>
          <p className="text-slate-400 text-sm mt-1">
            Create intelligent SMS conversations powered by AI
          </p>
        </div>
        
        <div className="flex gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search journeys..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-64 pl-10 pr-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/25 transition-all"
            />
          </div>
          
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setIsCreating(true)}
            className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium rounded-xl shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Journey
          </motion.button>
        </div>
      </div>

      {/* Content */}
      {filteredJourneys.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800/80 to-slate-900/80 border border-slate-700/50 p-12"
        >
          {/* Floating particles */}
          <div className="absolute inset-0 overflow-hidden">
            {particles.map((particle) => (
              <motion.div
                key={particle.id}
                className="absolute w-1 h-1 bg-orange-400/30 rounded-full"
                style={{ left: `${particle.left}%`, top: `${particle.top}%` }}
                animate={{ 
                  y: [0, -20, 0], 
                  opacity: [0.2, 0.6, 0.2],
                  scale: [1, 1.5, 1]
                }}
                transition={{
                  duration: particle.duration,
                  repeat: Infinity,
                  delay: particle.delay,
                  ease: "easeInOut"
                }}
              />
            ))}
          </div>

          <div className="relative z-10 text-center max-w-md mx-auto">
            {/* AI Brain Visualization */}
            <div className="relative w-24 h-24 mx-auto mb-6">
              <motion.div
                className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-500/20 to-amber-500/20"
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="absolute inset-2 rounded-full bg-gradient-to-br from-orange-500/30 to-amber-500/30"
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
              />
              <div className="absolute inset-4 rounded-full bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center">
                <svg className="w-8 h-8 text-orange-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 2a4 4 0 0 1 4 4v1a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z" />
                  <path d="M12 11v2" />
                  <path d="M8 14a4 4 0 0 0 8 0" />
                  <circle cx="9" cy="6" r="0.5" fill="currentColor" />
                  <circle cx="15" cy="6" r="0.5" fill="currentColor" />
                  <path d="M7 18c-1.5 0-3 .5-3 2s1.5 2 3 2h10c1.5 0 3-.5 3-2s-1.5-2-3-2" />
                  <path d="M12 14v4" />
                </svg>
              </div>
              
              {/* Orbiting dots */}
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="absolute w-2 h-2 bg-orange-400 rounded-full"
                  style={{ 
                    left: '50%', 
                    top: '50%',
                    marginLeft: -4,
                    marginTop: -4
                  }}
                  animate={{
                    x: [0, Math.cos((i * 120) * Math.PI / 180) * 40, 0],
                    y: [0, Math.sin((i * 120) * Math.PI / 180) * 40, 0],
                    opacity: [0.3, 1, 0.3]
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    delay: i * 0.5,
                    ease: "easeInOut"
                  }}
                />
              ))}
            </div>

            <h3 className="text-xl font-semibold text-white mb-2">
              No AI Journeys Yet
            </h3>
            <p className="text-slate-400 mb-6">
              Create your first AI-powered conversation journey. Tell the AI what you want to achieve, and it will craft personalized messages for each lead.
            </p>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium rounded-xl shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all"
            >
              Create Your First Journey
            </motion.button>

            {/* Feature highlights */}
            <div className="mt-8 grid grid-cols-3 gap-4 text-center">
              <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/30">
                <div className="text-orange-400 font-semibold text-lg">AI-Powered</div>
                <div className="text-slate-500 text-xs">Dynamic messages</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/30">
                <div className="text-orange-400 font-semibold text-lg">Contextual</div>
                <div className="text-slate-500 text-xs">Knows your leads</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/30">
                <div className="text-orange-400 font-semibold text-lg">Adaptive</div>
                <div className="text-slate-500 text-xs">Learns & improves</div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : (
        <div className="grid gap-4">
          {filteredJourneys.map((journey) => (
            <motion.div
              key={journey.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="group relative p-5 rounded-xl bg-slate-800/50 border border-slate-700/50 hover:border-orange-500/30 transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-white">{journey.name}</h3>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                      journey.status === 'active' ? 'bg-green-500/20 text-green-400' :
                      journey.status === 'paused' ? 'bg-yellow-500/20 text-yellow-400' :
                      journey.status === 'draft' ? 'bg-slate-500/20 text-slate-400' :
                      'bg-blue-500/20 text-blue-400'
                    }`}>
                      {journey.status.charAt(0).toUpperCase() + journey.status.slice(1)}
                    </span>
                  </div>
                  <p className="text-slate-400 text-sm mt-1">{journey.goal}</p>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <div className="text-white font-semibold">{journey.stepsCount}</div>
                    <div className="text-slate-500 text-xs">Steps</div>
                  </div>
                  <div className="text-center">
                    <div className="text-white font-semibold">{journey.leadsEnrolled}</div>
                    <div className="text-slate-500 text-xs">Enrolled</div>
                  </div>
                  <div className="text-center">
                    <div className="text-white font-semibold">{journey.responseRate}%</div>
                    <div className="text-slate-500 text-xs">Response</div>
                  </div>

                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="p-2 rounded-lg hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button className="p-2 rounded-lg hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {journey.status === 'active' ? (
                      <button className="p-2 rounded-lg hover:bg-yellow-500/20 text-slate-400 hover:text-yellow-400 transition-colors">
                        <Pause className="w-4 h-4" />
                      </button>
                    ) : (
                      <button className="p-2 rounded-lg hover:bg-green-500/20 text-slate-400 hover:text-green-400 transition-colors">
                        <Play className="w-4 h-4" />
                      </button>
                    )}
                    <button className="p-2 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button className="p-2 rounded-lg hover:bg-slate-700/50 text-slate-400 hover:text-white transition-colors">
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create Journey Modal Placeholder */}
      <AnimatePresence>
        {isCreating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setIsCreating(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-slate-900 border border-slate-700/50 rounded-2xl p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-2xl font-bold text-white mb-2">Create AI Journey</h2>
              <p className="text-slate-400 mb-6">
                Describe what you want to achieve, and our AI will create personalized conversations.
              </p>

              {/* Journey Goal */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Journey Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Mortgage Lead Follow-up"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    What's your goal?
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Describe what you want this journey to accomplish. For example: 'Follow up with leads who filled out our mortgage application. The goal is to schedule a call with our loan officer. Be friendly and professional, mention our competitive rates.'"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 transition-all resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Brand Voice
                  </label>
                  <select className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 transition-all">
                    <option value="professional">Professional</option>
                    <option value="friendly">Friendly</option>
                    <option value="casual">Casual</option>
                    <option value="formal">Formal</option>
                  </select>
                </div>

                <div className="pt-4 flex gap-3 justify-end">
                  <button
                    onClick={() => setIsCreating(false)}
                    className="px-5 py-2.5 text-slate-400 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium rounded-xl shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all"
                  >
                    Continue to Steps
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

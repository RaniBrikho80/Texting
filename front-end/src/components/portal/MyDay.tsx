import React, { useState } from 'react';
import { Calendar, Clock, Phone, CheckCircle, SunSnow as Snooze, ExternalLink, Plus, Filter, Sparkles, Target, Users, Zap } from 'lucide-react';
import { usePortalData } from '../../hooks/usePortalData';
import { AddTaskModal } from './AddTaskModal';
import { motion, AnimatePresence } from 'framer-motion';

export function MyDay() {
  const { tasks, leads, loading, error, completeTask, snoozeTask, addTask } = usePortalData();
  const [filterType, setFilterType] = useState<'all' | 'pending' | 'completed'>('all');
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Mouse tracking for parallax effects
  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Get today's tasks
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const todaysTasks = tasks.filter(task => {
    const taskDate = new Date(task.dueDate);
    taskDate.setHours(0, 0, 0, 0);
    return taskDate.getTime() === today.getTime();
  });

  const upcomingTasks = tasks.filter(task => {
    const taskDate = new Date(task.dueDate);
    return taskDate > today;
  });

  const filteredTodaysTasks = todaysTasks.filter(task => {
    if (filterType === 'pending') return !task.completed;
    if (filterType === 'completed') return task.completed;
    return true;
  });

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'border-l-red-500 bg-red-500/10';
      case 'medium': return 'border-l-amber-500 bg-amber-500/10';
      case 'low': return 'border-l-emerald-500 bg-emerald-500/10';
      default: return 'border-l-slate-500 bg-slate-500/10';
    }
  };

  const getTaskTypeIcon = (type: string) => {
    switch (type) {
      case 'call': return <Phone className="w-4 h-4" />;
      case 'email': return <ExternalLink className="w-4 h-4" />;
      case 'meeting': return <Calendar className="w-4 h-4" />;
      default: return <CheckCircle className="w-4 h-4" />;
    }
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getRelatedLead = (leadId?: string) => {
    return leadId ? leads.find(lead => lead.id === leadId) : null;
  };

  const handleAddTask = async (taskData: any) => {
    try {
      await addTask(taskData);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);
    } catch (error) {
      console.error('Error adding task:', error);
      // Could show error toast here
    }
  };

  const pageVariants = {
    initial: { 
      opacity: 0,
      y: 20,
      scale: 0.98
    },
    animate: { 
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    }
  };

  const cardVariants = {
    initial: { opacity: 0, y: 20, scale: 0.95 },
    animate: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  if (loading.tasks) {
    return (
      <motion.div 
        variants={pageVariants}
        initial="initial"
        animate="animate"
        className="h-full relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
      >
        {/* Floating particles background */}
        <div className="absolute inset-0 overflow-hidden">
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

        <div className="h-full flex items-center justify-center relative z-10">
          <div className="text-center">
            <motion.div 
              className="w-20 h-20 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                       rounded-3xl flex items-center justify-center mx-auto mb-6
                       shadow-[0_12px_32px_rgba(16,185,129,0.25)] border border-emerald-400/30"
              animate={{
                scale: [1, 1.05, 1],
                rotate: [0, 5, 0, -5, 0]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
            </motion.div>
            <h3 className="text-2xl font-bold text-white mb-2">Loading Tasks</h3>
            <p className="text-slate-300 font-medium">Fetching your daily activities...</p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (error.tasks) {
    return (
      <motion.div 
        variants={pageVariants}
        initial="initial"
        animate="animate"
        className="h-full relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
      >
        <div className="h-full flex items-center justify-center relative z-10">
          <div className="text-center">
            <p className="text-red-300 mb-4 text-lg font-medium">{error.tasks}</p>
            <motion.button
              onClick={() => window.location.reload()}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-6 py-3 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl 
                       hover:from-red-600 hover:to-red-700 transition-all duration-200 
                       shadow-lg hover:shadow-xl font-medium"
            >
              Retry
            </motion.button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      className="h-full relative overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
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

      <div className="h-full flex flex-col relative z-10">
        <div className="max-w-6xl mx-auto p-8 w-full">
          {/* Premium Header */}
          <motion.div 
            variants={cardVariants}
            className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 p-8 mb-8 rounded-3xl
                     shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                     hover:shadow-[0_16px_48px_rgba(139,92,246,0.3)]
                     transition-all duration-300"
          >
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-6">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-20 h-20 bg-gradient-to-br from-emerald-500 to-teal-600 
                               rounded-3xl flex items-center justify-center 
                               shadow-[0_12px_32px_rgba(16,185,129,0.25)]
                               hover:shadow-[0_16px_40px_rgba(16,185,129,0.35)]
                               transition-all duration-300">
                    <Calendar className="w-10 h-10 text-white" />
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
                    className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                             rounded-full flex items-center justify-center shadow-lg"
                  >
                    <Sparkles className="w-4 h-4 text-white" />
                  </motion.div>
                </motion.div>
                <div>
                  <motion.h1 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-4xl font-bold mb-2 leading-tight"
                    style={{
                      background: `linear-gradient(135deg, 
                        #ffffff 0%, 
                        #e0e7ff 25%, 
                        #c7d2fe 50%, 
                        #a5b4fc 75%, 
                        #8b5cf6 100%
                      )`,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text'
                    }}
                  >
                    My Day
                  </motion.h1>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="text-lg text-blue-100/80 font-light leading-relaxed"
                  >
                    Today's tasks and upcoming activities
                  </motion.p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as any)}
                  className="px-3 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm shadow-sm hover:border-gray-400 dark:hover:border-slate-500/60 transition-all duration-200"
                >
                  <option value="all" className="bg-white dark:bg-slate-700">All Tasks</option>
                  <option value="pending" className="bg-white dark:bg-slate-700">Pending</option>
                  <option value="completed" className="bg-white dark:bg-slate-700">Completed</option>
                </select>
                
                <motion.button
                  onClick={() => setShowAddTaskModal(true)}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 
                           text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl
                           transform hover:-translate-y-0.5 font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add Task
                </motion.button>
              </div>
            </div>

            {/* Daily stats */}
            <div className="grid grid-cols-3 gap-6">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm
                         hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-purple-600 
                               rounded-xl flex items-center justify-center shadow-lg
                               group-hover:scale-110 transition-transform duration-300">
                    <Target className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">{todaysTasks.length}</div>
                <div className="text-slate-400 font-medium">Total Tasks</div>
              </motion.div>
              
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6, duration: 0.5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm
                         hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 
                               rounded-xl flex items-center justify-center shadow-lg
                               group-hover:scale-110 transition-transform duration-300">
                    <CheckCircle className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-emerald-400 mb-2">{todaysTasks.filter(t => t.completed).length}</div>
                <div className="text-slate-400 font-medium">Completed</div>
              </motion.div>
              
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7, duration: 0.5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm
                         hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 
                               rounded-xl flex items-center justify-center shadow-lg
                               group-hover:scale-110 transition-transform duration-300">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-amber-400 mb-2">{todaysTasks.filter(t => !t.completed).length}</div>
                <div className="text-slate-400 font-medium">Remaining</div>
              </motion.div>
            </div>
          </motion.div>

          {/* Today's Tasks */}
          <motion.div 
            variants={cardVariants}
            className="mb-8"
          >
            <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-8
                          shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                          hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300">
              <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                             rounded-xl flex items-center justify-center border border-emerald-400/30">
                  <Calendar className="w-5 h-5 text-emerald-400" />
                </div>
                Today's Tasks
              </h2>
              
              <div className="space-y-3">
                {filteredTodaysTasks.length === 0 ? (
                  <div className="text-center py-12 bg-slate-700/30 rounded-xl border border-slate-600/50">
                    <Calendar className="w-16 h-16 text-slate-400 mx-auto mb-4" />
                    <h4 className="text-white font-medium mb-2">No tasks for today</h4>
                    <p className="text-slate-400 mb-4">All caught up! Create a new task to get started.</p>
                    <motion.button
                      onClick={() => setShowAddTaskModal(true)}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 
                               text-white rounded-lg transition-colors font-medium"
                    >
                      <Plus className="w-4 h-4" />
                      Add Task
                    </motion.button>
                  </div>
                ) : (
                  filteredTodaysTasks.map((task, index) => {
                    const relatedLead = getRelatedLead(task.leadId);
                    
                    return (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05, duration: 0.4 }}
                        whileHover={{ scale: 1.01, x: 4 }}
                        className={`bg-slate-700/50 backdrop-blur-xl rounded-xl border-l-4 ${getPriorityColor(task.priority)} 
                                   border border-slate-600/50 p-4 shadow-sm hover:shadow-lg
                                   hover:border-slate-500/50 transition-all duration-200`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 flex-1">
                            <button
                              onClick={() => completeTask(task.id).catch(console.error)}
                              className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                                task.completed
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-500 hover:border-emerald-400'
                              }`}
                            >
                              {task.completed && <CheckCircle className="w-3 h-3" />}
                            </button>
                            
                            <div className="flex items-center gap-2 text-slate-400">
                              {getTaskTypeIcon(task.type)}
                              <span className="text-sm">{task.type}</span>
                            </div>
                            
                            <div className="flex-1">
                              <h3 className={`font-medium ${task.completed ? 'text-slate-500 line-through' : 'text-white'}`}>
                                {task.title}
                              </h3>
                              {task.description && (
                                <p className="text-sm text-slate-400">{task.description}</p>
                              )}
                              {relatedLead && (
                                <p className="text-sm text-purple-400">
                                  Related to: {relatedLead.organizationName}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-sm text-slate-400">
                              {formatTime(task.dueDate)}
                            </span>
                            {!task.completed && (
                              <>
                                <motion.button
                                  onClick={() => snoozeTask(task.id).catch(console.error)}
                                  whileHover={{ scale: 1.1 }}
                                  whileTap={{ scale: 0.9 }}
                                  className="p-2 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-amber-500/20 transition-colors"
                                  title="Snooze to tomorrow"
                                >
                                  <Snooze className="w-4 h-4" />
                                </motion.button>
                                <motion.button
                                  onClick={() => completeTask(task.id).catch(console.error)}
                                  whileHover={{ scale: 1.1 }}
                                  whileTap={{ scale: 0.9 }}
                                  className="p-2 text-slate-400 hover:text-emerald-400 rounded-lg hover:bg-emerald-500/20 transition-colors"
                                  title="Mark complete"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </motion.button>
                              </>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>

          {/* Upcoming Tasks */}
          <motion.div
            variants={cardVariants}
          >
            <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-8
                          shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                          hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300">
              <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                             rounded-xl flex items-center justify-center border border-blue-400/30">
                  <Clock className="w-5 h-5 text-blue-400" />
                </div>
                Upcoming Tasks
              </h2>
              
              <div className="space-y-3">
                {upcomingTasks.length === 0 ? (
                  <div className="text-center py-12 bg-slate-700/30 rounded-xl border border-slate-600/50">
                    <Clock className="w-16 h-16 text-slate-400 mx-auto mb-4" />
                    <h4 className="text-white font-medium mb-2">No upcoming tasks</h4>
                    <p className="text-slate-400">Your schedule is clear ahead!</p>
                  </div>
                ) : (
                  upcomingTasks.slice(0, 5).map((task, index) => {
                    const relatedLead = getRelatedLead(task.leadId);
                    
                    return (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05, duration: 0.4 }}
                        whileHover={{ scale: 1.01, x: 4 }}
                        className="bg-slate-700/50 backdrop-blur-xl rounded-xl border border-slate-600/50 p-4 
                                 shadow-sm hover:shadow-lg hover:border-slate-500/50 transition-all duration-200"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 text-slate-400">
                              {getTaskTypeIcon(task.type)}
                              <span className="text-sm">{task.type}</span>
                            </div>
                            
                            <div>
                              <h3 className="font-medium text-white">{task.title}</h3>
                              {relatedLead && (
                                <p className="text-sm text-purple-400">
                                  {relatedLead.organizationName}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-sm text-slate-400">
                            {new Date(task.dueDate).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric'
                            })}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Add Task Modal */}
      <AddTaskModal
        isOpen={showAddTaskModal}
        onClose={() => setShowAddTaskModal(false)}
        onAddTask={handleAddTask}
        leads={leads}
        onSuccess={() => {}}
      />

      {/* Success Toast */}
      <AnimatePresence>
        {showSuccessToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="fixed bottom-8 left-8 right-8 mx-auto max-w-md z-[60]
                     bg-emerald-500/20 backdrop-blur-xl border border-emerald-400/50 
                     text-emerald-300 rounded-2xl p-6
                     shadow-[0_8px_32px_rgba(16,185,129,0.3)]"
          >
            <div className="flex items-center gap-3">
              <CheckCircle className="w-6 h-6" />
              <p className="font-medium">Task added successfully!</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
          transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
        }}
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.1, 0.3, 0.1]
        }}
        transition={{
          duration: 8,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
          transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
        }}
        animate={{
          scale: [1.2, 1, 1.2],
          opacity: [0.15, 0.25, 0.15]
        }}
        transition={{
          duration: 10,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
    </motion.div>
  );
}
import React, { useState, useRef, useEffect } from 'react';
import { X, User, Phone, Mail, Building, Calendar, Tag, FileText, CreditCard, MessageSquare, CheckSquare, Send, Smile, Paperclip, Plus, Loader2 } from 'lucide-react';
import { Lead, LeadStage } from '../../types/portal';
import { usePortalData } from '../../hooks/usePortalData';
import { SMSThread } from './SMSThread';
import { motion, AnimatePresence } from 'framer-motion';

const stages: { id: LeadStage; label: string }[] = [
  { id: 'lead', label: 'Lead' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'contract', label: 'Contract' },
  { id: 'onboarded', label: 'Onboarded' },
  { id: 'live', label: 'Live' }
];

interface LeadDrawerProps {
  lead: Lead | null;
  isOpen: boolean;
  onClose: () => void;
}

interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  dueDate?: string;
}

const mockTasks: TaskItem[] = [
  { id: '1', title: 'Send welcome email', completed: true },
  { id: '2', title: 'Schedule onboarding call', completed: false, dueDate: '2025-01-18' },
  { id: '3', title: 'Prepare custom demo', completed: false, dueDate: '2025-01-20' },
  { id: '4', title: 'Contract review', completed: false, dueDate: '2025-01-22' }
];

export function LeadDrawer({ lead, isOpen, onClose }: LeadDrawerProps) {
  const { moveLeadToStage, updateLeadNotes } = usePortalData();
  const [activeTab, setActiveTab] = useState<'overview' | 'comms' | 'tasks' | 'docs'>('overview');
  const [stage, setStage] = useState<LeadStage>(lead?.stage || 'lead');
  const [tasks, setTasks] = useState<TaskItem[]>(mockTasks);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isCallingAI, setIsCallingAI] = useState(false);
  const [callSummary, setCallSummary] = useState<string>('');
  const [notes, setNotes] = useState(lead?.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    if (lead) {
      setStage(lead.stage);
      setActiveTab('overview');
      setCallSummary('');
      setNotes(lead.notes || '');
    }
  }, [lead]);

  if (!isOpen || !lead) return null;

  const handleStageChange = (newStage: LeadStage) => {
    moveLeadToStage(lead.id, newStage)
      .then(() => setStage(newStage))
      .catch(error => {
        console.error('Failed to update stage:', error);
        // Reset to original stage on error
        setStage(lead.stage);
      });
  };

  const handleNotesUpdate = async () => {
    setSavingNotes(true);
    try {
      await updateLeadNotes(lead.id, notes);
    } catch (error) {
      console.error('Failed to update notes:', error);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleStartAICall = async () => {
    setIsCallingAI(true);
    
    // Simulate AI call
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const mockSummaries = [
      'Call completed successfully. Client expressed strong interest in our AI automation platform. Scheduled follow-up demo for next Tuesday at 2 PM. Key concerns: integration timeline and pricing structure.',
      'Productive conversation about their current pain points with customer service. Client is dealing with high call volume and looking for automation. Quoted enterprise package, awaiting decision.',
      'Client was impressed with our case studies. Discussed implementation timeline of 2-3 weeks. Requested custom proposal for their specific use case. Next step: technical requirements gathering.',
      'Great call! Client is ready to move forward. Discussed contract terms and implementation support. Sending contract for review. Expected signature within 5 business days.'
    ];
    
    setCallSummary(mockSummaries[Math.floor(Math.random() * mockSummaries.length)]);
    setIsCallingAI(false);
  };

  const addTask = () => {
    if (newTaskTitle.trim()) {
      const newTask: TaskItem = {
        id: Date.now().toString(),
        title: newTaskTitle,
        completed: false,
        dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0] // Tomorrow
      };
      setTasks([...tasks, newTask]);
      setNewTaskTitle('');
    }
  };

  const toggleTask = (taskId: string) => {
    setTasks(tasks.map(task => 
      task.id === taskId ? { ...task, completed: !task.completed } : task
    ));
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.3 }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.2 }
    }
  };

  const drawerVariants = {
    hidden: { x: '100%' },
    visible: { 
      x: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30
      }
    },
    exit: { 
      x: '100%',
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30
      }
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-end"
        onClick={onClose}
      >
        <motion.div
          variants={drawerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="w-full max-w-2xl h-full bg-white dark:bg-slate-900/95 backdrop-blur-xl border-l border-theme 
                   shadow-[0_32px_80px_rgba(0,0,0,0.4)] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="surface-card backdrop-blur-xl border-b border-theme p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 
                             flex items-center justify-center shadow-lg">
                  <Building className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-theme-primary">{lead.organizationName}</h2>
                  <p className="text-theme-secondary">{lead.contactName}</p>
                </div>
              </div>
              <motion.button
                onClick={onClose}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
              >
                <X className="w-6 h-6" />
              </motion.button>
            </div>

            {/* Stage selector */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-theme-secondary">Stage:</span>
              <select
                value={stage}
                onChange={(e) => handleStageChange(e.target.value as LeadStage)}
                className="px-3 py-1 border border-theme rounded-lg text-sm 
                         focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                         bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
              >
                {stages.map(s => (
                  <option key={s.id} value={s.id} className="bg-slate-700">{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-theme bg-gray-50 dark:bg-slate-800/30">
            <nav className="flex">
              {[
                { id: 'overview', label: 'Overview', icon: User },
                { id: 'comms', label: 'Comms', icon: MessageSquare },
                { id: 'tasks', label: 'Tasks', icon: CheckSquare },
                { id: 'docs', label: 'Docs & Billing', icon: FileText }
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex items-center gap-2 px-6 py-4 border-b-2 font-medium transition-colors ${
                      isActive
                        ? 'border-purple-400 text-purple-600 dark:text-purple-300 bg-purple-500/10'
                        : 'border-transparent text-theme-secondary hover:text-theme-primary hover:bg-gray-100 dark:hover:bg-slate-700/30'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-6 bg-gray-50 dark:bg-slate-800/20">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Contact Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Contact Name</label>
                    <input
                      type="text"
                      value={lead.contactName}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                               bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Email</label>
                    <input
                      type="email"
                      value={lead.email}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                               bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Phone</label>
                    <input
                      type="tel"
                      value={lead.phone}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                               bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Deal Value</label>
                    <input
                      type="text"
                      value={formatCurrency(lead.value)}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                               bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                      readOnly
                    />
                  </div>
                </div>

                {/* Additional Details */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Source</label>
                    <input
                      type="text"
                      value={lead.source}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                               bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                      readOnly
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Tags</label>
                    <div className="flex flex-wrap gap-2">
                      {lead.tags.map((tag, index) => (
                        <span key={index} className="px-3 py-1 bg-purple-500/20 text-purple-700 dark:text-purple-300 rounded-full text-sm border border-purple-400/50">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-theme-secondary mb-1">Notes</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      onBlur={handleNotesUpdate}
                      rows={4}
                      className="w-full px-3 py-2 border border-theme rounded-lg 
                               focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400 
                               disabled:bg-gray-100 dark:disabled:bg-slate-700/30 bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm"
                      placeholder="Add notes about this lead..."
                      disabled={savingNotes}
                    />
                    {savingNotes && (
                      <p className="text-sm text-theme-tertiary mt-1">Saving notes...</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'comms' && (
              <div className="space-y-6">
                {/* AI Call Section */}
                <div className="surface-card backdrop-blur-xl rounded-xl p-4 border border-theme">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-theme-primary">AI Call Assistant</h3>
                    <motion.button
                      onClick={handleStartAICall}
                      disabled={isCallingAI}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                               text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 
                               transition-colors disabled:opacity-50 shadow-lg hover:shadow-xl"
                    >
                      {isCallingAI ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Calling...
                        </>
                      ) : (
                        <>
                          <Phone className="w-4 h-4" />
                          Start AI Call
                        </>
                      )}
                    </motion.button>
                  </div>
                  
                  {callSummary && (
                    <div className="bg-gray-100 dark:bg-slate-700/50 rounded-lg p-4 border border-theme">
                      <h4 className="font-medium text-theme-primary mb-2">Call Summary</h4>
                      <p className="text-theme-secondary text-sm leading-relaxed">{callSummary}</p>
                    </div>
                  )}
                </div>

                {/* SMS Thread */}
                <SMSThread leadId={lead.id} />
              </div>
            )}

            {activeTab === 'tasks' && (
              <div className="space-y-6">
                {/* Add new task */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add a new task..."
                    className="flex-1 px-3 py-2 border border-theme rounded-lg 
                             focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                             bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm"
                    onKeyPress={(e) => e.key === 'Enter' && addTask()}
                  />
                  <motion.button
                    onClick={addTask}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                             text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 
                             transition-colors shadow-lg hover:shadow-xl"
                  >
                    <Plus className="w-4 h-4" />
                  </motion.button>
                </div>

                {/* Task list */}
                <div className="space-y-3">
                  {tasks.map((task) => (
                    <motion.div
                      key={task.id}
                      whileHover={{ scale: 1.01, x: 4 }}
                      className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                        task.completed 
                          ? 'bg-emerald-500/10 border-emerald-400/50' 
                          : 'bg-slate-700/50 border-slate-600/50 hover:bg-slate-700/70'
                      }`}
                    >
                      <button
                        onClick={() => toggleTask(task.id)}
                        className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                          task.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-500 hover:border-purple-400'
                        }`}
                      >
                        {task.completed && <CheckSquare className="w-3 h-3" />}
                      </button>
                      <div className="flex-1">
                        <p className={`font-medium ${task.completed ? 'text-gray-500 dark:text-slate-500 line-through' : 'text-theme-primary'}`}>
                          {task.title}
                        </p>
                        {task.dueDate && (
                          <p className="text-sm text-theme-tertiary">
                            Due: {new Date(task.dueDate).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'docs' && (
              <div className="space-y-6">
                {/* File Upload */}
                <div>
                  <h3 className="font-semibold text-theme-primary mb-3">Documents</h3>
                  <div className="border-2 border-dashed border-theme rounded-lg p-8 text-center 
                               hover:border-purple-400/50 transition-colors bg-gray-50 dark:bg-slate-700/30">
                    <FileText className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
                    <p className="text-theme-secondary mb-2">Drop files here or click to upload</p>
                    <p className="text-sm text-theme-tertiary">Supports PDF, DOC, PNG, JPG</p>
                  </div>
                </div>

                {/* Billing Info */}
                <div>
                  <h3 className="font-semibold text-theme-primary mb-3">Billing Information</h3>
                  <div className="bg-gray-100 dark:bg-slate-700/50 rounded-lg p-4 border border-theme">
                    <div className="flex items-center gap-3 mb-3">
                      <CreditCard className="w-5 h-5 text-theme-tertiary" />
                      <span className="font-medium text-theme-primary">Stripe Integration</span>
                    </div>
                    <div className="space-y-2 text-sm text-theme-secondary">
                      <p>Customer ID: cus_placeholder123</p>
                      <p>Subscription: Enterprise Plan</p>
                      <p>Monthly Value: {formatCurrency(lead.value)}</p>
                      <p>Next Billing: January 30, 2025</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
import React, { useState, useEffect } from 'react';
import { X, Calendar, User, Flag, CheckCircle2 } from 'lucide-react';
import { Lead, Task } from '../../types/portal';
import { motion, AnimatePresence } from 'framer-motion';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTask: (task: Omit<Task, 'id' | 'completed'>) => void;
  leads: Lead[];
  onSuccess: () => void;
}

const priorityOptions = [
  { value: 'low', label: 'Low', color: 'text-green-400' },
  { value: 'medium', label: 'Normal', color: 'text-yellow-400' },
  { value: 'high', label: 'High', color: 'text-red-400' }
];

const taskTypes = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'follow-up', label: 'Follow-up' },
  { value: 'other', label: 'Other' }
];

const mockUsers = [
  { id: '1', name: 'Sarah Johnson' },
  { id: '2', name: 'Mike Davis' },
  { id: '3', name: 'Alex Smith' }
];

export function AddTaskModal({ isOpen, onClose, onAddTask, leads, onSuccess }: AddTaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [assigneeId, setAssigneeId] = useState('1');
  const [leadId, setLeadId] = useState('');
  const [taskType, setTaskType] = useState<'call' | 'email' | 'meeting' | 'follow-up' | 'other'>('call');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  // Set default due date to today at 5 PM
  useEffect(() => {
    if (isOpen) {
      const today = new Date();
      today.setHours(17, 0, 0, 0);
      setDueDate(today.toISOString().slice(0, 16));
    }
  }, [isOpen]);

  const validateForm = () => {
    const newErrors: { [key: string]: string } = {};

    if (!title.trim()) {
      newErrors.title = 'Title is required';
    } else if (title.length > 60) {
      newErrors.title = 'Title must be 60 characters or less';
    }

    if (!dueDate) {
      newErrors.dueDate = 'Due date is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    const newTask = {
      title,
      description: description || undefined,
      dueDate,
      priority,
      leadId: leadId || undefined,
      type: taskType
    };

    onAddTask(newTask);
    onSuccess();
    handleClose();
  };

  const handleClose = () => {
    setTitle('');
    setDescription('');
    setDueDate('');
    setPriority('medium');
    setAssigneeId('1');
    setLeadId('');
    setTaskType('call');
    setErrors({});
    onClose();
  };

  const selectedLead = leads.find(lead => lead.id === leadId);

  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.3, ease: "easeOut" }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const modalVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.95,
      y: 40
    },
    visible: { 
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 40,
      transition: { duration: 0.3, ease: "easeIn" }
    }
  };

  const formFieldVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" }
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={handleClose}
      >
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-white dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-theme
                   w-full max-w-md shadow-[0_32px_80px_rgba(0,0,0,0.4)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Enhanced Header */}
          <motion.div 
            variants={formFieldVariants}
            className="p-6 border-b border-theme bg-gray-50 dark:bg-slate-800/30 backdrop-blur-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 
                             rounded-xl flex items-center justify-center shadow-lg">
                  <Calendar className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-theme-primary">Add New Task</h2>
                  <p className="text-sm text-theme-secondary">Create a task for your pipeline</p>
                </div>
              </div>
              <motion.button
                onClick={handleClose}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>
          </motion.div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-white dark:bg-slate-800/20">
            <motion.div 
              variants={formFieldVariants}
              className="space-y-4"
            >
              {/* Title */}
              <div>
                <label htmlFor="title" className="block text-sm font-medium text-theme-secondary mb-1">
                  Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400 ${
                    errors.title ? 'border-red-400/50 bg-red-500/10' : 'border-theme'
                  } bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm`}
                  placeholder="Enter task title..."
                  maxLength={60}
                  autoFocus
                />
                {errors.title && (
                  <p className="mt-1 text-sm text-red-400">{errors.title}</p>
                )}
                <p className="mt-1 text-xs text-theme-tertiary">{title.length}/60 characters</p>
              </div>

              {/* Description */}
              <div>
                <label htmlFor="description" className="block text-sm font-medium text-theme-secondary mb-1">
                  Description
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm resize-none"
                  placeholder="Add a description..."
                  rows={description.split('\n').length > 4 ? 4 : Math.max(1, description.split('\n').length)}
                  style={{ minHeight: '38px', maxHeight: '96px' }}
                />
              </div>

              {/* Due Date & Time */}
              <div>
                <label htmlFor="dueDate" className="block text-sm font-medium text-theme-secondary mb-1">
                  Due Date & Time <span className="text-red-400">*</span>
                </label>
                <input
                  type="datetime-local"
                  id="dueDate"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400 ${
                    errors.dueDate ? 'border-red-400/50 bg-red-500/10' : 'border-theme'
                  } bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm`}
                />
                {errors.dueDate && (
                  <p className="mt-1 text-sm text-red-400">{errors.dueDate}</p>
                )}
              </div>

              {/* Priority */}
              <div>
                <label className="block text-sm font-medium text-theme-secondary mb-2">Priority</label>
                <div className="flex gap-4">
                  {priorityOptions.map((option) => (
                    <label key={option.value} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="priority"
                        value={option.value}
                        checked={priority === option.value}
                        onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                        className="text-purple-400 focus:ring-purple-400/20"
                      />
                      <span className={`text-sm font-medium ${option.color}`}>
                        {option.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Task Type */}
              <div>
                <label htmlFor="taskType" className="block text-sm font-medium text-theme-secondary mb-1">
                  Type
                </label>
                <select
                  id="taskType"
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value as any)}
                  className="w-full px-3 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                >
                  {taskTypes.map((type) => (
                    <option key={type.value} value={type.value} className="bg-slate-700">
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Assignee */}
              <div>
                <label htmlFor="assignee" className="block text-sm font-medium text-theme-secondary mb-1">
                  Assignee
                </label>
                <select
                  id="assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                >
                  {mockUsers.map((user) => (
                    <option key={user.id} value={user.id} className="bg-slate-700">
                      {user.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Lead Link */}
              <div>
                <label htmlFor="leadId" className="block text-sm font-medium text-theme-secondary mb-1">
                  Link to Lead (Optional)
                </label>
                <select
                  id="leadId"
                  value={leadId}
                  onChange={(e) => setLeadId(e.target.value)}
                  className="w-full px-3 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm"
                >
                  <option value="" className="bg-white dark:bg-slate-700">No lead linked</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id} className="bg-white dark:bg-slate-700">
                      {lead.organizationName} - {lead.stage}
                    </option>
                  ))}
                </select>
                {selectedLead && (
                  <div className="mt-2 p-2 bg-purple-500/20 rounded-lg border border-purple-400/50">
                    <p className="text-sm text-purple-700 dark:text-purple-300">
                      <CheckCircle2 className="w-4 h-4 inline mr-1" />
                      Task will appear on '{selectedLead.organizationName}' lead
                    </p>
                  </div>
                )}
              </div>

              {/* Buttons */}
              <div className="flex justify-end gap-3 pt-4">
                <motion.button
                  type="button"
                  onClick={handleClose}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-4 py-2 text-theme-secondary bg-gray-100 dark:bg-slate-700/50 hover:bg-gray-200 dark:hover:bg-slate-600/50 
                           border border-theme rounded-lg transition-all duration-200 font-medium"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white 
                           rounded-lg hover:from-purple-700 hover:to-indigo-700 transition-all duration-200 
                           shadow-lg hover:shadow-xl font-medium"
                >
                  Save Task
                </motion.button>
              </div>
            </motion.div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
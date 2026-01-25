import React, { useState, useEffect } from 'react';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { Phone, Mail, CheckCircle, Plus, Filter, Search, MoreVertical, GitBranch, Sparkles, Users, Target, Calendar } from 'lucide-react';
import { Lead, LeadStage } from '../../types/portal';
import { usePortalData } from '../../hooks/usePortalData';
import { LeadDrawer } from './LeadDrawer';
import { CreateLeadModal } from './CreateLeadModal';
import { motion, AnimatePresence } from 'framer-motion';

const stages: { id: LeadStage; label: string; color: string; bgColor: string }[] = [
  { id: 'lead', label: 'Lead', color: 'text-slate-300', bgColor: 'bg-slate-700/50' },
  { id: 'qualified', label: 'Qualified', color: 'text-blue-300', bgColor: 'bg-blue-500/20' },
  { id: 'proposal', label: 'Proposal', color: 'text-amber-300', bgColor: 'bg-amber-500/20' },
  { id: 'contract', label: 'Contract', color: 'text-orange-300', bgColor: 'bg-orange-500/20' },
  { id: 'onboarded', label: 'Onboarded', color: 'text-purple-300', bgColor: 'bg-purple-500/20' },
  { id: 'live', label: 'Live', color: 'text-emerald-300', bgColor: 'bg-emerald-500/20' }
];

interface LeadCardProps {
  lead: Lead;
  onCardClick: (lead: Lead) => void;
  unreadCount?: number;
}

function LeadCard({ lead, onCardClick, unreadCount = 0 }: LeadCardProps) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'lead',
    item: { id: lead.id, stage: lead.stage },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'border-l-red-400';
      case 'medium': return 'border-l-amber-400';
      case 'low': return 'border-l-emerald-400';
      default: return 'border-l-slate-400';
    }
  };

  const formatValue = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  };

  return (
    <motion.div
      ref={drag}
      onClick={() => onCardClick(lead)}
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={`relative bg-slate-800/50 backdrop-blur-xl p-5 rounded-xl border-l-4 ${getPriorityColor(lead.priority)} 
                 border border-slate-700/50 shadow-[0_8px_24px_rgba(0,0,0,0.3)] 
                 hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] hover:border-slate-600/50 
                 cursor-pointer transition-all duration-300 transform
                 ${isDragging ? 'opacity-50 rotate-2' : ''}`}
    >
      {/* Unread message indicator */}
      {unreadCount > 0 && (
        <motion.div 
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute -top-2 -right-2 w-6 h-6 bg-gradient-to-r from-purple-500 to-purple-600 
                   text-white text-xs rounded-full flex items-center justify-center font-bold shadow-lg"
        >
          {unreadCount}
        </motion.div>
      )}

      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3">
              <span className="text-lg font-bold text-white">{lead.organizationName}</span>
            </div>
            <div className="text-sm text-slate-300 mt-1 font-medium">{lead.contactName}</div>
          </div>
          <button className="p-1 text-slate-400 hover:text-slate-300 rounded transition-colors">
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Value and stage */}
        <div className="flex items-center justify-between">
          <span className="text-xl font-bold text-emerald-400">{formatValue(lead.value)}</span>
          <span className={`px-3 py-1 text-xs font-medium rounded-full border ${
            stages.find(s => s.id === lead.stage)?.bgColor
          } ${stages.find(s => s.id === lead.stage)?.color} border-slate-600/50`}>
            {stages.find(s => s.id === lead.stage)?.label}
          </span>
        </div>

        {/* Last contact */}
        <div className="text-xs text-slate-400 font-medium">
          Last contact: {formatDate(lead.lastContact)}
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          {lead.tags.slice(0, 2).map((tag, index) => (
            <span key={index} className="px-2 py-1 text-xs bg-slate-700/50 text-slate-300 rounded-lg border border-slate-600/50">
              {tag}
            </span>
          ))}
          {lead.tags.length > 2 && (
            <span className="px-2 py-1 text-xs bg-slate-700/50 text-slate-300 rounded-lg border border-slate-600/50">
              +{lead.tags.length - 2}
            </span>
          )}
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pt-3 border-t border-slate-600/50">
          <motion.button 
            onClick={(e) => e.stopPropagation()}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="flex items-center gap-1 px-3 py-2 text-xs bg-blue-500/20 text-blue-300 
                     hover:bg-blue-500/30 border border-blue-400/50 rounded-lg transition-all duration-200"
            title="AI Call"
          >
            <Phone className="w-3 h-3" />
            Call
          </motion.button>
          <motion.button 
            onClick={(e) => e.stopPropagation()}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="flex items-center gap-1 px-3 py-2 text-xs bg-emerald-500/20 text-emerald-300 
                     hover:bg-emerald-500/30 border border-emerald-400/50 rounded-lg transition-all duration-200"
            title="SMS"
          >
            <Mail className="w-3 h-3" />
            SMS
          </motion.button>
          <motion.button 
            onClick={(e) => e.stopPropagation()}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="flex items-center gap-1 px-3 py-2 text-xs bg-purple-500/20 text-purple-300 
                     hover:bg-purple-500/30 border border-purple-400/50 rounded-lg transition-all duration-200"
            title="Complete Task"
          >
            <CheckCircle className="w-3 h-3" />
            Task
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

interface KanbanColumnProps {
  stage: { id: LeadStage; label: string; color: string; bgColor: string };
  leads: Lead[];
  onCardClick: (lead: Lead) => void;
  unreadCounts: { [leadId: string]: number };
  onDrop: (leadId: string, newStage: LeadStage) => void;
  onAddLead: (stage: LeadStage) => void;
}

function KanbanColumn({ stage, leads, onCardClick, unreadCounts, onDrop, onAddLead }: KanbanColumnProps) {
  const [{ isOver }, drop] = useDrop(() => ({
    accept: 'lead',
    drop: (item: { id: string; stage: LeadStage }) => {
      if (item.stage !== stage.id) {
        onDrop(item.id, stage.id);
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  const stageLeads = leads.filter(lead => lead.stage === stage.id);
  const totalValue = stageLeads.reduce((sum, lead) => sum + lead.value, 0);

  const formatValue = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  return (
    <div
      ref={drop}
      className={`min-w-[320px] bg-slate-800/50 backdrop-blur-xl rounded-2xl p-4 
                border border-slate-700/50 shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300 ${
        isOver ? 'bg-purple-500/20 border-purple-400/50 border-dashed' : ''
      }`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className={`px-4 py-2 text-sm font-bold rounded-full border ${stage.bgColor} ${stage.color} border-slate-600/50`}>
            {stage.label}
          </span>
          <span className="text-sm text-slate-400 font-medium">({stageLeads.length})</span>
        </div>
        <motion.button 
          onClick={() => onAddLead(stage.id)}
          whileHover={{ scale: 1.1, rotate: 90 }}
          whileTap={{ scale: 0.9 }}
          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
        >
          <Plus className="w-4 h-4" />
        </motion.button>
      </div>

      {/* Value summary */}
      <div className="text-sm text-slate-300 mb-4 font-medium bg-slate-700/30 rounded-lg px-3 py-2 border border-slate-600/50">
        Total: {formatValue(totalValue)}
      </div>

      {/* Cards */}
      <div className="space-y-3 max-h-[calc(100vh-280px)] overflow-y-auto">
        <AnimatePresence>
          {stageLeads.map((lead, index) => (
            <motion.div
              key={lead.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ delay: index * 0.1 }}
            >
              <LeadCard
                lead={lead}
                onCardClick={onCardClick}
                unreadCount={unreadCounts[lead.id] || 0}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        
        {stageLeads.length === 0 && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-8 text-slate-400"
          >
            <GitBranch className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm font-medium">No leads in this stage</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}

export function Pipeline() {
  const { leads, loading, error, moveLeadToStage, fetchLeads } = usePortalData();
  const { createLead } = usePortalData();
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createModalStage, setCreateModalStage] = useState<LeadStage>('lead');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStage, setFilterStage] = useState<LeadStage | 'all'>('all');
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Handle search and filtering
  useEffect(() => {
    const params: any = {};
    if (searchQuery) params.search = searchQuery;
    if (filterStage !== 'all') params.stage = filterStage;
    
    fetchLeads(params);
  }, [searchQuery, filterStage, fetchLeads]);

  const handleCardClick = (lead: Lead) => {
    setSelectedLead(lead);
  };

  const handleDrop = (leadId: string, newStage: LeadStage) => {
    moveLeadToStage(leadId, newStage).catch(error => {
      console.error('Failed to move lead:', error);
    });
  };

  const handleAddLead = (stage: LeadStage) => {
    setCreateModalStage(stage);
    setShowCreateModal(true);
  };

  const handleCreateLead = async (leadData: any) => {
    try {
      await createLead(leadData);
    } catch (error) {
      console.error('Failed to create lead:', error);
      throw error;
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
    },
    exit: {
      opacity: 0,
      y: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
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

  if (loading.leads) {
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
              className="w-20 h-20 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                       rounded-3xl flex items-center justify-center mx-auto mb-6
                       shadow-[0_12px_32px_rgba(147,51,234,0.25)] border border-purple-400/30"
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
              <div className="w-8 h-8 border-4 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
            </motion.div>
            <h3 className="text-2xl font-bold text-white mb-2">Loading Pipeline</h3>
            <p className="text-slate-300 font-medium">Fetching your client success data...</p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (error.leads) {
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
            <p className="text-red-300 mb-4 text-lg font-medium">{error.leads}</p>
            <motion.button
              onClick={() => fetchLeads()}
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
    <DndProvider backend={HTML5Backend}>
      <motion.div 
        variants={pageVariants}
        initial="initial"
        animate="animate"
        className="h-full flex flex-col relative overflow-hidden"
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

        {/* Premium Header */}
        <motion.div 
          variants={cardVariants}
          className="bg-slate-800/50 backdrop-blur-xl border-b border-slate-700/50 p-8 relative z-10
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-6">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                className="relative"
              >
                <div className="w-20 h-20 bg-gradient-to-br from-purple-500 to-indigo-600 
                             rounded-3xl flex items-center justify-center 
                             shadow-[0_12px_32px_rgba(147,51,234,0.25)]
                             hover:shadow-[0_16px_40px_rgba(147,51,234,0.35)]
                             transition-all duration-300">
                  <GitBranch className="w-10 h-10 text-white" />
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
                  Sales Pipeline
                </motion.h1>
                <motion.p 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.4 }}
                  className="text-lg text-blue-100/80 font-light leading-relaxed"
                >
                  Manage your client success pipeline
                </motion.p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-tertiary" />
                <input
                  type="text"
                  placeholder="Search leads..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-4 py-3 border border-theme rounded-xl 
                           focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                           bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm
                           shadow-sm hover:border-gray-400 dark:hover:border-slate-500/60 transition-all duration-200"
                />
              </div>
              
              <select
                value={filterStage}
                onChange={(e) => setFilterStage(e.target.value as LeadStage | 'all')}
                className="px-3 py-3 border border-theme rounded-xl 
                         focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400
                         bg-white dark:bg-slate-700/50 text-theme-primary backdrop-blur-sm
                         shadow-sm hover:border-gray-400 dark:hover:border-slate-500/60 transition-all duration-200"
              >
                <option value="all" className="bg-white dark:bg-slate-700">All Stages</option>
                {stages.map(stage => (
                  <option key={stage.id} value={stage.id} className="bg-white dark:bg-slate-700">{stage.label}</option>
                ))}
              </select>
              
              <motion.button 
                whileHover={{ scale: 1.05, rotate: 5 }}
                whileTap={{ scale: 0.95 }}
                className="p-3 text-slate-400 hover:text-white border border-slate-600/50 
                         rounded-xl hover:bg-slate-700/50 hover:border-slate-500/60 
                         transition-all duration-200 shadow-sm"
              >
                <Filter className="w-4 h-4" />
              </motion.button>
            </div>
          </div>

          {/* Enhanced Pipeline Stats */}
          <motion.div 
            variants={cardVariants}
            className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50"
          >
            <div className="grid grid-cols-6 gap-6">
              {stages.map((stage, index) => {
                const stageLeads = leads.filter(lead => lead.stage === stage.id);
                const stageValue = stageLeads.reduce((sum, lead) => sum + lead.value, 0);
                
                return (
                  <motion.div 
                    key={stage.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 + 0.3 }}
                    className="text-center p-4 rounded-xl bg-slate-800/50 border border-slate-600/50
                             hover:bg-slate-700/50 hover:border-slate-500/50 transition-all duration-300"
                  >
                    <div className="text-2xl font-bold text-white mb-1">{stageLeads.length}</div>
                    <div className="text-sm text-slate-300 font-medium mb-1">{stage.label}</div>
                    <div className="text-xs text-slate-400 font-medium">
                      ${(stageValue / 1000).toFixed(0)}k
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>

        {/* Kanban Board */}
        <div className="flex-1 overflow-hidden relative z-10">
          <div className="h-full flex gap-4 p-8 overflow-x-auto">
            {stages.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                leads={leads}
                onCardClick={handleCardClick}
                unreadCounts={{}}
                onDrop={handleDrop}
                onAddLead={handleAddLead}
              />
            ))}
          </div>
        </div>

        {/* Lead Drawer */}
        <LeadDrawer
          lead={selectedLead}
          isOpen={!!selectedLead}
          onClose={() => setSelectedLead(null)}
        />

        {/* Create Lead Modal */}
        <CreateLeadModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onCreateLead={handleCreateLead}
          initialStage={createModalStage}
        />
      </motion.div>
    </DndProvider>
  );
}
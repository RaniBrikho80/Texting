import { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Zap, Settings, Shield, CheckCircle, Lock } from 'lucide-react';
import { motion } from 'framer-motion';
import { DashboardLayout } from '../components/DashboardLayout';
import { DripCampaignsManager } from '../components/texting/DripCampaignsManager';
import { TextingConversationsPanel } from '../components/texting/TextingConversationsPanel';
import { A2PComplianceWizard } from '../components/texting/A2PComplianceWizard';
import { DNCManagementPanel } from '../components/texting/DNCManagementPanel';
import { DripApprovalQueue } from '../components/texting/DripApprovalQueue';
import { useOrganization } from '../lib/context';

type Tab = 'campaigns' | 'conversations' | 'approvals' | 'dnc' | 'settings';

export function TextingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { features } = useOrganization();
  const [activeTab, setActiveTab] = useState<Tab>('campaigns');

  // Feature gate: Redirect if AI Texting is not enabled
  // Wait for features to load before checking to avoid race condition
  useEffect(() => {
    if (features !== undefined && !features.includes('ai_texting_beta')) {
      navigate('/transfers', { replace: true });
    }
  }, [features, navigate]);

  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/texting/campaigns')) {
      setActiveTab('campaigns');
    } else if (path.includes('/texting/conversations')) {
      setActiveTab('conversations');
    } else if (path.includes('/texting/approvals')) {
      setActiveTab('approvals');
    } else if (path.includes('/texting/dnc')) {
      setActiveTab('dnc');
    } else if (path.includes('/texting/settings')) {
      setActiveTab('settings');
    }
  }, [location.pathname]);

  const pageVariants = {
    initial: { opacity: 0, x: 20, scale: 0.98 },
    animate: { 
      opacity: 1, 
      x: 0, 
      scale: 1,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    },
    exit: { opacity: 0, x: -20, scale: 0.98, transition: { duration: 0.3 } }
  };

  const particles = useMemo(() => 
    Array.from({ length: 30 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      duration: 6 + Math.random() * 4,
      delay: Math.random() * 8,
    }))
  , []);

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `,
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
            style={{ left: `${particle.left}%`, top: `${particle.top}%` }}
            animate={{ y: [0, -30, 0], opacity: [0.1, 0.6, 0.1], scale: [1, 2, 1] }}
            transition={{
              duration: particle.duration,
              repeat: Infinity,
              delay: particle.delay,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      <DashboardLayout>
        <div className="px-6 py-10 lg:pl-28 relative z-10">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-3xl font-bold text-white mb-2">AI Texting</h1>
              <p className="text-slate-300">Automate and manage text message campaigns with AI</p>
            </div>

            {/* Tab Navigation */}
            <div className="mb-6 border-b border-slate-700/40">
              <nav className="flex space-x-8">
                <button
                  onClick={() => navigate('/texting/campaigns')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'campaigns'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Zap className="w-4 h-4 inline mr-2" />
                  Drip Campaigns
                </button>
                <button
                  onClick={() => navigate('/texting/conversations')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'conversations'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 inline mr-2" />
                  Conversations
                </button>
                <button
                  onClick={() => navigate('/texting/approvals')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'approvals'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <CheckCircle className="w-4 h-4 inline mr-2" />
                  Drip Approvals
                </button>
                <button
                  onClick={() => navigate('/texting/dnc')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'dnc'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Shield className="w-4 h-4 inline mr-2" />
                  DNC List
                </button>
                <button
                  onClick={() => navigate('/texting/settings')}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'settings'
                      ? 'border-blue-400 text-blue-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Settings className="w-4 h-4 inline mr-2" />
                  Settings
                </button>
              </nav>
            </div>

            {/* Tab Content */}
            <div>
              {activeTab === 'campaigns' && <DripCampaignsManager />}
              {activeTab === 'conversations' && <TextingConversationsPanel />}
              {activeTab === 'approvals' && <DripApprovalQueue />}
              {activeTab === 'dnc' && <DNCManagementPanel />}
              {activeTab === 'settings' && <A2PComplianceWizard />}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </motion.div>
  );
}

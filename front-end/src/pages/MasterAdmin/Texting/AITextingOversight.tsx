import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, FileText, Shield } from 'lucide-react';
import { DripApprovalQueue } from '../../../components/texting/DripApprovalQueue';

type Tab = 'approvals' | 'templates' | 'compliance';

export default function AITextingOversight() {
  const [activeTab, setActiveTab] = useState<Tab>('approvals');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white mb-2">AI Texting Oversight</h1>
        <p className="text-slate-300">Manage drip campaign approvals, templates, and compliance across all organizations</p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-slate-700/40">
        <nav className="flex space-x-8">
          <button
            onClick={() => setActiveTab('approvals')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'approvals'
                ? 'border-purple-400 text-purple-400'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
            }`}
          >
            <CheckCircle className="w-4 h-4 inline mr-2" />
            Drip Approvals Queue
          </button>
          <button
            onClick={() => setActiveTab('templates')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'templates'
                ? 'border-purple-400 text-purple-400'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
            }`}
          >
            <FileText className="w-4 h-4 inline mr-2" />
            Template Library
          </button>
          <button
            onClick={() => setActiveTab('compliance')}
            className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'compliance'
                ? 'border-purple-400 text-purple-400'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
            }`}
          >
            <Shield className="w-4 h-4 inline mr-2" />
            Compliance Dashboard
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {activeTab === 'approvals' && <DripApprovalQueue />}
        {activeTab === 'templates' && <TemplateLibraryPlaceholder />}
        {activeTab === 'compliance' && <ComplianceDashboardPlaceholder />}
      </motion.div>
    </div>
  );
}

function TemplateLibraryPlaceholder() {
  return (
    <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/40 rounded-2xl p-12">
      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-purple-500/10 rounded-2xl mb-4">
          <FileText className="w-8 h-8 text-purple-400" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-3">Template Library</h3>
        <p className="text-slate-400 mb-6">
          Create and manage reusable SMS message templates for organizations to use in their drip campaigns.
          Templates will include pre-approved messaging, compliance checks, and industry-specific variations.
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-purple-500/10 border border-purple-500/20 rounded-xl">
          <span className="text-sm text-purple-300">Coming in Phase 2: Core Features</span>
        </div>
      </div>
    </div>
  );
}

function ComplianceDashboardPlaceholder() {
  return (
    <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/40 rounded-2xl p-12">
      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-500/10 rounded-2xl mb-4">
          <Shield className="w-8 h-8 text-blue-400" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-3">Compliance Dashboard</h3>
        <p className="text-slate-400 mb-6">
          Monitor A2P 10DLC compliance status across all organizations. View registration progress,
          brand verification status, campaign approvals from carriers, and compliance metrics including
          DNC adherence and TCPA compliance.
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500/10 border border-blue-500/20 rounded-xl">
          <span className="text-sm text-blue-300">Coming in Phase 2: Core Features</span>
        </div>
      </div>
    </div>
  );
}

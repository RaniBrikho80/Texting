import { useState, useEffect } from 'react';
import { X, Sparkles, Info, Save, Wand2, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNotifications } from '../NotificationSystem';
import axios from '../../lib/axiosConfig';

interface SuperchargeConfigModalProps {
  campaign: {
    id: string;
    name: string;
    sms_template: string | null;
    sms_ai_instructions: string | null;
    sms_generation_mode?: 'template' | 'ai_generated';
  };
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export function SuperchargeConfigModal({
  campaign,
  isOpen,
  onClose,
  onSave,
}: SuperchargeConfigModalProps) {
  const { addNotification } = useNotifications();
  const [generationMode, setGenerationMode] = useState<'template' | 'ai_generated'>(
    campaign.sms_generation_mode || 'template'
  );
  const [smsTemplate, setSmsTemplate] = useState(campaign.sms_template || '');
  const [aiInstructions, setAiInstructions] = useState(campaign.sms_ai_instructions || '');
  const [saving, setSaving] = useState(false);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setGenerationMode(campaign.sms_generation_mode || 'template');
      setSmsTemplate(campaign.sms_template || '');
      setAiInstructions(campaign.sms_ai_instructions || '');
      setPreviewText(null);
    }
  }, [campaign, isOpen]);

  const handleGeneratePreview = async () => {
    if (!aiInstructions.trim()) {
      addNotification({
        type: 'error',
        title: 'Missing AI Instructions',
        message: 'Please provide AI instructions before generating a preview',
      });
      return;
    }

    try {
      setGeneratingPreview(true);
      const response = await axios.post('/api/v1/campaigns/supercharge/preview', {
        campaign_name: campaign.name,
        ai_instructions: aiInstructions,
      });

      setPreviewText(response.data.preview);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Preview Generation Failed',
        message: error.response?.data?.error || 'Could not generate preview',
      });
    } finally {
      setGeneratingPreview(false);
    }
  };

  const handleSave = async () => {
    // Validation based on mode
    if (generationMode === 'template') {
      if (!smsTemplate.trim()) {
        addNotification({
          type: 'error',
          title: 'Validation Error',
          message: 'SMS template is required for Template Mode',
        });
        return;
      }
    }

    if (!aiInstructions.trim()) {
      addNotification({
        type: 'error',
        title: 'Validation Error',
        message: 'AI instructions are required',
      });
      return;
    }

    try {
      setSaving(true);
      await axios.put(`/api/v1/campaigns/${campaign.id}/supercharge`, {
        sms_generation_mode: generationMode,
        sms_template: generationMode === 'template' ? smsTemplate : null,
        sms_ai_instructions: aiInstructions,
        sms_on_voicemail_enabled: true,
      });

      addNotification({
        type: 'success',
        title: 'Configuration Saved',
        message: `SuperCharge enabled in ${generationMode === 'template' ? 'Template' : 'AI Generation'} mode`,
      });

      onSave();
      onClose();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to save',
        message: error.response?.data?.error || 'Could not update supercharge settings',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative bg-slate-900/95 backdrop-blur-xl border border-slate-700/40 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="sticky top-0 bg-slate-900/95 backdrop-blur-xl border-b border-slate-700/40 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Configure SuperCharge</h2>
                  <p className="text-sm text-slate-400">{campaign.name}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6">
              {/* Mode Selector */}
              <div>
                <label className="block text-sm font-semibold text-slate-200 mb-3">
                  Generation Mode
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setGenerationMode('template')}
                    className={`p-4 rounded-lg border-2 transition-all text-left ${
                      generationMode === 'template'
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-slate-700/40 bg-slate-800/30 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className={`w-5 h-5 ${generationMode === 'template' ? 'text-purple-400' : 'text-slate-400'}`} />
                      <span className={`font-semibold ${generationMode === 'template' ? 'text-white' : 'text-slate-300'}`}>
                        Template Mode
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Use a consistent template with variables like {'{{Random_Name}}'}
                    </p>
                  </button>

                  <button
                    onClick={() => setGenerationMode('ai_generated')}
                    className={`p-4 rounded-lg border-2 transition-all text-left ${
                      generationMode === 'ai_generated'
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-slate-700/40 bg-slate-800/30 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Wand2 className={`w-5 h-5 ${generationMode === 'ai_generated' ? 'text-purple-400' : 'text-slate-400'}`} />
                      <span className={`font-semibold ${generationMode === 'ai_generated' ? 'text-white' : 'text-slate-300'}`}>
                        AI Generation
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      AI creates unique messages each time based on instructions
                    </p>
                  </button>
                </div>
              </div>

              {/* Template Mode Content */}
              {generationMode === 'template' && (
                <>
                  {/* Info Banner */}
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-blue-400 mt-0.5 flex-shrink-0" />
                      <div className="text-sm text-blue-200">
                        <p className="font-semibold mb-1">Available Template Variables:</p>
                        <ul className="space-y-1 text-blue-200/80">
                          <li><code className="bg-blue-900/30 px-1.5 py-0.5 rounded">{'{{Random_Name}}'}</code> - Generates a random assistant name (e.g., Sarah, Michael)</li>
                          <li><code className="bg-blue-900/30 px-1.5 py-0.5 rounded">{'{{campaign_topic}}'}</code> - Campaign name/subject</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* SMS Template */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-200 mb-2">
                      SMS Template
                    </label>
                    <p className="text-sm text-slate-400 mb-3">
                      Create a template message. Use variables to personalize each message.
                    </p>
                    <textarea
                      value={smsTemplate}
                      onChange={(e) => setSmsTemplate(e.target.value)}
                      placeholder="Example: Hi, this is {{Random_Name}}, John's assistant. Are you still interested in {{campaign_topic}}?"
                      className="w-full h-32 px-4 py-3 bg-slate-800/50 border border-slate-700/40 rounded-lg text-slate-100 placeholder-slate-500 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 outline-none transition-all resize-none"
                    />
                    <p className="text-xs text-slate-500 mt-2">
                      Keep it conversational and natural. SMS character limit: 160 characters recommended.
                    </p>
                  </div>

                  {/* Example Preview for Template Mode */}
                  <div className="bg-slate-800/30 border border-slate-700/40 rounded-lg p-4">
                    <p className="text-xs font-semibold text-slate-400 mb-2">EXAMPLE OUTPUT:</p>
                    <p className="text-sm text-slate-200">
                      "Hi, this is Sarah, John's assistant. Are you still interested in our solar panel promotion?"
                    </p>
                  </div>
                </>
              )}

              {/* AI Generation Mode Content */}
              {generationMode === 'ai_generated' && (
                <>
                  {/* Info Banner */}
                  <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                      <div className="text-sm text-purple-200">
                        <p className="font-semibold mb-1">AI Generation Mode</p>
                        <p className="text-purple-200/80">
                          The AI will create completely unique messages for each voicemail based on your instructions.
                          Click "Generate Preview" to see examples before saving.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Preview Section */}
                  {previewText && (
                    <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/30 rounded-lg p-4">
                      <div className="flex items-start justify-between mb-2">
                        <p className="text-xs font-semibold text-green-400">AI-GENERATED PREVIEW:</p>
                        <button
                          onClick={handleGeneratePreview}
                          disabled={generatingPreview}
                          className="text-xs text-green-400 hover:text-green-300 flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${generatingPreview ? 'animate-spin' : ''}`} />
                          Regenerate
                        </button>
                      </div>
                      <p className="text-sm text-green-100 leading-relaxed">
                        "{previewText}"
                      </p>
                    </div>
                  )}

                  <div className="flex justify-center">
                    <button
                      onClick={handleGeneratePreview}
                      disabled={generatingPreview || !aiInstructions.trim()}
                      className="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg shadow-purple-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {generatingPreview ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          Generating...
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" />
                          Generate Preview
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}

              {/* AI Instructions (shown in both modes) */}
              <div>
                <label className="block text-sm font-semibold text-slate-200 mb-2">
                  AI Instructions
                </label>
                <p className="text-sm text-slate-400 mb-3">
                  {generationMode === 'template'
                    ? 'Guide the AI on how to personalize the template for each recipient.'
                    : 'Describe the tone, style, and content for the AI-generated messages.'}
                </p>
                <textarea
                  value={aiInstructions}
                  onChange={(e) => setAiInstructions(e.target.value)}
                  placeholder={
                    generationMode === 'template'
                      ? "Example: Make the message sound friendly and casual. Vary the greeting and sign-off. Keep it under 160 characters. Sound human, not robotic."
                      : "Example: Write a friendly, casual follow-up message after a missed call. Mention we tried calling about their mortgage inquiry. Keep it under 160 characters. Sound natural, not salesy."
                  }
                  className="w-full h-40 px-4 py-3 bg-slate-800/50 border border-slate-700/40 rounded-lg text-slate-100 placeholder-slate-500 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 outline-none transition-all resize-none"
                />
                <p className="text-xs text-slate-500 mt-2">
                  {generationMode === 'template'
                    ? 'The AI will use these instructions to create unique variations of your template.'
                    : 'The AI will use these instructions to generate completely unique messages for each voicemail.'}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="sticky bottom-0 bg-slate-900/95 backdrop-blur-xl border-t border-slate-700/40 px-6 py-4 flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                disabled={saving}
                className="px-5 py-2.5 bg-slate-700/50 hover:bg-slate-700 text-slate-200 rounded-lg font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg shadow-purple-500/20 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save & Enable SuperCharge
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

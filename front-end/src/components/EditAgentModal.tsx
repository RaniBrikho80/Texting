import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, Loader2, Tag, FileText, Sparkles } from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { useNotifications } from './NotificationSystem';
import { KpiSelector } from './KpiSelector';

interface Agent {
  id: string;
  name: string;
  description?: string;
  custom_icon?: string;
  use_case_tags?: string[];
  success_kpi_type: string;
}

interface EditAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  agent: Agent | null;
  organizationId: string;
  onSuccess: () => void;
}

export function EditAgentModal({ isOpen, onClose, agent, organizationId, onSuccess }: EditAgentModalProps) {
  const { addNotification } = useNotifications();
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'basic' | 'kpi'>('basic');
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [customIcon, setCustomIcon] = useState('');
  const [useCaseTags, setUseCaseTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [successKpiType, setSuccessKpiType] = useState('transfers_completed');

  useEffect(() => {
    if (agent) {
      setName(agent.name || '');
      setDescription(agent.description || '');
      setCustomIcon(agent.custom_icon || '');
      setUseCaseTags(agent.use_case_tags || []);
      setSuccessKpiType(agent.success_kpi_type || 'transfers_completed');
    }
  }, [agent]);

  const handleSave = async () => {
    if (!agent) return;

    try {
      setSaving(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/campaign-agents/${agent.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-Organization-ID': organizationId
          },
          body: JSON.stringify({
            name,
            description,
            custom_icon: customIcon,
            use_case_tags: useCaseTags,
            success_kpi_type: successKpiType
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update agent');
      }

      addNotification({
        type: 'success',
        title: 'Agent Updated',
        message: `Successfully updated ${name}`,
        duration: 3000
      });

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error updating agent:', error);
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: error instanceof Error ? error.message : 'Failed to update agent',
        duration: 4000
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddTag = () => {
    if (newTag.trim() && !useCaseTags.includes(newTag.trim())) {
      setUseCaseTags([...useCaseTags, newTag.trim()]);
      setNewTag('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setUseCaseTags(useCaseTags.filter(tag => tag !== tagToRemove));
  };

  if (!isOpen || !agent) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        />

        {/* Modal */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative bg-white rounded-2xl shadow-2xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-gray-200 bg-gradient-to-r from-indigo-50 to-purple-50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-2xl shadow-lg">
                  {customIcon || agent.custom_icon || '🤖'}
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Edit Agent</h2>
                  <p className="text-sm text-gray-600 mt-0.5">Configure agent settings and success metrics</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setActiveTab('basic')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  activeTab === 'basic'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <FileText className="w-4 h-4 inline mr-2" />
                Basic Info
              </button>
              <button
                onClick={() => setActiveTab('kpi')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  activeTab === 'kpi'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Sparkles className="w-4 h-4 inline mr-2" />
                Success Metric
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'basic' && (
              <div className="space-y-6">
                {/* Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Agent Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Enter agent name"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description (Optional)
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="Add a brief description of this agent's purpose"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Note: AI-generated summaries will be shown to users instead of this description
                  </p>
                </div>

                {/* Custom Icon */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Custom Icon (Emoji)
                  </label>
                  <input
                    type="text"
                    value={customIcon}
                    onChange={(e) => setCustomIcon(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="🤖"
                    maxLength={2}
                  />
                </div>

                {/* Use Case Tags */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Use Case Tags
                  </label>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="Add a tag (e.g., Lead Generation)"
                    />
                    <button
                      onClick={handleAddTag}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                  {useCaseTags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {useCaseTags.map((tag, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-100 text-indigo-700 rounded-full text-sm"
                        >
                          <Tag className="w-3.5 h-3.5" />
                          {tag}
                          <button
                            onClick={() => handleRemoveTag(tag)}
                            className="hover:text-indigo-900"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'kpi' && (
              <KpiSelector
                value={successKpiType}
                onChange={setSuccessKpiType}
                label="Success Metric Configuration"
                description="Define what success means for this agent. This metric will be tracked across all campaigns that use this agent."
              />
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
            <button
              onClick={onClose}
              disabled={saving}
              className="px-6 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !name.trim()}
              className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

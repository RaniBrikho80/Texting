import { useState } from 'react';
import { X, Plus, Trash2, Send, Clock } from 'lucide-react';
import { textingApi } from '../../services/texting/textingApi';
import type { CreateDripCampaignRequest } from '../../types/texting/drip-campaigns';

interface DripCampaignCreationWizardProps {
  onClose: () => void;
  onSuccess: () => void;
  voiceCampaigns: Array<{ id: string; name: string }>;
}

interface Step {
  message_template: string;
  delay_minutes: number;
  send_only_if_no_reply: boolean;
}

export function DripCampaignCreationWizard({
  onClose,
  onSuccess,
  voiceCampaigns,
}: DripCampaignCreationWizardProps) {
  const [currentTab, setCurrentTab] = useState<'details' | 'steps'>('details');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<CreateDripCampaignRequest>>({
    name: '',
    description: '',
    industry_persona: 'professional',
    entry_point: 'standalone',
    linked_campaign_id: undefined,
    estimated_monthly_volume: 1000,
    steps: [
      { message_template: '', delay_minutes: 0, send_only_if_no_reply: false },
    ],
  });

  const handleAddStep = () => {
    setFormData({
      ...formData,
      steps: [
        ...(formData.steps || []),
        { message_template: '', delay_minutes: 1440, send_only_if_no_reply: true },
      ],
    });
  };

  const handleRemoveStep = (index: number) => {
    const newSteps = [...(formData.steps || [])];
    newSteps.splice(index, 1);
    setFormData({ ...formData, steps: newSteps });
  };

  const handleStepChange = (index: number, field: keyof Step, value: any) => {
    const newSteps = [...(formData.steps || [])];
    newSteps[index] = { ...newSteps[index], [field]: value };
    setFormData({ ...formData, steps: newSteps });
  };

  const handleSubmit = async () => {
    setError(null);
    
    if (!formData.name || !formData.industry_persona) {
      setError('Please fill in all required fields');
      return;
    }

    if (!formData.steps || formData.steps.length === 0) {
      setError('Please add at least one step');
      return;
    }

    for (const step of formData.steps) {
      if (!step.message_template.trim()) {
        setError('All steps must have a message');
        return;
      }
    }

    setLoading(true);
    try {
      await textingApi.dripCampaigns.create(formData as CreateDripCampaignRequest);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create drip campaign');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-2xl font-bold text-gray-900">Create Drip Campaign</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="border-b">
          <div className="flex space-x-8 px-6">
            <button
              onClick={() => setCurrentTab('details')}
              className={`py-4 px-2 border-b-2 font-medium transition-colors ${
                currentTab === 'details'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Campaign Details
            </button>
            <button
              onClick={() => setCurrentTab('steps')}
              className={`py-4 px-2 border-b-2 font-medium transition-colors ${
                currentTab === 'steps'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Message Steps ({formData.steps?.length || 0})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          {currentTab === 'details' && (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Campaign Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Welcome Series"
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe the purpose of this campaign..."
                  rows={3}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Industry Persona *
                </label>
                <select
                  value={formData.industry_persona}
                  onChange={(e) => setFormData({ ...formData, industry_persona: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="casual">Casual</option>
                  <option value="formal">Formal</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Entry Point
                </label>
                <div className="space-y-2">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={formData.entry_point === 'standalone'}
                      onChange={() => setFormData({ ...formData, entry_point: 'standalone', linked_campaign_id: undefined })}
                      className="mr-2"
                    />
                    <span className="text-sm text-gray-700">Standalone Campaign</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={formData.entry_point === 'voice_followup'}
                      onChange={() => setFormData({ ...formData, entry_point: 'voice_followup' })}
                      className="mr-2"
                    />
                    <span className="text-sm text-gray-700">Voice Call Follow-up</span>
                  </label>
                </div>
              </div>

              {formData.entry_point === 'voice_followup' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Linked Voice Campaign
                  </label>
                  <select
                    value={formData.linked_campaign_id || ''}
                    onChange={(e) => setFormData({ ...formData, linked_campaign_id: e.target.value || undefined })}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Select a campaign...</option>
                    {voiceCampaigns.map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {campaign.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Estimated Monthly Volume
                </label>
                <input
                  type="number"
                  value={formData.estimated_monthly_volume}
                  onChange={(e) => setFormData({ ...formData, estimated_monthly_volume: parseInt(e.target.value) })}
                  min="0"
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          )}

          {currentTab === 'steps' && (
            <div className="space-y-4">
              {formData.steps?.map((step, index) => (
                <div key={index} className="border rounded-lg p-4 bg-gray-50">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold text-gray-900">Step {index + 1}</h3>
                    {index > 0 && (
                      <button
                        onClick={() => handleRemoveStep(index)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Message *
                      </label>
                      <textarea
                        value={step.message_template}
                        onChange={(e) => handleStepChange(index, 'message_template', e.target.value)}
                        placeholder="Enter the message for this step..."
                        rows={3}
                        className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                      />
                      <p className="mt-1 text-xs text-gray-500">{step.message_template.length} / 160 characters</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          <Clock className="w-4 h-4 inline mr-1" />
                          Delay (minutes)
                        </label>
                        <input
                          type="number"
                          value={step.delay_minutes}
                          onChange={(e) => handleStepChange(index, 'delay_minutes', parseInt(e.target.value))}
                          min="0"
                          className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                          {step.delay_minutes === 0 ? 'Immediate' : 
                           step.delay_minutes < 60 ? `${step.delay_minutes} min` :
                           step.delay_minutes < 1440 ? `${Math.floor(step.delay_minutes / 60)} hours` :
                           `${Math.floor(step.delay_minutes / 1440)} days`}
                        </p>
                      </div>

                      <div>
                        <label className="flex items-center mt-8">
                          <input
                            type="checkbox"
                            checked={step.send_only_if_no_reply}
                            onChange={(e) => handleStepChange(index, 'send_only_if_no_reply', e.target.checked)}
                            className="mr-2"
                          />
                          <span className="text-sm text-gray-700">Only send if no reply</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <button
                onClick={handleAddStep}
                className="w-full py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-blue-400 hover:text-blue-600 transition-colors flex items-center justify-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Add Step
              </button>
            </div>
          )}
        </div>

        <div className="border-t p-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Create Campaign
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

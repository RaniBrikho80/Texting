import React, { useState } from 'react';
import { X, Bot, Loader2, AlertCircle } from 'lucide-react';
import { OrganizationPrompt } from '../types';
import { VariableHelperTooltip } from './VariableHelperTooltip';

interface PromptEditorProps {
  prompt: OrganizationPrompt | null;
  onSave: (data: Partial<OrganizationPrompt>) => Promise<void>;
  onClose: () => void;
}

export function PromptEditor({ prompt, onSave, onClose }: PromptEditorProps) {
  const [promptName, setPromptName] = useState(prompt?.prompt_name || '');
  const [promptContent, setPromptContent] = useState(prompt?.prompt_content || '');
  const [agentType, setAgentType] = useState(prompt?.agent_type || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await onSave({
        prompt_name: promptName,
        prompt_content: promptContent,
        agent_type: agentType || null
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to save prompt');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50">
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                  <Bot className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    {prompt ? 'Edit Prompt' : 'New Prompt'}
                  </h2>
                  <p className="text-sm text-gray-500">
                    {prompt ? 'Modify existing prompt' : 'Create a new AI prompt'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div className="space-y-4">
              <div>
                <label htmlFor="promptName" className="block text-sm font-medium text-gray-700 mb-1">
                  Prompt Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="promptName"
                  value={promptName}
                  onChange={(e) => setPromptName(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="agentType" className="block text-sm font-medium text-gray-700 mb-1">
                  Agent Type
                </label>
                <select
                  id="agentType"
                  value={agentType}
                  onChange={(e) => setAgentType(e.target.value)}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">No specific agent type</option>
                  <option value="LOAN_SPECIALIST">Loan Specialist</option>
                  <option value="CUSTOMER_SERVICE">Customer Service</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="promptContent" className="block text-sm font-medium text-gray-700">
                    Prompt Content <span className="text-red-500">*</span>
                  </label>
                  <VariableHelperTooltip agentType="all" />
                </div>
                <textarea
                  id="promptContent"
                  value={promptContent}
                  onChange={(e) => setPromptContent(e.target.value)}
                  rows={10}
                  className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                           font-mono"
                  required
                  placeholder="Write your prompt here... Use variables like {{first_name}} or {{name_of_lender}} for outbound campaigns."
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 text-white bg-blue-600 hover:bg-blue-700 
                         rounded-lg transition-colors flex items-center gap-2
                         disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Prompt'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
import React, { useState, useEffect } from 'react';
import { Bot, Search, Plus, Edit2, Trash2, AlertCircle, Loader2, CheckCircle2, ArrowUpDown, X } from 'lucide-react';
import { OrganizationPrompt } from '../types';
import { PromptEditor } from './PromptEditor';

interface PromptManagementProps {
  organizationId: string | null;
}

export function PromptManagement({ organizationId }: PromptManagementProps) {
  const [prompts, setPrompts] = useState<OrganizationPrompt[]>([]);
  const [systemPrompts, setSystemPrompts] = useState<OrganizationPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<OrganizationPrompt | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'scheduler' | 'manual_dialer' | 'auto_dialer' | 'inbound_agents'>('scheduler');

  const categories = [
    { id: 'scheduler', label: 'Scheduler' },
    { id: 'manual_dialer', label: 'Manual Dialer' },
    { id: 'auto_dialer', label: 'Auto Dialer' },
    { id: 'inbound', label: 'Inbound Agents' }
  ];

  useEffect(() => {
    fetchPrompts();
  }, [organizationId]);

  const fetchPrompts = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Fetch organization-specific prompts
      const orgResponse = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/master/prompts${organizationId ? `?organization_id=${organizationId}` : ''}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
          }
        }
      );

      if (!orgResponse.ok) {
        throw new Error('Failed to fetch organization prompts');
      }

      const orgPrompts = await orgResponse.json();

      // Fetch system-wide prompts
      const systemResponse = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/master/prompts?organization_id=null`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
          }
        }
      );

      if (!systemResponse.ok) {
        throw new Error('Failed to fetch system prompts');
      }

      const systemPromptsData = await systemResponse.json();

      setPrompts(orgPrompts);
      setSystemPrompts(systemPromptsData);
    } catch (error) {
      console.error('Error fetching prompts:', error);
      setError(error instanceof Error ? error.message : 'Failed to load prompts');
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePrompt = () => {
    setEditingPrompt(null);
    setShowEditor(true);
  };

  const handleEditPrompt = (prompt: OrganizationPrompt) => {
    setEditingPrompt(prompt);
    setShowEditor(true);
  };

  const handleDeletePrompt = async (promptId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('No authentication token found');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/master/prompts/${promptId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to delete prompt');

      // Refresh prompts after deletion
      await fetchPrompts();
    } catch (error) {
      console.error('Error deleting prompt:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete prompt');
    }
  };

  const handleSavePrompt = async (promptData: Partial<OrganizationPrompt>) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('No authentication token found');

      const method = editingPrompt ? 'PUT' : 'POST';
      const url = editingPrompt 
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/master/prompts/${editingPrompt.id}`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/master/prompts`;

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...promptData,
          organization_id: organizationId
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to save prompt');
      }

      setShowEditor(false);
      setEditingPrompt(null);
      await fetchPrompts();
    } catch (error) {
      console.error('Error saving prompt:', error);
      setError(error instanceof Error ? error.message : 'Failed to save prompt');
    }
  };

  const filteredPrompts = prompts.filter(prompt => {
    const matchesSearch = prompt.prompt_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         prompt.prompt_content.toLowerCase().includes(searchQuery.toLowerCase());

    // Category mapping
    const categoryPrompts = {
      scheduler: ['SCHEDULER_PROMPT', 'SCHEDULED_CALL_PROMPT'],
      manual_dialer: ['MANUAL_DIALER_PROMPT', 'MANUAL_CALL_PROMPT'],
      auto_dialer: ['AUTODIALER_PROMPT', 'DEFAULT_OUTBOUND_PROMPT'],
      inbound_agents: ['INBOUND_AGENT_PROMPT', 'LOAN_SPECIALIST_INBOUND_PROMPT', 'CUSTOMER_SERVICE_INBOUND_PROMPT']
    };

    // Check if prompt name matches any of the category's prompt types
    return matchesSearch && categoryPrompts[selectedCategory]?.some(promptType => 
      prompt.prompt_name.toUpperCase().includes(promptType)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="w-full md:w-96 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search prompts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 
                     focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        
        <button
          onClick={handleCreatePrompt}
          className="flex-shrink-0 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white 
                   rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          New Prompt
        </button>
      </div>

      {/* Category Tabs */}
      <div className="flex overflow-x-auto pb-2 -mb-px">
        {categories.map((category) => (
          <button
            key={category.id}
            onClick={() => {
              setSelectedCategory(category.id as typeof selectedCategory);
              setSearchQuery(''); // Clear search when changing categories
            }}
            className={`px-4 py-2 border-b-2 font-medium text-sm whitespace-nowrap
                     ${selectedCategory === category.id
                       ? 'border-blue-500 text-blue-600'
                       : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                     } transition-colors`}
          >
            {category.label}
          </button>
        ))}
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Prompts Grid */}
      <div className="grid grid-cols-1 gap-6">
        {filteredPrompts.map((prompt) => (
          <div
            key={prompt.id}
            className="bg-white rounded-xl border border-gray-200 overflow-hidden
                     hover:border-gray-300 hover:shadow-lg transition-all duration-300"
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                    <Bot className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-medium text-gray-900">{prompt.prompt_name}</h3>
                    {prompt.agent_type && (
                      <p className="text-sm text-gray-500">{prompt.agent_type}</p>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleEditPrompt(prompt)}
                    className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                  >
                    <Edit2 className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleDeletePrompt(prompt.id)}
                    className="p-2 text-red-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <pre className="whitespace-pre-wrap text-sm text-gray-600 bg-gray-50 rounded-lg p-4 font-mono">
                {prompt.prompt_content}
              </pre>

              {/* Show if this is using system default */}
              {organizationId && !prompt.organization_id && (
                <div className="mt-4 flex items-center gap-2 text-sm text-gray-500">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Using system default prompt
                </div>
              )}
            </div>
          </div>
        ))}

        {filteredPrompts.length === 0 && (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
            <Bot className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No prompts found</p>
          </div>
        )}
      </div>

      {/* Prompt Editor Modal */}
      {showEditor && (
        <PromptEditor
          prompt={editingPrompt}
          onSave={handleSavePrompt}
          onClose={() => {
            setShowEditor(false);
            setEditingPrompt(null);
          }}
        />
      )}
    </div>
  );
}
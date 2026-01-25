import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Settings, 
  Save, 
  Eye,
  EyeOff, 
  Copy, 
  RefreshCw, 
  AlertCircle,
  Loader2,
  FileText,
  Building2,
  Sparkles,
  Code,
  Wrench,
  Shield,
  ShieldOff,
  MessageCircle,
  Voicemail
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { useNotifications } from './NotificationSystem';
import { VoiceSelect } from './VoiceSelect';
import { PromptPreviewPanel } from './PromptPreviewPanel';
import { AIBriefPanel } from './AIBriefPanel';
import VoicemailTab from './VoicemailTab';
import { PromptConflictAnalyzer } from './PromptConflictAnalyzer';

interface Campaign {
  id: string;
  name: string;
  description?: string;
  configuration_status?: 'draft' | 'published' | 'ready_for_review';
  organization: {
    id: string;
    name: string;
    industry: string;
  };
}

interface PromptData {
  id?: string;
  prompt_name: string;
  prompt_content: string;
  prompt_type: string;
  agent_type: string;
  template_variables: Record<string, any>;
  is_active: boolean;
  prompt_injections_enabled?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface IndustryTemplate {
  id: string;
  name: string;
  category: string;
  prompt_content: string;
  template_variables: Record<string, any>;
  description: string;
}

interface ConfigureAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: Campaign | null;
  onSuccess: () => void;
  entityType?: 'campaign' | 'receptionist'; // Add entity type detection
}

export function ConfigureAgentModal({ isOpen, onClose, campaign, onSuccess, entityType = 'campaign' }: ConfigureAgentModalProps) {
  const { addNotification } = useNotifications();

  // Determine if this is a receptionist or campaign
  const isReceptionist = entityType === 'receptionist';
  const entityLabel = isReceptionist ? 'receptionist' : 'campaign';
  const entityLabelCap = isReceptionist ? 'Receptionist' : 'Campaign';

  // State management
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'editor' | 'templates' | 'variables' | 'preview' | 'tools' | 'ai_brief' | 'voicemail'>('editor');
  const [configurationStatus, setConfigurationStatus] = useState<'draft' | 'published' | null>(null);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showInjectedPrompt, setShowInjectedPrompt] = useState(false);
  
  // Delete permission state (only for receptionists)
  const [allowDelete, setAllowDelete] = useState(true);
  const [allowDeleteLoading, setAllowDeleteLoading] = useState(false);
  
  // Prompt data
  const [promptContent, setPromptContent] = useState('');
  const [originalPrompt, setOriginalPrompt] = useState<PromptData | null>(null);
  const [templateVariables, setTemplateVariables] = useState<Record<string, any>>({});
  const [promptType, setPromptType] = useState(isReceptionist ? 'receptionist' : 'outbound');
  const [agentType, setAgentType] = useState('sales');
  const [voiceConfig, setVoiceConfig] = useState<{ voice_id: string; voice_name: string } | null>(null);
  const [promptInjectionsEnabled, setPromptInjectionsEnabled] = useState(true);
  
  // Tools configuration
  const [availableTools, setAvailableTools] = useState<any[]>([]);
  const [selectedToolIds, setSelectedToolIds] = useState<string[] | null>(null); // null = use defaults
  const [toolsLoading, setToolsLoading] = useState(false);
  const [toolsError, setToolsError] = useState<string | null>(null);
  const [toolsRetryCount, setToolsRetryCount] = useState(0);
  const MAX_TOOL_RETRIES = 3;
  
  // Industry templates
  const [industryTemplates, setIndustryTemplates] = useState<IndustryTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [templatesLoading, setTemplatesLoading] = useState(false);
  
  // Preview mode
  const [previewContent, setPreviewContent] = useState('');
  
  // Conflict analysis state
  const [lastAnalysisResult, setLastAnalysisResult] = useState<{
    hasWarnings: boolean;
    criticalCount: number;
    warningCount: number;
  } | null>(null);
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  
  const checkConflictsBeforePublish = async () => {
    if (!campaign || !promptInjectionsEnabled) {
      setShowPublishConfirm(true);
      return;
    }
    
    setCheckingConflicts(true);
    try {
      const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/${campaign.id}/analyze-conflicts?agentType=${isReceptionist ? 'receptionist' : 'campaign'}&organizationId=${campaign.organization?.id || ''}`;
      
      const response = await fetchWithAuth(endpoint, { method: 'POST' });
      
      if (response.ok) {
        const data = await response.json();
        setLastAnalysisResult({
          hasWarnings: data.summary?.total > 0,
          criticalCount: data.summary?.bySeverity?.critical || 0,
          warningCount: data.summary?.bySeverity?.warning || 0
        });
      }
    } catch (err) {
      console.error('Error checking conflicts:', err);
    } finally {
      setCheckingConflicts(false);
      setShowPublishConfirm(true);
    }
  };

  // Load existing prompt and templates when modal opens
  useEffect(() => {
    if (isOpen && campaign) {
      loadEntityPrompt();
      loadEntityVoiceConfig();
      loadIndustryTemplates();
      loadTools();
      // Set initial configuration status
      setConfigurationStatus(campaign.configuration_status === 'published' ? 'published' : 'draft');
      // Load delete permission for receptionists
      if (isReceptionist) {
        loadDeletePermission();
      }
    }
  }, [isOpen, campaign?.id]);

  // Load delete permission for receptionist
  const loadDeletePermission = async () => {
    if (!campaign || !isReceptionist) return;
    
    try {
      const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/delete-permission`;
      const response = await fetchWithAuth(endpoint);
      
      if (response.ok) {
        const data = await response.json();
        setAllowDelete(data.allow_delete !== false);
      }
    } catch (err) {
      console.error('Error loading delete permission:', err);
    }
  };

  // Toggle delete permission for receptionist
  const toggleDeletePermission = async () => {
    if (!campaign || !isReceptionist) return;
    
    try {
      setAllowDeleteLoading(true);
      const newValue = !allowDelete;
      
      const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/delete-permission`;
      const response = await fetchWithAuth(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allow_delete: newValue })
      });
      
      if (response.ok) {
        setAllowDelete(newValue);
        addNotification({
          type: 'success',
          title: 'Delete Permission Updated',
          message: newValue 
            ? 'This agent can now be deleted by users.' 
            : 'This agent is now protected from deletion.'
        });
      } else {
        throw new Error('Failed to update delete permission');
      }
    } catch (err) {
      console.error('Error toggling delete permission:', err);
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'Failed to update delete permission'
      });
    } finally {
      setAllowDeleteLoading(false);
    }
  };

  // Update preview when content, variables, or injections setting changes
  useEffect(() => {
    updatePreview();
  }, [promptContent, templateVariables, promptInjectionsEnabled]);

  const loadEntityPrompt = async () => {
    if (!campaign) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use different endpoint based on entity type
      const endpoint = isReceptionist 
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/prompt`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/prompt`;
      
      const response = await fetchWithAuth(endpoint);
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.prompt) {
          const prompt = data.prompt;
          setOriginalPrompt(prompt);
          setPromptContent(prompt.prompt_content || '');
          setTemplateVariables(prompt.template_variables || {});
          setPromptType(prompt.prompt_type || (isReceptionist ? 'receptionist' : 'outbound'));
          setAgentType(prompt.agent_type || 'sales');
          setPromptInjectionsEnabled(prompt.prompt_injections_enabled ?? true);
        } else {
          // No existing prompt - set defaults
          setPromptContent('');
          setTemplateVariables({
            company_name: campaign.organization.name,
            [isReceptionist ? 'receptionist_name' : 'campaign_name']: campaign.name,
            industry: campaign.organization.industry
          });
        }
      }
    } catch (error) {
      console.error(`Error loading ${entityLabel} prompt:`, error);
      setError('Failed to load existing prompt');
    } finally {
      setLoading(false);
    }
  };

  const loadEntityVoiceConfig = async () => {
    if (!campaign) return;
    
    try {
      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/voice-config`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/voice-config`;
      
      console.log(`[ConfigureAgent] Loading voice config from: ${endpoint}`);
      const response = await fetchWithAuth(endpoint);
      
      if (response.ok) {
        const data = await response.json();
        console.log(`[ConfigureAgent] Voice config response:`, data);
        if (data.success && data.voice_config) {
          setVoiceConfig(data.voice_config);
          console.log(`[ConfigureAgent] Voice config loaded:`, data.voice_config);
        } else {
          console.log(`[ConfigureAgent] No voice config found in response`);
        }
      } else {
        console.log(`[ConfigureAgent] Voice config request failed:`, response.status);
      }
    } catch (error) {
      console.error(`Error loading ${entityLabel} voice config:`, error);
      // Don't show error - voice config is optional
    }
  };

  const loadTools = async () => {
    if (!campaign) return;
    
    // Prevent infinite retry loops
    if (toolsRetryCount >= MAX_TOOL_RETRIES) {
      setToolsError('Failed to load tools after multiple attempts. Please refresh the page.');
      return;
    }
    
    try {
      setToolsLoading(true);
      setToolsError(null);
      
      // Load available tools library
      const libraryResponse = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/tools/library`
      );
      
      if (libraryResponse.ok) {
        const libraryData = await libraryResponse.json();
        setAvailableTools(libraryData.tools || []);
      } else {
        throw new Error(`Failed to load tools library: ${libraryResponse.status}`);
      }
      
      // Load entity's configured tools
      const entityType = isReceptionist ? 'agents' : 'campaigns';
      const entityResponse = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/tools/${entityType}/${campaign.id}`
      );
      
      if (entityResponse.ok) {
        const entityData = await entityResponse.json();
        setSelectedToolIds(entityData.toolIds || null); // null = use defaults
      }
      
      // Reset retry count on success
      setToolsRetryCount(0);
    } catch (error) {
      console.error(`Error loading ${entityLabel} tools:`, error);
      setToolsRetryCount(prev => prev + 1);
      setToolsError('Failed to load tools configuration. This tab may not function properly.');
    } finally {
      setToolsLoading(false);
    }
  };

  const saveTools = async () => {
    if (!campaign) return;
    
    try {
      setSaving(true);
      
      const entityType = isReceptionist ? 'agents' : 'campaigns';
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/tools/${entityType}/${campaign.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toolIds: selectedToolIds })
        }
      );
      
      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Tools Updated',
          message: `${entityLabelCap} tools configuration saved successfully`,
          duration: 3000
        });
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save tools');
      }
    } catch (error: any) {
      console.error(`Error saving ${entityLabel} tools:`, error);
      addNotification({
        type: 'error',
        title: 'Save Failed',
        message: error.message || 'Failed to save tools configuration',
        duration: 5000
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToolToggle = (toolId: string) => {
    setSelectedToolIds(prev => {
      // If null (using defaults), start with all tools selected
      if (prev === null) {
        const allToolIds = availableTools.map(t => t.id);
        // Toggle the clicked tool
        return allToolIds.filter(id => id !== toolId);
      }
      
      // Toggle the tool
      if (prev.includes(toolId)) {
        return prev.filter(id => id !== toolId);
      } else {
        return [...prev, toolId];
      }
    });
  };

  const loadIndustryTemplates = async () => {
    if (!campaign?.organization.industry) return;
    
    try {
      setTemplatesLoading(true);
      
      // Use the organizations industry templates endpoint since the specific prompt-templates endpoint doesn't exist
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/organizations/industry-templates?category=${encodeURIComponent(campaign.organization.industry)}`
      );
      
      if (response.ok) {
        const data = await response.json();
        setIndustryTemplates(data.data || []);
      }
    } catch (error) {
      console.error('Error loading industry templates:', error);
      // Don't show error for templates - it's optional
    } finally {
      setTemplatesLoading(false);
    }
  };

  const updatePreview = () => {
    let preview = promptContent;
    
    // Replace template variables in the preview
    Object.entries(templateVariables).forEach(([key, value]) => {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
      preview = preview.replace(regex, String(value || `{{${key}}}`));
    });
    
    setPreviewContent(preview);
  };

  const applyTemplate = (template: IndustryTemplate) => {
    setPromptContent(template.prompt_content);
    setTemplateVariables({
      ...templateVariables,
      ...template.template_variables,
      // Keep campaign-specific variables
      company_name: campaign?.organization.name || '',
      campaign_name: campaign?.name || '',
      industry: campaign?.organization.industry || ''
    });
    setSelectedTemplate(template.id);
    setActiveTab('editor');
    
    addNotification({
      type: 'success',
      title: 'Template Applied',
      message: `Applied template: ${template.name}`,
      duration: 3000
    });
  };

  const handleVariableChange = (key: string, value: string) => {
    setTemplateVariables(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const addNewVariable = () => {
    const key = prompt('Enter variable name (without curly braces):');
    if (key && key.trim()) {
      const cleanKey = key.trim().replace(/[{}]/g, '');
      setTemplateVariables(prev => ({
        ...prev,
        [cleanKey]: ''
      }));
    }
  };

  const removeVariable = (key: string) => {
    setTemplateVariables(prev => {
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addNotification({
      type: 'success',
      title: 'Copied',
      message: 'Content copied to clipboard',
      duration: 2000
    });
  };

  const handleSaveDraft = async () => {
    if (!campaign || !promptContent.trim()) {
      setError('Prompt content is required');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/prompt`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/prompt`;

      const response = await fetchWithAuth(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt_content: promptContent,
            prompt_type: promptType,
            agent_type: agentType,
            template_variables: templateVariables,
            voice_config: voiceConfig || null,
            prompt_injections_enabled: promptInjectionsEnabled
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save draft');
      }

      const data = await response.json();
      if (data.success) {
        setConfigurationStatus('draft');
        addNotification({
          type: 'info',
          title: 'Draft Saved',
          message: data.notification || `Configuration saved as draft. ${isReceptionist ? 'Organization' : 'Customer'} will not be notified.`,
          duration: 5000
        });
        
        // Refresh parent component but don't close modal
        onSuccess();
        return true;
      } else {
        throw new Error(data.message || 'Failed to save draft');
      }
    } catch (error) {
      console.error('Error saving draft:', error);
      setError(error instanceof Error ? error.message : 'Failed to save draft');
      addNotification({
        type: 'error',
        title: 'Draft Save Failed',
        message: error instanceof Error ? error.message : 'Failed to save draft',
        duration: 5000
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!campaign || !promptContent.trim()) {
      setError('Prompt content is required');
      return;
    }

    if (!voiceConfig) {
      setError('Please select a voice before publishing');
      return;
    }

    try {
      setPublishing(true);
      setError(null);

      // Step 1: Save current configuration as draft first
      const saveSuccess = await handleSaveDraft();
      if (!saveSuccess) {
        setPublishing(false);
        return; // Stop if save failed
      }

      // Step 2: Publish using correct endpoint based on entity type
      const publishUrl = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/publish`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/publish`;
      
      console.log(`[Publish] Making request to:`, publishUrl);
      
      const response = await fetchWithAuth(
        publishUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            notes: null // Optional: can add UI for PE notes later
          })
        }
      ).catch(fetchError => {
        console.error('[Publish] Fetch error:', fetchError);
        throw new Error(`Network error: ${fetchError.message || 'Unable to connect to server'}`);
      });

      if (!response.ok) {
        let errorMessage = `Failed to publish ${entityLabel}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      if (data.success) {
        setConfigurationStatus('published');
        setShowPublishConfirm(false);
        addNotification({
          type: 'success',
          title: 'Agent Published',
          message: `${entityLabelCap} published successfully. ${isReceptionist ? 'Organization' : 'Email sent to ' + (data.notification?.recipient || 'customer')}`,
          duration: 7000,
          campaign: {
            id: campaign.id,
            name: campaign.name,
            organization_name: campaign.organization.name
          }
        });
        
        // Call onSuccess and close modal
        onSuccess();
        onClose();
      } else {
        throw new Error(data.message || `Failed to publish ${entityLabel}`);
      }
    } catch (error) {
      console.error(`Error publishing ${entityLabel}:`, error);
      const errorMessage = error instanceof Error ? error.message : `Failed to publish ${entityLabel}`;
      console.error('Full error details:', {
        error,
        message: errorMessage,
        stack: error instanceof Error ? error.stack : undefined
      });
      setError(errorMessage);
      addNotification({
        type: 'error',
        title: 'Publish Failed',
        message: errorMessage,
        duration: 5000
      });
    } finally {
      setPublishing(false);
    }
  };

  const resetForm = () => {
    if (originalPrompt) {
      setPromptContent(originalPrompt.prompt_content);
      setTemplateVariables(originalPrompt.template_variables || {});
      setPromptType(originalPrompt.prompt_type);
      setAgentType(originalPrompt.agent_type);
      setPromptInjectionsEnabled(originalPrompt.prompt_injections_enabled ?? true);
    } else {
      setPromptContent('');
      setTemplateVariables({
        company_name: campaign?.organization.name || '',
        campaign_name: campaign?.name || '',
        industry: campaign?.organization.industry || ''
      });
      setPromptInjectionsEnabled(true); // Default to enabled for new prompts
    }
    setVoiceConfig(null);
    setSelectedTemplate('');
    setError(null);
  };

  if (!isOpen || !campaign) return null;

  const modalContent = (
    <>
      <AnimatePresence mode="wait">
        {isOpen && (
          <motion.div
            key="configure-agent-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center"
            onClick={onClose}
          >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="admin-modal backdrop-blur-xl rounded-2xl border border-theme
                     w-full h-screen overflow-hidden
                     shadow-[0_32px_80px_rgba(0,0,0,0.4)] dark:bg-slate-900/95 flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-theme bg-slate-100 dark:bg-slate-800/50 flex-shrink-0">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 
                           rounded-xl flex items-center justify-center shadow-lg">
                <Settings className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-theme-primary">Configure Agent</h2>
                <p className="text-theme-secondary">Set up AI agent prompt for {entityLabel}</p>
              </div>
            </div>
            
            <motion.button
              onClick={onClose}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700/50 text-theme-secondary hover:text-theme-primary rounded-lg transition-all duration-200"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </div>

          {/* Main Layout: Sidebar + Content */}
          <div className="flex-1 overflow-hidden flex">
            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center gap-3 text-white"
                >
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>Loading prompt configuration...</span>
                </motion.div>
              </div>
            ) : (
              <>
              {/* Vertical Sidebar */}
              <div className="w-64 border-r border-theme bg-slate-50 dark:bg-slate-800/30 flex flex-col flex-shrink-0">
                {/* Entity Context */}
                <div className="p-4 border-b border-theme">
                  <div className="flex items-center gap-3 mb-2">
                    <Building2 className="w-4 h-4 text-theme-secondary flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-theme-primary text-sm truncate">{campaign.name}</h3>
                      <p className="text-xs text-theme-secondary truncate">
                        {campaign.organization?.name || 'Organization'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tab Navigation */}
                <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                  {[
                    { id: 'ai_brief', label: 'AI Brief', icon: MessageCircle },
                    { id: 'editor', label: 'Editor', icon: FileText },
                    { id: 'templates', label: 'Templates', icon: Sparkles },
                    { id: 'variables', label: 'Variables', icon: Code },
                    { id: 'tools', label: 'Tools', icon: Wrench },
                    { id: 'preview', label: 'Preview', icon: Eye },
                    ...(isReceptionist ? [{ id: 'voicemail', label: 'Voicemails', icon: Voicemail }] : [])
                  ].map(({ id, label, icon: Icon }) => (
                    <motion.button
                      key={id}
                      onClick={() => setActiveTab(id as any)}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all duration-200 ${
                        activeTab === id
                          ? 'text-purple-700 dark:text-white bg-purple-100 dark:bg-purple-500/20 border border-purple-300 dark:border-purple-400/30'
                          : 'text-theme-secondary hover:text-theme-primary hover:bg-slate-200 dark:hover:bg-slate-700/30'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{label}</span>
                    </motion.button>
                  ))}
                </nav>

                {/* Voice Selection (Collapsible) */}
                <div className="p-4 border-t border-theme">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-theme-secondary uppercase tracking-wide">
                      AI Voice
                    </label>
                    <VoiceSelect
                      value={voiceConfig}
                      onChange={setVoiceConfig}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Main Content Area */}
              <div className="flex-1 overflow-hidden flex flex-col">
                {/* Error Display */}
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="m-4 p-4 bg-red-500/10 border border-red-400/30 rounded-lg flex items-center gap-3"
                  >
                    <AlertCircle className="w-5 h-5 text-red-400" />
                    <span className="text-red-300">{error}</span>
                    <button
                      onClick={() => setError(null)}
                      className="ml-auto p-1 hover:bg-red-500/20 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}

                {/* Tab Content */}
                <div className="flex-1 overflow-auto p-6">
                  {activeTab === 'ai_brief' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                    >
                      <AIBriefPanel 
                        entityId={campaign.id} 
                        entityType={isReceptionist ? 'agent' : 'campaign'} 
                      />
                    </motion.div>
                  )}

                  {activeTab === 'editor' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex flex-col"
                    >
                      {/* Unified Prompt Content Section */}
                      <div className="flex flex-col">
                        {/* Header with Label, Toggle, and Copy */}
                        <div className="flex items-center justify-between mb-3 flex-shrink-0">
                          <label className="block text-sm font-medium text-theme-secondary">
                            Prompt Content
                          </label>
                          
                          <div className="flex items-center gap-2">
                            {/* Toggle Button */}
                            <button
                              onClick={() => setShowInjectedPrompt(!showInjectedPrompt)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 flex items-center gap-2 ${
                                showInjectedPrompt
                                  ? 'bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/30'
                                  : 'bg-slate-200 dark:bg-slate-700/50 text-theme-secondary border border-slate-300 dark:border-slate-600/50 hover:bg-slate-300 dark:hover:bg-slate-700'
                              }`}
                            >
                              {showInjectedPrompt ? (
                                <>
                                  <Eye className="w-4 h-4" />
                                  With Injections
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-4 h-4" />
                                  Raw Prompt
                                </>
                              )}
                            </button>
                            
                            {/* Copy Button */}
                            <button
                              onClick={() => copyToClipboard(promptContent)}
                              className="text-xs text-theme-secondary hover:text-theme-primary flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700/30"
                            >
                              <Copy className="w-3 h-3" />
                              Copy
                            </button>
                          </div>
                        </div>

                        {/* Prompt Injections Control */}
                        <div className="mb-4 p-3 bg-slate-100 dark:bg-slate-800/50 border border-theme rounded-lg">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <label className="text-sm font-medium text-theme-primary">
                                  Enable Prompt Injections
                                </label>
                                {!promptInjectionsEnabled && (
                                  <span className="px-2 py-0.5 text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded">
                                    Advanced
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-theme-tertiary leading-relaxed">
                                When enabled, dynamic content (phone book directory, conversation principles, context-aware data) is automatically injected into your prompt at runtime.{' '}
                                {!promptInjectionsEnabled && (
                                  <span className="text-amber-600 dark:text-amber-300 font-medium">
                                    Disable only if you have complex custom prompts that manage these elements manually.
                                  </span>
                                )}
                              </p>
                            </div>
                            <button
                              onClick={() => setPromptInjectionsEnabled(!promptInjectionsEnabled)}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 flex-shrink-0 ${
                                promptInjectionsEnabled
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-400 dark:bg-slate-600'
                              }`}
                              aria-label="Toggle prompt injections"
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                                  promptInjectionsEnabled ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {/* Allow Agent Deletion Control - Only for Receptionists */}
                        {isReceptionist && (
                          <div className="mb-4 p-3 bg-slate-100 dark:bg-slate-800/50 border border-theme rounded-lg">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  {allowDelete ? (
                                    <ShieldOff className="w-4 h-4 text-amber-400" />
                                  ) : (
                                    <Shield className="w-4 h-4 text-emerald-400" />
                                  )}
                                  <label className="text-sm font-medium text-theme-primary">
                                    Allow Agent Deletion
                                  </label>
                                  {!allowDelete && (
                                    <span className="px-2 py-0.5 text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded">
                                      Protected
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-theme-tertiary leading-relaxed">
                                  {allowDelete 
                                    ? 'Users with delete permissions can remove this agent. Toggle off to protect this agent from accidental deletion.'
                                    : 'This agent is protected from deletion. Only prompt engineers and master admins can toggle this setting.'}
                                </p>
                              </div>
                              <button
                                onClick={toggleDeletePermission}
                                disabled={allowDeleteLoading}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 flex-shrink-0 ${
                                  allowDeleteLoading ? 'opacity-50 cursor-not-allowed' : ''
                                } ${
                                  allowDelete
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                aria-label="Toggle delete permission"
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                                    allowDelete ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        )}
                        
                        {/* Prompt Conflict Analysis */}
                        {promptInjectionsEnabled && campaign && (
                          <div className="mb-4 p-4 bg-slate-100 dark:bg-slate-800/50 border border-theme rounded-lg">
                            <PromptConflictAnalyzer
                              agentId={campaign.id}
                              agentType={isReceptionist ? 'receptionist' : 'campaign'}
                              organizationId={campaign.organization?.id || ''}
                              onAnalysisComplete={(result) => {
                                setLastAnalysisResult({
                                  hasWarnings: result.summary?.total > 0,
                                  criticalCount: result.summary?.bySeverity?.critical || 0,
                                  warningCount: result.summary?.bySeverity?.warning || 0
                                });
                              }}
                            />
                          </div>
                        )}
                        
                        {/* Switchable Content Area */}
                        <div className="min-h-[500px]">
                          {showInjectedPrompt ? (
                            /* Preview Mode - Read-only with Injections */
                            <PromptPreviewPanel
                              agentId={campaign?.id || ''}
                              agentType={isReceptionist ? 'receptionist' : 'campaign'}
                              rawPrompt={promptContent}
                              showInjected={true}
                              promptInjectionsEnabled={promptInjectionsEnabled}
                              className=""
                            />
                          ) : (
                            /* Edit Mode - Editable Textarea */
                            <textarea
                              value={promptContent}
                              onChange={(e) => setPromptContent(e.target.value)}
                              placeholder="Enter your AI agent prompt here. Use {{variable_name}} for template variables..."
                              className="min-h-[500px] w-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-3 text-theme-primary placeholder-slate-400 dark:placeholder-slate-500 
                                       focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-y font-mono text-sm"
                            />
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'templates' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-theme-primary">
                          Industry Templates
                        </h3>
                        {templatesLoading && (
                          <Loader2 className="w-5 h-5 animate-spin text-theme-secondary" />
                        )}
                      </div>

                      {industryTemplates.length === 0 && !templatesLoading ? (
                        <div className="text-center py-12 text-theme-secondary">
                          <Sparkles className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <p>No templates available for {campaign.organization.industry}</p>
                        </div>
                      ) : (
                        <div className="grid gap-4">
                          {industryTemplates.map((template) => (
                            <motion.div
                              key={template.id}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              className={`p-4 rounded-lg border cursor-pointer transition-all duration-200 ${
                                selectedTemplate === template.id
                                  ? 'bg-purple-100 dark:bg-purple-500/10 border-purple-300 dark:border-purple-400/30'
                                  : 'bg-slate-50 dark:bg-slate-800/50 border-theme hover:bg-slate-100 dark:hover:bg-slate-700/50'
                              }`}
                              onClick={() => applyTemplate(template)}
                            >
                              <div className="flex items-start justify-between">
                                <div className="flex-1">
                                  <h4 className="font-medium text-theme-primary mb-1">{template.name}</h4>
                                  <p className="text-sm text-theme-secondary mb-2">{template.description}</p>
                                  <div className="text-xs text-theme-tertiary font-mono bg-slate-100 dark:bg-slate-900/50 rounded p-2 max-h-20 overflow-y-auto">
                                    {template.prompt_content.substring(0, 200)}
                                    {template.prompt_content.length > 200 && '...'}
                                  </div>
                                </div>
                                <motion.button
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="ml-4 px-3 py-1 bg-purple-500/20 text-purple-300 rounded text-sm hover:bg-purple-500/30"
                                >
                                  Apply
                                </motion.button>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'variables' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-theme-primary">Template Variables</h3>
                        <motion.button
                          onClick={addNewVariable}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className="px-3 py-1 bg-purple-500/20 text-purple-300 rounded text-sm hover:bg-purple-500/30"
                        >
                          Add Variable
                        </motion.button>
                      </div>

                      <div className="space-y-3">
                        {Object.entries(templateVariables).map(([key, value]) => (
                          <motion.div
                            key={key}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-theme"
                          >
                            <div className="flex-shrink-0 w-32">
                              <code className="text-sm text-purple-300">{'{{' + key + '}}'}</code>
                            </div>
                            <input
                              type="text"
                              value={value}
                              onChange={(e) => handleVariableChange(key, e.target.value)}
                              placeholder="Enter value..."
                              className="flex-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded px-3 py-1 text-theme-primary placeholder-slate-400 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            />
                            <motion.button
                              onClick={() => removeVariable(key)}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              className="p-1 text-red-400 hover:bg-red-500/20 rounded"
                            >
                              <X className="w-4 h-4" />
                            </motion.button>
                          </motion.div>
                        ))}
                      </div>

                      {Object.keys(templateVariables).length === 0 && (
                        <div className="text-center py-8 text-theme-secondary">
                          <Code className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <p>No template variables defined</p>
                          <p className="text-sm">Add variables to customize your prompt</p>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'tools' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-theme-primary">UltraVox Tools</h3>
                        <div className="flex items-center gap-2">
                          {selectedToolIds === null && (
                            <span className="text-xs text-slate-400 bg-slate-700/30 px-2 py-1 rounded">
                              Using default tools
                            </span>
                          )}
                          <motion.button
                            onClick={saveTools}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            disabled={saving}
                            className="px-3 py-1 bg-purple-500/20 text-purple-300 rounded text-sm hover:bg-purple-500/30 flex items-center gap-1 disabled:opacity-50"
                          >
                            <Save className="w-3 h-3" />
                            {saving ? 'Saving...' : 'Save Tools'}
                          </motion.button>
                        </div>
                      </div>

                      {toolsError && (
                        <div className="bg-red-500/10 border border-red-400/30 rounded-lg p-4 flex items-start gap-3">
                          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm text-red-300 font-medium mb-1">Tools Loading Error</p>
                            <p className="text-xs text-red-200/80 mb-3">{toolsError}</p>
                            <motion.button
                              onClick={() => {
                                setToolsRetryCount(0);
                                setToolsError(null);
                                loadTools();
                              }}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              className="px-3 py-1.5 bg-red-500/20 text-red-300 rounded text-xs hover:bg-red-500/30 flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry Loading Tools
                            </motion.button>
                          </div>
                        </div>
                      )}

                      {toolsLoading ? (
                        <div className="flex items-center justify-center py-12">
                          <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
                          <span className="ml-3 text-theme-secondary">Loading tools...</span>
                        </div>
                      ) : !toolsError && (
                        <>
                          <div className="bg-blue-500/10 border border-blue-400/30 rounded-lg p-4 flex items-start gap-3">
                            <AlertCircle className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                            <div>
                              <p className="text-sm text-blue-300 font-medium mb-1">Tool Configuration</p>
                              <p className="text-xs text-blue-200/80">
                                Select which UltraVox tools this agent can use during calls. Leave all unchecked to use the default tool set.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3">
                            {availableTools.map((tool) => {
                              const isSelected = selectedToolIds === null 
                                ? true // All tools selected when using defaults
                                : selectedToolIds.includes(tool.id);
                              
                              return (
                                <motion.div
                                  key={tool.id}
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  className={`p-4 rounded-lg border cursor-pointer transition-all duration-200 ${
                                    isSelected
                                      ? 'bg-purple-100 dark:bg-purple-500/10 border-purple-300 dark:border-purple-400/30'
                                      : 'bg-slate-50 dark:bg-slate-800/50 border-theme hover:bg-slate-100 dark:hover:bg-slate-700/50'
                                  }`}
                                  onClick={() => handleToolToggle(tool.id)}
                                >
                                  <div className="flex items-start gap-3">
                                    <div className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 mt-0.5 ${
                                      isSelected 
                                        ? 'bg-purple-500 border-purple-500' 
                                        : 'border-slate-600'
                                    }`}>
                                      {isSelected && (
                                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                        </svg>
                                      )}
                                    </div>
                                    
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-1">
                                        <h4 className="font-medium text-theme-primary">{tool.name}</h4>
                                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700/50 text-theme-secondary">
                                          {tool.category}
                                        </span>
                                      </div>
                                      <p className="text-sm text-theme-secondary">{tool.description}</p>
                                    </div>
                                  </div>
                                </motion.div>
                              );
                            })}
                          </div>

                          {availableTools.length === 0 && (
                            <div className="text-center py-12 text-theme-secondary">
                              <Wrench className="w-12 h-12 mx-auto mb-4 opacity-50" />
                              <p>No tools available</p>
                              <p className="text-sm">Tools library could not be loaded</p>
                            </div>
                          )}

                          <div className="bg-slate-100 dark:bg-slate-800/30 rounded-lg p-4 border border-theme">
                            <h4 className="text-sm font-medium text-theme-primary mb-2">Selected Tools Summary</h4>
                            <p className="text-xs text-theme-secondary">
                              {selectedToolIds === null ? (
                                `Using all ${availableTools.length} default tools`
                              ) : selectedToolIds.length === 0 ? (
                                'No tools selected - agent will have no tools available'
                              ) : (
                                `${selectedToolIds.length} tool${selectedToolIds.length !== 1 ? 's' : ''} selected: ${availableTools.filter(t => selectedToolIds.includes(t.id)).map(t => t.name).join(', ')}`
                              )}
                            </p>
                          </div>
                        </>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'preview' && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-theme-primary">Preview</h3>
                        <div className="flex gap-2">
                          <button
                            onClick={() => copyToClipboard(previewContent)}
                            className="px-3 py-1 bg-slate-200 dark:bg-slate-700/50 text-theme-secondary rounded text-sm hover:bg-slate-300 dark:hover:bg-slate-600/50 flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            Copy
                          </button>
                          <button
                            onClick={updatePreview}
                            className="px-3 py-1 bg-purple-500/20 text-purple-300 rounded text-sm hover:bg-purple-500/30 flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Refresh
                          </button>
                        </div>
                      </div>

                      <div className="bg-slate-100 dark:bg-slate-800/50 border border-theme rounded-lg p-4">
                        <div className="text-sm text-theme-secondary mb-2">Final prompt with variables replaced:</div>
                        <div className="bg-white dark:bg-slate-900/50 rounded p-4 text-theme-primary font-mono text-sm whitespace-pre-wrap max-h-96 overflow-y-auto border border-slate-200 dark:border-transparent">
                          {previewContent || (
                            <span className="text-theme-tertiary">No content to preview</span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'voicemail' && isReceptionist && (
                    <motion.div
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold text-theme-primary flex items-center gap-2">
                          <Voicemail className="w-5 h-5 text-orange-400" />
                          Voicemails
                        </h3>
                      </div>
                      <VoicemailTab 
                        organizationId={campaign.organization.id}
                        receptionistConfigId={campaign.id}
                      />
                    </motion.div>
                  )}
                </div>
              </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between p-6 border-t border-theme bg-slate-100 dark:bg-slate-800/30 flex-shrink-0">
            <div className="flex gap-2">
              <motion.button
                onClick={resetForm}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-4 py-2 text-theme-secondary hover:text-theme-primary hover:bg-slate-200 dark:hover:bg-slate-700/50 rounded-lg transition-all duration-200"
              >
                Reset
              </motion.button>
            </div>

            <div className="flex items-center gap-3">
              {/* Status Badge */}
              {configurationStatus && (
                <div className={`px-3 py-1 rounded-full text-xs font-medium ${
                  configurationStatus === 'published' 
                    ? 'bg-green-500/20 text-green-600 dark:text-green-300' 
                    : 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-300'
                }`}>
                  {configurationStatus === 'published' ? '✓ Published' : '● Draft'}
                </div>
              )}
              
              <motion.button
                onClick={onClose}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-4 py-2 text-theme-secondary hover:text-theme-primary hover:bg-slate-200 dark:hover:bg-slate-700/50 rounded-lg transition-all duration-200"
              >
                Cancel
              </motion.button>
              
              {/* Save Draft Button */}
              <motion.button
                onClick={handleSaveDraft}
                disabled={saving || publishing || !promptContent.trim()}
                whileHover={{ scale: (saving || publishing) ? 1 : 1.02 }}
                whileTap={{ scale: (saving || publishing) ? 1 : 0.98 }}
                className="px-6 py-2 bg-slate-300 dark:bg-slate-700 text-theme-primary rounded-lg 
                         font-medium shadow-lg hover:bg-slate-400 dark:hover:bg-slate-600
                         disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200
                         flex items-center gap-2"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Draft
                  </>
                )}
              </motion.button>
              
              {/* Publish Button */}
              <motion.button
                onClick={() => {
                  console.log('[ConfigureAgent] Publish button clicked', {
                    saving,
                    publishing,
                    hasPrompt: !!promptContent.trim(),
                    voiceConfig,
                    canPublish: !saving && !publishing && promptContent.trim() && voiceConfig
                  });
                  
                  // Validation checks with clear error messages
                  if (!promptContent.trim()) {
                    setError('Prompt content is required before publishing');
                    return;
                  }
                  
                  if (!voiceConfig) {
                    setError('Please select a voice before publishing');
                    return;
                  }
                  
                  if (saving || publishing || checkingConflicts) {
                    return; // Already in progress
                  }
                  
                  checkConflictsBeforePublish();
                }}
                disabled={saving || publishing || checkingConflicts}
                whileHover={{ scale: (saving || publishing) ? 1 : 1.02 }}
                whileTap={{ scale: (saving || publishing) ? 1 : 0.98 }}
                title={!voiceConfig ? 'Please select a voice before publishing' : ''}
                className={`px-6 py-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg 
                         font-medium shadow-lg hover:from-green-600 hover:to-emerald-700 
                         transition-all duration-200 flex items-center gap-2
                         ${(saving || publishing) ? 'opacity-50 cursor-not-allowed' : ''}
                         ${!voiceConfig || !promptContent.trim() ? 'opacity-70' : ''}`}
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Publishing...
                  </>
                ) : checkingConflicts ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Checking...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Publish to Customer
                  </>
                )}
              </motion.button>
              
              {/* Voice Selection Warning */}
              {!voiceConfig && (
                <p className="text-xs text-orange-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  Select a voice to enable publishing
                </p>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  // Render confirmation dialog as a separate portal with higher z-index
  const confirmationDialog = (
    <AnimatePresence mode="wait">
      {showPublishConfirm && (
        <motion.div
          key="publish-confirmation-dialog"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="admin-modal rounded-xl shadow-2xl max-w-md w-full border border-theme p-6"
          >
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-green-400" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-theme-primary mb-2">
                  Publish Agent to Customer?
                </h3>
                <p className="text-sm text-theme-secondary mb-4">
                  This will:
                </p>
                <ul className="text-sm text-theme-secondary space-y-2 mb-4 list-disc list-inside">
                  <li>Mark the agent as published and ready for use</li>
                  <li>Send an email notification to the customer</li>
                  <li>Grant customer access to configure and use the agent</li>
                </ul>
                
                {lastAnalysisResult?.hasWarnings && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-amber-300">
                          Prompt Conflicts Detected
                        </p>
                        <p className="text-xs text-amber-300/80 mt-1">
                          {lastAnalysisResult.criticalCount > 0 && (
                            <span className="text-red-300">{lastAnalysisResult.criticalCount} critical, </span>
                          )}
                          {lastAnalysisResult.warningCount} warnings found. You can still publish, but consider reviewing the analysis results first.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={() => setShowPublishConfirm(false)}
                    className="px-4 py-2 text-theme-secondary hover:text-theme-primary hover:bg-slate-200 dark:hover:bg-slate-700/50 rounded-lg transition-all duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handlePublish}
                    disabled={publishing}
                    className="px-6 py-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg 
                             font-medium shadow-lg hover:from-green-600 hover:to-emerald-700 
                             disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200
                             flex items-center gap-2"
                  >
                    {publishing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Confirm & Publish
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {createPortal(modalContent, document.body)}
      {createPortal(confirmationDialog, document.body)}
    </>
  );
}
import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Sparkles, Loader2, AlertCircle, CheckCircle } from 'lucide-react';
import { useRoleComposer } from '../../contexts/RoleComposerContext';

interface RoleDetailsStepProps {
  organizationId?: string;
}

export function RoleDetailsStep({ organizationId }: RoleDetailsStepProps) {
  const { draftRole, updateDraft } = useRoleComposer();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleNameChange = (value: string) => {
    updateDraft({ name: value });
    setError(null);
  };

  const handleDescriptionChange = (value: string) => {
    updateDraft({ description: value });
  };

  const handleAISuggest = async () => {
    if (!draftRole?.name || draftRole.name.trim().length < 3) {
      setError('Please enter a role name first (minimum 3 characters)');
      return;
    }

    try {
      setGenerating(true);
      setError(null);
      setSuccess(false);

      const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
      if (!apiKey) {
        throw new Error('OpenRouter API key not configured');
      }

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': window.location.origin,
          'X-Title': 'ClearVoice Role Composer'
        },
        body: JSON.stringify({
          model: 'google/gemini-2.0-flash-exp:free',
          messages: [
            {
              role: 'user',
              content: `Generate a concise, professional description (2-3 sentences, max 200 characters) for a role named "${draftRole.name}". The description should explain the role's purpose and responsibilities. Be specific and helpful.`
            }
          ],
          max_tokens: 150,
          temperature: 0.7
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || 'Failed to generate description');
      }

      const data = await response.json();
      const generatedDescription = data.choices?.[0]?.message?.content?.trim();

      if (generatedDescription) {
        updateDraft({ description: generatedDescription });
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      } else {
        throw new Error('No description generated');
      }
    } catch (err) {
      console.error('AI suggestion error:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate description');
    } finally {
      setGenerating(false);
    }
  };

  const nameLength = draftRole?.name?.length || 0;
  const descriptionLength = draftRole?.description?.length || 0;
  const isNameValid = nameLength >= 3;
  const maxDescriptionLength = 500;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-2xl font-bold text-white mb-2">Role Details</h3>
        <p className="text-slate-400">
          Give your role a clear name and description to help team members understand its purpose.
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Error</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        </motion.div>
      )}

      {/* Success Message */}
      {success && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="flex items-start gap-3 p-4 bg-green-500/10 border border-green-400/30 text-green-300 rounded-xl"
        >
          <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p className="font-medium">Description generated successfully!</p>
        </motion.div>
      )}

      {/* Form */}
      <div className="space-y-6">
        {/* Role Name */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Role Name <span className="text-red-400">*</span>
          </label>
          <div className="relative">
            <FileText className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={draftRole?.name || ''}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g., Customer Support Manager"
              className={`w-full pl-11 pr-4 py-3 rounded-xl border bg-slate-800/50 text-white 
                       placeholder-slate-400 transition-all focus:ring-2 focus:ring-indigo-400/40 
                       ${isNameValid 
                         ? 'border-slate-600/50 focus:border-indigo-400/60' 
                         : nameLength > 0
                         ? 'border-red-400/50 focus:border-red-400/60'
                         : 'border-slate-600/50 focus:border-indigo-400/60'
                       }`}
            />
          </div>
          <div className="flex items-center justify-between mt-2">
            <div className="text-sm">
              {nameLength > 0 && !isNameValid && (
                <span className="text-red-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Minimum 3 characters required
                </span>
              )}
              {isNameValid && (
                <span className="text-green-400 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Valid name
                </span>
              )}
            </div>
            <span className={`text-xs ${nameLength > 0 ? 'text-slate-400' : 'text-slate-500'}`}>
              {nameLength} characters
            </span>
          </div>
        </div>

        {/* Role Description */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-slate-300">
              Description
            </label>
            <motion.button
              onClick={handleAISuggest}
              disabled={generating || !isNameValid}
              whileHover={{ scale: generating || !isNameValid ? 1 : 1.02 }}
              whileTap={{ scale: generating || !isNameValid ? 1 : 0.98 }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium 
                       transition-all ${
                         generating || !isNameValid
                           ? 'bg-slate-700/50 text-slate-500 cursor-not-allowed'
                           : 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white hover:shadow-lg hover:shadow-indigo-500/25'
                       }`}
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  AI Suggest
                </>
              )}
            </motion.button>
          </div>
          <textarea
            value={draftRole?.description || ''}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            placeholder="Describe the role's responsibilities and purpose..."
            rows={5}
            maxLength={maxDescriptionLength}
            className="w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-800/50 
                     text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-400/40 
                     focus:border-indigo-400/60 transition-all resize-none"
          />
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs text-slate-500">
              Optional: Let AI generate this for you based on the role name
            </p>
            <span className={`text-xs ${
              descriptionLength > maxDescriptionLength * 0.9 
                ? 'text-amber-400' 
                : descriptionLength > 0 
                ? 'text-slate-400' 
                : 'text-slate-500'
            }`}>
              {descriptionLength} / {maxDescriptionLength}
            </span>
          </div>
        </div>

        {/* Template Info */}
        {draftRole?.templateName && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                <FileText className="w-5 h-5 text-indigo-400" />
              </div>
              <div>
                <h4 className="text-sm font-medium text-white mb-1">
                  Based on Template
                </h4>
                <p className="text-sm text-slate-300">
                  {draftRole.templateName}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  You can customize the name and description as needed
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Helpful Tips */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/50"
        >
          <h4 className="text-sm font-medium text-slate-300 mb-2">💡 Tips for a great role</h4>
          <ul className="space-y-1 text-xs text-slate-400">
            <li>• Use clear, descriptive names that reflect the role's purpose</li>
            <li>• Keep descriptions concise but informative (2-3 sentences)</li>
            <li>• Focus on what the role can do and its key responsibilities</li>
            <li>• Use the AI suggestion as a starting point and customize as needed</li>
          </ul>
        </motion.div>
      </div>
    </div>
  );
}

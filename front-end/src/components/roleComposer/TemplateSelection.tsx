import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, Copy, FileText, Sparkles, Search, Loader2 } from 'lucide-react';
import { Role } from '../../types';
import { useRoleComposer } from '../../contexts/RoleComposerContext';

interface TemplateSelectionProps {
  organizationId: string;
}

export function TemplateSelection({ organizationId }: TemplateSelectionProps) {
  const { draftRole, updateDraft } = useRoleComposer();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/roles/?organizationId=${organizationId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId
          }
        }
      );

      if (!response.ok) throw new Error('Failed to fetch roles');

      const data = await response.json();
      setRoles(data.roles || []);
    } catch (error) {
      console.error('Failed to fetch roles:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTemplate = (role: Role) => {
    setSelectedTemplate(role.id);
    updateDraft({
      templateId: role.id,
      templateName: role.name,
      description: role.description || '',
    });
  };

  const handleSkip = () => {
    updateDraft({
      templateId: undefined,
      templateName: undefined
    });
  };

  const filteredRoles = roles.filter(role =>
    role.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (role.description && role.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const systemRoles = filteredRoles.filter(r => r.organization_id === null);
  const customRoles = filteredRoles.filter(r => r.organization_id !== null);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-2xl font-bold text-white mb-2">Choose a Starting Point</h3>
        <p className="text-slate-400">
          Start from scratch or clone an existing role as a template. You can customize everything in the next steps.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search templates..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-600/50 bg-slate-800/50 
                   text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-400/40 
                   focus:border-indigo-400/60 transition-all"
        />
      </div>

      {/* Start from Scratch Option */}
      <motion.button
        onClick={handleSkip}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className={`w-full p-6 rounded-xl border-2 text-left transition-all ${
          !selectedTemplate
            ? 'border-indigo-500/50 bg-indigo-500/10'
            : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/50'
        }`}
      >
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 
                        flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1">
            <h4 className="text-lg font-semibold text-white mb-1">Start from Scratch</h4>
            <p className="text-sm text-slate-400">
              Create a completely new role with custom permissions tailored to your needs.
            </p>
          </div>
        </div>
      </motion.button>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* System Templates */}
          {systemRoles.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4" />
                System Templates
              </h4>
              <div className="grid gap-3">
                {systemRoles.map((role) => (
                  <motion.button
                    key={role.id}
                    onClick={() => handleSelectTemplate(role)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={`w-full p-5 rounded-xl border-2 text-left transition-all ${
                      selectedTemplate === role.id
                        ? 'border-indigo-500/50 bg-indigo-500/10'
                        : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/50'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                        <Shield className="w-5 h-5 text-blue-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h5 className="font-semibold text-white">{role.name}</h5>
                          <Copy className="w-4 h-4 text-slate-400" />
                        </div>
                        {role.description && (
                          <p className="text-sm text-slate-400 line-clamp-2">
                            {role.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Roles */}
          {customRoles.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Your Organization's Roles
              </h4>
              <div className="grid gap-3">
                {customRoles.map((role) => (
                  <motion.button
                    key={role.id}
                    onClick={() => handleSelectTemplate(role)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className={`w-full p-5 rounded-xl border-2 text-left transition-all ${
                      selectedTemplate === role.id
                        ? 'border-indigo-500/50 bg-indigo-500/10'
                        : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/50'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                        <FileText className="w-5 h-5 text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h5 className="font-semibold text-white">{role.name}</h5>
                          <Copy className="w-4 h-4 text-slate-400" />
                        </div>
                        {role.description && (
                          <p className="text-sm text-slate-400 line-clamp-2">
                            {role.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {filteredRoles.length === 0 && (
            <div className="text-center py-8 text-slate-400">
              No templates match your search.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

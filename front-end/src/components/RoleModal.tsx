import { useState, useEffect } from 'react';
import { X, Shield, Edit3, Plus, Loader2, AlertCircle, Save } from 'lucide-react';
import { motion } from 'framer-motion';
import { Role } from '../types';
import { PermissionEditor } from './PermissionEditor';

interface RoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (roleData: any) => Promise<void>;
  role?: Role | null;
  mode?: 'create' | 'edit' | 'permissions';
  organizationId: string;
}

export function RoleModal({ 
  isOpen, 
  onClose, 
  onSave, 
  role, 
  mode = 'create',
  organizationId 
}: RoleModalProps) {
  const [currentMode, setCurrentMode] = useState(mode);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentMode(mode);
    
    if (role && (mode === 'edit' || mode === 'permissions')) {
      setName(role.name);
      setDescription(role.description || '');
      setIsActive(role.status === 'active');
    } else {
      // Reset form for create mode
      setName('');
      setDescription('');
      setIsActive(true);
    }
  }, [isOpen, role, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (currentMode === 'permissions') {
      // Permissions are handled by PermissionEditor
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const roleData = {
        name: name.trim(),
        description: description.trim() || undefined,
        is_active: isActive,
        organization_id: organizationId
      };

      await onSave(roleData);
      onClose();
    } catch (error) {
      console.error('Failed to save role:', error);
      setError(error instanceof Error ? error.message : 'Failed to save role');
    } finally {
      setLoading(false);
    }
  };

  const handlePermissionsSave = () => {
    // Refresh parent data and close modal
    onSave({});
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-800 sm:rounded-2xl shadow-2xl border border-slate-700/50 w-full sm:max-w-4xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-slate-800 flex items-center justify-between p-6 border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg">
              {currentMode === 'permissions' ? (
                <Shield className="w-5 h-5 text-indigo-400" />
              ) : currentMode === 'edit' ? (
                <Edit3 className="w-5 h-5 text-indigo-400" />
              ) : (
                <Plus className="w-5 h-5 text-indigo-400" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">
                {currentMode === 'permissions' 
                  ? 'Edit Role Permissions'
                  : currentMode === 'edit' 
                  ? 'Edit Role' 
                  : 'Create New Role'
                }
              </h2>
              <p className="text-sm text-slate-400">
                {currentMode === 'permissions' 
                  ? 'Manage specific permissions for this role'
                  : currentMode === 'edit' 
                  ? 'Update role information and settings'
                  : 'Create a custom role for your organization'
                }
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {currentMode === 'edit' && role && (
              <button
                onClick={() => setCurrentMode('permissions')}
                className="flex items-center gap-2 px-3 py-2 text-indigo-400 hover:text-indigo-300 
                         bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 
                         hover:border-indigo-500/50 rounded-lg transition-all text-sm"
              >
                <Shield className="w-4 h-4" />
                Edit Permissions
              </button>
            )}
            
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                       rounded-lg transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {currentMode === 'permissions' && role ? (
            <div className="p-6 h-full overflow-y-auto">
              <PermissionEditor
                role={role}
                organizationId={organizationId}
                onSave={handlePermissionsSave}
                onCancel={() => setCurrentMode('edit')}
              />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {error && (
                <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm font-medium">{error}</p>
                </div>
              )}

              {/* Role Name */}
              <div>
                <label htmlFor="roleName" className="block text-sm font-semibold text-slate-300 mb-2">
                  Role Name *
                </label>
                <input
                  id="roleName"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g., Office Manager, Senior Paralegal"
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70"
                />
              </div>

              {/* Description */}
              <div>
                <label htmlFor="description" className="block text-sm font-semibold text-slate-300 mb-2">
                  Description
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Describe the responsibilities and scope of this role..."
                  className="block w-full px-4 py-3 rounded-xl border border-slate-600/50 bg-slate-700/50 
                           text-white placeholder-slate-400 backdrop-blur-sm transition-all duration-200
                           focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 focus:bg-slate-700/70
                           resize-none"
                />
              </div>

              {/* Active Status */}
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-indigo-500 
                           focus:ring-indigo-400/40 focus:ring-2"
                />
                <label htmlFor="isActive" className="text-sm text-slate-300">
                  Role is active and can be assigned to users
                </label>
              </div>

              {currentMode === 'create' && (
                <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <Shield className="w-5 h-5 text-indigo-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="text-sm font-medium text-indigo-300 mb-1">
                        Permission Management
                      </h4>
                      <p className="text-xs text-slate-400">
                        After creating this role, you can assign specific permissions to control 
                        what users with this role can access and do within your organization.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="sticky bottom-0 z-10 bg-slate-800/95 supports-[backdrop-filter]:bg-slate-800/75 backdrop-blur border-t border-slate-700/50 p-6 pb-[env(safe-area-inset-bottom)]">
                <div className="flex items-center justify-end gap-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 text-slate-300 bg-slate-700/50 hover:bg-slate-600/50 
                           hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                           rounded-xl transition-all duration-200 font-semibold"
                >
                  Cancel
                </button>
                
                <button
                  type="submit"
                  disabled={loading || !name.trim()}
                  className="flex items-center gap-2 px-6 py-3 text-white bg-gradient-to-r 
                           from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 
                           disabled:from-slate-600 disabled:to-slate-600 disabled:cursor-not-allowed 
                           rounded-xl transition-all duration-200 font-semibold shadow-lg
                           hover:shadow-indigo-500/25"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {loading 
                    ? 'Saving...' 
                    : currentMode === 'edit' 
                    ? 'Save Changes' 
                    : 'Create Role'
                  }
                </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
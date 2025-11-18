import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Shield,
  FileText,
  CheckCircle,
  AlertCircle,
  Loader2,
  Save,
  Sparkles,
  Lock
} from 'lucide-react';
import { useRoleComposer } from '../../contexts/RoleComposerContext';
import { permissionsApi, PermissionCategory } from '../../services/permissionsApi';
import { useEffect } from 'react';

interface ReviewStepProps {
  organizationId: string;
  onComplete: () => void;
}

export function ReviewStep({ organizationId, onComplete }: ReviewStepProps) {
  const { draftRole, clearSavedDraft } = useRoleComposer();
  const [categories, setCategories] = useState<PermissionCategory[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const data = await permissionsApi.getPermissionCategories();
      setCategories(data);
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  };

  const permissionsByCategory = useMemo(() => {
    if (!draftRole || !categories.length) return [];

    return categories
      .map(category => {
        const categoryPermissions = category.permissions.filter(p =>
          draftRole.selectedPermissions.has(p.id)
        );
        return {
          category: category.display_name,
          count: categoryPermissions.length,
          total: category.permissions.length,
          percentage: (categoryPermissions.length / category.permissions.length) * 100,
          permissions: categoryPermissions
        };
      })
      .filter(c => c.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [draftRole, categories]);

  const handleCreateRole = async () => {
    if (!draftRole) return;

    try {
      setCreating(true);
      setError(null);

      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/roles`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organizationId
          },
          body: JSON.stringify({
            name: draftRole.name,
            description: draftRole.description,
            is_active: true,
            organization_id: organizationId
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create role');
      }

      const data = await response.json();
      const newRoleId = data.role?.id;

      if (!newRoleId) {
        throw new Error('No role ID returned from server');
      }

      if (draftRole.selectedPermissions.size > 0) {
        await permissionsApi.addPermissionsToRole(
          newRoleId,
          organizationId,
          Array.from(draftRole.selectedPermissions)
        );
      }

      clearSavedDraft();
      onComplete();
    } catch (err) {
      console.error('Failed to create role:', err);
      setError(err instanceof Error ? err.message : 'Failed to create role');
    } finally {
      setCreating(false);
    }
  };

  if (!draftRole) {
    return (
      <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl">
        <AlertCircle className="w-5 h-5 flex-shrink-0" />
        <p>No draft role found. Please start over.</p>
      </div>
    );
  }

  const isValid = draftRole.name.trim().length >= 3 && draftRole.selectedPermissions.size > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-2xl font-bold text-white mb-2">Review & Create Role</h3>
        <p className="text-slate-400">
          Review your role configuration before creating it. You can edit it later if needed.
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
            <p className="font-medium">Failed to create role</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        </motion.div>
      )}

      {/* Role Details Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 
                 border border-slate-700/50 backdrop-blur-sm"
      >
        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 
                        flex items-center justify-center flex-shrink-0">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1">
            <h4 className="text-xl font-bold text-white mb-1">{draftRole.name}</h4>
            {draftRole.description && (
              <p className="text-slate-300 leading-relaxed">{draftRole.description}</p>
            )}
          </div>
        </div>

        {draftRole.templateName && (
          <div className="flex items-center gap-2 text-sm text-slate-400 mt-4 pt-4 border-t border-slate-700/50">
            <FileText className="w-4 h-4" />
            <span>Based on template:</span>
            <span className="text-indigo-400 font-medium">{draftRole.templateName}</span>
          </div>
        )}
      </motion.div>

      {/* Permissions Summary */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-lg font-semibold text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-indigo-400" />
            Permissions Summary
          </h4>
          <span className="text-sm text-slate-400">
            {draftRole.selectedPermissions.size} total permission{draftRole.selectedPermissions.size !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="grid gap-3">
          {permissionsByCategory.map((category, index) => (
            <motion.div
              key={category.category}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="p-4 rounded-lg bg-slate-800/50 border border-slate-700/50"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-white">{category.category}</span>
                <span className="text-xs text-slate-400">
                  {category.count} / {category.total}
                </span>
              </div>
              
              <div className="relative h-2 bg-slate-700/50 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${category.percentage}%` }}
                  transition={{ duration: 0.5, delay: index * 0.05 }}
                  className="absolute left-0 top-0 h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full"
                />
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {category.permissions.slice(0, 3).map(permission => (
                  <span
                    key={permission.id}
                    className="text-xs px-2 py-1 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                  >
                    {permission.display_name}
                  </span>
                ))}
                {category.permissions.length > 3 && (
                  <span className="text-xs px-2 py-1 rounded bg-slate-700/50 text-slate-400">
                    +{category.permissions.length - 3} more
                  </span>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        {permissionsByCategory.length === 0 && (
          <div className="p-8 text-center text-slate-400 bg-slate-800/30 rounded-xl border border-slate-700/50">
            <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p>No permissions selected</p>
            <p className="text-sm mt-1">Go back to select at least one permission</p>
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="p-4 rounded-xl bg-gradient-to-br from-indigo-500/10 to-indigo-600/10 
                   border border-indigo-500/30"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center">
              <Shield className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {draftRole.selectedPermissions.size}
              </p>
              <p className="text-xs text-slate-400">Permissions</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="p-4 rounded-xl bg-gradient-to-br from-purple-500/10 to-purple-600/10 
                   border border-purple-500/30"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center">
              <FileText className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {permissionsByCategory.length}
              </p>
              <p className="text-xs text-slate-400">Categories</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3 }}
          className="p-4 rounded-xl bg-gradient-to-br from-green-500/10 to-green-600/10 
                   border border-green-500/30"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">
                {isValid ? 'Ready' : 'Invalid'}
              </p>
              <p className="text-xs text-slate-400">Status</p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Validation Warning */}
      {!isValid && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-400/30 text-amber-300 rounded-xl"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Role incomplete</p>
            <p className="text-sm mt-1">
              {draftRole.name.trim().length < 3 && 'Role name must be at least 3 characters. '}
              {draftRole.selectedPermissions.size === 0 && 'At least one permission must be selected.'}
            </p>
          </div>
        </motion.div>
      )}

      {/* Create Button */}
      <motion.button
        onClick={handleCreateRole}
        disabled={!isValid || creating}
        whileHover={{ scale: isValid && !creating ? 1.02 : 1 }}
        whileTap={{ scale: isValid && !creating ? 0.98 : 1 }}
        className={`w-full py-4 rounded-xl font-semibold text-lg transition-all flex items-center justify-center gap-3 ${
          isValid && !creating
            ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white hover:shadow-xl hover:shadow-indigo-500/25'
            : 'bg-slate-700/50 text-slate-500 cursor-not-allowed'
        }`}
      >
        {creating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Creating Role...
          </>
        ) : (
          <>
            <Save className="w-5 h-5" />
            Create Role
          </>
        )}
      </motion.button>

      {/* Info Note */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/50"
      >
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-slate-400">
            <p className="font-medium text-slate-300 mb-1">What happens next?</p>
            <ul className="space-y-1 text-xs">
              <li>• The role will be created in your organization</li>
              <li>• All selected permissions will be assigned to the role</li>
              <li>• You can assign this role to users from the team management page</li>
              <li>• Role settings can be edited later if needed</li>
            </ul>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

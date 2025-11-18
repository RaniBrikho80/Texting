import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Check,
  Search,
  Loader2,
  AlertCircle,
  ChevronRight,
  CheckCircle,
  Circle
} from 'lucide-react';
import { useRoleComposer } from '../../contexts/RoleComposerContext';
import { permissionsApi, PermissionCategory, Permission } from '../../services/permissionsApi';

interface PermissionsStepProps {
  organizationId?: string;
}

export function PermissionsStep({ organizationId }: PermissionsStepProps) {
  const { draftRole, updateDraft } = useRoleComposer();
  const [categories, setCategories] = useState<PermissionCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPermissions();
  }, []);

  const loadPermissions = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await permissionsApi.getPermissionCategories();
      setCategories(data);
      
      if (data.length > 0 && !selectedCategory) {
        setSelectedCategory(data[0].category);
      }
    } catch (err) {
      console.error('Failed to load permissions:', err);
      setError('Failed to load permissions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePermissionToggle = (permissionId: string) => {
    if (!draftRole) return;

    const newSelected = new Set(draftRole.selectedPermissions);
    if (newSelected.has(permissionId)) {
      newSelected.delete(permissionId);
    } else {
      newSelected.add(permissionId);
    }
    updateDraft({ selectedPermissions: newSelected });
  };

  const handleSelectAllInCategory = (category: PermissionCategory) => {
    if (!draftRole) return;

    const newSelected = new Set(draftRole.selectedPermissions);
    const categoryPermissions = getFilteredPermissions(category.permissions);
    const allSelected = categoryPermissions.every(p => newSelected.has(p.id));

    if (allSelected) {
      categoryPermissions.forEach(p => newSelected.delete(p.id));
    } else {
      categoryPermissions.forEach(p => newSelected.add(p.id));
    }

    updateDraft({ selectedPermissions: newSelected });
  };

  const getFilteredPermissions = (permissions: Permission[]) => {
    if (!searchQuery) return permissions;
    
    const query = searchQuery.toLowerCase();
    return permissions.filter(p =>
      p.display_name.toLowerCase().includes(query) ||
      p.name.toLowerCase().includes(query) ||
      (p.description && p.description.toLowerCase().includes(query))
    );
  };

  const categoryStats = useMemo(() => {
    return categories.map(category => {
      const totalPermissions = category.permissions.length;
      const selectedCount = category.permissions.filter(p => 
        draftRole?.selectedPermissions.has(p.id)
      ).length;
      return {
        category: category.category,
        total: totalPermissions,
        selected: selectedCount,
        percentage: totalPermissions > 0 ? (selectedCount / totalPermissions) * 100 : 0
      };
    });
  }, [categories, draftRole?.selectedPermissions]);

  const overallProgress = useMemo(() => {
    const totalPermissions = categories.reduce((sum, cat) => sum + cat.permissions.length, 0);
    const selectedCount = draftRole?.selectedPermissions.size || 0;
    return totalPermissions > 0 ? (selectedCount / totalPermissions) * 100 : 0;
  }, [categories, draftRole?.selectedPermissions]);

  const currentCategory = categories.find(c => c.category === selectedCategory);
  const filteredCurrentPermissions = currentCategory 
    ? getFilteredPermissions(currentCategory.permissions)
    : [];

  const currentCategoryStats = categoryStats.find(s => s.category === selectedCategory);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        <span className="ml-3 text-slate-300">Loading permissions...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-xl">
        <AlertCircle className="w-5 h-5 flex-shrink-0" />
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-2xl font-bold text-white mb-2">Select Permissions</h3>
        <p className="text-slate-400">
          Choose what actions this role can perform. Select by category or search for specific permissions.
        </p>
      </div>

      {/* Overall Progress */}
      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-300">Overall Coverage</span>
          <span className="text-sm text-slate-400">
            {draftRole?.selectedPermissions.size || 0} of {categories.reduce((sum, cat) => sum + cat.permissions.length, 0)} selected
          </span>
        </div>
        <div className="relative h-2 bg-slate-700/50 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${overallProgress}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="absolute left-0 top-0 h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full"
          />
        </div>
        <div className="text-xs text-slate-500 mt-1 text-right">
          {overallProgress.toFixed(1)}% complete
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search permissions..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-600/50 bg-slate-800/50 
                   text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-400/40 
                   focus:border-indigo-400/60 transition-all"
        />
      </div>

      {/* Dual Pane Layout */}
      <div className="grid grid-cols-12 gap-6">
        {/* Left Sidebar - Categories */}
        <div className="col-span-4 space-y-2">
          <h4 className="text-sm font-semibold text-slate-400 mb-3 px-2">Categories</h4>
          <div className="space-y-1">
            {categories.map(category => {
              const stats = categoryStats.find(s => s.category === category.category);
              const isSelected = selectedCategory === category.category;
              const hasSelections = (stats?.selected || 0) > 0;

              return (
                <motion.button
                  key={category.category}
                  onClick={() => setSelectedCategory(category.category)}
                  whileHover={{ x: 4 }}
                  className={`w-full p-3 rounded-lg text-left transition-all ${
                    isSelected
                      ? 'bg-indigo-500/20 border border-indigo-500/50'
                      : 'bg-slate-800/30 border border-slate-700/50 hover:bg-slate-700/30'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-sm font-medium ${
                      isSelected ? 'text-white' : 'text-slate-300'
                    }`}>
                      {category.display_name}
                    </span>
                    {isSelected && <ChevronRight className="w-4 h-4 text-indigo-400" />}
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className={`text-xs ${
                      hasSelections ? 'text-indigo-300' : 'text-slate-500'
                    }`}>
                      {stats?.selected || 0} / {stats?.total || 0}
                    </span>
                    
                    {hasSelections && (
                      <div className="flex items-center gap-1">
                        <div className="w-16 h-1 bg-slate-700 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${stats?.percentage || 0}%` }}
                            className="h-full bg-indigo-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Right Pane - Permissions */}
        <div className="col-span-8">
          {currentCategory && (
            <div className="space-y-4">
              {/* Category Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-700/50">
                <div>
                  <h4 className="text-lg font-semibold text-white">
                    {currentCategory.display_name}
                  </h4>
                  {currentCategory.description && (
                    <p className="text-sm text-slate-400 mt-1">
                      {currentCategory.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleSelectAllInCategory(currentCategory)}
                  className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors font-medium"
                >
                  {currentCategoryStats?.selected === currentCategoryStats?.total 
                    ? 'Deselect All' 
                    : 'Select All'
                  }
                </button>
              </div>

              {/* Permissions List */}
              <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
                <AnimatePresence mode="popLayout">
                  {filteredCurrentPermissions.map((permission, index) => {
                    const isSelected = draftRole?.selectedPermissions.has(permission.id);

                    return (
                      <motion.div
                        key={permission.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ delay: index * 0.02 }}
                        onClick={() => handlePermissionToggle(permission.id)}
                        className={`p-4 rounded-lg cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-indigo-500/10 border-2 border-indigo-500/50'
                            : 'bg-slate-800/50 border-2 border-slate-700/30 hover:border-slate-600/50'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${
                            isSelected
                              ? 'bg-indigo-500 border-indigo-500'
                              : 'border-slate-500'
                          }`}>
                            {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h5 className="text-sm font-medium text-white">
                                {permission.display_name}
                              </h5>
                              <code className="text-xs text-slate-400 bg-slate-700/50 px-2 py-0.5 rounded">
                                {permission.action}
                              </code>
                            </div>
                            
                            {permission.description && (
                              <p className="text-xs text-slate-400 leading-relaxed">
                                {permission.description}
                              </p>
                            )}
                          </div>

                          {isSelected && (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className="flex-shrink-0"
                            >
                              <CheckCircle className="w-5 h-5 text-indigo-400" />
                            </motion.div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {filteredCurrentPermissions.length === 0 && (
                  <div className="text-center py-8 text-slate-400">
                    <Circle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p>No permissions match your search</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Summary Footer */}
      {(draftRole?.selectedPermissions.size || 0) > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-xl bg-gradient-to-r from-indigo-500/10 to-purple-500/10 
                   border border-indigo-500/30"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 text-indigo-400" />
              <div>
                <p className="text-sm font-medium text-white">
                  {draftRole?.selectedPermissions.size} permission{(draftRole?.selectedPermissions.size || 0) !== 1 ? 's' : ''} selected
                </p>
                <p className="text-xs text-slate-400">
                  Across {categoryStats.filter(s => s.selected > 0).length} categor{categoryStats.filter(s => s.selected > 0).length !== 1 ? 'ies' : 'y'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-indigo-400">
                {overallProgress.toFixed(0)}%
              </p>
              <p className="text-xs text-slate-500">coverage</p>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { 
  Shield, 
  Check, 
  Search, 
  Filter,
  ChevronDown, 
  ChevronRight,
  Loader2,
  AlertCircle,
  Info,
  Save,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  permissionsApi, 
  Permission, 
  PermissionCategory
} from '../services/permissionsApi';
import { Role } from '../types';

interface PermissionEditorProps {
  role: Role;
  organizationId: string;
  onSave: () => void;
  onCancel: () => void;
}

export function PermissionEditor({ role, organizationId, onSave, onCancel }: PermissionEditorProps) {
  const [categories, setCategories] = useState<PermissionCategory[]>([]);
  const [currentPermissions, setCurrentPermissions] = useState<Set<string>>(new Set());
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(new Set());
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    loadPermissions();
  }, [role.id, organizationId]);

  useEffect(() => {
    // Check if there are changes
    const currentSet = new Set([...currentPermissions]);
    const selectedSet = new Set([...selectedPermissions]);
    
    const hasChanges = currentSet.size !== selectedSet.size || 
      [...currentSet].some(p => !selectedSet.has(p)) ||
      [...selectedSet].some(p => !currentSet.has(p));
    
    setHasChanges(hasChanges);
  }, [currentPermissions, selectedPermissions]);

  const loadPermissions = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load all available permissions and current role permissions
      const [allCategories, rolePermissions] = await Promise.all([
        permissionsApi.getPermissionCategories(),
        permissionsApi.getRolePermissions(role.id, organizationId)
      ]);

      setCategories(allCategories);

      // Set current permissions
      const currentPerms = new Set(rolePermissions.map(rp => rp.permission.id));
      setCurrentPermissions(currentPerms);
      setSelectedPermissions(new Set(currentPerms));

      // Expand categories that have selected permissions by default
      const categoriesToExpand = new Set<string>();
      allCategories.forEach(category => {
        const hasSelectedPermissions = category.permissions.some(p => currentPerms.has(p.id));
        if (hasSelectedPermissions) {
          categoriesToExpand.add(category.category);
        }
      });
      setExpandedCategories(categoriesToExpand);

    } catch (error) {
      console.error('Failed to load permissions:', error);
      setError('Failed to load permissions');
    } finally {
      setLoading(false);
    }
  };

  const handlePermissionToggle = (permissionId: string) => {
    const newSelected = new Set(selectedPermissions);
    if (newSelected.has(permissionId)) {
      newSelected.delete(permissionId);
    } else {
      newSelected.add(permissionId);
    }
    setSelectedPermissions(newSelected);
  };

  const toggleCategory = (category: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedCategories(newExpanded);
  };

  const handleSelectAllInCategory = (category: PermissionCategory) => {
    const newSelected = new Set(selectedPermissions);
    const categoryPermissions = getFilteredPermissions(category.permissions);
    
    const allSelected = categoryPermissions.every(p => newSelected.has(p.id));
    
    if (allSelected) {
      // Deselect all in category
      categoryPermissions.forEach(p => newSelected.delete(p.id));
    } else {
      // Select all in category
      categoryPermissions.forEach(p => newSelected.add(p.id));
    }
    
    setSelectedPermissions(newSelected);
  };

  const getFilteredPermissions = (permissions: Permission[]) => {
    return permissions.filter(permission => {
      const matchesSearch = !searchQuery || 
        permission.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        permission.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (permission.description && permission.description.toLowerCase().includes(searchQuery.toLowerCase()));
      
      return matchesSearch;
    });
  };

  const getFilteredCategories = () => {
    return categories.filter(category => {
      if (filterCategory !== 'all' && category.category !== filterCategory) {
        return false;
      }

      // Show category if it has permissions matching the search
      const filteredPermissions = getFilteredPermissions(category.permissions);
      return filteredPermissions.length > 0;
    });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);

      const permissionIds = Array.from(selectedPermissions);
      await permissionsApi.updateRolePermissions(role.id, organizationId, permissionIds);
      
      onSave();
    } catch (error) {
      console.error('Failed to save permissions:', error);
      setError(error instanceof Error ? error.message : 'Failed to save permissions');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSelectedPermissions(new Set(currentPermissions));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        <span className="ml-2 text-slate-300">Loading permissions...</span>
      </div>
    );
  }

  const filteredCategories = getFilteredCategories();
  const totalPermissions = categories.reduce((sum, cat) => sum + cat.permissions.length, 0);
  const selectedCount = selectedPermissions.size;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-slate-700/50">
        <Shield className="w-6 h-6 text-indigo-400" />
        <div>
          <h3 className="text-lg font-semibold text-white">Edit Permissions</h3>
          <p className="text-sm text-slate-400">
            Managing permissions for role: <span className="text-indigo-300">{role.name}</span>
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search permissions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-600/50 bg-slate-700/50 
                     text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-400/40 
                     focus:border-indigo-400/60 transition-all"
          />
        </div>

        {/* Category Filter */}
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="pl-10 pr-8 py-2 rounded-lg border border-slate-600/50 bg-slate-700/50 
                     text-white focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400/60 
                     appearance-none min-w-[150px]"
          >
            <option value="all">All Categories</option>
            {categories.map(category => (
              <option key={category.category} value={category.category}>
                {category.display_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm text-slate-400">
        <span>
          Selected: <span className="text-indigo-300 font-medium">{selectedCount}</span> of {totalPermissions}
        </span>
        {hasChanges && (
          <span className="flex items-center gap-1 text-amber-400">
            <AlertCircle className="w-4 h-4" />
            Unsaved changes
          </span>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-400/30 text-red-300 rounded-lg">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}

      {/* Permission Categories */}
      <div className="space-y-4 max-h-96 overflow-y-auto">
        {filteredCategories.map(category => {
          const categoryPermissions = getFilteredPermissions(category.permissions);
          const selectedInCategory = categoryPermissions.filter(p => selectedPermissions.has(p.id)).length;
          const isExpanded = expandedCategories.has(category.category);
          const allSelected = categoryPermissions.length > 0 && 
            categoryPermissions.every(p => selectedPermissions.has(p.id));
          const someSelected = selectedInCategory > 0 && !allSelected;

          return (
            <motion.div
              key={category.category}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="border border-slate-600/50 rounded-lg bg-slate-800/50"
            >
              {/* Category Header */}
              <div
                onClick={() => toggleCategory(category.category)}
                className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-700/30 
                         transition-colors rounded-t-lg"
              >
                <div className="flex items-center gap-3">
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectAllInCategory(category);
                      }}
                      className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all
                        ${allSelected 
                          ? 'bg-indigo-500 border-indigo-500' 
                          : someSelected
                          ? 'bg-indigo-500/50 border-indigo-500'
                          : 'border-slate-500 hover:border-indigo-400'
                        }`}
                    >
                      {allSelected && <Check className="w-3 h-3 text-white" />}
                      {someSelected && !allSelected && (
                        <div className="w-2 h-2 bg-white rounded" />
                      )}
                    </button>
                    
                    <h4 className="font-medium text-white">
                      {category.display_name}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    {selectedInCategory}/{categoryPermissions.length}
                  </span>
                </div>
              </div>

              {/* Category Permissions */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="border-t border-slate-600/30"
                  >
                    <div className="p-4 space-y-2">
                      {categoryPermissions.map(permission => {
                        const isSelected = selectedPermissions.has(permission.id);
                        
                        return (
                          <div
                            key={permission.id}
                            onClick={() => handlePermissionToggle(permission.id)}
                            className={`flex items-start gap-3 p-3 rounded-lg cursor-pointer transition-all
                              ${isSelected 
                                ? 'bg-indigo-500/10 border border-indigo-500/30' 
                                : 'hover:bg-slate-700/30 border border-transparent'
                              }`}
                          >
                            <div 
                              className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all mt-0.5
                                ${isSelected 
                                  ? 'bg-indigo-500 border-indigo-500' 
                                  : 'border-slate-500 hover:border-indigo-400'
                                }`}
                            >
                              {isSelected && <Check className="w-3 h-3 text-white" />}
                            </div>
                            
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <h5 className="text-sm font-medium text-white">
                                  {permission.display_name}
                                </h5>
                                <code className="text-xs text-slate-400 bg-slate-700/50 px-2 py-1 rounded">
                                  {permission.name}
                                </code>
                              </div>
                              
                              {permission.description && (
                                <p className="text-xs text-slate-400 mt-1">
                                  {permission.description}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {filteredCategories.length === 0 && (
        <div className="text-center py-8">
          <Info className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-slate-400">No permissions match your search criteria</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-700/50">
        <div className="flex items-center gap-3">
          {hasChanges && (
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2 text-slate-300 hover:text-white 
                       bg-slate-700/50 hover:bg-slate-600/50 border border-slate-600/50 
                       hover:border-slate-500/50 rounded-lg transition-all text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="px-6 py-2 text-slate-300 hover:text-white bg-slate-700/50 
                     hover:bg-slate-600/50 border border-slate-600/50 hover:border-slate-500/50 
                     rounded-lg transition-all"
          >
            Cancel
          </button>
          
          <button
            onClick={handleSave}
            disabled={!hasChanges || saving}
            className="flex items-center gap-2 px-6 py-2 text-white bg-indigo-600 
                     hover:bg-indigo-700 disabled:bg-slate-600 disabled:cursor-not-allowed 
                     rounded-lg transition-all"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
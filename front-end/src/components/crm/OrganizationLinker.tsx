import { useState, useEffect, useRef } from 'react';
import { Search, Link, Unlink, Building2, Loader2, X } from 'lucide-react';
import { crmClientsApi } from '../../lib/portalApi';

interface Organization {
  id: string;
  organization_name: string;
  logo_url?: string;
  status: string;
}

interface OrganizationLinkerProps {
  currentOrganizationId: string | null;
  currentOrganizationName?: string;
  currentOrganizationLogo?: string;
  onLink: (organizationId: string) => void;
  onUnlink: () => void;
}

export function OrganizationLinker({
  currentOrganizationId,
  currentOrganizationName,
  currentOrganizationLogo,
  onLink,
  onUnlink
}: OrganizationLinkerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch organizations when dropdown opens or search changes
  useEffect(() => {
    if (isOpen) {
      fetchOrganizations();
    }
  }, [isOpen, searchQuery]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchOrganizations = async () => {
    setLoading(true);
    try {
      const orgs = await crmClientsApi.getAllOrganizations(searchQuery || undefined);
      setOrganizations(orgs);
    } catch (error) {
      console.error('Error fetching organizations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOrg = (org: Organization) => {
    setSelectedOrg(org);
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleLink = () => {
    if (selectedOrg) {
      onLink(selectedOrg.id);
      setSelectedOrg(null);
    }
  };

  const handleUnlink = () => {
    onUnlink();
    setSelectedOrg(null);
  };

  return (
    <div className="space-y-4">
      {/* Current Organization Display */}
      {currentOrganizationId && currentOrganizationName && (
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg border border-slate-700/40 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                {currentOrganizationLogo ? (
                  <img 
                    src={currentOrganizationLogo} 
                    alt={currentOrganizationName}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div className={`w-full h-full bg-gradient-to-br from-blue-500 to-purple-600 
                              flex items-center justify-center ${currentOrganizationLogo ? 'hidden' : ''}`}>
                  <Building2 className="w-5 h-5 text-white" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Linked Organization</label>
                <div className="text-white font-medium">{currentOrganizationName}</div>
              </div>
            </div>
            <button
              onClick={handleUnlink}
              className="px-3 py-1.5 text-sm text-red-400 hover:text-red-300 
                       hover:bg-red-500/10 rounded-lg transition-all duration-200
                       flex items-center gap-2"
            >
              <Unlink className="w-4 h-4" />
              Unlink
            </button>
          </div>
        </div>
      )}

      {/* Organization Selector */}
      {!currentOrganizationId && (
        <div className="space-y-3">
          <label className="text-sm font-medium text-slate-300 block">
            Link to Platform Organization
          </label>
          
          {/* Selected Organization Preview */}
          {selectedOrg && (
            <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg border border-slate-700/40 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0">
                    {selectedOrg.logo_url ? (
                      <img 
                        src={selectedOrg.logo_url} 
                        alt={selectedOrg.organization_name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          e.currentTarget.nextElementSibling?.classList.remove('hidden');
                        }}
                      />
                    ) : null}
                    <div className={`w-full h-full bg-gradient-to-br from-blue-500 to-purple-600 
                                  flex items-center justify-center ${selectedOrg.logo_url ? 'hidden' : ''}`}>
                      <Building2 className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <span className="text-white font-medium">{selectedOrg.organization_name}</span>
                </div>
                <button
                  onClick={() => setSelectedOrg(null)}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Searchable Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsOpen(true)}
                placeholder="Search organizations..."
                className="w-full px-4 py-2.5 pl-10 bg-slate-800/50 backdrop-blur-xl 
                         border border-slate-700/40 rounded-lg text-white
                         placeholder-slate-500 focus:outline-none focus:ring-2 
                         focus:ring-blue-500/50 transition-all duration-200"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

            {/* Dropdown Menu */}
            {isOpen && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800/95 backdrop-blur-xl 
                            border border-slate-700/40 rounded-lg shadow-2xl overflow-hidden z-50
                            max-h-64 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
                  </div>
                ) : organizations.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    {searchQuery ? 'No organizations found' : 'No organizations available'}
                  </div>
                ) : (
                  <div className="py-1">
                    {organizations.map((org) => (
                      <button
                        key={org.id}
                        onClick={() => handleSelectOrg(org)}
                        className="w-full px-4 py-3 text-left hover:bg-slate-700/50 
                                 transition-colors flex items-center gap-3 group"
                      >
                        <div className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0 group-hover:scale-110
                                      transition-transform duration-200">
                          {org.logo_url ? (
                            <img 
                              src={org.logo_url} 
                              alt={org.organization_name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                e.currentTarget.nextElementSibling?.classList.remove('hidden');
                              }}
                            />
                          ) : null}
                          <div className={`w-full h-full bg-gradient-to-br from-blue-500 to-purple-600 
                                        flex items-center justify-center ${org.logo_url ? 'hidden' : ''}`}>
                            <Building2 className="w-4 h-4 text-white" />
                          </div>
                        </div>
                        <span className="text-white font-medium">{org.organization_name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Link Button */}
          {selectedOrg && (
            <button
              onClick={handleLink}
              className="w-full px-4 py-2.5 bg-gradient-to-r from-blue-500 to-purple-600
                       hover:from-blue-600 hover:to-purple-700 text-white rounded-lg
                       font-medium transition-all duration-200 flex items-center 
                       justify-center gap-2 shadow-lg hover:shadow-xl"
            >
              <Link className="w-4 h-4" />
              Link to {selectedOrg.organization_name}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

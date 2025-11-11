import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, ChevronDown, ChevronRight } from 'lucide-react';
import { DateRange, Campaign } from '../../types';
import axios from 'axios';
import { useAuth } from '../../lib/auth';
import { useOrganization } from '../../lib/context';

interface DateRangeSelectorProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  selectedCampaignId?: string | null;
  onCampaignSelect?: (campaignId: string | null, campaignName: string | null, isActive?: boolean) => void;
}

const dateRangeOptions = [
  { value: 'today' as const, label: 'Today' },
  { value: '7days' as const, label: '7 Days' },
  { value: '30days' as const, label: '30 Days' },
  { value: 'ytd' as const, label: 'Year to Date' }
];

export function DateRangeSelector({ value, onChange, selectedCampaignId, onCampaignSelect }: DateRangeSelectorProps) {
  const { user } = useAuth();
  const { organization } = useOrganization();
  const [isOpen, setIsOpen] = useState(false);
  const [showPastCampaigns, setShowPastCampaigns] = useState(false);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [hasActiveCampaign, setHasActiveCampaign] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user && organization) {
      fetchCampaigns();
    }
  }, [user, organization]);

  const fetchCampaigns = async () => {
    if (!user || !organization) return;
    
    try {
      setLoading(true);
      const apiBase = import.meta.env.VITE_API_BASE_URL || '';
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        console.error('No authentication token found');
        return;
      }
      
      const headers = {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organization.id,
        'Accept': 'application/json'
      };
      
      const response = await axios.get(`${apiBase}/api/v1/campaigns/dashboard-list`, { headers });
      if (response.data.success) {
        setCampaigns(response.data.campaigns || []);
        setHasActiveCampaign(response.data.hasActiveCampaign || false);
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  // Auto-select the most recent campaign when page loads with 'last_campaign' view
  // Also validate that selected campaign still exists in the campaign list
  // IMPORTANT: Prioritize active campaigns over past campaigns
  useEffect(() => {
    if (campaigns.length > 0 && value === 'last_campaign' && onCampaignSelect) {
      const activeCampaign = campaigns.find(c => c.status === 'active');
      const selectedCampaign = campaigns.find(c => c.id === selectedCampaignId);
      
      // If a campaign is selected, validate it
      if (selectedCampaignId) {
        if (!selectedCampaign) {
          // Selected campaign no longer exists (cross-org leak or deleted campaign)
          console.warn('[DateRangeSelector] Selected campaign', selectedCampaignId, 'not found in org campaigns - clearing selection');
          onCampaignSelect(null, null);
          // Auto-select first campaign (active if available)
          const firstCampaign = campaigns[0];
          if (firstCampaign) {
            const isActive = firstCampaign.status === 'active';
            onCampaignSelect(firstCampaign.id, firstCampaign.name, isActive);
            console.log('[DateRangeSelector] Auto-selected first campaign:', firstCampaign.name, 'isActive:', isActive);
          }
        } else if (activeCampaign && selectedCampaign.status !== 'active') {
          // An active campaign exists but a past campaign is selected - switch to active
          console.log('[DateRangeSelector] Active campaign exists, switching from', selectedCampaign.name, 'to', activeCampaign.name);
          onCampaignSelect(activeCampaign.id, activeCampaign.name, true);
        }
      } else {
        // No campaign selected, auto-select the first one (active if available)
        const firstCampaign = campaigns[0];
        if (firstCampaign) {
          const isActive = firstCampaign.status === 'active';
          onCampaignSelect(firstCampaign.id, firstCampaign.name, isActive);
          console.log('[DateRangeSelector] No campaign selected, auto-selecting first campaign:', firstCampaign.name, 'isActive:', isActive);
        }
      }
    }
  }, [campaigns, value, selectedCampaignId, onCampaignSelect]);

  const activeCampaign = campaigns.find(c => c.status === 'active');
  const pastCampaigns = campaigns.filter(c => c.status !== 'active').slice(0, 5);
  const selectedCampaign = campaigns.find(c => c.id === selectedCampaignId);

  const getSelectedLabel = () => {
    // Show loading state while campaigns are being fetched
    if (loading && value === 'last_campaign') {
      return 'Loading...';
    }
    if (selectedCampaignId && selectedCampaign) {
      return selectedCampaign.name;
    }
    if (value === 'last_campaign') {
      return 'Last Campaign';
    }
    const option = dateRangeOptions.find(o => o.value === value);
    return option?.label || 'Select Range';
  };

  const handleTimeRangeSelect = (range: DateRange) => {
    onChange(range);
    if (onCampaignSelect) {
      onCampaignSelect(null, null);
    }
    setIsOpen(false);
    setShowPastCampaigns(false);
  };

  const handleCampaignSelect = (campaign: Campaign) => {
    onChange('last_campaign');
    if (onCampaignSelect) {
      const isActive = campaign.status === 'active';
      onCampaignSelect(campaign.id, campaign.name, isActive);
    }
    setIsOpen(false);
    setShowPastCampaigns(false);
  };

  return (
    <div className="relative">
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-800/50 backdrop-blur-xl 
                 border border-slate-700/50 rounded-lg sm:rounded-xl text-white hover:bg-slate-700/50
                 hover:border-slate-600/50 transition-all duration-200 shadow-lg text-xs sm:text-sm"
      >
        <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" />
        <span className="font-medium text-xs sm:text-sm">{getSelectedLabel()}</span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" />
        </motion.div>
      </motion.button>
      
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute top-full right-0 sm:left-0 mt-2 bg-slate-800/95 backdrop-blur-xl 
                     border border-slate-700/50 rounded-lg sm:rounded-xl shadow-2xl py-1.5 sm:py-2 min-w-[180px] sm:min-w-[200px] z-50"
            onMouseLeave={() => {
              setIsOpen(false);
              setShowPastCampaigns(false);
            }}
          >
            {/* Time Range Section */}
            <div className="px-2 py-1">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2 py-1">
                Time Ranges
              </div>
              {dateRangeOptions.map((option) => (
                <motion.button
                  key={option.value}
                  onClick={() => handleTimeRangeSelect(option.value)}
                  whileHover={{ x: 4, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                  className={`w-full text-left px-3 sm:px-4 py-1.5 sm:py-2 transition-colors text-xs sm:text-sm font-medium rounded-md
                           ${value === option.value && !selectedCampaignId
                             ? 'text-white bg-slate-700/50' 
                             : 'text-slate-300 hover:text-white'
                           }`}
                >
                  {option.label}
                </motion.button>
              ))}
            </div>

            {/* Campaigns Section - only show if campaigns exist */}
            {campaigns.length > 0 && (
              <>
                <div className="border-t border-slate-700/50 my-1"></div>
                <div className="px-2 py-1">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2 py-1">
                    Campaigns
                  </div>
                  
                  {/* Current Campaign - if active */}
                  {activeCampaign && (
                    <motion.button
                      onClick={() => handleCampaignSelect(activeCampaign)}
                      whileHover={{ x: 4, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                      className={`w-full text-left px-3 sm:px-4 py-1.5 sm:py-2 transition-colors text-xs sm:text-sm font-medium rounded-md
                               ${selectedCampaignId === activeCampaign.id
                                 ? 'text-white bg-slate-700/50' 
                                 : 'text-slate-300 hover:text-white'
                               }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>Current Campaign</span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-green-500/20 text-green-300 border border-green-400/30">
                          Active
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{activeCampaign.name}</div>
                    </motion.button>
                  )}

                  {/* Past Campaigns - with hover submenu */}
                  {pastCampaigns.length > 0 && (
                    <div 
                      className="relative"
                      onMouseEnter={() => setShowPastCampaigns(true)}
                      onMouseLeave={() => setShowPastCampaigns(false)}
                    >
                      <motion.div
                        whileHover={{ x: 4, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                        className="w-full text-left px-3 sm:px-4 py-1.5 sm:py-2 transition-colors text-xs sm:text-sm font-medium rounded-md text-slate-300 hover:text-white cursor-pointer flex items-center justify-between"
                      >
                        <span>Past Campaigns</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </motion.div>

                      {/* Past Campaigns Submenu */}
                      <AnimatePresence>
                        {showPastCampaigns && (
                          <motion.div
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            className="absolute left-full top-0 ml-1 bg-slate-800/95 backdrop-blur-xl 
                                     border border-slate-700/50 rounded-lg shadow-2xl py-1.5 min-w-[200px] z-50"
                          >
                            {pastCampaigns.map((campaign) => (
                              <motion.button
                                key={campaign.id}
                                onClick={() => handleCampaignSelect(campaign)}
                                whileHover={{ x: 4, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                                className={`w-full text-left px-3 sm:px-4 py-1.5 sm:py-2 transition-colors text-xs sm:text-sm font-medium rounded-md
                                         ${selectedCampaignId === campaign.id
                                           ? 'text-white bg-slate-700/50' 
                                           : 'text-slate-300 hover:text-white'
                                         }`}
                              >
                                <div className="truncate">{campaign.name}</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {new Date(campaign.created_at).toLocaleDateString()}
                                </div>
                              </motion.button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

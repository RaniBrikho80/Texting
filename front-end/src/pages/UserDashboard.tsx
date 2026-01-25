import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Phone, PhoneIncoming, PhoneCall, Building2, Settings, LogOut, PhoneOff, Rocket, Bot } from 'lucide-react';
import { Device } from '@twilio/voice-sdk';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../lib/auth';
import { AgentStatusManager } from '../components/AgentStatusManager';
import { DashboardNav } from '../components/DashboardNav';
import { DashboardLayout } from '../components/DashboardLayout';
import { CampaignDashboard } from '../components/CampaignDashboard';
import { ManualDialModal } from '../components/ManualDialModal';
import ActiveCallsDisplay from '../components/ActiveCallsDisplay';
import { ActiveCallsDetailedViewModal } from '../components/ActiveCallsDetailedViewModal';
import { AIReceptionists } from '../components/AIReceptionists';
import { Lead, CallLead, CallParameters } from '../types';
import { TransferHistory } from '../components/TransferHistory';
import { PotentialDeals } from './PotentialDeals';
import { Scheduler } from './Scheduler';
import { DocumentCollection } from './DocumentCollection';
import { supabase } from '../lib/supabase';
import { useOrganization } from '../lib/context';
import { KPITiles } from '../components/dashboard/KPITiles';
import { QueueStatusCard } from '../components/dashboard/QueueStatusCard';
import { TodayScheduleCard } from '../components/dashboard/TodayScheduleCard';
import { RecentLeadsCard } from '../components/dashboard/RecentLeadsCard';
import { NotificationsCard } from '../components/dashboard/NotificationsCard';
// import { QualityMetricsCard } from '../components/dashboard/QualityMetricsCard'; // Removed per request
import { DateRangeSelector } from '../components/dashboard/DateRangeSelector';
import TypewriterText from '../components/TypewriterText';
import { DateRange } from '../types';
import { useTheme } from '../contexts/ThemeContext';

interface UserDashboardProps {
  onDeviceRegistrationChange?: (isRegistered: boolean) => void;
  initialHeartbeatState?: boolean;
}

export function UserDashboard({ onDeviceRegistrationChange, initialHeartbeatState }: UserDashboardProps) {
  const [device, setDevice] = useState<Device | null>(null);
  const [connection, setConnection] = useState<any>(null);
  const [extension, setExtension] = useState<string | null>(null);
  const [phoneNumber] = useState('(586) 930-6478');
  const [error, setError] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isDeviceRegistered, setIsDeviceRegistered] = useState(false);
  const [isUnregistering, setIsUnregistering] = useState(false);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date | null>(null);
  const [isDeviceReady, setIsDeviceReady] = useState<boolean>(true);
  const [isAdminView, setIsAdminView] = useState(false);
  const [activeTab, setActiveTab] = useState('call_transfers');
  const [isHeartbeatActive, setIsHeartbeatActive] = useState(initialHeartbeatState || false);
  const [activeSection, setActiveSection] = useState('Outbound');
  const [callLead, setCallLead] = useState<CallLead>({
    lead: null,
    loading: false,
    error: null
  });
  const [dateRange, setDateRange] = useState<DateRange>('last_campaign');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [selectedCampaignName, setSelectedCampaignName] = useState<string | null>(null);
  const [selectedCampaignIsActive, setSelectedCampaignIsActive] = useState<boolean>(false);

  const { user, signOut } = useAuth();
  const { organization } = useOrganization();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const isAdmin = user?.email === 'zoomvoice@clearvoice.ai';
  const previousOrgId = useRef<string | null>(null);
  const isOrgChanging = useRef<boolean>(false);

  // Reset scroll position when component mounts after org selection
  useEffect(() => {
    const justSelectedOrg = sessionStorage.getItem('justSelectedOrg');
    if (justSelectedOrg === 'true') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      sessionStorage.removeItem('justSelectedOrg');
    }
  }, []);

  // Scroll to top whenever user switches tabs/sections
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }, [activeSection]);

  // Handle extension initialization
  const handleExtensionInitialized = useCallback((newExtension: string) => {
    console.log('[Extension] Initialized:', newExtension);
    setExtension(newExtension);
  }, []);

  // Handle device initialization
  const initializeDevice = useCallback(() => {
    if (!extension) {
      setError('Extension not available');
      return;
    }
    setIsDeviceRegistered(true);
    onDeviceRegistrationChange?.(true);
  }, [extension, onDeviceRegistrationChange]);

  // Hydrate campaign selection from localStorage on mount (organization-scoped)
  useEffect(() => {
    if (!organization?.id) return;
    
    const storageKey = `dashboardCampaignSelection_${organization.id}`;
    const savedSelection = localStorage.getItem(storageKey);
    
    if (savedSelection) {
      try {
        const { campaignId, campaignName, isActive } = JSON.parse(savedSelection);
        setSelectedCampaignId(campaignId);
        setSelectedCampaignName(campaignName);
        setSelectedCampaignIsActive(isActive);
        console.log('[Dashboard] Hydrated campaign selection from localStorage:', campaignName, 'for org:', organization.id);
      } catch (error) {
        console.error('[Dashboard] Failed to parse saved campaign selection:', error);
        localStorage.removeItem(storageKey);
      }
    }
  }, [organization?.id]);

  // Clear selection when organization changes FIRST (synchronous, before paint)
  useLayoutEffect(() => {
    if (organization?.id && previousOrgId.current && previousOrgId.current !== organization.id) {
      // Mark that org is changing to prevent persistence effect from running
      isOrgChanging.current = true;
      
      // Reset selection state synchronously when switching orgs
      setSelectedCampaignId(null);
      setSelectedCampaignName(null);
      setSelectedCampaignIsActive(false);
      console.log('[Dashboard] Organization changed from', previousOrgId.current, 'to', organization.id, '- cleared campaign selection');
      
      // Reset the flag after state updates complete
      setTimeout(() => {
        isOrgChanging.current = false;
      }, 0);
    }
    previousOrgId.current = organization?.id || null;
  }, [organization?.id]);

  // Persist campaign selection to localStorage whenever it changes (organization-scoped)
  // GATE: Don't save if we just switched organizations (prevents leaking old org's data to new org's key)
  useEffect(() => {
    if (!organization?.id) return;
    
    // Skip saving if organization is currently changing
    if (isOrgChanging.current) {
      console.log('[Dashboard] Skipping localStorage save - organization is changing');
      return;
    }
    
    const storageKey = `dashboardCampaignSelection_${organization.id}`;
    
    if (selectedCampaignId && selectedCampaignName) {
      const selection = {
        campaignId: selectedCampaignId,
        campaignName: selectedCampaignName,
        isActive: selectedCampaignIsActive
      };
      localStorage.setItem(storageKey, JSON.stringify(selection));
      console.log('[Dashboard] Saved campaign selection to localStorage:', selectedCampaignName, 'for org:', organization.id);
    } else if (selectedCampaignId === null) {
      // Clear localStorage when campaign is deselected
      localStorage.removeItem(storageKey);
      console.log('[Dashboard] Cleared campaign selection from localStorage for org:', organization.id);
    }
  }, [selectedCampaignId, selectedCampaignName, selectedCampaignIsActive, organization?.id]);

  // Handle campaign selection
  const handleCampaignSelect = useCallback((campaignId: string | null, campaignName: string | null, isActive: boolean = false) => {
    setSelectedCampaignId(campaignId);
    setSelectedCampaignName(campaignName);
    setSelectedCampaignIsActive(isActive);
  }, []);

  return (
    <div
      className="min-h-screen relative overflow-hidden"
      style={{
        background: theme === 'dark'
          ? `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)`
          : `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.08) 0%, transparent 50%),
             linear-gradient(135deg, #F5F0EA 0%, #EAE1D8 25%, #E5DBD1 50%, #EAE1D8 75%, #F5F0EA 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.06) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.06) 0%, transparent 50%)`
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <div
            key={i}
            className={`absolute w-1 h-1 rounded-full animate-pulse ${theme === 'dark' ? 'bg-white/10' : 'bg-indigo-500/15'}`}
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
          />
        ))}
      </div>

      <DashboardLayout>
        <div className="px-3 sm:px-6 lg:px-8 relative z-10 pt-4 sm:pt-6 lg:pt-8">
          {/* CTA Buttons */}
          <div className="mb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Create a Campaign CTA */}
              <motion.button
                onClick={() => navigate('/agentic-calling/outbound')}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                className={`group relative overflow-hidden rounded-2xl p-6 transition-all duration-300
                         ${theme === 'dark'
                           ? 'bg-gradient-to-br from-purple-600 to-indigo-700 hover:from-purple-500 hover:to-indigo-600 border border-purple-500/20 hover:border-purple-400/30 shadow-xl hover:shadow-2xl hover:shadow-purple-500/30'
                           : 'bg-gradient-to-br from-purple-400 to-pink-500 hover:from-purple-500 hover:to-pink-600 border border-purple-300/40 hover:border-purple-400/50 shadow-md hover:shadow-lg hover:shadow-purple-300/30'
                         }`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-xl bg-white/10 backdrop-blur-sm 
                                flex items-center justify-center
                                group-hover:bg-white/20 transition-colors duration-300">
                    <Rocket className="w-7 h-7 icon-on-gradient" />
                  </div>
                  <div className="flex-1 text-left">
                    <h3 className="text-xl font-bold text-on-gradient mb-1">
                      Create a Campaign
                    </h3>
                    <p className="text-sm text-purple-100/80">
                      Launch your outbound calling strategy
                    </p>
                  </div>
                  <div className="text-on-gradient opacity-50 group-hover:opacity-80 transition-opacity duration-300">
                    →
                  </div>
                </div>
                
                {/* Animated gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                              -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
              </motion.button>

              {/* Create a Receptionist CTA */}
              <motion.button
                onClick={() => navigate('/agentic-calling/inbound')}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                className={`group relative overflow-hidden rounded-2xl p-6 transition-all duration-300
                         ${theme === 'dark'
                           ? 'bg-gradient-to-br from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 border border-blue-500/20 hover:border-blue-400/30 shadow-xl hover:shadow-2xl hover:shadow-blue-500/30'
                           : 'bg-gradient-to-br from-sky-400 to-teal-500 hover:from-sky-500 hover:to-teal-600 border border-sky-300/40 hover:border-sky-400/50 shadow-md hover:shadow-lg hover:shadow-sky-300/30'
                         }`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-xl bg-white/10 backdrop-blur-sm 
                                flex items-center justify-center
                                group-hover:bg-white/20 transition-colors duration-300">
                    <Bot className="w-7 h-7 icon-on-gradient" />
                  </div>
                  <div className="flex-1 text-left">
                    <h3 className="text-xl font-bold text-on-gradient mb-1">
                      Create a Receptionist
                    </h3>
                    <p className="text-sm text-blue-100/80">
                      Set up your AI-powered assistant
                    </p>
                  </div>
                  <div className="text-on-gradient opacity-50 group-hover:opacity-80 transition-opacity duration-300">
                    →
                  </div>
                </div>
                
                {/* Animated gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                              -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
              </motion.button>
            </div>
          </div>

          {/* Results Header with Date Range Selector */}
          <div className="mb-4 sm:mb-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3 sm:gap-4">
                <h2 className="text-base sm:text-lg font-medium text-theme-secondary">
                  {selectedCampaignId && selectedCampaignName
                    ? (selectedCampaignIsActive 
                        ? 'Results from your current campaign'
                        : `Results from ${selectedCampaignName}`)
                    : dateRange === 'last_campaign' 
                    ? 'Results from your most recent campaign' 
                    : dateRange === 'today'
                    ? "Today's Results"
                    : dateRange === '7days'
                    ? 'Results from the last 7 days'
                    : dateRange === '30days'
                    ? 'Results from the last 30 days'
                    : 'Year to Date Results'
                  }
                </h2>
                
                {/* Date Range Selector next to the text */}
                <div className="hidden sm:block">
                  <DateRangeSelector 
                    value={dateRange} 
                    onChange={setDateRange}
                    selectedCampaignId={selectedCampaignId}
                    onCampaignSelect={handleCampaignSelect}
                  />
                </div>
              </div>
              
              {/* Mobile Date Range Selector */}
              <div className="w-full sm:hidden">
                <DateRangeSelector 
                  value={dateRange} 
                  onChange={setDateRange}
                  selectedCampaignId={selectedCampaignId}
                  onCampaignSelect={handleCampaignSelect}
                />
              </div>
            </div>
          </div>

          {/* Dashboard Grid */}
          <div className="space-y-4 sm:space-y-6">
            {/* Row 1: KPI Strip + Active Calls */}
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              {/* KPI Strip - 6 columns */}
              <div className="col-span-12">
                <KPITiles 
                  dateRange={dateRange} 
                  campaignId={selectedCampaignId}
                  campaignName={selectedCampaignName}
                />
              </div>
            </div>

            {/* Row 2: Queue Status + Notifications */}
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              {/* Queue Status - 4 columns */}
              <div className="col-span-12 lg:col-span-4">
                <QueueStatusCard />
              </div>
              
              {/* Notifications - 8 columns */}
              <div className="col-span-12 lg:col-span-8">
                <NotificationsCard />
              </div>
            </div>

            {/* Row 3: Today's Schedule + Recent Leads */}
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              {/* Today's Schedule - 6 columns */}
              <div className="col-span-12 lg:col-span-6">
                <TodayScheduleCard />
              </div>
              
              {/* Recent Leads - 6 columns */}
              <div className="col-span-12 lg:col-span-6">
                <RecentLeadsCard />
              </div>
            </div>

            {/* Call Handling Section */}
            <div className="space-y-6 opacity-60">
              {/* Section Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <h2 className="text-2xl font-bold text-theme-primary">Call Management</h2>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-400/30">
                    Coming Soon
                  </span>
                </div>
                
                {/* Synchronized Refresh for All Call Cards - Disabled */}
                <motion.button
                  disabled={true}
                  className="flex items-center gap-2 px-6 py-3 text-theme-tertiary surface-muted 
                           border border-theme rounded-xl
                           backdrop-blur-sm font-medium cursor-not-allowed opacity-50"
                >
                  <Phone className="w-5 h-5" />
                  Refresh All
                </motion.button>
              </div>

              {/* Call Handling Cards Grid */}
              <div className="grid grid-cols-12 gap-4">
                {/* Phone Status - 4 columns */}
                <div className="col-span-12 lg:col-span-4">
                  <div className={`backdrop-blur-xl rounded-xl transition-all duration-300 h-full
                                ${theme === 'dark' 
                                  ? 'bg-slate-800/50 border border-slate-700/50 shadow-[0_8px_32px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)] hover:border-slate-600/50' 
                                  : 'bg-white/80 border border-slate-200/70 shadow-lg hover:shadow-xl'}`}>
                    {/* Aligned Header */}
                    <div className={`p-5 border-b ${theme === 'dark' ? 'border-slate-600/50' : 'border-slate-200/50'}`}>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(59,130,246,0.3)]">
                          <Phone className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-theme-primary">Phone Status</h3>
                          <p className="text-sm text-theme-secondary">Device registration</p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="p-5">
                      <div className="space-y-4">
                        <AgentStatusManager
                          onExtensionInitialized={handleExtensionInitialized}
                          onDeviceRegistrationChange={onDeviceRegistrationChange}
                          initialHeartbeatState={initialHeartbeatState}
                          isDeviceReady={isDeviceReady}
                          deviceRegistered={isDeviceRegistered}
                          initializeDevice={initializeDevice}
                        />
                      </div>
                      
                      {error && (
                        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mt-4 backdrop-blur-sm">
                          <p className="text-sm text-red-300">{error}</p>
                        </div>
                      )}
                      
                      {isDeviceRegistered && (
                        <div className={`mt-6 pt-4 border-t ${theme === 'dark' ? 'border-slate-600/50' : 'border-slate-200/50'}`}>
                          <div className="grid grid-cols-1 gap-3">
                            <div>
                              <p className="text-xs font-medium text-theme-secondary mb-2">Extension</p>
                              <div className={`rounded-lg px-3 py-2 ${theme === 'dark' ? 'bg-slate-700/50 border border-slate-600/50' : 'bg-slate-100/70 border border-slate-200/50'}`}>
                                <p className="font-mono text-sm text-theme-primary">{extension}</p>
                              </div>
                            </div>
                            <div>
                              <p className="text-xs font-medium text-theme-secondary mb-2">Phone Number</p>
                              <div className={`rounded-lg px-3 py-2 ${theme === 'dark' ? 'bg-slate-700/50 border border-slate-600/50' : 'bg-slate-100/70 border border-slate-200/50'}`}>
                                <p className="font-mono text-sm text-theme-primary">{phoneNumber}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Active Calls - 4 columns */}
                <div className="col-span-12 lg:col-span-4">
                  <div className={`backdrop-blur-xl rounded-xl transition-all duration-300 h-full
                                ${theme === 'dark' 
                                  ? 'bg-slate-800/50 border border-slate-700/50 shadow-[0_8px_32px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)] hover:border-slate-600/50' 
                                  : 'bg-white/80 border border-slate-200/70 shadow-lg hover:shadow-xl'}`}>
                    {/* Aligned Header */}
                    <div className={`p-5 border-b ${theme === 'dark' ? 'border-slate-600/50' : 'border-slate-200/50'}`}>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(16,185,129,0.3)]">
                          <PhoneCall className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-theme-primary">Active Calls</h3>
                          <p className="text-sm text-theme-secondary">Current call status</p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="p-5">
                      <div className="text-center py-8">
                        <div className="w-16 h-16 bg-emerald-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4
                                     shadow-[0_8px_24px_rgba(16,185,129,0.25)]">
                          <PhoneCall className="w-8 h-8 text-emerald-400" />
                        </div>
                        <h4 className="text-theme-primary font-medium mb-2">No Active Calls</h4>
                        <p className="text-theme-secondary text-sm">Ready to handle incoming calls</p>
                      </div>
                      
                      {/* Quick Call Actions - Disabled when no call */}
                      <div className={`flex items-center gap-2 pt-4 border-t ${theme === 'dark' ? 'border-slate-600/50' : 'border-slate-200/50'}`}>
                        {[
                          { label: 'Answer', icon: Phone, color: 'emerald' },
                          { label: 'Transfer', icon: PhoneCall, color: 'blue' },
                          { label: 'End', icon: PhoneOff, color: 'red' }
                        ].map((action) => (
                          <button
                            key={action.label}
                            disabled={true}
                            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 
                                     bg-${action.color}-500/10 border border-${action.color}-400/30 
                                     text-${action.color}-400 rounded-lg text-sm font-medium
                                     opacity-50 cursor-not-allowed transition-all duration-200`}
                          >
                            <action.icon className="w-4 h-4" />
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* Transfer History - 4 columns */}
                <div className="col-span-12 lg:col-span-4">
                  <div className={`backdrop-blur-xl rounded-xl transition-all duration-300 h-full
                                ${theme === 'dark' 
                                  ? 'bg-slate-800/50 border border-slate-700/50 shadow-[0_8px_32px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)] hover:border-slate-600/50' 
                                  : 'bg-white/80 border border-slate-200/70 shadow-lg hover:shadow-xl'}`}>
                    {/* Aligned Header */}
                    <div className={`p-5 border-b ${theme === 'dark' ? 'border-slate-600/50' : 'border-slate-200/50'}`}>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(147,51,234,0.3)]">
                          <PhoneIncoming className="w-5 h-5 text-purple-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-theme-primary">Transfer History</h3>
                          <p className="text-sm text-theme-secondary">Recent transfers</p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="p-5">
                      <TransferHistory />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DashboardLayout>
    </div>
  );
}


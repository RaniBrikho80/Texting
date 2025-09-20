import React, { useState, useEffect, useCallback } from 'react';
import { Phone, PhoneIncoming, PhoneCall, Building2, Settings, LogOut, PhoneOff } from 'lucide-react';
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
import { QualityMetricsCard } from '../components/dashboard/QualityMetricsCard';
import { DateRangeSelector } from '../components/dashboard/DateRangeSelector';
import TypewriterText from '../components/TypewriterText';
import { DateRange } from '../types';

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
  const [dateRange, setDateRange] = useState<DateRange>('ytd');

  const { user, signOut } = useAuth();
  const { organization } = useOrganization();
  const navigate = useNavigate();
  const isAdmin = user?.email === 'zoomvoice@clearvoice.ai';

  // Reset scroll position when component mounts after org selection
  useEffect(() => {
    const justSelectedOrg = sessionStorage.getItem('justSelectedOrg');
    if (justSelectedOrg === 'true') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      sessionStorage.removeItem('justSelectedOrg');
    }
  }, []);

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

  return (
    <div
      className="min-h-screen relative overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-white/10 rounded-full animate-pulse"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
          />
        ))}
      </div>

      <DashboardLayout>
        <div className="px-3 sm:px-6 lg:px-8 relative z-10">
          {/* Welcome Header */}
          <div
            className="pt-4 sm:pt-6 lg:pt-8 mb-4 sm:mb-6 lg:mb-8 relative"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0">
              <h1
                className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight leading-tight"
                style={{
                  background: `linear-gradient(135deg, 
                    #ffffff 0%, 
                    #e0e7ff 15%, 
                    #c7d2fe 35%, 
                    #a5b4fc 60%, 
                    #8b5cf6 85%, 
                    #7c3aed 100%
                  )`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                  backgroundSize: '200% 100%',
                  filter: 'drop-shadow(0 0 20px rgba(139, 92, 246, 0.3))'
                }}
              >
              </h1>
              
              {/* Date Range Selector */}
              <div className="w-full sm:w-auto">
                <DateRangeSelector 
                  value={dateRange} 
                  onChange={setDateRange}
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
                <KPITiles dateRange={dateRange} />
              </div>
            </div>

            {/* Row 2: Queue Status + Today Schedule + Recent Leads */}
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              {/* Queue Status - 4 columns */}
              <div className="col-span-12 lg:col-span-4">
                <QueueStatusCard />
              </div>
              
              {/* Today's Schedule - 4 columns */}
              <div className="col-span-12 lg:col-span-4">
                <TodayScheduleCard />
              </div>
              
              {/* Recent Leads - 4 columns */}
              <div className="col-span-12 lg:col-span-4">
                <RecentLeadsCard />
              </div>
            </div>

            {/* Row 3: Notifications + Quality Metrics */}
            <div className="grid grid-cols-12 gap-4">
              {/* Notifications - 6 columns */}
              <div className="col-span-12 lg:col-span-6">
                <NotificationsCard />
              </div>
              
              {/* Quality Metrics - 6 columns */}
              <div className="col-span-12 lg:col-span-6">
                <QualityMetricsCard dateRange={dateRange} />
              </div>
            </div>

            {/* Call Handling Section */}
            <div className="space-y-6">
              {/* Section Header */}
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-white">Call Management</h2>
                
                {/* Synchronized Refresh for All Call Cards */}
                <motion.button
                  onClick={() => {
                    // Refresh all call-related data
                    window.location.reload();
                  }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-6 py-3 text-slate-300 bg-slate-700/50 
                           hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                           rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                           backdrop-blur-sm font-medium"
                >
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                  >
                    <Phone className="w-5 h-5" />
                  </motion.div>
                  Refresh All
                </motion.button>
              </div>

              {/* Call Handling Cards Grid */}
              <div className="grid grid-cols-12 gap-4">
                {/* Phone Status - 4 columns */}
                <div className="col-span-12 lg:col-span-4">
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
                                shadow-[0_8px_32px_rgba(0,0,0,0.3)]
                                hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                                hover:border-slate-600/50
                                transition-all duration-300 h-full">
                    {/* Aligned Header */}
                    <div className="p-5 border-b border-slate-600/50">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(59,130,246,0.3)]">
                          <Phone className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-white">Phone Status</h3>
                          <p className="text-sm text-slate-400">Device registration</p>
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
                        <div className="mt-6 pt-4 border-t border-slate-600/50">
                          <div className="grid grid-cols-1 gap-3">
                            <div>
                              <p className="text-xs font-medium text-slate-400 mb-2">Extension</p>
                              <div className="bg-slate-700/50 rounded-lg px-3 py-2 border border-slate-600/50">
                                <p className="font-mono text-sm text-white">{extension}</p>
                              </div>
                            </div>
                            <div>
                              <p className="text-xs font-medium text-slate-400 mb-2">Phone Number</p>
                              <div className="bg-slate-700/50 rounded-lg px-3 py-2 border border-slate-600/50">
                                <p className="font-mono text-sm text-white">{phoneNumber}</p>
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
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
                                shadow-[0_8px_32px_rgba(0,0,0,0.3)]
                                hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                                hover:border-slate-600/50
                                transition-all duration-300 h-full">
                    {/* Aligned Header */}
                    <div className="p-5 border-b border-slate-600/50">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(16,185,129,0.3)]">
                          <PhoneCall className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-white">Active Calls</h3>
                          <p className="text-sm text-slate-400">Current call status</p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="p-5">
                      <div className="text-center py-8">
                        <div className="w-16 h-16 bg-emerald-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4
                                     shadow-[0_8px_24px_rgba(16,185,129,0.25)]">
                          <PhoneCall className="w-8 h-8 text-emerald-400" />
                        </div>
                        <h4 className="text-white font-medium mb-2">No Active Calls</h4>
                        <p className="text-slate-400 text-sm">Ready to handle incoming calls</p>
                      </div>
                      
                      {/* Quick Call Actions - Disabled when no call */}
                      <div className="flex items-center gap-2 pt-4 border-t border-slate-600/50">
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
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
                                shadow-[0_8px_32px_rgba(0,0,0,0.3)]
                                hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                                hover:border-slate-600/50
                                transition-all duration-300 h-full">
                    {/* Aligned Header */}
                    <div className="p-5 border-b border-slate-600/50">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                                     rounded-xl flex items-center justify-center
                                     shadow-[0_4px_16px_rgba(147,51,234,0.3)]">
                          <PhoneIncoming className="w-5 h-5 text-purple-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-white">Transfer History</h3>
                          <p className="text-sm text-slate-400">Recent transfers</p>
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


import { useState, useEffect, type CSSProperties } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { CalendarDays, Clock, Plus, ChevronDown, Loader2, Calendar, AlertCircle, Sparkles, Bot, Target, Phone, Mail, User, Zap, RefreshCcw, Grid3X3, List, PhoneIncoming } from 'lucide-react';
import { ScheduledCall, Appointment } from '../types';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { ScheduleCallModal } from '../components/ScheduleCallModal';
import { formatPhoneNumber } from '../utils/format';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar as BigCalendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import 'react-big-calendar/lib/css/react-big-calendar.css';

type UnifiedEvent = {
  id: string;
  title: string;
  datetime: string;
  type: 'scheduled_call' | 'appointment';
  status: string;
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  purpose?: string;
  notes?: string;
  source?: string;
  fulfillmentMode?: string;
  durationMinutes?: number;
  original: ScheduledCall | Appointment;
};

export function Scheduler() {
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCall[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCall, setExpandedCall] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const MAX_RETRIES = 3;
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarIntegrations, setCalendarIntegrations] = useState<any[]>([]);
  const [integrationsLoading, setIntegrationsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'scheduled_calls' | 'appointments'>('all');

  // Calendar setup with custom format functions
  const formatters = {
    dateFormat: 'dd',
    dayFormat: (date: Date, culture?: string, localizer?: any) => 
      format(date, 'dd'),
    dayHeaderFormat: (date: Date, culture?: string, localizer?: any) => 
      format(date, 'eeee'),
    dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }, culture?: string, localizer?: any) => 
      `${format(start, 'MMM dd')} – ${format(end, 'MMM dd')}`,
    monthHeaderFormat: (date: Date, culture?: string, localizer?: any) => 
      format(date, 'MMMM yyyy'),
    weekdayFormat: (date: Date, culture?: string, localizer?: any) => 
      format(date, 'eeee'),
  };

  const localizer = dateFnsLocalizer({
    format: (date: Date, formatStr: string) => {
      try {
        return format(date, formatStr);
      } catch (error) {
        console.warn('Date format error:', error);
        return format(date, 'yyyy-MM-dd');
      }
    },
    parse: (str: string, formatStr: string) => {
      try {
        return parse(str, formatStr, new Date());
      } catch (error) {
        console.warn('Date parse error:', error);
        return new Date(str);
      }
    },
    startOfWeek: () => startOfWeek(new Date()),
    getDay,
    locales: {},
  });

  const getUnifiedEvents = (): UnifiedEvent[] => {
    const events: UnifiedEvent[] = [];

    scheduledCalls.forEach(call => {
      events.push({
        id: call.scheduler_id,
        title: call.lead_name,
        datetime: call.scheduled_utc,
        type: 'scheduled_call',
        status: call.status,
        contactName: call.lead_name,
        contactPhone: call.lead_phone,
        contactEmail: call.lead_email,
        purpose: call.purpose_of_call,
        notes: call.notes,
        original: call
      });
    });

    appointments.forEach(appt => {
      events.push({
        id: appt.id,
        title: appt.contact_name,
        datetime: appt.appointment_datetime,
        type: 'appointment',
        status: appt.status,
        contactName: appt.contact_name,
        contactPhone: appt.contact_phone,
        contactEmail: appt.contact_email,
        purpose: appt.purpose,
        notes: appt.notes,
        source: appt.source,
        fulfillmentMode: appt.fulfillment_mode,
        durationMinutes: appt.duration_minutes,
        original: appt
      });
    });

    events.sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());

    if (activeTab === 'scheduled_calls') {
      return events.filter(e => e.type === 'scheduled_call');
    } else if (activeTab === 'appointments') {
      return events.filter(e => e.type === 'appointment');
    }
    return events;
  };

  // Convert unified events to calendar events
  const calendarEvents = getUnifiedEvents().map(event => ({
    id: event.id,
    title: `${event.contactName} - ${event.purpose || (event.type === 'appointment' ? 'Appointment' : 'Scheduled Call')}`,
    start: new Date(event.datetime),
    end: new Date(new Date(event.datetime).getTime() + (event.durationMinutes || 60) * 60 * 1000),
    resource: event,
  }));

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    fetchScheduledCalls();
    fetchAppointments();
    fetchCalendarIntegrations();
  }, []);

  const fetchAppointments = async () => {
    try {
      const orgId = localStorage.getItem('current_organization_id');
      if (!orgId) return;

      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/appointments?organization_id=${orgId}`);
      if (response.ok) {
        const data = await response.json();
        setAppointments(data.appointments || []);
      }
    } catch (error) {
      console.error('Error fetching appointments:', error);
    }
  };

  const fetchCalendarIntegrations = async () => {
    try {
      setIntegrationsLoading(true);
      const orgId = localStorage.getItem('current_organization_id');
      if (!orgId) return;

      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/calendar-integration/status?organization_id=${orgId}`);
      if (response.ok) {
        const data = await response.json();
        setCalendarIntegrations(data.integrations || []);
      }
    } catch (error) {
      console.error('Error fetching calendar integrations:', error);
    } finally {
      setIntegrationsLoading(false);
    }
  };

  const handleCalendarConnect = async (platform: string) => {
    try {
      const orgId = localStorage.getItem('current_organization_id');
      if (!orgId) return;

      // Redirect to OAuth initiation endpoint
      window.location.href = `${import.meta.env.VITE_API_BASE_URL}/api/v1/calendar-integration/auth/${platform}?organization_id=${orgId}`;
    } catch (error) {
      console.error('Error initiating calendar connection:', error);
    }
  };

  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  const fetchScheduledCalls = async (isRetry = false) => {
    try {
      if (!isRetry) {
        setLoading(true);
        setError(null);
      }

      // Get organization ID from localStorage
      const orgId = localStorage.getItem('current_organization_id');
      if (!orgId) {
        throw new Error('No organization selected');
      }

      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/ai-scheduler/?organization_id=${orgId}`, {
        headers: {
          'Accept': 'application/json',
          'Cache-Control': 'no-cache'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Server returned ${response.status}: ${errorText || response.statusText}`
        );
      }
      
      const data = await response.json();
      setScheduledCalls(Array.isArray(data) ? data : []);
      setRetryCount(0); // Reset retry count on success
    } catch (error) {
      console.error('Error fetching scheduled calls:', error);
      
      // Implement exponential backoff for retries but with more reasonable delays
      if (retryCount < MAX_RETRIES && !isRetry) {
        const backoffDelay = Math.min(Math.pow(2, retryCount) * 1000, 10000); // Cap at 10 seconds
        console.log(`Retrying in ${backoffDelay}ms... (attempt ${retryCount + 1}/${MAX_RETRIES})`);
        await delay(backoffDelay);
        setRetryCount(prev => prev + 1);
        return fetchScheduledCalls(true);
      }

      setError(
        'Unable to load scheduled calls. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleCall = async (data: any) => {
    try {
      console.log('[Schedule] Sending request:', data);
      
      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/ai-scheduler/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Schedule] Error response:', {
          status: response.status,
          text: errorText
        });
        throw new Error(
          `Failed to schedule call: ${
            response.status === 400 ? 'Invalid request data' :
            response.status === 429 ? 'Too many requests, please wait' :
            errorText || response.statusText
          }`
        );
      }

      // Refresh the calls list
      await fetchScheduledCalls();
      setShowModal(false);
    } catch (error) {
      console.error('Error scheduling call:', error);
      throw error;
    }
  };

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'failed': return 'bg-red-100 text-red-800 border-red-200';
      case 'cancelled': return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'in_progress': return 'bg-amber-100 text-amber-800 border-amber-200';
      default: return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  // Animation variants
  const pageVariants = {
    initial: { 
      opacity: 0,
      y: 20,
      scale: 0.98
    },
    animate: { 
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      y: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const cardVariants = {
    initial: { opacity: 0, y: 20, scale: 0.95 },
    animate: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="min-h-screen relative overflow-hidden"
             style={{
               background: `
                 radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
                 linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
                 radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
                 radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
               `
             }}>
          {/* Floating particles background */}
          <div className="absolute inset-0 overflow-hidden">
            {Array.from({ length: 30 }).map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-1 h-1 bg-white/10 rounded-full"
                style={{
                  left: `${Math.random() * 100}%`,
                  top: `${Math.random() * 100}%`
                }}
                animate={{
                  y: [0, -30, 0],
                  opacity: [0.1, 0.6, 0.1],
                  scale: [1, 2, 1]
                }}
                transition={{
                  duration: 6 + Math.random() * 4,
                  repeat: Infinity,
                  delay: Math.random() * 8,
                  ease: "easeInOut"
                }}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center justify-center h-64">
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center"
              >
                <motion.div 
                  className="w-20 h-20 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                           rounded-3xl flex items-center justify-center mx-auto mb-6
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)] border border-indigo-400/30"
                  animate={{
                    scale: [1, 1.05, 1],
                    rotate: [0, 5, 0, -5, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
                </motion.div>
                <h3 className="text-2xl font-bold text-white mb-2">Loading Follow-up Scheduler</h3>
                <p className="text-slate-300 font-medium">Preparing your AI-powered scheduling interface...</p>
              </motion.div>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <motion.div 
        variants={pageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
      >
        {/* Floating particles background */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-white/10 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`
              }}
              animate={{
                y: [0, -30, 0],
                opacity: [0.1, 0.6, 0.1],
                scale: [1, 2, 1]
              }}
              transition={{
                duration: 6 + Math.random() * 4,
                repeat: Infinity,
                delay: Math.random() * 8,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        {/* Ambient lighting effects */}
        <motion.div
          className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
          style={{
            background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
          }}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.1, 0.3, 0.1]
          }}
          transition={{
            duration: 8,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
        <motion.div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
          style={{
            background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
          }}
          animate={{
            scale: [1.2, 1, 1.2],
            opacity: [0.15, 0.25, 0.15]
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Enhanced Premium Header */}
          <motion.div 
            variants={cardVariants}
            className="bg-gradient-to-br from-slate-800/50 via-indigo-900/20 to-purple-900/30 
                     rounded-3xl border-2 border-slate-700/50 p-8 mb-8 
                     shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                     hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                     transition-all duration-300 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-6">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                               rounded-3xl flex items-center justify-center 
                               shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                               hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                               transition-all duration-300">
                    <Calendar className="w-10 h-10 text-white" />
                  </div>
                  <motion.div
                    animate={{
                      scale: [1, 1.2, 1],
                      rotate: [0, 10, -10, 0]
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      repeatDelay: 3
                    }}
                    className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                             rounded-full flex items-center justify-center shadow-lg"
                  >
                    <Sparkles className="w-4 h-4 text-white" />
                  </motion.div>
                </motion.div>
                <div>
                  <motion.h1 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-4xl font-bold mb-2 leading-tight"
                    style={{
                      background: `linear-gradient(135deg, 
                        #ffffff 0%, 
                        #e0e7ff 25%, 
                        #c7d2fe 50%, 
                        #a5b4fc 75%, 
                        #8b5cf6 100%
                      )`,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text'
                    }}
                  >
                    Follow-up Scheduler
                  </motion.h1>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="text-lg text-blue-100/80 font-light leading-relaxed"
                  >
                    Schedule and manage AI-powered follow-up calls with intelligent automation
                  </motion.p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                {/* View Toggle */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4, duration: 0.3 }}
                  className="flex items-center bg-slate-700/50 rounded-xl p-1 border border-slate-600/50"
                >
                  <motion.button
                    onClick={() => setViewMode('list')}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 font-semibold ${
                      viewMode === 'list'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                    }`}
                  >
                    <List className="w-4 h-4" />
                    List
                  </motion.button>
                  <motion.button
                    onClick={() => setViewMode('calendar')}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 font-semibold ${
                      viewMode === 'calendar'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                    }`}
                  >
                    <Grid3X3 className="w-4 h-4" />
                    Calendar
                  </motion.button>
                </motion.div>

                <motion.button
                  onClick={() => fetchScheduledCalls()}
                  disabled={loading}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-6 py-3 text-slate-300 bg-slate-700/50 
                           hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                           rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                           transform hover:-translate-y-0.5 font-semibold backdrop-blur-sm"
                >
                  <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </motion.button>
                
                <motion.button
                  onClick={() => setShowModal(true)}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.6, duration: 0.3 }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 
                           text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl
                           transform hover:-translate-y-0.5 font-semibold"
                >
                  <Plus className="w-5 h-5" />
                  Schedule AI Call
                </motion.button>
              </div>
            </div>

            {/* Stats Cards - Enhanced */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-8">
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.7, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(79,70,229,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Calendar className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.length}
                </div>
                <div className="text-slate-400 font-medium">Total Scheduled</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.8, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Target className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.filter(call => call.status === 'scheduled').length}
                </div>
                <div className="text-slate-400 font-medium">Pending Calls</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.9, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.filter(call => call.status === 'completed').length}
                </div>
                <div className="text-slate-400 font-medium">Completed</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 1.0, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(147,51,234,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Bot className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {Math.round(scheduledCalls.filter(call => call.status === 'completed').length / Math.max(scheduledCalls.length, 1) * 100)}%
                </div>
                <div className="text-slate-400 font-medium">Success Rate</div>
              </motion.div>
            </div>
          </motion.div>

          {/* Calendar Integrations Section */}
          <motion.div 
            variants={cardVariants}
            className="bg-gradient-to-br from-slate-800/50 via-indigo-900/20 to-purple-900/30 
                     rounded-3xl border-2 border-slate-700/50 p-8 mb-8 
                     shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                     hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                     transition-all duration-300 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                <motion.div 
                  className="w-12 h-12 bg-gradient-to-br from-cyan-500 to-blue-600 
                           rounded-2xl flex items-center justify-center 
                           shadow-[0_8px_24px_rgba(34,211,238,0.25)]"
                >
                  <Calendar className="w-6 h-6 text-white" />
                </motion.div>
                <div>
                  <h2 className="text-2xl font-bold text-white mb-1">Calendar Integrations</h2>
                  <p className="text-slate-400">Connect external calendars to prevent scheduling conflicts</p>
                </div>
              </div>
              <motion.button
                onClick={fetchCalendarIntegrations}
                disabled={integrationsLoading}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-4 py-2 text-slate-300 bg-slate-700/50 
                         hover:bg-slate-600/50 hover:text-white border border-slate-600/50 
                         rounded-lg transition-all duration-200"
              >
                <RefreshCcw className={`w-4 h-4 ${integrationsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </motion.button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Google Calendar Integration */}
              {(() => {
                const googleIntegration = calendarIntegrations.find(i => i.platform === 'google');
                const isConnected = !!googleIntegration;
                
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                             hover:border-slate-600/50 transition-all duration-300"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-r from-red-500 to-orange-500 
                                     rounded-xl flex items-center justify-center">
                          <Calendar className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-white">Google Calendar</h3>
                          <p className="text-sm text-slate-400">Gmail & Google Workspace</p>
                        </div>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        isConnected 
                          ? 'bg-emerald-100/10 text-emerald-400 border-emerald-500/30' 
                          : 'bg-slate-100/10 text-slate-400 border-slate-500/30'
                      }`}>
                        {isConnected ? 'Connected' : 'Not Connected'}
                      </div>
                    </div>
                    
                    {isConnected && googleIntegration && (
                      <div className="mb-4 p-3 bg-slate-700/50 rounded-lg">
                        <div className="flex items-center gap-2 text-sm text-slate-300">
                          <User className="w-4 h-4" />
                          <span>{googleIntegration.display_name || googleIntegration.email}</span>
                        </div>
                        {googleIntegration.last_sync_at && (
                          <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                            <Clock className="w-3 h-3" />
                            <span>Last sync: {new Date(googleIntegration.last_sync_at).toLocaleString()}</span>
                          </div>
                        )}
                      </div>
                    )}
                    
                    <motion.button
                      onClick={() => isConnected ? null : handleCalendarConnect('google')}
                      disabled={isConnected}
                      whileHover={!isConnected ? { scale: 1.02 } : {}}
                      whileTap={!isConnected ? { scale: 0.98 } : {}}
                      className={`w-full py-3 px-4 rounded-xl font-semibold transition-all duration-200 ${
                        isConnected
                          ? 'bg-slate-700/50 text-slate-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-red-600 to-orange-600 text-white hover:from-red-700 hover:to-orange-700 shadow-lg hover:shadow-xl'
                      }`}
                    >
                      {isConnected ? 'Connected' : 'Connect Google Calendar'}
                    </motion.button>
                  </motion.div>
                );
              })()}

              {/* Microsoft Outlook Integration */}
              {(() => {
                const outlookIntegration = calendarIntegrations.find(i => i.platform === 'outlook' || i.platform === 'microsoft');
                const isConnected = !!outlookIntegration;
                
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                             hover:border-slate-600/50 transition-all duration-300"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-r from-blue-600 to-cyan-600 
                                     rounded-xl flex items-center justify-center">
                          <Mail className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <h3 className="text-lg font-semibold text-white">Microsoft Outlook</h3>
                          <p className="text-sm text-slate-400">Office 365 & Outlook.com</p>
                        </div>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        isConnected 
                          ? 'bg-emerald-100/10 text-emerald-400 border-emerald-500/30' 
                          : 'bg-slate-100/10 text-slate-400 border-slate-500/30'
                      }`}>
                        {isConnected ? 'Connected' : 'Not Connected'}
                      </div>
                    </div>
                    
                    {isConnected && outlookIntegration && (
                      <div className="mb-4 p-3 bg-slate-700/50 rounded-lg">
                        <div className="flex items-center gap-2 text-sm text-slate-300">
                          <User className="w-4 h-4" />
                          <span>{outlookIntegration.display_name || outlookIntegration.email}</span>
                        </div>
                        {outlookIntegration.last_sync_at && (
                          <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                            <Clock className="w-3 h-3" />
                            <span>Last sync: {new Date(outlookIntegration.last_sync_at).toLocaleString()}</span>
                          </div>
                        )}
                      </div>
                    )}
                    
                    <motion.button
                      onClick={() => isConnected ? null : handleCalendarConnect('outlook')}
                      disabled={isConnected}
                      whileHover={!isConnected ? { scale: 1.02 } : {}}
                      whileTap={!isConnected ? { scale: 0.98 } : {}}
                      className={`w-full py-3 px-4 rounded-xl font-semibold transition-all duration-200 ${
                        isConnected
                          ? 'bg-slate-700/50 text-slate-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white hover:from-blue-700 hover:to-cyan-700 shadow-lg hover:shadow-xl'
                      }`}
                    >
                      {isConnected ? 'Connected' : 'Connect Microsoft Outlook'}
                    </motion.button>
                  </motion.div>
                );
              })()}
            </div>

            {/* Integration Benefits */}
            <div className="mt-6 p-4 bg-slate-700/30 rounded-xl border border-slate-600/30">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-600 
                             rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Zap className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white mb-1">Smart Conflict Detection</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Once connected, ClearVoice will automatically check for calendar conflicts before scheduling AI calls, 
                    ensuring optimal timing and preventing double-bookings.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Error Message - Enhanced */}
          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className="flex items-center gap-4 p-6 bg-red-500/20 border border-red-400/50
                         text-red-300 rounded-2xl backdrop-blur-sm shadow-lg mb-6"
              >
                <motion.div
                  animate={{ rotate: [0, 10, -10, 0] }}
                  transition={{ duration: 0.5 }}
                >
                  <AlertCircle className="w-6 h-6 flex-shrink-0" />
                </motion.div>
                <p className="text-base font-medium flex-1">{error}</p>
                <motion.button
                  onClick={() => {
                    setRetryCount(0);
                    fetchScheduledCalls();
                  }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="px-4 py-2 bg-red-600/20 hover:bg-red-500/30 border border-red-400/50
                           rounded-lg transition-all duration-200 font-medium"
                >
                  Try Again
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Premium Scheduled Calls Section */}
          <motion.div 
            variants={cardVariants}
            className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl overflow-hidden
                     shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                     hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300"
          >
            {/* Enhanced Header */}
            <div className="p-8 border-b border-slate-600/50 bg-slate-700/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                               rounded-2xl flex items-center justify-center
                               shadow-[0_4px_16px_rgba(147,51,234,0.3)]">
                    <CalendarDays className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-white tracking-tight">Scheduled Events</h2>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">
                      {scheduledCalls.length} scheduled call{scheduledCalls.length !== 1 ? 's' : ''} • {appointments.length} appointment{appointments.length !== 1 ? 's' : ''} • AI-powered automation
                    </p>
                  </div>
                </div>

                {/* Tab Selector */}
                <div className="flex items-center bg-slate-700/50 rounded-xl p-1 border border-slate-600/50">
                  <button
                    onClick={() => setActiveTab('all')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 font-medium text-sm ${
                      activeTab === 'all'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                    }`}
                  >
                    All
                    <span className={`px-2 py-0.5 rounded-full text-xs ${
                      activeTab === 'all' ? 'bg-indigo-500' : 'bg-slate-600'
                    }`}>
                      {scheduledCalls.length + appointments.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('scheduled_calls')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 font-medium text-sm ${
                      activeTab === 'scheduled_calls'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                    }`}
                  >
                    <Phone className="w-4 h-4" />
                    Scheduled Calls
                    <span className={`px-2 py-0.5 rounded-full text-xs ${
                      activeTab === 'scheduled_calls' ? 'bg-indigo-500' : 'bg-slate-600'
                    }`}>
                      {scheduledCalls.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('appointments')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 font-medium text-sm ${
                      activeTab === 'appointments'
                        ? 'bg-indigo-600 text-white shadow-lg'
                        : 'text-slate-300 hover:text-white hover:bg-slate-600/50'
                    }`}
                  >
                    <PhoneIncoming className="w-4 h-4" />
                    Appointments
                    <span className={`px-2 py-0.5 rounded-full text-xs ${
                      activeTab === 'appointments' ? 'bg-indigo-500' : 'bg-slate-600'
                    }`}>
                      {appointments.length}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Scheduled Calls Content */}
            <div className="min-h-[400px]">
              {viewMode === 'calendar' ? (
                /* Calendar View */
                <div className="p-6">
                  <div className="bg-slate-900 rounded-xl overflow-hidden shadow-lg" style={{ 
                    '--rbc-bg-color': '#1e293b',
                    '--rbc-today-bg': '#334155',
                    '--rbc-header-color': '#f1f5f9',
                    '--rbc-text-color': '#e2e8f0',
                    '--rbc-border-color': '#475569'
                  } as CSSProperties}>
                    <style>{`
                      .rbc-calendar {
                        background-color: var(--rbc-bg-color) !important;
                        color: var(--rbc-text-color) !important;
                      }
                      .rbc-header {
                        background-color: var(--rbc-bg-color) !important;
                        color: var(--rbc-header-color) !important;
                        border-color: var(--rbc-border-color) !important;
                        font-weight: 600;
                      }
                      .rbc-today {
                        background-color: var(--rbc-today-bg) !important;
                      }
                      .rbc-date-cell {
                        color: var(--rbc-text-color) !important;
                      }
                      .rbc-off-range-bg {
                        background-color: #0f172a !important;
                      }
                      .rbc-month-view, .rbc-time-view {
                        background-color: var(--rbc-bg-color) !important;
                        border-color: var(--rbc-border-color) !important;
                      }
                      .rbc-time-header {
                        background-color: var(--rbc-bg-color) !important;
                        border-color: var(--rbc-border-color) !important;
                      }
                      .rbc-agenda-view {
                        background-color: var(--rbc-bg-color) !important;
                      }
                      .rbc-agenda-view table {
                        background-color: var(--rbc-bg-color) !important;
                        color: var(--rbc-text-color) !important;
                      }
                      .rbc-toolbar {
                        background-color: var(--rbc-bg-color) !important;
                        color: var(--rbc-header-color) !important;
                        border-color: var(--rbc-border-color) !important;
                      }
                      .rbc-toolbar button {
                        background-color: #475569 !important;
                        color: white !important;
                        border: 1px solid #64748b !important;
                      }
                      .rbc-toolbar button:hover {
                        background-color: #64748b !important;
                      }
                      .rbc-toolbar button.rbc-active {
                        background-color: #6366f1 !important;
                        border-color: #4f46e5 !important;
                      }
                    `}</style>
                    <BigCalendar
                      localizer={localizer}
                      events={calendarEvents}
                      startAccessor="start"
                      endAccessor="end"
                      titleAccessor="title"
                      style={{ height: 600 }}
                      views={['month', 'week', 'day', 'agenda']}
                      defaultView="month"
                      eventPropGetter={(event) => ({
                        style: {
                          backgroundColor: '#6366f1',
                          borderColor: '#4f46e5',
                          color: 'white',
                          borderRadius: '8px',
                          border: 'none',
                          padding: '2px 6px',
                          fontSize: '12px',
                          fontWeight: '500',
                          boxShadow: '0 2px 4px rgba(99, 102, 241, 0.3)'
                        }
                      })}
                      dayPropGetter={(date) => ({
                        style: {
                          backgroundColor: date.getDay() === 0 || date.getDay() === 6 ? '#0f172a' : 'transparent'
                        }
                      })}
                      onSelectEvent={(event) => {
                        // Handle event click - could open a modal with call details
                        setExpandedCall(expandedCall === event.id ? null : event.id);
                      }}
                    />
                  </div>
                </div>
              ) : getUnifiedEvents().length === 0 ? (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3, duration: 0.8 }}
                  className="text-center py-16"
                >
                  <motion.div 
                    className="w-24 h-24 bg-gradient-to-br from-slate-700/50 to-slate-600/50 
                             rounded-3xl flex items-center justify-center mx-auto mb-8
                             shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                    animate={{
                      y: [0, -5, 0],
                      rotate: [0, 2, -2, 0]
                    }}
                    transition={{
                      duration: 4,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  >
                    <Calendar className="w-12 h-12 text-slate-400" />
                  </motion.div>
                  <h3 className="text-2xl font-bold text-white mb-3">No Events Scheduled</h3>
                  <p className="text-slate-400 text-lg mb-8 max-w-md mx-auto leading-relaxed">
                    Get started by scheduling AI-powered follow-up calls or booking appointments via your AI receptionist
                  </p>
                  <motion.button
                    onClick={() => setShowModal(true)}
                    whileHover={{ scale: 1.05, y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 
                             text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                             transition-all duration-200 shadow-lg hover:shadow-xl
                             transform hover:-translate-y-0.5 text-lg font-semibold"
                  >
                    <Plus className="w-6 h-6" />
                    Schedule Your First Call
                  </motion.button>
                </motion.div>
              ) : (
                <div className="divide-y divide-slate-600/30">
                  <AnimatePresence>
                    {getUnifiedEvents().map((event, index) => (
                      <motion.div
                        key={event.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ delay: index * 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="hover:bg-slate-700/30 transition-all duration-200"
                      >
                        <motion.div 
                          className="p-8 cursor-pointer"
                          onClick={() => setExpandedCall(
                            expandedCall === event.id ? null : event.id
                          )}
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.99 }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-6">
                              <motion.div 
                                className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm border ${
                                  event.type === 'appointment' 
                                    ? 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border-emerald-400/30'
                                    : 'bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border-indigo-400/30'
                                }`}
                                whileHover={{ scale: 1.1, rotate: 5 }}
                              >
                                {event.type === 'appointment' ? (
                                  <PhoneIncoming className="w-8 h-8 text-emerald-400" />
                                ) : (
                                  <Bot className="w-8 h-8 text-indigo-400" />
                                )}
                              </motion.div>
                              <div>
                                <div className="flex items-center gap-3 mb-1">
                                  <h3 className="text-xl font-bold text-white">{event.contactName}</h3>
                                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                    event.type === 'appointment'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                  }`}>
                                    {event.type === 'appointment' ? 'Appointment' : 'Scheduled Call'}
                                  </span>
                                  {event.source === 'inbound_receptionist' && (
                                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                      AI Receptionist
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-4 text-slate-300">
                                  {event.contactPhone && (
                                    <div className="flex items-center gap-2">
                                      <Phone className="w-4 h-4" />
                                      <span className="font-mono">{formatPhoneNumber(event.contactPhone)}</span>
                                    </div>
                                  )}
                                  {event.contactEmail && (
                                    <div className="flex items-center gap-2">
                                      <Mail className="w-4 h-4" />
                                      <span>{event.contactEmail}</span>
                                    </div>
                                  )}
                                </div>
                                <div className="mt-2 text-sm text-slate-400">
                                  {event.purpose || (event.type === 'appointment' ? 'Appointment booked via AI' : 'Scheduled follow-up call')}
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-6">
                              <div className="text-right">
                                <div className="text-lg font-bold text-white mb-1">
                                  {formatDateTime(event.datetime)}
                                </div>
                                <div className="flex items-center gap-2 justify-end">
                                  {event.durationMinutes && (
                                    <span className="text-xs text-slate-400">
                                      {event.durationMinutes} min
                                    </span>
                                  )}
                                  <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(event.status)}`}>
                                    {event.status.charAt(0).toUpperCase() + event.status.slice(1).replace('_', ' ')}
                                  </span>
                                </div>
                              </div>
                              <motion.div
                                animate={{ rotate: expandedCall === event.id ? 180 : 0 }}
                                transition={{ duration: 0.2 }}
                              >
                                <ChevronDown className="w-6 h-6 text-slate-400" />
                              </motion.div>
                            </div>
                          </div>
                        </motion.div>

                        {/* Expanded Details */}
                        <AnimatePresence>
                          {expandedCall === event.id && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                              className="border-t border-slate-600/50 bg-slate-700/30 overflow-hidden"
                            >
                              <div className="p-8 space-y-6">
                                {/* Event Type Badge */}
                                <div className="flex items-center gap-3">
                                  <span className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                                    event.type === 'appointment'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                  }`}>
                                    {event.type === 'appointment' ? 'Appointment' : 'Scheduled Call'}
                                  </span>
                                  {event.source && (
                                    <span className="px-3 py-1.5 rounded-lg text-sm font-medium bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                      Source: {event.source.replace(/_/g, ' ')}
                                    </span>
                                  )}
                                  {event.fulfillmentMode && (
                                    <span className="px-3 py-1.5 rounded-lg text-sm font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                      {event.fulfillmentMode === 'ai_auto_call' ? 'AI Auto-Call' : 
                                       event.fulfillmentMode === 'human_live_transfer' ? 'Live Transfer' : 'Manual'}
                                    </span>
                                  )}
                                </div>

                                {/* Contact Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-3">
                                    <h4 className="text-lg font-bold text-white flex items-center gap-2">
                                      <User className="w-5 h-5 text-blue-400" />
                                      Contact Details
                                    </h4>
                                    <div className="bg-slate-600/30 rounded-xl p-4 border border-slate-500/30 space-y-2">
                                      <div className="flex justify-between">
                                        <span className="text-slate-400">Name:</span>
                                        <span className="text-white font-medium">{event.contactName}</span>
                                      </div>
                                      {event.contactPhone && (
                                        <div className="flex justify-between">
                                          <span className="text-slate-400">Phone:</span>
                                          <span className="text-white font-mono">{formatPhoneNumber(event.contactPhone)}</span>
                                        </div>
                                      )}
                                      {event.contactEmail && (
                                        <div className="flex justify-between">
                                          <span className="text-slate-400">Email:</span>
                                          <span className="text-white">{event.contactEmail}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  
                                  <div className="space-y-3">
                                    <h4 className="text-lg font-bold text-white flex items-center gap-2">
                                      <Target className="w-5 h-5 text-emerald-400" />
                                      Event Details
                                    </h4>
                                    <div className="bg-slate-600/30 rounded-xl p-4 border border-slate-500/30 space-y-2">
                                      <div className="flex justify-between">
                                        <span className="text-slate-400">Scheduled:</span>
                                        <span className="text-white font-medium">{formatDateTime(event.datetime)}</span>
                                      </div>
                                      {event.durationMinutes && (
                                        <div className="flex justify-between">
                                          <span className="text-slate-400">Duration:</span>
                                          <span className="text-white">{event.durationMinutes} minutes</span>
                                        </div>
                                      )}
                                      {event.purpose && (
                                        <div className="flex justify-between">
                                          <span className="text-slate-400">Purpose:</span>
                                          <span className="text-white text-sm">{event.purpose}</span>
                                        </div>
                                      )}
                                      {event.notes && (
                                        <div className="mt-3 pt-3 border-t border-slate-500/30">
                                          <span className="text-slate-400 text-sm">Notes:</span>
                                          <p className="text-white text-sm mt-1">{event.notes}</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </motion.div>

          {/* Schedule Call Modal */}
          <ScheduleCallModal
            isOpen={showModal}
            onClose={() => setShowModal(false)}
            onSubmit={handleScheduleCall}
          />
        </div>

        {/* Ambient lighting effects */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <motion.div
            className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
            style={{
              background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
              transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
            }}
            animate={{
              scale: [1, 1.2, 1],
              opacity: [0.1, 0.3, 0.1]
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
          
          <motion.div
            className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
            style={{
              background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
              transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
            }}
            animate={{
              scale: [1.2, 1, 1.2],
              opacity: [0.15, 0.25, 0.15]
            }}
            transition={{
              duration: 10,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
        </div>
      </motion.div>
    </DashboardLayout>
  );
}
import React, { useState, useEffect } from 'react';
import { Users, CheckCircle2, AlertCircle, Loader2, RefreshCcw, Calendar, Filter, Search, Clock, UserPlus, Smartphone, MessageSquare, Cake, BadgeCheck, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { motion } from 'framer-motion';

interface LoyaltyMember {
  id: string;
  name: string;
  phone: string;
  email?: string;
  dateOfBirth: string;
  enrollmentDate: string;
  verificationStatus: 'verified' | 'failed' | 'pending';
  optedIntoSMS: boolean;
  source: 'in-store' | 'online' | 'phone';
  lastVisit?: string;
  points: number;
}

export function LoyaltyEnrollments() {
  const { organization } = useOrganization();
  const [members, setMembers] = useState<LoyaltyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'failed' | 'pending'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'in-store' | 'online' | 'phone'>('all');
  const [expandedMember, setExpandedMember] = useState<string | null>(null);
  const [enrollmentStats, setEnrollmentStats] = useState({
    total: 0,
    verified: 0,
    failed: 0,
    pending: 0,
    todayCount: 0,
    weekCount: 0,
    smsOptIn: 0
  });
  const [realtimeEnrollments, setRealtimeEnrollments] = useState<LoyaltyMember[]>([]);

  useEffect(() => {
    fetchMembers();
    
    // Simulate realtime enrollments with a timer
    const interval = setInterval(() => {
      simulateNewEnrollment();
    }, 15000); // New enrollment every 15 seconds
    
    return () => clearInterval(interval);
  }, []);

  const fetchMembers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Simulate API call with timeout
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Mock loyalty members data
      const mockMembers: LoyaltyMember[] = [
        {
          id: '1',
          name: 'John Smith',
          phone: '(555) 123-4567',
          email: 'john.smith@example.com',
          dateOfBirth: '1985-06-15',
          enrollmentDate: '2025-06-10T14:30:00Z',
          verificationStatus: 'verified',
          optedIntoSMS: true,
          source: 'in-store',
          lastVisit: '2025-06-15T10:45:00Z',
          points: 250
        },
        {
          id: '2',
          name: 'Sarah Johnson',
          phone: '(555) 987-6543',
          email: 'sarah.j@example.com',
          dateOfBirth: '1990-03-22',
          enrollmentDate: '2025-06-12T11:15:00Z',
          verificationStatus: 'verified',
          optedIntoSMS: true,
          source: 'online',
          lastVisit: '2025-06-14T16:30:00Z',
          points: 175
        },
        {
          id: '3',
          name: 'Michael Brown',
          phone: '(555) 456-7890',
          dateOfBirth: '1978-11-08',
          enrollmentDate: '2025-06-14T09:45:00Z',
          verificationStatus: 'pending',
          optedIntoSMS: false,
          source: 'phone',
          points: 50
        },
        {
          id: '4',
          name: 'Emily Davis',
          phone: '(555) 234-5678',
          email: 'emily.davis@example.com',
          dateOfBirth: '1995-08-30',
          enrollmentDate: '2025-06-15T13:20:00Z',
          verificationStatus: 'verified',
          optedIntoSMS: true,
          source: 'in-store',
          lastVisit: '2025-06-15T13:20:00Z',
          points: 100
        },
        {
          id: '5',
          name: 'Robert Wilson',
          phone: '(555) 876-5432',
          dateOfBirth: '1982-04-17',
          enrollmentDate: '2025-06-15T15:10:00Z',
          verificationStatus: 'failed',
          optedIntoSMS: true,
          source: 'in-store',
          points: 0
        },
        {
          id: '6',
          name: 'Jennifer Martinez',
          phone: '(555) 345-6789',
          email: 'jennifer.m@example.com',
          dateOfBirth: '1988-12-03',
          enrollmentDate: '2025-06-13T10:30:00Z',
          verificationStatus: 'verified',
          optedIntoSMS: true,
          source: 'online',
          lastVisit: '2025-06-14T11:45:00Z',
          points: 320
        },
        {
          id: '7',
          name: 'David Thompson',
          phone: '(555) 654-3210',
          dateOfBirth: '1975-09-25',
          enrollmentDate: '2025-06-11T16:50:00Z',
          verificationStatus: 'verified',
          optedIntoSMS: false,
          source: 'phone',
          lastVisit: '2025-06-12T14:15:00Z',
          points: 75
        }
      ];
      
      setMembers(mockMembers);
      
      // Calculate enrollment stats
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      weekAgo.setHours(0, 0, 0, 0);
      
      const stats = {
        total: mockMembers.length,
        verified: mockMembers.filter(m => m.verificationStatus === 'verified').length,
        failed: mockMembers.filter(m => m.verificationStatus === 'failed').length,
        pending: mockMembers.filter(m => m.verificationStatus === 'pending').length,
        todayCount: mockMembers.filter(m => new Date(m.enrollmentDate) >= today).length,
        weekCount: mockMembers.filter(m => new Date(m.enrollmentDate) >= weekAgo).length,
        smsOptIn: mockMembers.filter(m => m.optedIntoSMS).length
      };
      
      setEnrollmentStats(stats);
      
      // Initialize realtime enrollments with the most recent ones
      const sortedMembers = [...mockMembers].sort((a, b) => 
        new Date(b.enrollmentDate).getTime() - new Date(a.enrollmentDate).getTime()
      );
      
      setRealtimeEnrollments(sortedMembers.slice(0, 3));
    } catch (error) {
      console.error('Error fetching loyalty members:', error);
      setError('Failed to load loyalty members');
    } finally {
      setLoading(false);
    }
  };

  const simulateNewEnrollment = () => {
    // Generate a random enrollment
    const firstNames = ['Alex', 'Taylor', 'Jordan', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Quinn'];
    const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Garcia'];
    
    const randomName = `${firstNames[Math.floor(Math.random() * firstNames.length)]} ${lastNames[Math.floor(Math.random() * lastNames.length)]}`;
    const randomPhone = `(555) ${Math.floor(Math.random() * 900) + 100}-${Math.floor(Math.random() * 9000) + 1000}`;
    
    const sources = ['in-store', 'online', 'phone'] as const;
    const randomSource = sources[Math.floor(Math.random() * sources.length)];
    
    const statuses = ['verified', 'pending', 'failed'] as const;
    const weights = [0.7, 0.2, 0.1]; // 70% verified, 20% pending, 10% failed
    
    let randomStatus: 'verified' | 'pending' | 'failed';
    const rand = Math.random();
    if (rand < weights[0]) {
      randomStatus = statuses[0];
    } else if (rand < weights[0] + weights[1]) {
      randomStatus = statuses[1];
    } else {
      randomStatus = statuses[2];
    }
    
    const newMember: LoyaltyMember = {
      id: `new-${Date.now()}`,
      name: randomName,
      phone: randomPhone,
      dateOfBirth: new Date(Date.now() - Math.floor(Math.random() * 1000000000000)).toISOString().split('T')[0],
      enrollmentDate: new Date().toISOString(),
      verificationStatus: randomStatus,
      optedIntoSMS: Math.random() > 0.2, // 80% opt-in rate
      source: randomSource,
      points: 0
    };
    
    // Add to realtime enrollments
    setRealtimeEnrollments(prev => [newMember, ...prev.slice(0, 2)]);
    
    // Add to members list
    setMembers(prev => [newMember, ...prev]);
    
    // Update stats
    setEnrollmentStats(prev => ({
      ...prev,
      total: prev.total + 1,
      verified: prev.verified + (randomStatus === 'verified' ? 1 : 0),
      failed: prev.failed + (randomStatus === 'failed' ? 1 : 0),
      pending: prev.pending + (randomStatus === 'pending' ? 1 : 0),
      todayCount: prev.todayCount + 1,
      weekCount: prev.weekCount + 1,
      smsOptIn: prev.smsOptIn + (newMember.optedIntoSMS ? 1 : 0)
    }));
  };

  const filteredMembers = members.filter(member => {
    const matchesSearch = 
      member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.phone.includes(searchQuery) ||
      (member.email && member.email.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesStatus = statusFilter === 'all' || member.verificationStatus === statusFilter;
    const matchesSource = sourceFilter === 'all' || member.source === sourceFilter;
    
    return matchesSearch && matchesStatus && matchesSource;
  });

  const getStatusColor = (status: LoyaltyMember['verificationStatus']) => {
    switch (status) {
      case 'verified': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'failed': return 'bg-red-100 text-red-800 border-red-200';
      case 'pending': return 'bg-amber-100 text-amber-800 border-amber-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusIcon = (status: LoyaltyMember['verificationStatus']) => {
    switch (status) {
      case 'verified': return <CheckCircle2 className="w-4 h-4" />;
      case 'failed': return <XCircle className="w-4 h-4" />;
      case 'pending': return <Clock className="w-4 h-4" />;
      default: return null;
    }
  };

  const getSourceColor = (source: LoyaltyMember['source']) => {
    switch (source) {
      case 'in-store': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'online': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'phone': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getSourceIcon = (source: LoyaltyMember['source']) => {
    switch (source) {
      case 'in-store': return <Users className="w-4 h-4" />;
      case 'online': return <Smartphone className="w-4 h-4" />;
      case 'phone': return <MessageSquare className="w-4 h-4" />;
      default: return null;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const calculateAge = (dateOfBirth: string) => {
    const birthDate = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDifference = today.getMonth() - birthDate.getMonth();
    
    if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[500px] w-full">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-purple-200 
                       rounded-2xl flex items-center justify-center mx-auto mb-4
                       shadow-[0_8px_24px_rgba(147,51,234,0.15)]">
            <Loader2 className="w-8 h-8 text-purple-600 animate-spin" />
          </div>
          <p className="text-gray-600 font-medium">Loading loyalty enrollments...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Hero Video Section */}
      <div className="flex flex-col items-center justify-center py-8">
        <div className="bg-gradient-to-br from-white via-purple-50/30 to-indigo-50/50 
                      rounded-3xl border-2 border-purple-100/60 p-8 
                      shadow-[0_12px_40px_rgba(147,51,234,0.15)]
                      hover:shadow-[0_16px_48px_rgba(147,51,234,0.2)]
                      transition-all duration-300">
          <div className="flex justify-center">
            <div className="relative w-full max-w-4xl" style={{ aspectRatio: '16/9' }}>
              <video
                src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/loyaltyenrollmentspt2.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvbG95YWx0eWVucm9sbG1lbnRzcHQyLm1wNCIsImlhdCI6MTc1MjA3Njc3NywiZXhwIjoxOTA5NzU2Nzc3fQ.Em93dHs6Ef90om0qp9zgyzlCqO6hdBQtZgQziyFVgO4"
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover rounded-2xl shadow-lg"
                accessibilityLabel="Loyalty Enrollments explainer video"
              />
            </div>
          </div>
        </div>
      </div>

      {/* KPI Stats Section */}
      <div className="bg-gradient-to-br from-white via-purple-50/30 to-indigo-50/50 
                    rounded-3xl border-2 border-purple-100/60 p-8 
                    shadow-[0_12px_40px_rgba(147,51,234,0.15)]
                    hover:shadow-[0_16px_48px_rgba(147,51,234,0.2)]
                    transition-all duration-300">
        <h3 className="text-xl font-bold text-gray-900 mb-6 text-center">Key Performance Indicators</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-purple-100/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-100 to-purple-200 
                           rounded-xl flex items-center justify-center shadow-sm">
                <Users className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Total Members</p>
                <p className="text-2xl font-bold text-gray-900">{enrollmentStats.total}</p>
              </div>
            </div>
          </div>

          <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-emerald-100/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-100 to-emerald-200 
                           rounded-xl flex items-center justify-center shadow-sm">
                <BadgeCheck className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Verification Rate</p>
                <p className="text-2xl font-bold text-gray-900">
                  {enrollmentStats.total > 0 
                    ? `${Math.round((enrollmentStats.verified / enrollmentStats.total) * 100)}%` 
                    : '0%'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-blue-100/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-blue-200 
                           rounded-xl flex items-center justify-center shadow-sm">
                <Calendar className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Today's Enrollments</p>
                <p className="text-2xl font-bold text-gray-900">{enrollmentStats.todayCount}</p>
              </div>
            </div>
          </div>

          <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-amber-100/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-amber-100 to-amber-200 
                           rounded-xl flex items-center justify-center shadow-sm">
                <MessageSquare className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">SMS Opt-in Rate</p>
                <p className="text-2xl font-bold text-gray-900">
                  {enrollmentStats.total > 0 
                    ? `${Math.round((enrollmentStats.smsOptIn / enrollmentStats.total) * 100)}%` 
                    : '0%'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Realtime Ticker */}
      <div className="bg-gradient-to-br from-white via-indigo-50/30 to-purple-50/20 
                    rounded-2xl border-2 border-indigo-100/60 p-6
                    shadow-[0_8px_24px_rgba(79,70,229,0.1)]">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-100 to-indigo-200 
                       rounded-xl flex items-center justify-center shadow-sm">
            <Clock className="w-5 h-5 text-indigo-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">Realtime Enrollments</h3>
        </div>
        
        <div className="space-y-4">
          {realtimeEnrollments.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500">No recent enrollments</p>
            </div>
          ) : (
            realtimeEnrollments.map((member, index) => (
              <motion.div
                key={member.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                className="bg-white rounded-xl p-4 border border-indigo-100/50 shadow-sm
                         hover:shadow-md transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-indigo-600">
                        {member.name.split(' ').map(n => n[0]).join('')}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{member.name}</p>
                      <p className="text-sm text-gray-500">{member.phone}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(member.verificationStatus)}`}>
                      {getStatusIcon(member.verificationStatus)}
                      <span>{member.verificationStatus.charAt(0).toUpperCase() + member.verificationStatus.slice(1)}</span>
                    </span>
                    
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${getSourceColor(member.source)}`}>
                      {getSourceIcon(member.source)}
                      <span>{member.source.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join('-')}</span>
                    </span>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>

      {/* Age Verification Stats */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-amber-100 to-amber-200 
                         rounded-xl flex items-center justify-center shadow-sm">
              <Cake className="w-5 h-5 text-amber-600" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900">Age Verification</h3>
          </div>
        </div>
        
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-6 border border-emerald-100/50">
              <div className="flex items-center gap-3 mb-4">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                <h4 className="text-base font-medium text-gray-900">Verified</h4>
              </div>
              <div className="text-3xl font-bold text-emerald-700 mb-2">{enrollmentStats.verified}</div>
              <div className="text-sm text-emerald-600">
                {enrollmentStats.total > 0 
                  ? `${Math.round((enrollmentStats.verified / enrollmentStats.total) * 100)}% of total` 
                  : '0% of total'}
              </div>
            </div>
            
            <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl p-6 border border-amber-100/50">
              <div className="flex items-center gap-3 mb-4">
                <Clock className="w-6 h-6 text-amber-600" />
                <h4 className="text-base font-medium text-gray-900">Pending</h4>
              </div>
              <div className="text-3xl font-bold text-amber-700 mb-2">{enrollmentStats.pending}</div>
              <div className="text-sm text-amber-600">
                {enrollmentStats.total > 0 
                  ? `${Math.round((enrollmentStats.pending / enrollmentStats.total) * 100)}% of total` 
                  : '0% of total'}
              </div>
            </div>
            
            <div className="bg-gradient-to-br from-red-50 to-red-100/50 rounded-xl p-6 border border-red-100/50">
              <div className="flex items-center gap-3 mb-4">
                <XCircle className="w-6 h-6 text-red-600" />
                <h4 className="text-base font-medium text-gray-900">Failed</h4>
              </div>
              <div className="text-3xl font-bold text-red-700 mb-2">{enrollmentStats.failed}</div>
              <div className="text-sm text-red-600">
                {enrollmentStats.total > 0 
                  ? `${Math.round((enrollmentStats.failed / enrollmentStats.total) * 100)}% of total` 
                  : '0% of total'}
              </div>
            </div>
          </div>
          
          {/* Verification Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-base font-medium text-gray-900">Verification Progress</h4>
              <div className="text-sm text-gray-500">
                {enrollmentStats.verified} of {enrollmentStats.total} verified
              </div>
            </div>
            <div className="h-4 bg-gray-200 rounded-full overflow-hidden">
              <div className="flex h-full">
                <div 
                  className="bg-emerald-500 h-full" 
                  style={{ width: `${enrollmentStats.total > 0 ? (enrollmentStats.verified / enrollmentStats.total) * 100 : 0}%` }}
                ></div>
                <div 
                  className="bg-amber-500 h-full" 
                  style={{ width: `${enrollmentStats.total > 0 ? (enrollmentStats.pending / enrollmentStats.total) * 100 : 0}%` }}
                ></div>
                <div 
                  className="bg-red-500 h-full" 
                  style={{ width: `${enrollmentStats.total > 0 ? (enrollmentStats.failed / enrollmentStats.total) * 100 : 0}%` }}
                ></div>
              </div>
            </div>
            <div className="flex justify-between mt-2 text-xs text-gray-500">
              <div>0%</div>
              <div>50%</div>
              <div>100%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Members List */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-purple-100 to-purple-200 
                           rounded-xl flex items-center justify-center shadow-sm">
                <UserPlus className="w-5 h-5 text-purple-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Loyalty Members</h3>
            </div>
            
            <button className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white 
                             rounded-lg hover:bg-purple-700 transition-colors shadow-sm">
              <UserPlus className="w-4 h-4" />
              <span>Add Member</span>
            </button>
          </div>
        </div>
        
        <div className="p-6">
          {/* Search and Filters */}
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-6">
            <div className="w-full md:w-96 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search members..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 
                         focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
              />
            </div>
            
            <div className="flex gap-4">
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="pl-10 pr-4 py-2 border border-gray-200 rounded-lg
                           text-sm font-medium text-gray-700 appearance-none
                           focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                >
                  <option value="all">All Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
                <BadgeCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              
              <div className="relative">
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as any)}
                  className="pl-10 pr-4 py-2 border border-gray-200 rounded-lg
                           text-sm font-medium text-gray-700 appearance-none
                           focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                >
                  <option value="all">All Sources</option>
                  <option value="in-store">In-Store</option>
                  <option value="online">Online</option>
                  <option value="phone">Phone</option>
                </select>
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
            </div>
          </div>

          {/* Members Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Member
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Age
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Enrollment Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Verification
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Source
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    SMS Opt-in
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                      No members found matching your filters
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((member) => (
                    <React.Fragment key={member.id}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="flex-shrink-0 h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
                              <span className="text-purple-600 font-medium">
                                {member.name.split(' ').map(n => n[0]).join('')}
                              </span>
                            </div>
                            <div className="ml-4">
                              <div className="text-sm font-medium text-gray-900">{member.name}</div>
                              <div className="text-sm text-gray-500">{member.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {calculateAge(member.dateOfBirth)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(member.enrollmentDate)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(member.verificationStatus)}`}>
                            {getStatusIcon(member.verificationStatus)}
                            <span>{member.verificationStatus.charAt(0).toUpperCase() + member.verificationStatus.slice(1)}</span>
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${getSourceColor(member.source)}`}>
                            {getSourceIcon(member.source)}
                            <span>{member.source.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join('-')}</span>
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {member.optedIntoSMS ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Opted In</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-gray-500">
                              <XCircle className="w-4 h-4" />
                              <span>Not Opted In</span>
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => setExpandedMember(
                              expandedMember === member.id ? null : member.id
                            )}
                            className="text-purple-600 hover:text-purple-900"
                          >
                            {expandedMember === member.id ? (
                              <ChevronUp className="w-5 h-5" />
                            ) : (
                              <ChevronDown className="w-5 h-5" />
                            )}
                          </button>
                        </td>
                      </tr>
                      
                      {/* Expanded Details */}
                      {expandedMember === member.id && (
                        <tr>
                          <td colSpan={7} className="px-6 py-4 bg-gray-50">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="space-y-2">
                                <p className="text-xs text-gray-500">Email Address</p>
                                <p className="text-sm font-medium text-gray-900">
                                  {member.email || 'Not provided'}
                                </p>
                              </div>
                              <div className="space-y-2">
                                <p className="text-xs text-gray-500">Date of Birth</p>
                                <p className="text-sm font-medium text-gray-900">
                                  {formatDate(member.dateOfBirth)} ({calculateAge(member.dateOfBirth)} years)
                                </p>
                              </div>
                              <div className="space-y-2">
                                <p className="text-xs text-gray-500">Loyalty Points</p>
                                <p className="text-sm font-medium text-gray-900">
                                  {member.points} points
                                </p>
                              </div>
                              {member.lastVisit && (
                                <div className="space-y-2">
                                  <p className="text-xs text-gray-500">Last Visit</p>
                                  <p className="text-sm font-medium text-gray-900">
                                    {formatDateTime(member.lastVisit)}
                                  </p>
                                </div>
                              )}
                              <div className="space-y-2">
                                <p className="text-xs text-gray-500">Enrollment Date</p>
                                <p className="text-sm font-medium text-gray-900">
                                  {formatDateTime(member.enrollmentDate)}
                                </p>
                              </div>
                            </div>
                            
                            <div className="flex gap-2 mt-4">
                              <button className="px-3 py-1.5 text-sm text-white bg-purple-600 
                                               hover:bg-purple-700 rounded-lg transition-colors">
                                Edit Member
                              </button>
                              <button className="px-3 py-1.5 text-sm text-purple-600 bg-white 
                                               border border-purple-200 hover:border-purple-300
                                               rounded-lg transition-colors">
                                View Activity
                              </button>
                              {member.verificationStatus === 'pending' && (
                                <button className="px-3 py-1.5 text-sm text-emerald-600 bg-white 
                                                 border border-emerald-200 hover:border-emerald-300
                                                 rounded-lg transition-colors">
                                  Verify Manually
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-3 p-6 bg-gradient-to-r from-red-50 to-red-100/50 
                      text-red-700 rounded-xl border-2 border-red-200/60 shadow-lg">
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <p className="text-base font-medium">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto p-1 hover:bg-red-200/50 rounded-lg transition-colors"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
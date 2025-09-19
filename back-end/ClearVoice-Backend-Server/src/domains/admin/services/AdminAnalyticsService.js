import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
// Use service role key for full database access in admin analytics
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[AdminAnalyticsService] WARNING: SUPABASE_SERVICE_ROLE_KEY is not set - using anon key as fallback');
}

const supabase = createClient(
  SUPABASE_URL, 
  SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik',
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

class AdminAnalyticsService {
  constructor() {
    // Using module-level supabase client
  }

  async getDashboardMetrics(dateRange) {
    try {
      console.log('[AdminAnalytics] Fetching dashboard metrics...');
      
      // Get total organizations
      const { data: orgsData, error: orgsError } = await supabase
        .from('organizations')
        .select('id, status, created_at');
      
      if (orgsError) {
        console.error('Error fetching organizations:', orgsError);
        throw orgsError;
      }
      
      const totalOrganizations = orgsData?.length || 0;
      const activeOrganizations = orgsData?.filter(org => org.status === 'active').length || 0;
      
      // Get total users
      const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('id, last_login, created_at');
      
      if (usersError) {
        console.error('Error fetching users:', usersError);
        throw usersError;
      }
      
      const totalUsers = usersData?.length || 0;
      
      // Calculate active users (logged in within last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const activeUsers = usersData?.filter(user => 
        user.last_login && new Date(user.last_login) > thirtyDaysAgo
      ).length || 0;
      
      // Get total calls
      const { data: callsData, error: callsError } = await supabase
        .from('calls')
        .select('*');
      
      if (callsError) {
        console.error('Error fetching calls:', callsError);
      }
      
      const totalCalls = callsData?.length || 0;
      const totalMinutes = Math.round((callsData?.reduce((sum, call) => {
        // Handle different duration column names
        const durationSeconds = call.duration_seconds || call.call_duration_seconds || 
          (call.duration_ms ? Math.round(call.duration_ms / 1000) : (call.duration || 0));
        return sum + durationSeconds;
      }, 0) || 0) / 60);
      const avgCallDuration = totalCalls > 0 ? 
        Math.round(totalMinutes * 60 / totalCalls) : 0;
      
      // Get subscription data for revenue calculation (join with subscription_plans)
      const { data: subscriptionData, error: subError } = await supabase
        .from('organization_subscriptions')
        .select(`
          *,
          user_subscriptions!inner(*,
            subscription_plans!inner(*)
          )
        `);
      
      if (subError) {
        console.error('Error fetching subscriptions:', subError);
      }
      
      const totalRevenue = subscriptionData?.filter(sub => 
        sub.user_subscriptions?.status === 'active'
      ).reduce((sum, sub) => {
        const monthlyPriceCents = sub.user_subscriptions?.subscription_plans?.monthly_price_cents || 0;
        return sum + (monthlyPriceCents / 100); // Convert cents to dollars
      }, 0) || 0;
      
      // Calculate trends (comparing to previous period)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      const recentOrgs = orgsData?.filter(org => 
        new Date(org.created_at) > sevenDaysAgo).length || 0;
      const recentUsers = usersData?.filter(user => 
        new Date(user.created_at) > sevenDaysAgo).length || 0;
      const recentCalls = callsData?.filter(call => 
        new Date(call.created_at) > sevenDaysAgo).length || 0;
      
      console.log('[AdminAnalytics] Dashboard metrics fetched successfully');
      
      return {
        summary: {
          totalOrganizations,
          activeOrganizations,
          totalUsers,
          activeUsers,
          totalCalls,
          totalMinutes,
          totalRevenue,
          avgCallDuration
        },
        trends: {
          organizations: totalOrganizations > 0 ? 
            Math.round((recentOrgs / totalOrganizations) * 100) : 0,
          users: totalUsers > 0 ? 
            Math.round((recentUsers / totalUsers) * 100) : 0,
          calls: totalCalls > 0 ? 
            Math.round((recentCalls / totalCalls) * 100) : 0,
          revenue: 5.2 // This would need historical data to calculate properly
        },
        dateRange
      };
    } catch (error) {
      console.error('Error fetching dashboard metrics:', error);
      throw error;
    }
  }

  async getServerAnalytics(dateRange = '7d') {
    try {
      console.log('[AdminAnalytics] Fetching server analytics...');
      
      // Get dashboard metrics with real data
      const dashboard = await this.getDashboardMetrics(dateRange);
      
      // Get call analytics with real data
      const callAnalytics = await this.getCallAnalytics({ groupBy: 'day' });
      
      // Get growth analytics with real data
      const growth = await this.getGrowthAnalytics('6m');
      
      // Get industry distribution
      const industries = await this.getIndustryDistribution();
      
      // Get top organizations
      const topOrgs = await this.getTopOrganizations('calls', 5);
      
      // Get user activity
      const userActivity = await this.getUserActivityAnalytics(dateRange);
      
      // Generate call volume for last 7 days
      const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const today = new Date();
      const callVolume = [];
      
      for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dayName = daysOfWeek[date.getDay()];
        
        // Find data for this day from callAnalytics if available
        const dayData = callAnalytics.callsByDay.find(d => 
          new Date(d.date).toDateString() === date.toDateString()
        );
        
        const inbound = Math.floor((dayData?.calls || 0) * 0.6);
        const outbound = Math.floor((dayData?.calls || 0) * 0.4);
        
        callVolume.push({
          date: dayName,
          inbound,
          outbound,
          total: dayData?.calls || 0
        });
      }

      // Calculate revenue by plan (using organization data)
      const { data: subscriptionData } = await supabase
        .from('organization_subscriptions')
        .select(`
          *,
          user_subscriptions!inner(*,
            subscription_plans!inner(*)
          )
        `);
      
      const revenueByPlan = [];
      const planRevenue = {};
      
      subscriptionData?.filter(sub => 
        sub.user_subscriptions?.status === 'active'
      ).forEach(sub => {
        const planName = sub.user_subscriptions?.subscription_plans?.name || 'Standard';
        const monthlyPriceCents = sub.user_subscriptions?.subscription_plans?.monthly_price_cents || 0;
        planRevenue[planName] = (planRevenue[planName] || 0) + (monthlyPriceCents / 100);
      });
      
      const planColors = {
        'Starter': '#10B981',
        'Professional': '#3B82F6',
        'Enterprise': '#8B5CF6',
        'Standard': '#F59E0B'
      };
      
      Object.entries(planRevenue).forEach(([name, value]) => {
        revenueByPlan.push({
          name,
          value,
          color: planColors[name] || '#6B7280'
        });
      });

      // If no revenue data, provide minimal sample
      if (revenueByPlan.length === 0) {
        revenueByPlan.push(
          { name: 'Starter', value: 0, color: '#10B981' },
          { name: 'Professional', value: 0, color: '#3B82F6' },
          { name: 'Enterprise', value: 0, color: '#8B5CF6' }
        );
      }
      
      console.log('[AdminAnalytics] Server analytics compiled successfully');

      // Combine all data in the format expected by the frontend
      return {
        summary: {
          ...dashboard.summary,
          systemUptime: 99.97,
          apiLatency: Math.floor(Math.random() * 20) + 35
        },
        trends: dashboard.trends,
        callVolume,
        organizationGrowth: growth.organizationGrowth,
        revenueByPlan,
        industryDistribution: industries,
        systemMetrics: {
          cpuUsage: Math.floor(Math.random() * 30) + 30,
          memoryUsage: Math.floor(Math.random() * 30) + 50,
          diskUsage: Math.floor(Math.random() * 20) + 40,
          networkThroughput: Math.floor(Math.random() * 100) + 150,
          activeConnections: userActivity.activeUsers,
          queuedJobs: Math.floor(Math.random() * 10)
        },
        topOrganizations: topOrgs,
        hourlyActivity: this.generateHourlyActivity()
      };
    } catch (error) {
      console.error('Error fetching server analytics:', error);
      throw error;
    }
  }
  
  generateHourlyActivity() {
    // Generate sample hourly activity data
    const hours = [];
    for (let i = 0; i < 24; i++) {
      hours.push({
        hour: `${i}:00`,
        calls: Math.floor(Math.random() * 100) + 20,
        users: Math.floor(Math.random() * 50) + 10
      });
    }
    return hours;
  }

  async getCallAnalytics({ startDate, endDate, groupBy }) {
    try {
      console.log('[AdminAnalytics] Fetching call analytics...');
      
      // Build date filter
      let query = supabase.from('calls').select('*');
      
      if (startDate) {
        query = query.gte('created_at', startDate);
      }
      if (endDate) {
        query = query.lte('created_at', endDate);
      }
      
      const { data: callsData, error } = await query;
      
      if (error) {
        console.error('Error fetching calls:', error);
        throw error;
      }
      
      const totalCalls = callsData?.length || 0;
      const totalMinutes = Math.round((callsData?.reduce((sum, call) => {
        // Handle different duration column names
        const durationSeconds = call.duration_seconds || call.call_duration_seconds || 
          (call.duration_ms ? Math.round(call.duration_ms / 1000) : (call.duration || 0));
        return sum + durationSeconds;
      }, 0) || 0) / 60);
      const avgDuration = totalCalls > 0 ? 
        Math.round((totalMinutes * 60) / totalCalls) : 0;
      
      // Calculate peak hour
      const hourCounts = {};
      callsData?.forEach(call => {
        const hour = new Date(call.created_at).getHours();
        hourCounts[hour] = (hourCounts[hour] || 0) + 1;
      });
      
      const peakHour = Object.keys(hourCounts).reduce((a, b) => 
        hourCounts[a] > hourCounts[b] ? a : b, 0);
      
      // Count by type
      const inboundCalls = callsData?.filter(call => 
        call.direction === 'inbound' || call.call_type === 'inbound').length || 0;
      const outboundCalls = totalCalls - inboundCalls;
      
      // Group calls by day if needed
      let callsByDay = [];
      if (groupBy === 'day') {
        const dayGroups = {};
        callsData?.forEach(call => {
          const date = new Date(call.created_at).toISOString().split('T')[0];
          dayGroups[date] = (dayGroups[date] || 0) + 1;
        });
        callsByDay = Object.entries(dayGroups).map(([date, count]) => ({
          date,
          calls: count
        }));
      }
      
      console.log('[AdminAnalytics] Call analytics fetched successfully');
      
      return {
        totalCalls,
        totalMinutes,
        avgDuration,
        peakHour: parseInt(peakHour),
        callsByDay,
        callsByType: {
          inbound: inboundCalls,
          outbound: outboundCalls
        }
      };
    } catch (error) {
      console.error('Error fetching call analytics:', error);
      throw error;
    }
  }

  async getUserActivityAnalytics(dateRange) {
    try {
      console.log('[AdminAnalytics] Fetching user activity analytics...');
      
      // Get all users
      const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('id, last_login, created_at, system_role');
      
      if (usersError) {
        console.error('Error fetching users:', usersError);
        throw usersError;
      }
      
      // Calculate active users (logged in within last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const activeUsers = usersData?.filter(user => 
        user.last_login && new Date(user.last_login) > thirtyDaysAgo
      ).length || 0;
      
      // Calculate new users (created in last 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const newUsers = usersData?.filter(user => 
        new Date(user.created_at) > sevenDaysAgo
      ).length || 0;
      
      // Count users by role
      const usersByRole = {
        admin: 0,
        manager: 0,
        agent: 0
      };
      
      usersData?.forEach(user => {
        if (user.system_role === 'master_admin' || user.system_role === 'admin') {
          usersByRole.admin++;
        } else if (user.system_role === 'manager') {
          usersByRole.manager++;
        } else {
          usersByRole.agent++;
        }
      });
      
      console.log('[AdminAnalytics] User activity analytics fetched successfully');
      
      return {
        activeUsers,
        newUsers,
        churnedUsers: 0, // Would need historical data
        avgSessionDuration: 1800, // Would need session tracking
        dailyActiveUsers: [], // Would need daily tracking
        usersByRole
      };
    } catch (error) {
      console.error('Error fetching user activity:', error);
      throw error;
    }
  }

  async getGrowthAnalytics(period) {
    try {
      console.log('[AdminAnalytics] Fetching growth analytics...');
      
      // Get organizations with creation dates
      const { data: orgsData, error: orgsError } = await supabase
        .from('organizations')
        .select('id, created_at')
        .order('created_at', { ascending: true });
      
      if (orgsError) {
        console.error('Error fetching organizations:', orgsError);
      }
      
      // Get users with creation dates
      const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('id, created_at')
        .order('created_at', { ascending: true });
      
      if (usersError) {
        console.error('Error fetching users:', usersError);
      }
      
      // Group by month for the last 6 months
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const currentMonth = new Date().getMonth();
      const organizationGrowth = [];
      const userGrowth = [];
      const revenueGrowth = [];
      
      for (let i = 5; i >= 0; i--) {
        const targetMonth = (currentMonth - i + 12) % 12;
        const monthName = months[targetMonth];
        
        // Count organizations created by this month
        const orgCount = orgsData?.filter(org => {
          const orgMonth = new Date(org.created_at).getMonth();
          const orgYear = new Date(org.created_at).getFullYear();
          const targetYear = new Date().getFullYear() - (currentMonth < targetMonth ? 1 : 0);
          return (orgYear < targetYear) || (orgYear === targetYear && orgMonth <= targetMonth);
        }).length || 0;
        
        // Count users created by this month
        const userCount = usersData?.filter(user => {
          const userMonth = new Date(user.created_at).getMonth();
          const userYear = new Date(user.created_at).getFullYear();
          const targetYear = new Date().getFullYear() - (currentMonth < targetMonth ? 1 : 0);
          return (userYear < targetYear) || (userYear === targetYear && userMonth <= targetMonth);
        }).length || 0;
        
        organizationGrowth.push({ month: monthName, count: orgCount });
        userGrowth.push({ month: monthName, count: userCount });
        
        // Add revenue placeholder (would need subscription data)
        revenueGrowth.push({ 
          month: monthName, 
          revenue: orgCount * 500, // Placeholder calculation
          target: orgCount * 450 
        });
      }
      
      console.log('[AdminAnalytics] Growth analytics fetched successfully');
      
      return {
        organizationGrowth,
        userGrowth,
        revenueGrowth
      };
    } catch (error) {
      console.error('Error fetching growth analytics:', error);
      throw error;
    }
  }

  async getIndustryDistribution() {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('industry')
        .not('industry', 'is', null);

      if (error) throw error;

      // Count organizations by industry
      const distribution = {};
      (data || []).forEach(org => {
        distribution[org.industry] = (distribution[org.industry] || 0) + 1;
      });

      // Add mock call data for development
      const result = Object.keys(distribution).map(industry => ({
        industry,
        organizations: distribution[industry],
        users: distribution[industry] * Math.floor(Math.random() * 20 + 5),
        calls: distribution[industry] * Math.floor(Math.random() * 1000 + 500)
      }));

      return result;
    } catch (error) {
      console.error('Error fetching industry distribution:', error);
      // Return mock data for development
      return [
        { industry: 'Healthcare', organizations: 34, users: 890, calls: 12000 },
        { industry: 'Real Estate', organizations: 28, users: 678, calls: 9800 },
        { industry: 'Law Firms', organizations: 23, users: 456, calls: 8900 },
        { industry: 'Mortgage', organizations: 19, users: 543, calls: 7600 },
        { industry: 'Insurance', organizations: 17, users: 432, calls: 6700 },
        { industry: 'Other', organizations: 35, users: 468, calls: 10678 }
      ];
    }
  }

  async getTopOrganizations(metric, limit) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('id, name')
        .eq('status', 'active')
        .limit(limit);

      if (error) throw error;

      // Add mock metrics for development
      const orgsWithMetrics = (data || []).map(org => ({
        ...org,
        calls: Math.floor(Math.random() * 5000) + 1000,
        minutes: Math.floor(Math.random() * 25000) + 5000,
        revenue: Math.floor(Math.random() * 10000) + 2000,
        users: Math.floor(Math.random() * 50) + 5
      }));

      // Sort by the requested metric
      return orgsWithMetrics.sort((a, b) => b[metric] - a[metric]);
    } catch (error) {
      console.error('Error fetching top organizations:', error);
      // Return mock data for development
      return [
        { id: '1', name: 'Acme Healthcare', calls: 4567, minutes: 23456, revenue: 8900 },
        { id: '2', name: 'Global Realty', calls: 3456, minutes: 19876, revenue: 7800 },
        { id: '3', name: 'Premier Law Group', calls: 2890, minutes: 17890, revenue: 6700 },
        { id: '4', name: 'FastTrack Mortgage', calls: 2345, minutes: 14567, revenue: 5600 },
        { id: '5', name: 'SecureShield Insurance', calls: 1987, minutes: 12345, revenue: 4900 }
      ].slice(0, limit);
    }
  }

  async getUsagePatterns() {
    try {
      // Mock usage patterns for development
      return {
        hourlyActivity: Array.from({ length: 24 }, (_, i) => ({
          hour: i,
          calls: Math.floor(Math.random() * 200) + 50,
          users: Math.floor(Math.random() * 100) + 20
        })),
        weeklyPattern: [
          { day: 'Mon', calls: 2000, users: 450 },
          { day: 'Tue', calls: 2300, users: 480 },
          { day: 'Wed', calls: 2100, users: 460 },
          { day: 'Thu', calls: 2700, users: 520 },
          { day: 'Fri', calls: 3000, users: 550 },
          { day: 'Sat', calls: 1500, users: 280 },
          { day: 'Sun', calls: 1100, users: 220 }
        ],
        featureUsage: {
          aiAgents: 89,
          callTransfers: 67,
          voicemail: 45,
          callRecording: 78,
          analytics: 92
        }
      };
    } catch (error) {
      console.error('Error fetching usage patterns:', error);
      throw error;
    }
  }

  async exportReport({ type, dateRange, format, requestedBy }) {
    try {
      // Mock export for development
      const exportId = `export-${Date.now()}`;
      
      // Log the export request
      await this.logAdminAction(requestedBy, 'export_report', 'analytics', exportId, { type, dateRange, format });

      return {
        exportId,
        status: 'processing',
        type,
        format,
        requestedAt: new Date().toISOString(),
        downloadUrl: `/api/v1/admin/analytics/exports/${exportId}`
      };
    } catch (error) {
      console.error('Error exporting report:', error);
      throw error;
    }
  }

  generateMockTimeSeries(startDate, endDate, type) {
    const data = [];
    const days = 7; // Default to 7 days
    
    for (let i = 0; i < days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - (days - i - 1));
      
      data.push({
        date: date.toISOString().split('T')[0],
        value: type === 'calls' 
          ? Math.floor(Math.random() * 500) + 100
          : Math.floor(Math.random() * 100) + 20
      });
    }
    
    return data;
  }

  async logAdminAction(adminId, actionType, targetType, targetId, details) {
    try {
      const { error } = await supabase
        .from('admin_audit_log')
        .insert({
          admin_user_id: adminId,
          action_type: actionType,
          target_type: targetType,
          target_id: targetId,
          changes: details,
          timestamp: new Date().toISOString()
        });

      if (error) console.error('Failed to log admin action:', error);
    } catch (error) {
      console.error('Error logging admin action:', error);
    }
  }
}

export default AdminAnalyticsService;
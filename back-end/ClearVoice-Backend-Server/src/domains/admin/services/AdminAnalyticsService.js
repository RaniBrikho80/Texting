import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class AdminAnalyticsService {
  constructor() {
    // Using module-level supabase client
  }

  async getDashboardMetrics(dateRange) {
    try {
      // Mock dashboard metrics for development
      return {
        summary: {
          totalOrganizations: 156,
          activeOrganizations: 142,
          totalUsers: 3467,
          activeUsers: 2894,
          totalCalls: 45678,
          totalMinutes: 234567,
          totalRevenue: 89456.78,
          avgCallDuration: 312
        },
        trends: {
          organizations: 8.5,
          users: 12.3,
          calls: 23.7,
          revenue: 15.8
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
      // Get dashboard metrics
      const dashboard = await this.getDashboardMetrics(dateRange);
      
      // Get call analytics
      const callAnalytics = await this.getCallAnalytics({ groupBy: 'day' });
      
      // Get growth analytics
      const growth = await this.getGrowthAnalytics('6m');
      
      // Get industry distribution
      const industries = await this.getIndustryDistribution();
      
      // Get top organizations
      const topOrgs = await this.getTopOrganizations('calls', 5);
      
      // Get usage patterns
      const patterns = await this.getUsagePatterns();

      // Combine all data in the format expected by the frontend
      return {
        summary: {
          ...dashboard.summary,
          systemUptime: 99.97,
          apiLatency: 45
        },
        trends: dashboard.trends,
        callVolume: [
          { date: 'Mon', inbound: 1200, outbound: 800, total: 2000 },
          { date: 'Tue', inbound: 1400, outbound: 900, total: 2300 },
          { date: 'Wed', inbound: 1100, outbound: 1000, total: 2100 },
          { date: 'Thu', inbound: 1600, outbound: 1100, total: 2700 },
          { date: 'Fri', inbound: 1800, outbound: 1200, total: 3000 },
          { date: 'Sat', inbound: 900, outbound: 600, total: 1500 },
          { date: 'Sun', inbound: 700, outbound: 400, total: 1100 }
        ],
        organizationGrowth: growth.organizationGrowth,
        revenueByPlan: [
          { name: 'Starter', value: 15678, color: '#10B981' },
          { name: 'Professional', value: 34567, color: '#3B82F6' },
          { name: 'Enterprise', value: 39211, color: '#8B5CF6' }
        ],
        industryDistribution: industries,
        systemMetrics: {
          cpuUsage: 42,
          memoryUsage: 67,
          diskUsage: 58,
          networkThroughput: 234,
          activeConnections: 892,
          queuedJobs: 23
        },
        topOrganizations: topOrgs,
        hourlyActivity: patterns.hourlyActivity.map(item => ({
          hour: `${item.hour}:00`,
          calls: item.calls,
          users: item.users
        }))
      };
    } catch (error) {
      console.error('Error fetching server analytics:', error);
      throw error;
    }
  }

  async getCallAnalytics({ startDate, endDate, groupBy }) {
    try {
      // Mock call analytics for development
      return {
        totalCalls: 45678,
        totalMinutes: 234567,
        avgDuration: 312,
        peakHour: 14,
        callsByDay: this.generateMockTimeSeries(startDate, endDate, 'calls'),
        callsByType: {
          inbound: 28456,
          outbound: 17222
        }
      };
    } catch (error) {
      console.error('Error fetching call analytics:', error);
      throw error;
    }
  }

  async getUserActivityAnalytics(dateRange) {
    try {
      // Mock user activity analytics for development
      return {
        activeUsers: 2894,
        newUsers: 234,
        churnedUsers: 45,
        avgSessionDuration: 1823,
        dailyActiveUsers: this.generateMockTimeSeries(null, null, 'users'),
        usersByRole: {
          admin: 156,
          manager: 489,
          agent: 2249
        }
      };
    } catch (error) {
      console.error('Error fetching user activity:', error);
      throw error;
    }
  }

  async getGrowthAnalytics(period) {
    try {
      // Mock growth analytics for development
      return {
        organizationGrowth: [
          { month: 'Jan', count: 120 },
          { month: 'Feb', count: 125 },
          { month: 'Mar', count: 132 },
          { month: 'Apr', count: 138 },
          { month: 'May', count: 145 },
          { month: 'Jun', count: 156 }
        ],
        userGrowth: [
          { month: 'Jan', count: 2890 },
          { month: 'Feb', count: 3012 },
          { month: 'Mar', count: 3156 },
          { month: 'Apr', count: 3289 },
          { month: 'May', count: 3401 },
          { month: 'Jun', count: 3467 }
        ],
        revenueGrowth: [
          { month: 'Jan', revenue: 89456, target: 85000 },
          { month: 'Feb', revenue: 92345, target: 90000 },
          { month: 'Mar', revenue: 98765, target: 95000 },
          { month: 'Apr', revenue: 103456, target: 100000 },
          { month: 'May', revenue: 112345, target: 105000 },
          { month: 'Jun', revenue: 124465, target: 115000 }
        ]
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
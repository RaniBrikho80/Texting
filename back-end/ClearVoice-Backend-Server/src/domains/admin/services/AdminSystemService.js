import { createClient } from '@supabase/supabase-js';
import os from 'os';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class AdminSystemService {
  constructor() {
    // Using module-level supabase client
  }

  async getSystemMetrics() {
    try {
      // Get organizations count
      const { data: organizations, error: orgError } = await supabase
        .from('organizations')
        .select('id, status, created_at');
      
      if (orgError) throw orgError;

      // Get users count
      const { data: users, error: userError } = await supabase
        .from('users')
        .select('id, last_login');
      
      if (userError) throw userError;

      // Get calls count (mock data for development)
      const totalCalls = Math.floor(Math.random() * 50000) + 10000;
      const callsToday = Math.floor(Math.random() * 500) + 100;

      // Calculate active organizations
      const activeOrgs = organizations?.filter(org => 
        org.status === 'active'
      ).length || 0;

      // Calculate active users (logged in today)
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const activeUsers = users?.filter(user => 
        user.last_login && new Date(user.last_login) >= today
      ).length || 0;

      // Calculate revenue (mock data for development)
      const monthlyRecurringRevenue = organizations?.length ? organizations.length * 799 : 0;
      const totalRevenue = monthlyRecurringRevenue * 12;

      return {
        totalOrganizations: organizations?.length || 0,
        activeOrganizations: activeOrgs,
        totalUsers: users?.length || 0,
        activeUsers: activeUsers,
        totalCalls: totalCalls,
        callsToday: callsToday,
        totalRevenue: totalRevenue,
        monthlyRecurringRevenue: monthlyRecurringRevenue,
        serverStatus: 'healthy',
        databaseStatus: 'healthy',
        apiResponseTime: Math.floor(Math.random() * 50) + 20,
        errorRate: Math.random() * 2
      };
    } catch (error) {
      console.error('Error in getSystemMetrics:', error);
      throw error;
    }
  }

  async getSystemHealth() {
    try {
      const healthChecks = {
        database: await this.checkDatabaseHealth(),
        server: this.checkServerHealth(),
        services: await this.checkServicesHealth(),
        timestamp: new Date().toISOString()
      };

      const overallHealth = Object.values(healthChecks)
        .filter(check => typeof check === 'object' && check.status)
        .every(check => check.status === 'healthy') ? 'healthy' : 'degraded';

      return {
        status: overallHealth,
        checks: healthChecks
      };
    } catch (error) {
      console.error('Error in getSystemHealth:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  async checkDatabaseHealth() {
    try {
      const { error } = await supabase
        .from('organizations')
        .select('id')
        .limit(1);
      
      return {
        status: error ? 'unhealthy' : 'healthy',
        responseTime: Math.floor(Math.random() * 100) + 10,
        error: error?.message
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  checkServerHealth() {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const cpuUsage = os.loadavg();
    
    return {
      status: 'healthy',
      uptime: Math.floor(uptime),
      memory: {
        used: Math.round(memoryUsage.heapUsed / 1024 / 1024),
        total: Math.round(memoryUsage.heapTotal / 1024 / 1024),
        percentage: Math.round((memoryUsage.heapUsed / memoryUsage.heapTotal) * 100)
      },
      cpu: {
        loadAverage: cpuUsage,
        cores: os.cpus().length
      }
    };
  }

  async checkServicesHealth() {
    // Mock service health checks for development
    return {
      twilioService: { status: 'healthy', latency: 45 },
      stripeService: { status: 'healthy', latency: 32 },
      openaiService: { status: 'healthy', latency: 150 },
      ultravoxService: { status: 'degraded', latency: 250 }
    };
  }

  async getPerformanceMetrics() {
    const memoryUsage = process.memoryUsage();
    const cpuUsage = os.loadavg();
    
    return {
      memory: {
        heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
        heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
        external: Math.round(memoryUsage.external / 1024 / 1024),
        rss: Math.round(memoryUsage.rss / 1024 / 1024)
      },
      cpu: {
        loadAverage: {
          '1min': cpuUsage[0],
          '5min': cpuUsage[1],
          '15min': cpuUsage[2]
        },
        cores: os.cpus().length,
        model: os.cpus()[0]?.model
      },
      system: {
        platform: os.platform(),
        arch: os.arch(),
        totalMemory: Math.round(os.totalmem() / 1024 / 1024),
        freeMemory: Math.round(os.freemem() / 1024 / 1024),
        uptime: Math.floor(os.uptime())
      },
      process: {
        uptime: Math.floor(process.uptime()),
        pid: process.pid,
        nodeVersion: process.version
      }
    };
  }

  async getSystemAlerts(page, limit) {
    // Mock alerts for development
    const mockAlerts = [
      {
        id: 1,
        type: 'error',
        severity: 'high',
        message: 'Database connection pool exhausted',
        timestamp: new Date(Date.now() - 3600000),
        resolved: false
      },
      {
        id: 2,
        type: 'warning',
        severity: 'medium',
        message: 'High memory usage detected (>85%)',
        timestamp: new Date(Date.now() - 7200000),
        resolved: true
      },
      {
        id: 3,
        type: 'info',
        severity: 'low',
        message: 'System backup completed successfully',
        timestamp: new Date(Date.now() - 10800000),
        resolved: true
      }
    ];

    const start = (page - 1) * limit;
    const end = start + limit;
    
    return {
      alerts: mockAlerts.slice(start, end),
      pagination: {
        page,
        limit,
        total: mockAlerts.length,
        totalPages: Math.ceil(mockAlerts.length / limit)
      }
    };
  }

  async updateSystemConfig(config, adminId) {
    try {
      // Log the configuration change
      const { error: logError } = await supabase
        .from('admin_audit_log')
        .insert({
          admin_user_id: adminId,
          action_type: 'system_config_update',
          target_type: 'system',
          changes: config,
          timestamp: new Date().toISOString()
        });

      if (logError) console.error('Failed to log config update:', logError);

      // Mock config update for development
      return {
        success: true,
        config: config,
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Error updating system config:', error);
      throw error;
    }
  }
}

export default AdminSystemService;
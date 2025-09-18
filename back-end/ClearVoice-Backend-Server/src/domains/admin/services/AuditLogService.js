import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class AuditLogService {
  constructor() {
    // Using module-level supabase client
  }

  async getAuditLogs({ page = 1, limit = 50, actionType, targetType, userId, startDate, endDate }) {
    try {
      let query = supabase
        .from('admin_audit_log')
        .select(`
          *,
          users!admin_user_id(email, full_name)
        `, { count: 'exact' });

      if (actionType) {
        query = query.eq('action_type', actionType);
      }

      if (targetType) {
        query = query.eq('target_type', targetType);
      }

      if (userId) {
        query = query.eq('admin_user_id', userId);
      }

      if (startDate) {
        query = query.gte('timestamp', startDate);
      }

      if (endDate) {
        query = query.lte('timestamp', endDate);
      }

      const from = (page - 1) * limit;
      const to = from + limit - 1;
      
      const { data, error, count } = await query
        .range(from, to)
        .order('timestamp', { ascending: false });

      if (error) throw error;

      return {
        logs: data || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Error fetching audit logs:', error);
      // Return mock data for development
      return {
        logs: this.getMockAuditLogs().slice((page - 1) * limit, page * limit),
        pagination: {
          page,
          limit,
          total: 100,
          totalPages: Math.ceil(100 / limit)
        }
      };
    }
  }

  async getAuditLogById(id) {
    try {
      const { data, error } = await supabase
        .from('admin_audit_log')
        .select(`
          *,
          users!admin_user_id(email, full_name)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching audit log by ID:', error);
      // Return mock data for development
      return this.getMockAuditLogs().find(log => log.id === id);
    }
  }

  async getSecurityEvents({ page = 1, limit = 50, severity }) {
    try {
      // Mock security events for development
      const mockEvents = [
        {
          id: '1',
          type: 'failed_login',
          severity: 'medium',
          message: 'Multiple failed login attempts from IP 192.168.1.1',
          user_id: 'user-1',
          ip_address: '192.168.1.1',
          timestamp: new Date(Date.now() - 3600000).toISOString()
        },
        {
          id: '2',
          type: 'permission_escalation',
          severity: 'high',
          message: 'User attempted to access master admin functions without permission',
          user_id: 'user-2',
          ip_address: '10.0.0.1',
          timestamp: new Date(Date.now() - 7200000).toISOString()
        },
        {
          id: '3',
          type: 'api_rate_limit',
          severity: 'low',
          message: 'API rate limit exceeded for organization org-123',
          organization_id: 'org-123',
          ip_address: '172.16.0.1',
          timestamp: new Date(Date.now() - 10800000).toISOString()
        },
        {
          id: '4',
          type: 'data_export',
          severity: 'medium',
          message: 'Large data export initiated by admin user',
          user_id: 'admin-1',
          ip_address: '192.168.1.100',
          timestamp: new Date(Date.now() - 14400000).toISOString()
        }
      ];

      const filtered = severity 
        ? mockEvents.filter(e => e.severity === severity)
        : mockEvents;

      const start = (page - 1) * limit;
      const end = start + limit;

      return {
        events: filtered.slice(start, end),
        pagination: {
          page,
          limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / limit)
        }
      };
    } catch (error) {
      console.error('Error fetching security events:', error);
      throw error;
    }
  }

  async getAdminActivitySummary(dateRange) {
    try {
      // Mock activity summary for development
      const activities = {
        totalActions: 456,
        uniqueAdmins: 5,
        actionsByType: {
          create_organization: 12,
          update_organization: 34,
          approve_organization: 8,
          suspend_organization: 2,
          update_billing: 15,
          issue_refund: 3,
          system_config_update: 5,
          export_data: 10
        },
        mostActiveAdmins: [
          { id: 'admin-1', email: 'admin1@clearvoice.ai', actions: 156 },
          { id: 'admin-2', email: 'admin2@clearvoice.ai', actions: 123 },
          { id: 'admin-3', email: 'admin3@clearvoice.ai', actions: 89 }
        ],
        recentActions: this.getMockAuditLogs().slice(0, 10),
        dateRange
      };

      return activities;
    } catch (error) {
      console.error('Error fetching admin activity summary:', error);
      throw error;
    }
  }

  async exportAuditLogs({ startDate, endDate, format, requestedBy }) {
    try {
      const exportId = `audit-export-${Date.now()}`;
      
      // Log the export request
      const { error } = await supabase
        .from('admin_audit_log')
        .insert({
          admin_user_id: requestedBy,
          action_type: 'export_audit_logs',
          target_type: 'audit_log',
          changes: { startDate, endDate, format },
          timestamp: new Date().toISOString()
        });

      if (error) console.error('Failed to log export request:', error);

      return {
        exportId,
        status: 'processing',
        format,
        requestedAt: new Date().toISOString(),
        downloadUrl: `/api/v1/admin/audit-logs/exports/${exportId}`
      };
    } catch (error) {
      console.error('Error exporting audit logs:', error);
      throw error;
    }
  }

  getMockAuditLogs() {
    return [
      {
        id: '1',
        admin_user_id: 'admin-1',
        action_type: 'create_organization',
        target_type: 'organization',
        target_id: 'org-456',
        changes: { name: 'New Healthcare Org', status: 'active' },
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        ip_address: '192.168.1.1',
        users: { email: 'admin1@clearvoice.ai', full_name: 'Admin One' }
      },
      {
        id: '2',
        admin_user_id: 'admin-2',
        action_type: 'suspend_organization',
        target_type: 'organization',
        target_id: 'org-123',
        changes: { status: 'suspended', reason: 'Payment issues' },
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        ip_address: '10.0.0.1',
        users: { email: 'admin2@clearvoice.ai', full_name: 'Admin Two' }
      },
      {
        id: '3',
        admin_user_id: 'admin-1',
        action_type: 'update_billing',
        target_type: 'organization',
        target_id: 'org-789',
        changes: { plan: 'Enterprise', price: 2499 },
        timestamp: new Date(Date.now() - 10800000).toISOString(),
        ip_address: '172.16.0.1',
        users: { email: 'admin1@clearvoice.ai', full_name: 'Admin One' }
      },
      {
        id: '4',
        admin_user_id: 'admin-3',
        action_type: 'issue_refund',
        target_type: 'transaction',
        target_id: 'txn-111',
        changes: { amount: 799, reason: 'Service issue' },
        timestamp: new Date(Date.now() - 14400000).toISOString(),
        ip_address: '192.168.1.100',
        users: { email: 'admin3@clearvoice.ai', full_name: 'Admin Three' }
      },
      {
        id: '5',
        admin_user_id: 'admin-1',
        action_type: 'system_config_update',
        target_type: 'system',
        target_id: null,
        changes: { max_concurrent_calls: 100, rate_limit: 5000 },
        timestamp: new Date(Date.now() - 18000000).toISOString(),
        ip_address: '192.168.1.1',
        users: { email: 'admin1@clearvoice.ai', full_name: 'Admin One' }
      }
    ];
  }
}

export default AuditLogService;
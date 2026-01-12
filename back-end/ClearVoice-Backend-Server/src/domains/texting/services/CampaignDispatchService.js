import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

class CampaignDispatchService {
  async getDispatchConfigs(organizationId) {
    try {
      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get dispatch configs', { error: error.message });
      return { success: false, error: error.message, data: [] };
    }
  }

  async getDispatchConfig(organizationId, configId) {
    try {
      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('id', configId)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get dispatch config', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async createDispatchConfig(organizationId, config) {
    try {
      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .insert({
          organization_id: organizationId,
          campaign_type: config.campaignType,
          campaign_id: config.campaignId,
          campaign_name: config.campaignName,
          messages_per_minute: config.messagesPerMinute || 10,
          messages_per_hour: config.messagesPerHour || 500,
          max_daily_messages: config.maxDailyMessages || 5000,
          timezone: config.timezone || 'America/New_York',
          send_window_start: config.sendWindowStart || '09:00:00',
          send_window_end: config.sendWindowEnd || '17:00:00',
          send_days: config.sendDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
          status: 'active',
          total_messages: config.totalMessages || 0,
          messages_pending: config.totalMessages || 0
        })
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to create dispatch config', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async updateDispatchConfig(organizationId, configId, updates) {
    try {
      const updateData = {};
      if (updates.messagesPerMinute !== undefined) updateData.messages_per_minute = updates.messagesPerMinute;
      if (updates.messagesPerHour !== undefined) updateData.messages_per_hour = updates.messagesPerHour;
      if (updates.maxDailyMessages !== undefined) updateData.max_daily_messages = updates.maxDailyMessages;
      if (updates.timezone !== undefined) updateData.timezone = updates.timezone;
      if (updates.sendWindowStart !== undefined) updateData.send_window_start = updates.sendWindowStart;
      if (updates.sendWindowEnd !== undefined) updateData.send_window_end = updates.sendWindowEnd;
      if (updates.sendDays !== undefined) updateData.send_days = updates.sendDays;
      if (updates.isPaused !== undefined) updateData.is_paused = updates.isPaused;
      if (updates.pauseReason !== undefined) updateData.pause_reason = updates.pauseReason;
      updateData.updated_at = new Date().toISOString();

      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .update(updateData)
        .eq('organization_id', organizationId)
        .eq('id', configId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to update dispatch config', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async pauseDispatch(organizationId, configId, reason = 'User paused') {
    try {
      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .update({
          is_paused: true,
          pause_reason: reason,
          updated_at: new Date().toISOString()
        })
        .eq('organization_id', organizationId)
        .eq('id', configId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to pause dispatch', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async resumeDispatch(organizationId, configId) {
    try {
      const { data, error } = await supabase
        .from('campaign_dispatch_configs')
        .update({
          is_paused: false,
          pause_reason: null,
          updated_at: new Date().toISOString()
        })
        .eq('organization_id', organizationId)
        .eq('id', configId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to resume dispatch', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  async getQueueStats(organizationId, configId = null) {
    try {
      const statuses = ['pending', 'queued', 'sending', 'delivered', 'failed'];
      const stats = {};

      for (const status of statuses) {
        let query = supabase
          .from('dispatch_message_queue')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .eq('status', status);

        if (configId) {
          query = query.eq('dispatch_config_id', configId);
        }

        const { count, error } = await query;

        if (!error) {
          stats[status] = count || 0;
        } else {
          stats[status] = 0;
        }
      }

      return { success: true, data: stats };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get queue stats', { error: error.message });
      return { success: false, error: error.message, data: { pending: 0, queued: 0, sending: 0, delivered: 0, failed: 0 } };
    }
  }

  async getRecentMessages(organizationId, configId = null, limit = 50) {
    try {
      let query = supabase
        .from('dispatch_message_queue')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (configId) {
        query = query.eq('dispatch_config_id', configId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get recent messages', { error: error.message });
      return { success: false, error: error.message, data: [] };
    }
  }

  async getDIDUtilization(organizationId) {
    try {
      const { data, error } = await supabase
        .from('did_utilization')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('messages_today', { ascending: false });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get DID utilization', { error: error.message });
      return { success: false, error: error.message, data: [] };
    }
  }

  async getActivityHeatmap(organizationId, days = 7) {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data, error } = await supabase
        .from('dispatch_activity_log')
        .select('*')
        .eq('organization_id', organizationId)
        .gte('hour_bucket', startDate.toISOString())
        .order('hour_bucket', { ascending: true });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get activity heatmap', { error: error.message });
      return { success: false, error: error.message, data: [] };
    }
  }

  calculateDIDRequirements(messagesPerHour, providerLimits = {}) {
    const twilioMPS = providerLimits.twilio || 1;
    const telnyxMPS = providerLimits.telnyx || 1;
    
    const messagesPerSecond = messagesPerHour / 3600;
    
    const twilioNumbersNeeded = Math.ceil(messagesPerSecond / twilioMPS);
    const telnyxNumbersNeeded = Math.ceil(messagesPerSecond / telnyxMPS);
    
    return {
      targetRate: messagesPerHour,
      messagesPerSecond: messagesPerSecond.toFixed(3),
      twilio: {
        numbersNeeded: twilioNumbersNeeded,
        limitPerNumber: twilioMPS,
        totalCapacity: twilioNumbersNeeded * twilioMPS * 3600
      },
      telnyx: {
        numbersNeeded: telnyxNumbersNeeded,
        limitPerNumber: telnyxMPS,
        totalCapacity: telnyxNumbersNeeded * telnyxMPS * 3600
      },
      recommendation: twilioNumbersNeeded <= telnyxNumbersNeeded ? 'twilio' : 'telnyx'
    };
  }

  async getDashboardSummary(organizationId) {
    try {
      const [configs, queueStats, didUtilization, heatmap] = await Promise.all([
        this.getDispatchConfigs(organizationId),
        this.getQueueStats(organizationId),
        this.getDIDUtilization(organizationId),
        this.getActivityHeatmap(organizationId, 7)
      ]);

      const activeConfigs = configs.data?.filter(c => c.status === 'active' && !c.is_paused) || [];
      const pausedConfigs = configs.data?.filter(c => c.is_paused) || [];
      
      const totalDIDs = didUtilization.data?.length || 0;
      const activeDIDs = didUtilization.data?.filter(d => !d.is_at_capacity).length || 0;
      
      const totalMessagesSent = configs.data?.reduce((sum, c) => sum + (c.messages_sent || 0), 0) || 0;
      const totalMessagesDelivered = configs.data?.reduce((sum, c) => sum + (c.messages_delivered || 0), 0) || 0;
      const deliveryRate = totalMessagesSent > 0 ? ((totalMessagesDelivered / totalMessagesSent) * 100).toFixed(1) : 0;

      return {
        success: true,
        data: {
          campaigns: {
            total: configs.data?.length || 0,
            active: activeConfigs.length,
            paused: pausedConfigs.length
          },
          queue: queueStats.data || { pending: 0, queued: 0, sending: 0, delivered: 0, failed: 0 },
          dids: {
            total: totalDIDs,
            available: activeDIDs,
            atCapacity: totalDIDs - activeDIDs
          },
          performance: {
            totalSent: totalMessagesSent,
            totalDelivered: totalMessagesDelivered,
            deliveryRate: parseFloat(deliveryRate)
          },
          heatmap: heatmap.data || [],
          configs: configs.data || []
        }
      };
    } catch (error) {
      logError('CampaignDispatchService', 'Failed to get dashboard summary', { error: error.message });
      return { 
        success: false, 
        error: error.message,
        data: {
          campaigns: { total: 0, active: 0, paused: 0 },
          queue: { pending: 0, queued: 0, sending: 0, delivered: 0, failed: 0 },
          dids: { total: 0, available: 0, atCapacity: 0 },
          performance: { totalSent: 0, totalDelivered: 0, deliveryRate: 0 },
          heatmap: [],
          configs: []
        }
      };
    }
  }
}

export default new CampaignDispatchService();

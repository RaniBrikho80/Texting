// reporting.js
// Aggregates metrics for the reporting system as described in REPORTING_SYSTEM_PLAN.md

import { createClient } from '@supabase/supabase-js';
import express from 'express';
import { requirePermission } from '../../../shared/middleware/auth.js'; // Import authentication middleware
import { logDebug, logInfo, logError } from '../../../shared/logging-config.js';

// Import required modules for metrics aggregation
import { getTransfersMetrics, getTalkTimeMetrics } from '../../telephony/services/transfers.js';
import { getPotentialDealsMetrics } from './ai-transcript-analyzer.js';
import { getDocumentCollectionMetrics } from '../../document-collection/routes/ai5-document-collection-routes.js';
import { getAIAgentsMetrics } from '../../agents/services/ai-agents.js';
import { getAutodialerMetrics } from '../../campaigns/services/autodialer.js';
import { getLeadsMetrics } from '../../leads/services/leads.js';
import { getErrorMetrics } from '../../../shared/logging-config.js';
import { getMissingAreaCodes } from '../../telephony/services/dids.js'; // getDIDsAreaCodes is not used here

// Import Organizational Analytics Service
import OrganizationalAnalyticsService from './OrganizationalAnalyticsService.js';

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Function to get online users metrics
async function getOnlineUsersMetrics(organization_id, startDate = null, endDate = null) {
  try {
    if (!organization_id) {
      throw new Error('organization_id is required for online users metrics');
    }

    // Get online users from user_sessions (users active in last 30 minutes)
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    
    const { data: onlineSessions, error: sessionsError } = await supabase
      .from('user_sessions')
      .select('user_id, user_email, last_activity')
      .eq('organization_id', organization_id)
      .eq('is_active', true)
      .gte('last_activity', thirtyMinutesAgo);

    if (sessionsError) {
      logError('Reporting', 'Error fetching online sessions:', sessionsError);
    }

    // Get phone agents from softphone_extensions for available/busy counts
    const { data: phoneAgents, error: agentsError } = await supabase
      .from('softphone_extensions')
      .select('user_email, status, device_status, last_seen')
      .eq('organization_id', organization_id)
      .in('status', ['available', 'busy', 'in-transfer']);

    if (agentsError) {
      logError('Reporting', 'Error fetching phone agents:', agentsError);
    }

    // Get total users in the organization via organization memberships
    const { data: totalUsers, error: usersError } = await supabase
      .from('v_organization_memberships')
      .select('user_id')
      .eq('organization_id', organization_id);

    if (usersError) {
      logError('Reporting', 'Error fetching total users:', usersError);
    }

    // Calculate unique online users
    const uniqueOnlineUsers = new Set();
    if (onlineSessions) {
      onlineSessions.forEach(session => uniqueOnlineUsers.add(session.user_id));
    }
    
    // Calculate metrics
    const onlineCount = uniqueOnlineUsers.size;
    const availableCount = phoneAgents ? phoneAgents.filter(agent => agent.status === 'available').length : 0;
    const busyCount = phoneAgents ? phoneAgents.filter(agent => agent.status === 'busy' || agent.status === 'in-transfer').length : 0;
    const totalUsersCount = totalUsers ? totalUsers.length : 0;

    // Calculate percentage of users online
    const onlinePercentage = totalUsersCount > 0 ? Math.round((onlineCount / totalUsersCount) * 100) : 0;

    logDebug('Reporting', `Org ${organization_id}: ${onlineCount} online out of ${totalUsersCount} total (${onlinePercentage}%)`);

    return {
      total_online: onlineCount,
      available_agents: availableCount,
      busy_agents: busyCount,
      total_users: totalUsersCount,
      online_percentage: onlinePercentage,
      agents_details: phoneAgents || []
    };

  } catch (error) {
    logError('Reporting', 'Error calculating online users metrics:', error);
    return {
      total_online: 0,
      available_agents: 0,
      busy_agents: 0,
      total_users: 0,
      online_percentage: 0,
      agents_details: []
    };
  }
}

const router = express.Router();

// Helper function to parse range parameter and return start/end dates
function parseTimeRange(range) {
  const now = new Date();
  let startDate, endDate = now;

  switch (range) {
    case '7days':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30days':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'ytd':
      startDate = new Date(now.getFullYear(), 0, 1); // January 1st of current year
      break;
    case '1year':
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    default:
      // Default to last 30 days
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
  }

  return {
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString()
  };
}

// In-memory cache for organization summary metrics (20 second TTL)
const orgSummaryCache = new Map();
const ORG_SUMMARY_CACHE_TTL_MS = 20000;
const MAX_CACHE_SIZE = 100; // Prevent unbounded growth

// Cache cleanup helper - removes expired entries and enforces max size
function cleanupCache(cache, ttlMs) {
  const now = Date.now();
  for (const [key, value] of cache) {
    if (now - value.timestamp > ttlMs) {
      cache.delete(key);
    }
  }
  // If still over max size, remove oldest entries
  if (cache.size > MAX_CACHE_SIZE) {
    const entries = Array.from(cache.entries()).sort((a, b) => a[1].timestamp - b[1].timestamp);
    const toRemove = entries.slice(0, cache.size - MAX_CACHE_SIZE);
    for (const [key] of toRemove) {
      cache.delete(key);
    }
  }
}

// Main function to aggregate all metrics for a single organization
export async function getReportingSummary(organization_id, range = '30days') {
  if (!organization_id) {
    throw new Error('organization_id is required for multi-tenant reporting');
  }
  
  // Check cache first
  const cacheKey = `${organization_id}-${range}`;
  const cached = orgSummaryCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < ORG_SUMMARY_CACHE_TTL_MS) {
    logDebug('Reporting', `Using cached org summary for ${organization_id}, range: ${range}`);
    return cached.data;
  }
  
  const startTime = Date.now();
  const { startDate, endDate } = parseTimeRange(range);
  logDebug('Reporting', `Fetching summary for organization: ${organization_id}, range: ${range} (${startDate} to ${endDate})`);
  
  // Fetch organization data to get subscription plan info
  const { data: orgData, error: orgError } = await supabase
    .from('organizations')
    .select('enterprise_billing_config, bypass_payment, service_type, plan_tier, billing_model')
    .eq('id', organization_id)
    .single();
  
  if (orgError) {
    logError('Reporting', `Error fetching organization data for plan info:`, orgError);
  }
    
  let subscriptionPlan = 'Standard';
  if (orgData) {
    // Normalize field values to lowercase for consistent matching
    const serviceType = (orgData.service_type || '').toLowerCase();
    const planTier = (orgData.plan_tier || '').toLowerCase();
    const billingModel = (orgData.billing_model || '').toLowerCase();
    
    // Organizations with bypass_payment enabled are Enterprise trial customers
    if (orgData.bypass_payment === true) {
      subscriptionPlan = 'Enterprise';
    } 
    // Also check enterprise_billing_config for enterprise billing models (per_minute, itemized, enterprise)
    else if (['per_minute', 'itemized', 'enterprise'].includes(orgData.enterprise_billing_config?.billing_model)) {
      subscriptionPlan = 'Enterprise';
    }
    // Check for subscription-based organizations with service_type and plan_tier
    else if (serviceType && planTier) {
      // Format service type for display (capitalize first letter)
      const serviceTypeDisplay = {
        'receptionist': 'Receptionist',
        'outbound': 'Outbound',
        'custom_agents': 'Custom Agents',
        'inbound': 'Inbound'
      }[serviceType] || serviceType.charAt(0).toUpperCase() + serviceType.slice(1);
      
      // Format plan tier for display
      const planTierDisplay = {
        'trial': 'Trial',
        'starter': 'Starter',
        'basic': 'Basic',
        'professional': 'Professional',
        'enterprise': 'Enterprise'
      }[planTier] || planTier.charAt(0).toUpperCase() + planTier.slice(1);
      
      subscriptionPlan = `${serviceTypeDisplay} ${planTierDisplay}`;
    }
    // Handle case where only service_type is present
    else if (serviceType) {
      const serviceTypeDisplay = {
        'receptionist': 'Receptionist',
        'outbound': 'Outbound',
        'custom_agents': 'Custom Agents',
        'inbound': 'Inbound'
      }[serviceType] || serviceType.charAt(0).toUpperCase() + serviceType.slice(1);
      subscriptionPlan = serviceTypeDisplay;
    }
    // Fallback check for billing_model
    else if (billingModel === 'balance' || billingModel === 'enterprise') {
      subscriptionPlan = 'Enterprise';
    }
  }
  
  // Parallelize all metric fetches for massive speed improvement (5s+ → ~500ms)
  const [
    transfersMetrics,
    potentialDealsMetrics,
    talkTimeMetrics,
    documentCollectionMetrics,
    aiAgentsMetrics,
    autodialerMetrics,
    leadsMetrics,
    errorMetrics,
    missingAreaCodesMetrics,
    onlineUsersMetrics
  ] = await Promise.all([
    getTransfersMetrics(organization_id, startDate, endDate),
    getPotentialDealsMetrics(organization_id, startDate, endDate),
    getTalkTimeMetrics(organization_id, startDate, endDate),
    getDocumentCollectionMetrics(organization_id, startDate, endDate),
    getAIAgentsMetrics(organization_id, startDate, endDate),
    getAutodialerMetrics(organization_id, startDate, endDate),
    getLeadsMetrics(organization_id, startDate, endDate),
    getErrorMetrics(organization_id, startDate, endDate),
    getMissingAreaCodes(organization_id, startDate, endDate),
    getOnlineUsersMetrics(organization_id, startDate, endDate)
  ]);
  
  // Calculate total minutes used and format for display
  const totalMinutesUsed = Math.round(talkTimeMetrics.total_today_sec / 60);
  const totalCalls = talkTimeMetrics.total_calls || 0;
  const avgDurationSec = talkTimeMetrics.avg_call_sec || 0;
  
  const result = {
    transfers: transfersMetrics,
    potential_deals: potentialDealsMetrics,
    talk_time: talkTimeMetrics,
    document_collection: documentCollectionMetrics,
    ai_agents: aiAgentsMetrics,
    autodialer: autodialerMetrics,
    leads: leadsMetrics,
    errors: errorMetrics,
    missing_area_codes: missingAreaCodesMetrics,
    online_users: onlineUsersMetrics,
    // Billing metrics for subscription plan tracking only
    billing_metrics: {
      total_calls: totalCalls,
      avg_duration_sec: avgDurationSec,
      minutes_used: totalMinutesUsed,
      subscription_plan: subscriptionPlan
    }
  };
  
  // Cache the result and cleanup old entries
  orgSummaryCache.set(cacheKey, {
    data: result,
    timestamp: Date.now()
  });
  cleanupCache(orgSummaryCache, ORG_SUMMARY_CACHE_TTL_MS);
  
  logInfo('Reporting', `Org summary fetched for ${organization_id} in ${Date.now() - startTime}ms`);
  
  return result;
}

// In-memory cache for campaign metrics (15 second TTL)
const campaignMetricsCache = new Map();
const CAMPAIGN_CACHE_TTL_MS = 15000;

// Function to aggregate metrics for a specific campaign
// Uses optimized RPC when available, falls back to parallel queries
export async function getCampaignReportingSummary(organization_id, campaign_id) {
  if (!organization_id) {
    throw new Error('organization_id is required for campaign reporting');
  }
  if (!campaign_id) {
    throw new Error('campaign_id is required for campaign reporting');
  }
  
  // Check cache first
  const cacheKey = `${organization_id}-${campaign_id}`;
  const cached = campaignMetricsCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < CAMPAIGN_CACHE_TTL_MS) {
    logDebug('Reporting', `Using cached campaign metrics for ${campaign_id}`);
    return cached.data;
  }
  
  const startTime = Date.now();
  logDebug('Reporting', `Fetching campaign summary for org: ${organization_id}, campaign: ${campaign_id}`);
  
  try {
    // First verify the campaign belongs to this organization
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, name, created_at, status')
      .eq('id', campaign_id)
      .eq('organization_id', organization_id)
      .single();
    
    if (campaignError || !campaign) {
      logError('Reporting', 'Campaign verification error:', campaignError);
      throw new Error('Campaign not found or does not belong to organization');
    }
    
    logDebug('Reporting', `Campaign verified: ${campaign.name}, status: ${campaign.status} (${Date.now() - startTime}ms)`);
    
    let metrics;
    
    // Try optimized RPC first (single DB call) + parallel KPI query since RPC doesn't include it
    try {
      const rpcStartTime = Date.now();
      const [rpcResult, kpiCountResult] = await Promise.all([
        supabase.rpc('get_campaign_dashboard_metrics', {
          p_org_id: organization_id,
          p_campaign_id: campaign_id,
          p_start_ts: null,
          p_end_ts: null
        }),
        supabase.from('calls').select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id).eq('kpi_achieved', true)
      ]);
      
      if (rpcResult.error) {
        throw rpcResult.error;
      }
      
      // Log KPI query errors but don't fail - just report 0
      if (kpiCountResult.error) {
        logError('Reporting', 'RPC KPI count query failed:', kpiCountResult.error);
      }
      
      const rpcMetrics = Array.isArray(rpcResult.data) ? rpcResult.data[0] : rpcResult.data;
      
      if (rpcMetrics) {
        const avgDuration = Number(rpcMetrics.avg_duration_sec) || 0;
        const totalCalls = Number(rpcMetrics.total_calls) || 0;
        const totalDurationSec = Math.round(avgDuration * totalCalls);
        const totalKpiAchieved = kpiCountResult.error ? 0 : (kpiCountResult.count || 0);
        
        metrics = {
          total_calls: totalCalls,
          avg_duration_sec: Math.round(avgDuration),
          total_duration_sec: totalDurationSec,
          minutes_used: Math.round(totalDurationSec / 60),
          transfers_completed: Number(rpcMetrics.transfers_completed) || 0,
          intent_identified: Number(rpcMetrics.intent_identified) || 0,
          kpi_achieved: totalKpiAchieved,
          success_rate: totalCalls > 0 ? Math.round((totalKpiAchieved / totalCalls) * 100) : 0
        };
        
        logDebug('Reporting', `RPC metrics loaded in ${Date.now() - rpcStartTime}ms: ${totalCalls} calls`);
      } else {
        throw new Error('RPC returned no data');
      }
    } catch (rpcError) {
      // Fall back to parallel queries if RPC unavailable
      logDebug('Reporting', `RPC unavailable, using parallel queries: ${rpcError.message}`);
      
      const parallelStartTime = Date.now();
      const [
        callsResult,
        transfersResult,
        intentsResult,
        kpiResult,
        durationResult
      ] = await Promise.all([
        supabase.from('calls').select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id),
        supabase.from('call_transfers').select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id),
        supabase.from('calls').select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id).eq('intent_identified', true),
        supabase.from('calls').select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id).eq('kpi_achieved', true),
        supabase.from('calls').select('duration')
          .eq('campaign_id', campaign_id).eq('organization_id', organization_id)
          .not('duration', 'is', null).limit(10000)
      ]);
      
      // Log any query errors but continue with available data
      if (callsResult.error) logError('Reporting', 'Fallback calls query failed:', callsResult.error);
      if (transfersResult.error) logError('Reporting', 'Fallback transfers query failed:', transfersResult.error);
      if (intentsResult.error) logError('Reporting', 'Fallback intents query failed:', intentsResult.error);
      if (kpiResult.error) logError('Reporting', 'Fallback kpi query failed:', kpiResult.error);
      if (durationResult.error) logError('Reporting', 'Fallback duration query failed:', durationResult.error);
      
      const totalCalls = callsResult.count || 0;
      const transfersCompleted = transfersResult.count || 0;
      const totalIntents = intentsResult.count || 0;
      const totalKpiAchieved = kpiResult.count || 0;
      const durationData = durationResult.data || [];
      
      const totalDurationSec = durationData.reduce((sum, c) => sum + (c.duration || 0), 0);
      const avgDurationSec = durationData.length > 0 
        ? Math.round(totalDurationSec / durationData.length) : 0;
      
      metrics = {
        total_calls: totalCalls,
        avg_duration_sec: avgDurationSec,
        total_duration_sec: totalDurationSec,
        minutes_used: Math.round(totalDurationSec / 60),
        transfers_completed: transfersCompleted,
        intent_identified: totalIntents,
        kpi_achieved: totalKpiAchieved,
        success_rate: totalCalls > 0 ? Math.round((totalKpiAchieved / totalCalls) * 100) : 0
      };
      
      logDebug('Reporting', `Parallel queries completed in ${Date.now() - parallelStartTime}ms`);
    }
    
    const result = {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        created_at: campaign.created_at,
        status: campaign.status
      },
      metrics
    };
    
    // Cache the result and cleanup old entries
    campaignMetricsCache.set(cacheKey, {
      data: result,
      timestamp: Date.now()
    });
    cleanupCache(campaignMetricsCache, CAMPAIGN_CACHE_TTL_MS);
    
    logInfo('Reporting', `Campaign metrics for ${campaign_id}: ${metrics.total_calls} calls, ${metrics.intent_identified} intents, ${metrics.transfers_completed} transfers (total: ${Date.now() - startTime}ms)`);
    
    return result;
  } catch (error) {
    logError('Reporting', 'Error fetching campaign reporting summary:', error);
    throw error;
  }
}

// New function to aggregate system-wide metrics for Master Admins
export async function getSystemWideReportingSummary() {
  logDebug('Reporting', 'Fetching system-wide reporting summary.');
  let systemSummary = {
    transfers: { total: 0, successful: 0, failed: 0, queue_length: 0, avg_time_sec: 0 },
    potential_deals: { total_created: 0, total_converted: 0, conversion_rate: 0 },
    talk_time: { total_today_sec: 0, avg_call_sec: 0 },
    document_collection: { total_requests: 0, successful_requests: 0, failed_requests: 0 },
    ai_agents: { total_agents: 0, active_agents: 0, available_agents: 0 },
    autodialer: { total_active_orgs: 0, total_leads_in_queue: 0, total_active_calls: 0 },
    leads: { total_leads: 0, pending_leads: 0, completed_leads: 0 },
    errors: { total_errors: 0, critical_errors: 0 },
    missing_area_codes: { total_missing: 0 },
    online_users: { total_online: 0, available_agents: 0, busy_agents: 0, total_users: 0, online_percentage: 0 }
  };

  try {
    const { data: organizations, error: orgsError } = await supabase
      .from('organizations')
      .select('id');

    if (orgsError) {
      console.error('Error fetching organizations for system-wide reporting:', orgsError);
      throw new Error('Failed to fetch organizations for system-wide reporting.');
    }

    if (!organizations || organizations.length === 0) {
      console.warn('No organizations found for system-wide reporting.');
      return systemSummary; // Return empty summary if no orgs
    }

    for (const org of organizations) {
      try {
        const orgSummary = await getReportingSummary(org.id);
        
        // Aggregate metrics from each organization
        systemSummary.transfers.total += orgSummary.transfers.total || 0;
        systemSummary.transfers.successful += orgSummary.transfers.successful || 0;
        systemSummary.transfers.failed += orgSummary.transfers.failed || 0;
        systemSummary.transfers.queue_length += orgSummary.transfers.queue_length || 0;
        // Average time needs re-calculation or more complex aggregation
        // For simplicity, we'll just sum total duration and count successful transfers for a new average
        systemSummary.talk_time.total_today_sec += orgSummary.talk_time.total_today_sec || 0;
        // avg_call_sec is tricky to average across averages, might need raw data or more complex logic

        systemSummary.potential_deals.total_created += orgSummary.potential_deals.total_created || 0;
        systemSummary.potential_deals.total_converted += orgSummary.potential_deals.total_converted || 0;
        // conversion_rate needs re-calculation at the end

        systemSummary.document_collection.total_requests += orgSummary.document_collection.total_requests || 0;
        systemSummary.document_collection.successful_requests += orgSummary.document_collection.successful_requests || 0;
        systemSummary.document_collection.failed_requests += orgSummary.document_collection.failed_requests || 0;

        systemSummary.ai_agents.total_agents += orgSummary.ai_agents.total_agents || 0;
        systemSummary.ai_agents.active_agents += orgSummary.ai_agents.active_agents || 0;
        systemSummary.ai_agents.available_agents += orgSummary.ai_agents.available_agents || 0;

        if (orgSummary.autodialer.isActive) {
            systemSummary.autodialer.total_active_orgs++;
        }
        systemSummary.autodialer.total_leads_in_queue += orgSummary.autodialer.total_leads_in_queue || 0;
        systemSummary.autodialer.total_active_calls += orgSummary.autodialer.total_active_calls || 0;

        systemSummary.leads.total_leads += orgSummary.leads.total_leads || 0;
        systemSummary.leads.pending_leads += orgSummary.leads.pending_leads || 0;
        systemSummary.leads.completed_leads += orgSummary.leads.completed_leads || 0;

        systemSummary.errors.total_errors += orgSummary.errors.total_errors || 0;
        systemSummary.errors.critical_errors += orgSummary.errors.critical_errors || 0;

        systemSummary.missing_area_codes.total_missing += orgSummary.missing_area_codes.total_missing || 0;

        // Aggregate online users metrics
        systemSummary.online_users.total_online += orgSummary.online_users.total_online || 0;
        systemSummary.online_users.available_agents += orgSummary.online_users.available_agents || 0;
        systemSummary.online_users.busy_agents += orgSummary.online_users.busy_agents || 0;
        systemSummary.online_users.total_users += orgSummary.online_users.total_users || 0;

      } catch (orgError) {
        logError('Reporting', `Error fetching reporting summary for organization ${org.id}:`, orgError);
        // Continue to next organization even if one fails
      }
    }

    // Final calculations for averages/rates
    systemSummary.potential_deals.conversion_rate = systemSummary.potential_deals.total_created > 0
      ? (systemSummary.potential_deals.total_converted / systemSummary.potential_deals.total_created) * 100
      : 0;
    
    // Calculate overall online percentage
    systemSummary.online_users.online_percentage = systemSummary.online_users.total_users > 0
      ? Math.round((systemSummary.online_users.total_online / systemSummary.online_users.total_users) * 100)
      : 0;
    
    // Recalculate overall average talk time if needed, requires summing total durations and total call counts from each org.
    // For now, avg_call_sec will remain 0 in systemSummary unless more data is passed from getReportingSummary.

    logDebug('Reporting', 'System-wide reporting summary generated successfully.');
    return systemSummary;

  } catch (error) {
    logError('Reporting', 'Critical error generating system-wide reporting summary:', error);
    throw error;
  }
}

// Organization-specific reporting endpoint
router.get('/summary', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '30days'; // Default to 30 days if not specified
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required. Provide it via X-Organization-ID header or organization_id query parameter.'
      });
    }

    logDebug('Reporting', `Fetching summary for organization: ${organization_id}, range: ${range}`);
    const summaryData = await getReportingSummary(organization_id, range);
    
    // Return in the format expected by frontend: {summary: {...}}
    res.json({
      summary: summaryData
    });
  } catch (error) {
    logError('Reporting', 'Error in /api/v1/reporting/summary endpoint:', error);
    res.status(500).json({ error: 'Failed to retrieve reporting summary.' });
  }
});

// Endpoint for system-wide reporting (Master Admin only)
router.get('/system-summary', requirePermission('reporting:read'), async (req, res) => {
  try {
    const summary = await getSystemWideReportingSummary();
    res.json(summary);
  } catch (error) {
    logError('Reporting', 'Error in /api/v1/master/reporting/system-summary endpoint:', error);
    res.status(500).json({ error: 'Failed to retrieve system-wide reporting summary.' });
  }
});

// New endpoint to get metrics for the most recent campaign (MUST come before /:campaignId)
router.get('/campaign/latest', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    // Find the most recent campaign for this organization
    const { data: campaigns, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, name, last_call_completed_at, updated_at, status')
      .eq('organization_id', organization_id)
      .in('status', ['active', 'completed', 'paused'])
      .order('last_call_completed_at', { ascending: false, nullsLast: true })
      .order('updated_at', { ascending: false })
      .limit(1);

    if (campaignError) {
      logError('Reporting', 'Error fetching latest campaign:', campaignError);
      return res.status(500).json({ error: 'Failed to fetch latest campaign' });
    }

    if (!campaigns || campaigns.length === 0) {
      // No campaigns found - return zeros
      return res.json({
        success: true,
        data: {
          campaign_id: null,
          campaign_name: null,
          metrics: {
            total_calls: 0,
            avg_duration_sec: 0,
            transfers_completed: 0,
            intent_identified: 0
          }
        }
      });
    }

    const latestCampaign = campaigns[0];

    // Use efficient count queries instead of fetching all rows
    // 1. Get total call count
    const { count: totalCalls, error: countError } = await supabase
      .from('calls')
      .select('*', { count: 'exact', head: true })
      .eq('campaign_id', latestCampaign.id)
      .eq('organization_id', organization_id);

    if (countError) {
      logError('Reporting', 'Error counting calls:', countError);
      return res.status(500).json({ error: 'Failed to count campaign calls' });
    }

    // 2. Get duration data for completed calls (need actual data for avg)
    const { data: completedCalls, error: durationError } = await supabase
      .from('calls')
      .select('duration')
      .eq('campaign_id', latestCampaign.id)
      .eq('organization_id', organization_id)
      .eq('status', 'completed')
      .not('duration', 'is', null);
    
    if (durationError) {
      logError('Reporting', 'Error fetching durations:', durationError);
    }
    
    const totalDuration = completedCalls?.reduce((sum, call) => sum + (call.duration || 0), 0) || 0;
    const avgDurationSec = completedCalls && completedCalls.length > 0
      ? Math.round(totalDuration / completedCalls.length)
      : 0;
    
    // 3. Count transfer attempts using call_transfers table with campaign_id (single source of truth)
    const { count: transfersCompleted, error: transferError } = await supabase
      .from('call_transfers')
      .select('*', { count: 'exact', head: true })
      .eq('campaign_id', latestCampaign.id)
      .eq('organization_id', organization_id);
    
    if (transferError) {
      logError('Reporting', 'Error counting transfers:', transferError);
    }
    
    // 4. Count calls with intent identified (using AI-detected intent_identified column)
    const { count: intentIdentified, error: intentError } = await supabase
      .from('calls')
      .select('*', { count: 'exact', head: true })
      .eq('campaign_id', latestCampaign.id)
      .eq('organization_id', organization_id)
      .eq('intent_identified', true);
    
    if (intentError) {
      logError('Reporting', 'Error counting intents:', intentError);
    }

    res.json({
      success: true,
      data: {
        campaign_id: latestCampaign.id,
        campaign_name: latestCampaign.name,
        metrics: {
          total_calls: totalCalls || 0,
          avg_duration_sec: avgDurationSec,
          transfers_completed: transfersCompleted || 0,
          intent_identified: intentIdentified || 0
        }
      }
    });
  } catch (error) {
    logError('Reporting', 'Error in campaign latest endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve latest campaign metrics.'
    });
  }
});

// Campaign-specific reporting endpoint (for dashboard campaign selector)
router.get('/campaign/:campaignId', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { campaignId } = req.params;
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }
    
    if (!campaignId) {
      return res.status(400).json({
        error: 'campaignId is required'
      });
    }

    logDebug('Reporting', `Fetching campaign summary for org: ${organization_id}, campaign: ${campaignId}`);
    const campaignData = await getCampaignReportingSummary(organization_id, campaignId);
    
    res.json({
      success: true,
      data: campaignData
    });
  } catch (error) {
    logError('Reporting', 'Error in /api/v1/reporting/campaign/:campaignId endpoint:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve campaign reporting summary.' 
    });
  }
});

// Enhanced organization analytics dashboard endpoint
router.get('/organization-analytics-dashboard', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    logDebug('Reporting', `Organization analytics request received`, {
      organization_id,
      range
    });
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    logDebug('Reporting', 'Service initialized, calling getOrganizationAnalyticsDashboard...');
    
    const dashboardData = await organizationalAnalyticsService.getOrganizationAnalyticsDashboard(organization_id, range);
    
    logDebug('Reporting', `Dashboard data retrieved successfully for org ${organization_id}`);
    res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logError('Reporting', 'Error in organization analytics dashboard endpoint:', {
      error: error.message,
      organization_id: req.headers['x-organization-id'] || req.query.organization_id,
      range: req.query.range
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve organization analytics dashboard data.',
      debug: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Account health check endpoint
router.get('/account-health', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const healthData = await organizationalAnalyticsService.getAccountHealth(organization_id);
    
    res.json({
      success: true,
      data: healthData
    });
  } catch (error) {
    logError('Reporting', 'Error in account health endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve account health data.'
    });
  }
});

// Enhanced call analytics endpoint
router.get('/call-analytics', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const callAnalytics = await organizationalAnalyticsService.getCallAnalytics(organization_id, dateRange);
    
    res.json({
      success: true,
      data: callAnalytics
    });
  } catch (error) {
    console.error('Error in call analytics endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve call analytics data.'
    });
  }
});

// Campaign performance endpoint
router.get('/campaign-performance', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const campaignPerformance = await organizationalAnalyticsService.getCampaignPerformance(organization_id, dateRange);
    
    res.json({
      success: true,
      data: campaignPerformance
    });
  } catch (error) {
    console.error('Error in campaign performance endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve campaign performance data.'
    });
  }
});

// Agent efficiency endpoint
router.get('/agent-efficiency', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const agentEfficiency = await organizationalAnalyticsService.getAgentEfficiency(organization_id, dateRange);
    
    res.json({
      success: true,
      data: agentEfficiency
    });
  } catch (error) {
    console.error('Error in agent efficiency endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent efficiency data.'
    });
  }
});

// Business impact endpoint
router.get('/business-impact', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const businessImpact = await organizationalAnalyticsService.getBusinessImpact(organization_id, dateRange);
    
    res.json({
      success: true,
      data: businessImpact
    });
  } catch (error) {
    logError('Reporting', 'Error in business impact endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve business impact data.'
    });
  }
});

// Agent-specific analytics endpoints

// Get comprehensive analytics for a specific agent
router.get('/agent/:agent_id/analytics', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    logDebug('Reporting', `Agent analytics request received`, {
      organization_id,
      agent_id,
      range
    });
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    if (!agent_id) {
      return res.status(400).json({
        error: 'agent_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    logDebug('Reporting', 'Service initialized, calling getAgentSpecificAnalytics...');
    
    const agentAnalytics = await organizationalAnalyticsService.getAgentSpecificAnalytics(organization_id, agent_id, range);
    
    logDebug('Reporting', `Agent analytics retrieved successfully for agent ${agent_id}`);
    res.json({
      success: true,
      data: agentAnalytics
    });
  } catch (error) {
    logError('Reporting', 'Error in agent analytics endpoint:', {
      error: error.message,
      organization_id: req.headers['x-organization-id'] || req.query.organization_id,
      agent_id: req.params.agent_id,
      range: req.query.range
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent analytics data.',
      debug: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get comprehensive receptionist dashboard (enhanced for receptionists)
router.get('/receptionist/:agent_id/dashboard', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    logDebug('Reporting', `Receptionist dashboard request received`, {
      organization_id,
      agent_id,
      range
    });
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    if (!agent_id) {
      return res.status(400).json({
        error: 'agent_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    logDebug('Reporting', 'Service initialized, calling getReceptionistDashboard...');
    
    const dashboardData = await organizationalAnalyticsService.getReceptionistDashboard(organization_id, agent_id, range);
    
    logDebug('Reporting', `Receptionist dashboard retrieved successfully for agent ${agent_id}`);
    res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logError('Reporting', 'Error in receptionist dashboard endpoint:', {
      error: error.message,
      organization_id: req.headers['x-organization-id'] || req.query.organization_id,
      agent_id: req.params.agent_id,
      range: req.query.range
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve receptionist dashboard data.',
      debug: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Get call analytics for a specific agent
router.get('/agent/:agent_id/call-analytics', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const callAnalytics = await organizationalAnalyticsService.getAgentCallAnalytics(organization_id, agent_id, dateRange);
    
    res.json({
      success: true,
      data: callAnalytics
    });
  } catch (error) {
    console.error('Error in agent call analytics endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent call analytics data.'
    });
  }
});

// Get performance metrics for a specific agent
router.get('/agent/:agent_id/performance', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const performanceMetrics = await organizationalAnalyticsService.getAgentPerformanceMetrics(organization_id, agent_id, dateRange);
    
    res.json({
      success: true,
      data: performanceMetrics
    });
  } catch (error) {
    console.error('Error in agent performance endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent performance data.'
    });
  }
});

// Get utilization data for a specific agent
router.get('/agent/:agent_id/utilization', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const utilizationData = await organizationalAnalyticsService.getAgentUtilizationData(organization_id, agent_id, dateRange);
    
    res.json({
      success: true,
      data: utilizationData
    });
  } catch (error) {
    console.error('Error in agent utilization endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent utilization data.'
    });
  }
});

// Get phone number analytics for a specific agent
router.get('/agent/:agent_id/phone-analytics', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const { agent_id } = req.params;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const organizationalAnalyticsService = new OrganizationalAnalyticsService();
    const dateRange = organizationalAnalyticsService.parseDateRange(range);
    const phoneAnalytics = await organizationalAnalyticsService.getAgentPhoneNumberAnalytics(organization_id, agent_id, dateRange);
    
    res.json({
      success: true,
      data: phoneAnalytics
    });
  } catch (error) {
    console.error('Error in agent phone analytics endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent phone analytics data.'
    });
  }
});

export { router as reportingRouter };
import { z } from 'zod';

// Define Zod schemas for validation
const CallOutcomeSchema = z.object({
  aiVerifiedSuccess: z.number().default(0),
  humanConnected: z.number().default(0),
  voicemailMachine: z.number().default(0),
  noAnswer: z.number().default(0),
  busy: z.number().default(0),
  failed: z.number().default(0),
});

const CallVolumeDataSchema = z.object({
  time: z.string(),
  calls: z.number(),
  successful: z.number(),
});

const ResponseTimeDataSchema = z.object({
  hour: z.number(),
  avgTime: z.number(),
});

const ProgressSchema = z.object({
  totalLeads: z.number().default(0),
  leadsAttempted: z.number().default(0),
  leadsRemaining: z.number().default(0),
  completionPercentage: z.number().default(0).transform(val => {
    // Ensure completionPercentage is a number and handle potential non-numeric values
    return typeof val === 'number' ? val : parseFloat(String(val)) || 0;
  }),
  totalCalls: z.number().default(0),
  averageCallDuration: z.number().default(0),
  transfersCompleted: z.number().optional().default(0),
  intentIdentified: z.number().optional().default(0),
  potentialDeals: z.number().optional().default(0),
  connectionRate: z.number().optional().default(0),
});

const TrendDataSchema = z.array(z.any()); // Placeholder, refine if specific structure is known

const CampaignAnalyticsSchema = z.object({
  callVolume: z.array(CallVolumeDataSchema).default([]),
  responseTime: z.array(ResponseTimeDataSchema).default([]),
  callOutcomes: CallOutcomeSchema.default({}),
  satisfactionScore: z.number().default(0).transform(val => {
    // Ensure satisfactionScore is a number
    return typeof val === 'number' ? val : parseFloat(String(val)) || 0;
  }),
  transferRate: z.number().default(0),
  resolutionRate: z.number().default(0),
  progress: ProgressSchema.default({}),
  successRate: z.number().default(0),
  trends: z.object({
    daily_per_day: TrendDataSchema.default([]),
    hourly_performance: TrendDataSchema.default([]),
    attempt_analysis: TrendDataSchema.default([]),
  }).default({}),
});

// Define TypeScript interface from Zod schema
type CampaignAnalytics = z.infer<typeof CampaignAnalyticsSchema>;

// Canonical default object
export const DEFAULT_ANALYTICS: CampaignAnalytics = {
  callVolume: [],
  responseTime: [],
  callOutcomes: {
    aiVerifiedSuccess: 0,
    humanConnected: 0,
    voicemailMachine: 0,
    noAnswer: 0,
    busy: 0,
    failed: 0,
  },
  satisfactionScore: 0,
  transferRate: 0,
  resolutionRate: 0,
  progress: {
    totalLeads: 0,
    leadsAttempted: 0,
    leadsRemaining: 0,
    completionPercentage: 0,
    totalCalls: 0,
    averageCallDuration: 0,
    transfersCompleted: 0,
    intentIdentified: 0,
    potentialDeals: 0,
    connectionRate: 0,
  },
  successRate: 0,
  trends: {
    daily_per_day: [],
    hourly_performance: [],
    attempt_analysis: [],
  },
};

/**
 * Normalizes raw API response data into a canonical CampaignAnalytics shape.
 * Handles both camelCase and snake_case keys and provides default values for missing properties.
 * @param raw The raw data received from the API.
 * @returns A fully normalized CampaignAnalytics object.
 */
export function normalizeAnalytics(raw: any): CampaignAnalytics {
  // Start with a deep copy of defaults to ensure all properties are present
  const normalized: CampaignAnalytics = JSON.parse(JSON.stringify(DEFAULT_ANALYTICS));

  if (!raw || typeof raw !== 'object') {
    console.warn('normalizeAnalytics received invalid raw data, returning defaults.');
    return normalized;
  }

  // Helper to get value from either camelCase or snake_case
  const getValue = <T>(obj: any, camelKey: string, snakeKey: string, defaultValue: T): T => {
    if (obj && typeof obj === 'object') {
      if (obj[camelKey] !== undefined) return obj[camelKey];
      if (obj[snakeKey] !== undefined) return obj[snakeKey];
    }
    return defaultValue;
  };

  // Normalize top-level properties
  normalized.satisfactionScore = getValue(raw, 'satisfactionScore', 'satisfaction_score', normalized.satisfactionScore);
  normalized.transferRate = getValue(raw, 'transferRate', 'transfer_rate', normalized.transferRate);
  normalized.resolutionRate = getValue(raw, 'resolutionRate', 'resolution_rate', normalized.resolutionRate);

  // Normalize callOutcomes
  const rawCallOutcomes = getValue(raw, 'callOutcomes', 'call_outcomes', {});
  normalized.callOutcomes.aiVerifiedSuccess = getValue(rawCallOutcomes, 'aiVerifiedSuccess', 'ai_verified_success', 0);
  normalized.callOutcomes.humanConnected = getValue(rawCallOutcomes, 'humanConnected', 'human_connected', 0);
  normalized.callOutcomes.voicemailMachine = getValue(rawCallOutcomes, 'voicemailMachine', 'voicemail_machine', 0);
  normalized.callOutcomes.noAnswer = getValue(rawCallOutcomes, 'noAnswer', 'no_answer', 0);
  normalized.callOutcomes.busy = getValue(rawCallOutcomes, 'busy', 'busy', 0);
  normalized.callOutcomes.failed = getValue(rawCallOutcomes, 'failed', 'failed', 0);

  // Normalize progress
  const rawProgress = getValue(raw, 'progress', 'progress', {});
  normalized.progress.totalLeads = getValue(rawProgress, 'totalLeads', 'total_leads', 0);
  normalized.progress.leadsAttempted = getValue(rawProgress, 'leadsAttempted', 'leads_attempted', 0);
  normalized.progress.leadsRemaining = getValue(rawProgress, 'leadsRemaining', 'leads_remaining', 0);
  normalized.progress.completionPercentage = getValue(rawProgress, 'completionPercentage', 'completion_percentage', 0);
  normalized.progress.totalCalls = getValue(rawProgress, 'totalCalls', 'total_calls', 0);
  normalized.progress.averageCallDuration = getValue(rawProgress, 'averageCallDuration', 'average_call_duration', 0);
  normalized.progress.transfersCompleted = getValue(rawProgress, 'transfersCompleted', 'transfers_completed', 0);
  normalized.progress.intentIdentified = getValue(rawProgress, 'intentIdentified', 'intent_identified', 0);
  normalized.progress.potentialDeals = getValue(rawProgress, 'potentialDeals', 'potential_deals', 0);
  normalized.progress.connectionRate = getValue(rawProgress, 'connectionRate', 'connection_rate', 0);

  // Normalize successRate
  // Assuming successRate might be an object with a nested 'successRate' property or a direct number
  const rawSuccessRate = getValue(raw, 'successRate', 'success_rate', {});
  normalized.successRate = getValue(rawSuccessRate, 'successRate', 'success_rate', 0);
  if (typeof rawSuccessRate === 'number') normalized.successRate = rawSuccessRate; // Handle if it's a direct number

  // Normalize trends collections
  const rawTrends = getValue(raw, 'trends', 'trends', {});
  normalized.trends.daily_per_day = getValue(rawTrends, 'dailyPerDay', 'daily_per_day', []);
  normalized.trends.hourly_performance = getValue(rawTrends, 'hourlyPerformance', 'hourly_performance', []);
  normalized.trends.attempt_analysis = getValue(rawTrends, 'attemptAnalysis', 'attempt_analysis', []);

  // Normalize callVolume and responseTime (assuming they are arrays of objects)
  normalized.callVolume = Array.isArray(raw.callVolume) ? raw.callVolume : Array.isArray(raw.call_volume) ? raw.call_volume : [];
  normalized.responseTime = Array.isArray(raw.responseTime) ? raw.responseTime : Array.isArray(raw.response_time) ? raw.response_time : [];

  // Optional: Zod validation
  const parsed = CampaignAnalyticsSchema.safeParse(normalized);
  if (!parsed.success) {
    console.warn('Normalized analytics data failed Zod validation:', parsed.error);
    return DEFAULT_ANALYTICS; // Fallback to default if validation fails
  }
  return parsed.data;
}

// Explicit exports to ensure proper module recognition;
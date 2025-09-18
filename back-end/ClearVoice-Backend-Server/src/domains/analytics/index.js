// Analytics Domain Index
// Exports all analytics-related functionality

// Services
export * as aiTranscriptAnalyzer from './services/ai-transcript-analyzer.js';
export { default as OrganizationalAnalyticsService } from './services/OrganizationalAnalyticsService.js';
export { default as CallTranscriptService } from './services/CallTranscriptService.js';
export { default as DailyActivityAnalyticsService } from './services/DailyActivityAnalyticsService.js';
export { default as RecentActivityService } from './services/RecentActivityService.js';
export { reportingRouter } from './services/reporting.js';

// Routes
export { default as transcriptRoutes } from './routes/transcript-routes.js';
export { default as dailyActivityRoutes } from './routes/daily-activity-routes.js';
export { default as recentActivityRoutes } from './routes/recent-activity-routes.js';
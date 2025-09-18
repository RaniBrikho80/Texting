// Admin Domain Index
// Exports all master admin-related functionality

// Services
export { default as AdminSystemService } from './services/AdminSystemService.js';
export { default as MasterOrganizationService } from './services/MasterOrganizationService.js';
export { default as AdminBillingService } from './services/AdminBillingService.js';
export { default as AdminAnalyticsService } from './services/AdminAnalyticsService.js';
export { default as AuditLogService } from './services/AuditLogService.js';

// Routes
export { default as adminSystemRouter } from './routes/system-routes.js';
export { default as adminOrganizationsRouter } from './routes/organizations-routes.js';
export { default as adminBillingRouter } from './routes/billing-routes.js';
export { default as adminAnalyticsRouter } from './routes/analytics-routes.js';
export { default as adminAuditRouter } from './routes/audit-routes.js';
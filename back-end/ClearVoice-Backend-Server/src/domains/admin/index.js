// Admin Domain Index
// Exports all master admin-related functionality

// Services
export { default as AdminSystemService } from './services/AdminSystemService.js';
export { default as MasterOrganizationService } from './services/MasterOrganizationService.js';
export { default as AdminBillingService } from './services/AdminBillingService.js';
export { default as AdminAnalyticsService } from './services/AdminAnalyticsService.js';
export { default as AuditLogService } from './services/AuditLogService.js';
export { default as AdminCampaignService } from './services/AdminCampaignService.js';
export { default as AdminUserService } from './services/AdminUserService.js';
export { default as DIDManagementService } from './services/DIDManagementService.js';
export { default as PromptEngineerShiftService } from './services/PromptEngineerShiftService.js';
export { default as PromptEngineerWorkspaceService } from './services/PromptEngineerWorkspaceService.js';

// Routes
export { default as adminSystemRouter } from './routes/system-routes.js';
export { default as adminOrganizationsRouter } from './routes/organizations-routes.js';
export { default as adminBillingRouter } from './routes/billing-routes.js';
export { default as adminAnalyticsRouter } from './routes/analytics-routes.js';
export { default as adminAuditRouter } from './routes/audit-routes.js';
export { default as adminCampaignsRouter } from './routes/campaigns-routes.js';
export { default as adminUsersRouter } from './routes/users-routes.js';
export { default as campaignAgentsRouter } from './routes/campaign-agents-routes.js';
export { default as didManagementRouter } from './routes/did-management-routes.js';
export { default as promptEngineerShiftsRouter } from './routes/prompt-engineer-shifts-routes.js';
export { default as promptEngineerWorkspaceRouter } from './routes/prompt-engineer-workspace-routes.js';
export { default as callTransferMetricsRouter } from './routes/call-transfer-metrics-routes.js';
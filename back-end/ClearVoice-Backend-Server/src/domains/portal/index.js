// Portal Domain Index
// Exports all client success portal-related functionality

// Services
export { default as PortalLeadService } from './services/PortalLeadService.js';
export { default as PortalSmsService } from './services/PortalSmsService.js';
export { default as PortalTaskService } from './services/PortalTaskService.js';
export { default as PortalTemplateService } from './services/PortalTemplateService.js';
export { default as PortalActivityService } from './services/PortalActivityService.js';
export { default as PortalAnalyticsService } from './services/PortalAnalyticsService.js';

// Routes
export { default as portalLeadRoutes } from './routes/portal-lead-routes.js';
export { default as portalSmsRoutes } from './routes/portal-sms-routes.js';
export { default as portalTaskRoutes } from './routes/portal-task-routes.js';
export { default as portalTemplateRoutes } from './routes/portal-template-routes.js';
export { default as portalAnalyticsRoutes } from './routes/portal-analytics-routes.js';

// Controllers are available but not exported (following existing domain patterns)
// Controller logic is currently handled directly in routes
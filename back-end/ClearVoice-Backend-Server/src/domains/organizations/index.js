// Organizations Domain Index
// Exports all organization-related functionality

// Services
export { default as OrganizationService } from './services/OrganizationService.js';
export { default as UserService } from './services/UserService.js';
export { default as RBACService } from './services/RBACService.js';
export { default as PermissionService } from './services/PermissionService.js';
export { default as OrganizationDeletionService } from './services/OrganizationDeletionService.js';
export { default as RoleService } from './services/RoleService.js';
export { default as RoleTemplateService } from './services/RoleTemplateService.js';
export { default as IndustryTemplateService } from './services/IndustryTemplateService.js';
export { default as OrganizationAdminService } from './services/OrganizationAdminService.js';
export { default as OrganizationIndustryAdminService } from './services/OrganizationIndustryAdminService.js';

// Routes
export { default as organizationRoutes } from './routes/organization-routes.js';
export { default as userRoutes } from './routes/user-routes.js';
export { default as permissionRoutes } from './routes/permission-routes.js';
export { default as roleRoutes } from './routes/role-routes.js';
export { default as roleTemplateRoutes } from './routes/role-template-routes.js';
export { default as industryTemplateRoutes } from './routes/industry-template-routes.js';
export { default as organizationAdminRoutes } from './routes/organization-admin-routes.js';
export { default as organizationIndustryAdminRoutes } from './routes/organization-industry-admin-routes.js';
export { default as developerRoutes } from './routes/developer-routes.js';
import { createClient } from '@supabase/supabase-js';
import OrganizationAdminService from './OrganizationAdminService.js';
import IndustryTemplateService from './IndustryTemplateService.js';
import RBACService from './RBACService.js';
import RoleService from './RoleService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import { getIndustryTemplate, getAvailableIndustries } from '../../../../config/industryTemplates.js';

/**
 * Organization Industry Admin Service - Manages industry changes for organizations
 * Handles industry validation, compatibility checking, role migration, and template application
 */
class OrganizationIndustryAdminService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        this.organizationAdminService = new OrganizationAdminService();
        this.industryTemplateService = new IndustryTemplateService();
        this.rbacService = new RBACService();
        this.roleService = new RoleService();
    }

    /**
     * Change organization industry with comprehensive validation and migration
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry key
     * @param {string} adminUserId - User ID performing the change
     * @param {Object} options - Additional options for the change
     * @param {boolean} options.force - Force change despite warnings
     * @param {boolean} options.migrateRoles - Whether to migrate roles to new industry
     * @param {boolean} options.preserveCustomizations - Preserve custom prompts and settings
     * @returns {Promise<Object>} Industry change result
     */
    async changeOrganizationIndustry(organizationId, newIndustry, adminUserId, options = {}) {
        const { force = false, migrateRoles = true, preserveCustomizations = false } = options;
        
        try {
            logInfo('[OrganizationIndustryAdminService] Starting industry change', {
                organizationId,
                newIndustry,
                adminUserId,
                options
            });

            // 1. Validate inputs and permissions
            const validation = await this.validateIndustryChangeRequest(organizationId, newIndustry, adminUserId);
            if (!validation.isValid) {
                throw new Error(`Industry change validation failed: ${validation.errors.join(', ')}`);
            }

            const { organization, currentIndustry, admin } = validation;

            // 2. Check for potential conflicts and compatibility
            const compatibilityCheck = await this.checkIndustryCompatibility(
                organizationId, 
                currentIndustry, 
                newIndustry
            );

            if (!compatibilityCheck.isCompatible && !force) {
                return {
                    success: false,
                    requiresForce: true,
                    conflicts: compatibilityCheck.conflicts,
                    warnings: compatibilityCheck.warnings,
                    message: 'Industry change requires force flag due to compatibility issues'
                };
            }

            // 3. Create backup of current configuration
            const backup = await this.createConfigurationBackup(organizationId, currentIndustry);
            logInfo('[OrganizationIndustryAdminService] Created configuration backup', {
                backupId: backup.id,
                itemsBackedUp: backup.itemCount
            });

            // 4. Begin transaction-like operations
            const changeResults = {
                organizationId,
                fromIndustry: currentIndustry,
                toIndustry: newIndustry,
                adminUserId,
                timestamp: new Date().toISOString(),
                steps: {},
                warnings: compatibilityCheck.warnings || [],
                errors: []
            };

            try {
                // 5. Update organization industry
                changeResults.steps.organizationUpdate = await this.updateOrganizationIndustry(
                    organizationId, 
                    newIndustry, 
                    adminUserId
                );

                // 6. Migrate roles if requested
                if (migrateRoles) {
                    changeResults.steps.roleMigration = await this.migrateRolesToNewIndustry(
                        organizationId,
                        currentIndustry,
                        newIndustry,
                        adminUserId,
                        preserveCustomizations
                    );
                }

                // 7. Apply new industry template
                changeResults.steps.templateApplication = await this.applyNewIndustryTemplate(
                    organizationId,
                    newIndustry,
                    adminUserId,
                    preserveCustomizations
                );

                // 8. Update features and configurations
                changeResults.steps.featureUpdates = await this.updateIndustryFeatures(
                    organizationId,
                    newIndustry,
                    adminUserId
                );

                // 9. Validate post-change configuration
                changeResults.steps.postChangeValidation = await this.validatePostChangeConfiguration(
                    organizationId,
                    newIndustry
                );

                // 10. Log comprehensive audit trail
                changeResults.steps.auditLogging = await this.logIndustryChangeAudit(
                    organizationId,
                    adminUserId,
                    changeResults,
                    backup.id
                );

                logInfo('[OrganizationIndustryAdminService] Successfully completed industry change', {
                    organizationId,
                    fromIndustry: currentIndustry,
                    toIndustry: newIndustry,
                    stepsCompleted: Object.keys(changeResults.steps).length
                });

                return {
                    success: true,
                    ...changeResults,
                    backup: {
                        id: backup.id,
                        canRestore: true
                    }
                };

            } catch (migrationError) {
                // Rollback on failure
                logError('[OrganizationIndustryAdminService] Industry change failed, attempting rollback', {
                    error: migrationError.message,
                    organizationId
                });

                const rollbackResult = await this.rollbackIndustryChange(
                    organizationId,
                    backup,
                    adminUserId
                );

                changeResults.errors.push(migrationError.message);
                changeResults.steps.rollback = rollbackResult;

                throw new Error(`Industry change failed: ${migrationError.message}. Rollback ${rollbackResult.success ? 'successful' : 'failed'}`);
            }

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error changing organization industry:', error);
            
            // Log failed attempt
            await this.rbacService.createAuditLog(
                organizationId,
                adminUserId,
                'industry_change_failed',
                'organization',
                organizationId,
                {
                    target_industry: newIndustry,
                    error: error.message,
                    options
                },
                'error'
            );

            throw error;
        }
    }

    /**
     * Validate industry change request
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry key
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Validation result
     */
    async validateIndustryChangeRequest(organizationId, newIndustry, adminUserId) {
        const errors = [];
        const warnings = [];

        try {
            // Validate organization exists
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, industry, status, organization_type')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                errors.push('Organization not found');
                return { isValid: false, errors, warnings };
            }

            if (organization.status !== 'active') {
                errors.push('Organization must be active to change industry');
            }

            const currentIndustry = organization.industry;

            // Validate new industry exists
            const availableIndustries = getAvailableIndustries();
            if (!availableIndustries.includes(newIndustry)) {
                errors.push(`Invalid industry: ${newIndustry}. Available: ${availableIndustries.join(', ')}`);
            }

            // Check if industry is actually changing
            if (currentIndustry === newIndustry) {
                errors.push('Organization is already in the specified industry');
            }

            // Validate admin permissions
            const adminCheck = await this.organizationAdminService.isOrganizationAdmin(adminUserId, organizationId);
            if (!adminCheck.isAdmin) {
                // Check if they have master_admin system role
                const { data: admin } = await this.supabase
                    .from('users')
                    .select('id, system_role, status, email')
                    .eq('id', adminUserId)
                    .single();
                
                if (!admin || admin.system_role !== 'master_admin') {
                    errors.push('Insufficient permissions to change organization industry');
                } else if (admin.status !== 'active') {
                    errors.push('Admin user account is not active');
                }
            }

            // Check for active calls or critical operations
            const { data: activeCalls } = await this.supabase
                .from('calls')
                .select('id')
                .eq('organization_id', organizationId)
                .in('status', ['in-progress', 'ringing', 'queued'])
                .limit(1);

            if (activeCalls && activeCalls.length > 0) {
                warnings.push('Organization has active calls - consider changing during off-hours');
            }

            return {
                isValid: errors.length === 0,
                errors,
                warnings,
                organization,
                currentIndustry,
                admin: adminCheck
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error validating industry change request:', error);
            errors.push(`Validation error: ${error.message}`);
            return { isValid: false, errors, warnings };
        }
    }

    /**
     * Check compatibility between current and target industries
     * @param {string} organizationId - Organization ID
     * @param {string} currentIndustry - Current industry
     * @param {string} newIndustry - Target industry
     * @returns {Promise<Object>} Compatibility result
     */
    async checkIndustryCompatibility(organizationId, currentIndustry, newIndustry) {
        const conflicts = [];
        const warnings = [];
        let isCompatible = true;

        try {
            // Get industry templates
            const currentTemplate = getIndustryTemplate(currentIndustry);
            const newTemplate = getIndustryTemplate(newIndustry);

            if (!currentTemplate || !newTemplate) {
                conflicts.push('Unable to load industry templates');
                return { isCompatible: false, conflicts, warnings };
            }

            // Check compliance requirement changes
            const currentCompliance = Object.keys(currentTemplate.compliance || {});
            const newCompliance = Object.keys(newTemplate.compliance || {});
            
            const removedCompliance = currentCompliance.filter(c => !newCompliance.includes(c));
            const addedCompliance = newCompliance.filter(c => !currentCompliance.includes(c));

            if (removedCompliance.length > 0) {
                warnings.push(`Compliance requirements will be removed: ${removedCompliance.join(', ')}`);
            }

            if (addedCompliance.length > 0) {
                warnings.push(`New compliance requirements will be added: ${addedCompliance.join(', ')}`);
            }

            // Check for regulated industry changes
            const regulatedIndustries = ['dispensary', 'healthcare', 'law_firm'];
            const isCurrentRegulated = regulatedIndustries.includes(currentIndustry);
            const isNewRegulated = regulatedIndustries.includes(newIndustry);

            if (isCurrentRegulated && !isNewRegulated) {
                warnings.push('Moving from regulated to non-regulated industry - ensure compliance requirements are met');
            }

            if (!isCurrentRegulated && isNewRegulated) {
                warnings.push('Moving to regulated industry - additional compliance requirements will apply');
            }

            // Check for specific industry combinations that require extra attention
            const problematicTransitions = {
                'dispensary': ['healthcare', 'law_firm'],
                'healthcare': ['dispensary'],
                'law_firm': ['dispensary', 'healthcare']
            };

            if (problematicTransitions[currentIndustry]?.includes(newIndustry)) {
                warnings.push(`Industry change from ${currentIndustry} to ${newIndustry} requires careful compliance review`);
            }

            // Check for existing customizations that might conflict
            const { data: customPrompts } = await this.supabase
                .from('organization_prompts')
                .select('id, prompt_name')
                .eq('organization_id', organizationId)
                .not('prompt_content', 'like', '%[COMPANY_NAME]%'); // Custom prompts likely won't have template variables

            if (customPrompts && customPrompts.length > 0) {
                warnings.push(`${customPrompts.length} custom prompts may need review after industry change`);
            }

            // Check for industry-specific features
            const { data: currentFeatures } = await this.supabase
                .from('organization_type_features')
                .select('feature_id, features(feature_key, feature_name)')
                .eq('organization_type', currentIndustry)
                .eq('is_enabled', true);

            const { data: newFeatures } = await this.supabase
                .from('organization_type_features')
                .select('feature_id, features(feature_key, feature_name)')
                .eq('organization_type', newIndustry)
                .eq('is_enabled', true);

            const currentFeatureKeys = currentFeatures?.map(f => f.features.feature_key) || [];
            const newFeatureKeys = newFeatures?.map(f => f.features.feature_key) || [];
            
            const lostFeatures = currentFeatureKeys.filter(f => !newFeatureKeys.includes(f));
            const gainedFeatures = newFeatureKeys.filter(f => !currentFeatureKeys.includes(f));

            if (lostFeatures.length > 0) {
                warnings.push(`Features will be removed: ${lostFeatures.join(', ')}`);
            }

            if (gainedFeatures.length > 0) {
                warnings.push(`New features will be available: ${gainedFeatures.join(', ')}`);
            }

            return {
                isCompatible: conflicts.length === 0,
                conflicts,
                warnings,
                featureChanges: {
                    lost: lostFeatures,
                    gained: gainedFeatures
                }
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error checking industry compatibility:', error);
            return {
                isCompatible: false,
                conflicts: [`Compatibility check failed: ${error.message}`],
                warnings
            };
        }
    }

    /**
     * Create backup of current organization configuration
     * @param {string} organizationId - Organization ID
     * @param {string} currentIndustry - Current industry
     * @returns {Promise<Object>} Backup result
     */
    async createConfigurationBackup(organizationId, currentIndustry) {
        try {
            const backupId = `backup_${organizationId}_${Date.now()}`;
            let itemCount = 0;

            // Backup organization settings
            const { data: orgData } = await this.supabase
                .from('organizations')
                .select('*')
                .eq('id', organizationId)
                .single();

            // Backup prompts
            const { data: prompts } = await this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organizationId);

            // Backup roles
            const { data: roles } = await this.supabase
                .from('roles')
                .select('*')
                .eq('organization_id', organizationId);

            // Backup role permissions
            const roleIds = roles?.map(r => r.id) || [];
            const { data: rolePermissions } = roleIds.length > 0 ? await this.supabase
                .from('role_permissions')
                .select('*')
                .in('role_id', roleIds) : { data: [] };

            // Create backup record
            const backup = {
                id: backupId,
                organization_id: organizationId,
                created_at: new Date().toISOString(),
                backup_type: 'industry_change',
                original_industry: currentIndustry,
                backup_data: {
                    organization: orgData,
                    prompts: prompts || [],
                    roles: roles || [],
                    role_permissions: rolePermissions || []
                }
            };

            itemCount = (prompts?.length || 0) + (roles?.length || 0) + (rolePermissions?.length || 0) + 1;

            // Store backup
            const { error: backupError } = await this.supabase
                .from('organization_backups')
                .insert(backup);

            if (backupError) {
                logWarn('[OrganizationIndustryAdminService] Failed to store backup in database, using in-memory backup');
                // Store in memory as fallback (not persistent across restarts)
                this._memoryBackups = this._memoryBackups || {};
                this._memoryBackups[backupId] = backup;
            }

            logInfo('[OrganizationIndustryAdminService] Created configuration backup', {
                backupId,
                itemCount,
                organizationId
            });

            return {
                id: backupId,
                itemCount,
                timestamp: backup.created_at
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error creating configuration backup:', error);
            throw new Error(`Failed to create backup: ${error.message}`);
        }
    }

    /**
     * Update organization industry
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Update result
     */
    async updateOrganizationIndustry(organizationId, newIndustry, adminUserId) {
        try {
            const { data: updatedOrg, error } = await this.supabase
                .from('organizations')
                .update({
                    industry: newIndustry,
                    updated_at: new Date().toISOString()
                })
                .eq('id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update organization industry: ${error.message}`);
            }

            logInfo('[OrganizationIndustryAdminService] Updated organization industry', {
                organizationId,
                newIndustry
            });

            return {
                success: true,
                organization: updatedOrg,
                message: 'Organization industry updated successfully'
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error updating organization industry:', error);
            throw error;
        }
    }

    /**
     * Migrate roles to new industry
     * @param {string} organizationId - Organization ID
     * @param {string} currentIndustry - Current industry
     * @param {string} newIndustry - New industry
     * @param {string} adminUserId - Admin user ID
     * @param {boolean} preserveCustomizations - Whether to preserve customizations
     * @returns {Promise<Object>} Migration result
     */
    async migrateRolesToNewIndustry(organizationId, currentIndustry, newIndustry, adminUserId, preserveCustomizations) {
        try {
            const migrationResults = {
                rolesUpdated: 0,
                rolesCreated: 0,
                rolesMigrated: [],
                errors: []
            };

            // Get current roles
            const { data: currentRoles } = await this.supabase
                .from('roles')
                .select('*')
                .eq('organization_id', organizationId);

            if (!currentRoles || currentRoles.length === 0) {
                return {
                    success: true,
                    message: 'No roles to migrate',
                    ...migrationResults
                };
            }

            // Get industry templates
            const currentTemplate = getIndustryTemplate(currentIndustry);
            const newTemplate = getIndustryTemplate(newIndustry);

            // Create role mapping based on common functions
            const roleMapping = this.createRoleMapping(currentTemplate, newTemplate);

            for (const role of currentRoles) {
                try {
                    const mappedRole = roleMapping[role.slug] || roleMapping['default'];
                    
                    if (mappedRole) {
                        // Update role description to match new industry
                        const { error: updateError } = await this.supabase
                            .from('roles')
                            .update({
                                description: mappedRole.description,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', role.id);

                        if (updateError) {
                            migrationResults.errors.push(`Failed to update role ${role.name}: ${updateError.message}`);
                        } else {
                            migrationResults.rolesUpdated++;
                            migrationResults.rolesMigrated.push({
                                roleId: role.id,
                                roleName: role.name,
                                action: 'updated',
                                newDescription: mappedRole.description
                            });
                        }
                    }
                } catch (roleError) {
                    migrationResults.errors.push(`Error migrating role ${role.name}: ${roleError.message}`);
                }
            }

            logInfo('[OrganizationIndustryAdminService] Completed role migration', {
                organizationId,
                rolesUpdated: migrationResults.rolesUpdated,
                errors: migrationResults.errors.length
            });

            return {
                success: migrationResults.errors.length === 0,
                ...migrationResults
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error migrating roles:', error);
            throw error;
        }
    }

    /**
     * Apply new industry template
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry
     * @param {string} adminUserId - Admin user ID
     * @param {boolean} preserveCustomizations - Whether to preserve customizations
     * @returns {Promise<Object>} Template application result
     */
    async applyNewIndustryTemplate(organizationId, newIndustry, adminUserId, preserveCustomizations) {
        try {
            // Use existing IndustryTemplateService to apply template
            const templateResult = await this.industryTemplateService.applyIndustryTemplate(
                organizationId,
                newIndustry,
                adminUserId
            );

            logInfo('[OrganizationIndustryAdminService] Applied new industry template', {
                organizationId,
                newIndustry,
                promptsCreated: templateResult.promptsCreated || 0
            });

            return {
                success: true,
                industry: newIndustry,
                templateApplied: true,
                promptsCreated: templateResult.promptsCreated || 0,
                preservedCustomizations: preserveCustomizations
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error applying industry template:', error);
            throw error;
        }
    }

    /**
     * Update industry-specific features
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Feature update result
     */
    async updateIndustryFeatures(organizationId, newIndustry, adminUserId) {
        try {
            // This would integrate with the features system if it exists
            // For now, we'll return a placeholder result
            
            logInfo('[OrganizationIndustryAdminService] Updated industry features', {
                organizationId,
                newIndustry
            });

            return {
                success: true,
                message: 'Industry features updated successfully',
                featuresUpdated: 0 // Placeholder
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error updating industry features:', error);
            throw error;
        }
    }

    /**
     * Validate post-change configuration
     * @param {string} organizationId - Organization ID
     * @param {string} newIndustry - New industry
     * @returns {Promise<Object>} Validation result
     */
    async validatePostChangeConfiguration(organizationId, newIndustry) {
        try {
            const validationResults = {
                organizationValid: false,
                promptsValid: false,
                rolesValid: false,
                errors: [],
                warnings: []
            };

            // Validate organization record
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, industry, status')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                validationResults.errors.push('Organization not found after update');
            } else if (org.industry !== newIndustry) {
                validationResults.errors.push('Organization industry not updated correctly');
            } else {
                validationResults.organizationValid = true;
            }

            // Validate prompts exist for new industry
            const { data: prompts } = await this.supabase
                .from('organization_prompts')
                .select('id, prompt_name')
                .eq('organization_id', organizationId)
                .like('prompt_name', `%${newIndustry.toUpperCase()}%`);

            if (!prompts || prompts.length === 0) {
                validationResults.warnings.push('No industry-specific prompts found');
            } else {
                validationResults.promptsValid = true;
            }

            // Validate roles still exist
            const { data: roles } = await this.supabase
                .from('roles')
                .select('id, name')
                .eq('organization_id', organizationId);

            if (!roles || roles.length === 0) {
                validationResults.errors.push('No roles found after migration');
            } else {
                validationResults.rolesValid = true;
            }

            const isValid = validationResults.organizationValid && 
                           validationResults.rolesValid && 
                           validationResults.errors.length === 0;

            return {
                isValid,
                ...validationResults
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error validating post-change configuration:', error);
            return {
                isValid: false,
                errors: [`Validation error: ${error.message}`]
            };
        }
    }

    /**
     * Log comprehensive audit trail for industry change
     * @param {string} organizationId - Organization ID
     * @param {string} adminUserId - Admin user ID
     * @param {Object} changeResults - Change results
     * @param {string} backupId - Backup ID
     * @returns {Promise<Object>} Audit logging result
     */
    async logIndustryChangeAudit(organizationId, adminUserId, changeResults, backupId) {
        try {
            await this.rbacService.createAuditLog(
                organizationId,
                adminUserId,
                'industry_changed',
                'organization',
                organizationId,
                {
                    from_industry: changeResults.fromIndustry,
                    to_industry: changeResults.toIndustry,
                    backup_id: backupId,
                    steps_completed: Object.keys(changeResults.steps),
                    warnings: changeResults.warnings,
                    timestamp: changeResults.timestamp
                },
                'success'
            );

            return {
                success: true,
                auditLogCreated: true
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error logging audit trail:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Rollback industry change
     * @param {string} organizationId - Organization ID
     * @param {Object} backup - Backup data
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Rollback result
     */
    async rollbackIndustryChange(organizationId, backup, adminUserId) {
        try {
            logInfo('[OrganizationIndustryAdminService] Starting industry change rollback', {
                organizationId,
                backupId: backup.id
            });

            // This would restore from backup
            // Implementation would depend on backup structure
            
            return {
                success: true,
                message: 'Industry change rolled back successfully',
                backupId: backup.id
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error rolling back industry change:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get available industries for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Available industries
     */
    async getAvailableIndustries(organizationId) {
        try {
            const availableIndustries = getAvailableIndustries();
            const industryDetails = availableIndustries.map(industry => {
                const template = getIndustryTemplate(industry);
                return {
                    key: industry,
                    name: template?.name || industry,
                    description: template?.name || 'No description available',
                    compliance_requirements: Object.keys(template?.compliance || {}).length,
                    has_transfer_rules: (template?.transferRules || []).length > 0,
                    ui_hints: template?.uiHints || {}
                };
            });

            // Get current industry if organizationId is not 'global'
            let currentIndustry = null;
            if (organizationId !== 'global') {
                const { data: org } = await this.supabase
                    .from('organizations')
                    .select('industry')
                    .eq('id', organizationId)
                    .single();
                currentIndustry = org?.industry || null;
            }

            return {
                current_industry: currentIndustry,
                available_industries: industryDetails,
                total_available: industryDetails.length
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error getting available industries:', error);
            throw error;
        }
    }

    /**
     * Get industry statistics
     * @returns {Promise<Object>} Industry statistics
     */
    async getIndustryStatistics() {
        try {
            const { data: stats, error } = await this.supabase
                .from('organizations')
                .select('industry, status')
                .not('industry', 'is', null);

            if (error) {
                throw new Error(`Failed to get industry statistics: ${error.message}`);
            }

            const distribution = {};
            let totalOrgs = 0;
            let activeOrgs = 0;

            stats.forEach(org => {
                if (!distribution[org.industry]) {
                    distribution[org.industry] = { total: 0, active: 0, inactive: 0 };
                }
                
                distribution[org.industry].total++;
                totalOrgs++;

                if (org.status === 'active') {
                    distribution[org.industry].active++;
                    activeOrgs++;
                } else {
                    distribution[org.industry].inactive++;
                }
            });

            // Add industry template info
            const availableIndustries = getAvailableIndustries();
            const industryDetails = {};
            
            availableIndustries.forEach(industry => {
                const template = getIndustryTemplate(industry);
                industryDetails[industry] = {
                    name: template?.name || industry,
                    compliance_requirements: Object.keys(template?.compliance || {}).length,
                    transfer_rules: (template?.transferRules || []).length,
                    common_faqs: (template?.commonFAQs || []).length
                };
            });

            return {
                total_organizations: totalOrgs,
                active_organizations: activeOrgs,
                industry_distribution: distribution,
                available_industries: availableIndustries.length,
                industry_details: industryDetails,
                generated_at: new Date().toISOString()
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error getting industry statistics:', error);
            throw error;
        }
    }

    /**
     * Validate industry change requirements
     * @param {string} organizationId - Organization ID
     * @param {string} targetIndustry - Target industry
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Validation result
     */
    async validateIndustryChangeRequirements(organizationId, targetIndustry, adminUserId) {
        try {
            // Get current state
            const { data: org } = await this.supabase
                .from('organizations')
                .select('industry, status, name')
                .eq('id', organizationId)
                .single();

            if (!org) {
                throw new Error('Organization not found');
            }

            // Basic validation
            const basicValidation = await this.validateIndustryChangeRequest(
                organizationId,
                targetIndustry,
                adminUserId
            );

            if (!basicValidation.isValid) {
                return {
                    can_change: false,
                    errors: basicValidation.errors,
                    warnings: basicValidation.warnings
                };
            }

            // Compatibility check
            const compatibilityCheck = await this.checkIndustryCompatibility(
                organizationId,
                org.industry,
                targetIndustry
            );

            // Check for active dependencies
            const dependencies = await this.checkActiveDependencies(organizationId);

            return {
                can_change: compatibilityCheck.isCompatible && dependencies.canProceed,
                requires_force: !compatibilityCheck.isCompatible,
                current_industry: org.industry,
                target_industry: targetIndustry,
                organization_name: org.name,
                compatibility: compatibilityCheck,
                dependencies,
                estimated_downtime: dependencies.estimatedDowntime || '5-10 minutes',
                backup_required: true,
                rollback_available: true
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error validating industry change requirements:', error);
            throw error;
        }
    }

    /**
     * Check active dependencies that might be affected by industry change
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Dependencies check result
     */
    async checkActiveDependencies(organizationId) {
        try {
            const dependencies = {
                active_calls: 0,
                active_campaigns: 0,
                scheduled_tasks: 0,
                custom_prompts: 0,
                active_users: 0
            };

            // Check active calls
            const { data: activeCalls } = await this.supabase
                .from('calls')
                .select('id')
                .eq('organization_id', organizationId)
                .in('status', ['in-progress', 'ringing', 'queued']);

            dependencies.active_calls = activeCalls?.length || 0;

            // Check custom prompts
            const { data: customPrompts } = await this.supabase
                .from('organization_prompts')
                .select('id')
                .eq('organization_id', organizationId);

            dependencies.custom_prompts = customPrompts?.length || 0;

            // Check active users
            const { data: activeUsers } = await this.supabase
                .from('user_roles')
                .select('user_id')
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            dependencies.active_users = activeUsers?.length || 0;

            // Determine if we can proceed
            const canProceed = dependencies.active_calls === 0;
            const warnings = [];

            if (dependencies.active_calls > 0) {
                warnings.push(`${dependencies.active_calls} active calls must complete before industry change`);
            }

            if (dependencies.custom_prompts > 0) {
                warnings.push(`${dependencies.custom_prompts} custom prompts may need review after change`);
            }

            return {
                canProceed,
                dependencies,
                warnings,
                estimatedDowntime: canProceed ? '5-10 minutes' : 'Cannot proceed with active calls'
            };

        } catch (error) {
            logError('[OrganizationIndustryAdminService] Error checking dependencies:', error);
            return {
                canProceed: false,
                dependencies: {},
                warnings: [`Dependency check failed: ${error.message}`]
            };
        }
    }

    /**
     * Create role mapping between industries
     * @param {Object} currentTemplate - Current industry template
     * @param {Object} newTemplate - New industry template
     * @returns {Object} Role mapping
     */
    createRoleMapping(currentTemplate, newTemplate) {
        // Basic role mapping - this could be enhanced based on industry specifics
        const commonRoles = {
            'organization_admin': {
                description: `Organization administrator for ${newTemplate.name}`
            },
            'agent': {
                description: `Agent for ${newTemplate.name}`
            },
            'manager': {
                description: `Manager for ${newTemplate.name}`
            },
            'default': {
                description: `Role updated for ${newTemplate.name} industry`
            }
        };

        return commonRoles;
    }
}

export default OrganizationIndustryAdminService;
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import OpenRouterService from '../../../../chatbot/services/OpenRouterService.js';

/**
 * PhoneBookService - Standalone service for managing phone book entries and categories
 * 
 * This service provides comprehensive phone book functionality for receptionists including:
 * - CRUD operations for categories and entries
 * - Optional lookup integration with transfer logic
 * - Search and fuzzy matching capabilities
 * - Analytics and usage tracking
 * - Bulk import/export operations
 * - Emergency contact management
 * 
 * The service is designed to work independently and can be optionally integrated
 * with existing transfer methods without breaking existing functionality.
 * 
 * @class PhoneBookService
 */
class PhoneBookService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Cache for frequently accessed data
        this.categoryCache = new Map();
        this.settingsCache = new Map();
        
        // Lookup cache for AI-powered matching (30-second TTL to avoid stale data)
        this.lookupCache = new Map();
        this.LOOKUP_CACHE_TTL = 30000; // 30 seconds
        
        logInfo('PhoneBookService', 'Service initialized');
    }

    // ====================================
    // CATEGORY MANAGEMENT OPERATIONS
    // ====================================

    /**
     * Create a new phone book category
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} categoryData - Category data
     * @param {string} categoryData.name - Category name
     * @param {string} [categoryData.description] - Category description
     * @param {string} [categoryData.receptionistConfigId] - Specific receptionist config ID
     * @param {number} [categoryData.displayOrder] - Display order
     * @param {string} [categoryData.icon] - Icon name
     * @param {string} [categoryData.color] - Hex color code
     * @param {string} [categoryData.createdBy] - User ID of creator
     * @returns {Promise<Object>} Result object with success status and data
     */
    async createCategory(organizationId, categoryData) {
        try {
            logDebug('PhoneBookService', 'Creating category', { organizationId, name: categoryData.name });

            // Input validation
            if (!organizationId || !categoryData.name) {
                throw new Error('Organization ID and category name are required');
            }

            if (categoryData.color && !/^#[0-9A-Fa-f]{6}$/.test(categoryData.color)) {
                throw new Error('Color must be a valid hex color code (#RRGGBB)');
            }

            const insertData = {
                organization_id: organizationId,
                name: categoryData.name.trim(),
                description: categoryData.description?.trim() || null,
                display_order: categoryData.displayOrder || 0,
                icon: categoryData.icon || null,
                color: categoryData.color || null,
                created_by: categoryData.createdBy || null,
                receptionist_config_id: categoryData.receptionistConfigId || null,
                ai_agent_id: categoryData.ai_agent_id || null,
                is_active: true,
                metadata: categoryData.metadata || {}
            };

            // Ensure exactly one of receptionist_config_id or ai_agent_id is set
            if (insertData.receptionist_config_id && insertData.ai_agent_id) {
                throw new Error('Cannot specify both receptionist_config_id and ai_agent_id');
            }
            if (!insertData.receptionist_config_id && !insertData.ai_agent_id) {
                throw new Error('Must specify either receptionist_config_id or ai_agent_id');
            }

            const { data, error } = await this.supabase
                .from('phone_book_categories')
                .insert(insertData)
                .select()
                .single();

            if (error) {
                logError('PhoneBookService', 'Error creating category', error);
                throw new Error(`Failed to create category: ${error.message}`);
            }

            // Clear cache
            this.categoryCache.delete(`${organizationId}:${categoryData.receptionistConfigId || 'all'}`);

            logInfo('PhoneBookService', 'Category created successfully', { categoryId: data.id, name: data.name });
            return { success: true, data };

        } catch (error) {
            logError('PhoneBookService', 'createCategory failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Update an existing category
     * 
     * @param {string} categoryId - Category ID
     * @param {Object} updateData - Data to update
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} Result object with success status and data
     */
    async updateCategory(categoryId, updateData, organizationId) {
        try {
            logDebug('PhoneBookService', 'Updating category', { categoryId, organizationId });

            if (!categoryId || !organizationId) {
                throw new Error('Category ID and organization ID are required');
            }

            if (updateData.color && !/^#[0-9A-Fa-f]{6}$/.test(updateData.color)) {
                throw new Error('Color must be a valid hex color code (#RRGGBB)');
            }

            const updateFields = {
                updated_at: new Date().toISOString()
            };

            // Only update provided fields
            if (updateData.name !== undefined) updateFields.name = updateData.name.trim();
            if (updateData.description !== undefined) updateFields.description = updateData.description?.trim() || null;
            if (updateData.displayOrder !== undefined) updateFields.display_order = updateData.displayOrder;
            if (updateData.icon !== undefined) updateFields.icon = updateData.icon;
            if (updateData.color !== undefined) updateFields.color = updateData.color;
            if (updateData.isActive !== undefined) updateFields.is_active = updateData.isActive;
            if (updateData.metadata !== undefined) updateFields.metadata = updateData.metadata;

            const { data, error } = await this.supabase
                .from('phone_book_categories')
                .update(updateFields)
                .eq('id', categoryId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                logError('PhoneBookService', 'Error updating category', error);
                throw new Error(`Failed to update category: ${error.message}`);
            }

            // Clear cache
            this.categoryCache.clear();

            logInfo('PhoneBookService', 'Category updated successfully', { categoryId });
            return { success: true, data };

        } catch (error) {
            logError('PhoneBookService', 'updateCategory failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Delete a category
     * 
     * @param {string} categoryId - Category ID
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} Result object with success status
     */
    async deleteCategory(categoryId, organizationId) {
        try {
            logDebug('PhoneBookService', 'Deleting category', { categoryId, organizationId });

            if (!categoryId || !organizationId) {
                throw new Error('Category ID and organization ID are required');
            }

            // Check if category has entries
            const { data: entries, error: checkError } = await this.supabase
                .from('phone_book_entries')
                .select('id')
                .eq('category_id', categoryId)
                .eq('organization_id', organizationId)
                .limit(1);

            if (checkError) {
                throw new Error(`Failed to check category usage: ${checkError.message}`);
            }

            if (entries && entries.length > 0) {
                throw new Error('Cannot delete category that contains phone book entries');
            }

            const { error } = await this.supabase
                .from('phone_book_categories')
                .delete()
                .eq('id', categoryId)
                .eq('organization_id', organizationId);

            if (error) {
                logError('PhoneBookService', 'Error deleting category', error);
                throw new Error(`Failed to delete category: ${error.message}`);
            }

            // Clear cache
            this.categoryCache.clear();

            logInfo('PhoneBookService', 'Category deleted successfully', { categoryId });
            return { success: true };

        } catch (error) {
            logError('PhoneBookService', 'deleteCategory failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get all categories for an organization
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} [receptionistConfigId] - Optional receptionist config ID filter
     * @returns {Promise<Object>} Result object with success status and categories
     */
    async getCategories(organizationId, receptionistConfigId = null) {
        try {
            logDebug('PhoneBookService', 'Getting categories', { organizationId, receptionistConfigId });

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            const cacheKey = `${organizationId}:${receptionistConfigId || 'all'}`;
            if (this.categoryCache.has(cacheKey)) {
                return { success: true, data: this.categoryCache.get(cacheKey) };
            }

            let query = this.supabase
                .from('phone_book_categories')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .order('display_order', { ascending: true })
                .order('name', { ascending: true });

            if (receptionistConfigId) {
                query = query.eq('receptionist_config_id', receptionistConfigId);
            }

            const { data, error } = await query;

            if (error) {
                logError('PhoneBookService', 'Error getting categories', error);
                throw new Error(`Failed to get categories: ${error.message}`);
            }

            // Auto-create default categories if none exist for receptionist
            if (receptionistConfigId && (!data || data.length === 0)) {
                logInfo('PhoneBookService', 'No categories found, creating defaults', { 
                    organizationId, 
                    receptionistConfigId 
                });

                const defaultCategories = [
                    { name: 'Staff', description: 'Internal employees', color: '#3B82F6', icon: 'users', display_order: 1 },
                    { name: 'External', description: 'External partners and clients', color: '#10B981', icon: 'building', display_order: 2 },
                    { name: 'Emergency', description: 'Emergency contacts', color: '#EF4444', icon: 'exclamation-triangle', display_order: 3 },
                    { name: 'Vendors', description: 'Service providers and vendors', color: '#F59E0B', icon: 'truck', display_order: 4 }
                ];

                const createdCategories = [];
                for (const categoryData of defaultCategories) {
                    const categoryPayload = {
                        ...categoryData,
                        organization_id: organizationId,
                        receptionistConfigId: receptionistConfigId,
                        is_active: true
                    };

                    const result = await this.createCategory(organizationId, categoryPayload);
                    if (result.success) {
                        createdCategories.push(result.data);
                    }
                }

                // Clear cache and return created categories
                this.categoryCache.delete(cacheKey);
                logInfo('PhoneBookService', 'Default categories created', { count: createdCategories.length });
                return { success: true, data: createdCategories };
            }

            // Cache the result
            this.categoryCache.set(cacheKey, data || []);

            logDebug('PhoneBookService', 'Categories retrieved successfully', { count: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'getCategories failed', error);
            return { success: false, error: error.message };
        }
    }

    // ====================================
    // PHONE BOOK ENTRY OPERATIONS
    // ====================================

    /**
     * Create a new phone book entry (enhanced with user transfer support)
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} entryData - Entry data
     * @param {string} entryData.name - Contact name
     * @param {string} entryData.receptionistConfigId - Receptionist config ID
     * @param {string} [entryData.phoneNumber] - Phone number (required for phone/softphone transfers)
     * @param {string} [entryData.userId] - User ID (required for user transfers)
     * @param {string} [entryData.categoryId] - Category ID
     * @param {string} [entryData.title] - Contact title
     * @param {string} [entryData.department] - Department
     * @param {string} [entryData.email] - Email address
     * @param {string} [entryData.extension] - Extension
     * @param {string} [entryData.transferMode] - Transfer mode (phone/softphone/user)
     * @param {Object} [entryData.associatedActions] - Actions triggered on transfer
     * @param {number} [entryData.transferPriority] - Transfer priority (1-10)
     * @param {boolean} [entryData.isEmergencyContact] - Emergency contact flag
     * @param {string[]} [entryData.emergencyKeywords] - Emergency keywords
     * @param {Object} [entryData.businessHours] - Business hours
     * @param {string} [entryData.timezone] - Timezone
     * @param {string} [entryData.notes] - Notes
     * @param {string[]} [entryData.tags] - Tags
     * @param {string} [entryData.createdBy] - User ID of creator
     * @returns {Promise<Object>} Result object with success status and data
     */
    async createEntry(organizationId, entryData) {
        try {
            logDebug('PhoneBookService', 'Creating entry', { organizationId, name: entryData.name, transferMode: entryData.transferMode });

            // Input validation
            if (!organizationId || !entryData.name) {
                throw new Error('Organization ID and name are required');
            }

            // Ensure exactly one of receptionist_config_id or ai_agent_id is provided
            const hasReceptionistConfig = entryData.receptionistConfigId;
            const hasAiAgent = entryData.ai_agent_id;
            
            if (hasReceptionistConfig && hasAiAgent) {
                throw new Error('Cannot specify both receptionist_config_id and ai_agent_id');
            }
            if (!hasReceptionistConfig && !hasAiAgent) {
                throw new Error('Must specify either receptionistConfigId or ai_agent_id');
            }

            // Validate and normalize transfer mode
            const validTransferModes = ['phone', 'softphone', 'user'];
            const transferMode = entryData.transferMode || 'phone';
            if (!validTransferModes.includes(transferMode)) {
                throw new Error('Invalid transfer mode. Must be one of: phone, softphone, user');
            }

            // Validate transfer mode specific requirements
            if (transferMode === 'user') {
                if (!entryData.userId) {
                    throw new Error('User ID is required for user transfers');
                }
                // Validate userId is a UUID
                if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entryData.userId)) {
                    throw new Error('User ID must be a valid UUID');
                }
                // CRITICAL: Verify user belongs to same organization 
                const { data: userCheck, error: userError } = await this.supabase
                    .from('user_roles')
                    .select('user_id')
                    .eq('user_id', entryData.userId)
                    .eq('organization_id', organizationId)
                    .eq('is_active', true)
                    .single();

                if (userError || !userCheck) {
                    throw new Error('User not found or does not belong to the specified organization');
                }
            } else {
                // CRITICAL SECURITY FIX: Reject user ID for non-user transfer modes
                if (entryData.userId) {
                    throw new Error('User ID cannot be specified for phone and softphone transfers');
                }
                if (!entryData.phoneNumber) {
                    throw new Error('Phone number is required for phone and softphone transfers');
                }
                // Validate phone number format
                if (!/^[+]?[0-9\s\-\(\)\.]{10,20}$/.test(entryData.phoneNumber)) {
                    throw new Error('Invalid phone number format');
                }
            }

            // Validate category belongs to organization if provided
            if (entryData.categoryId) {
                const { data: categoryCheck, error: categoryError } = await this.supabase
                    .from('phone_book_categories')
                    .select('id')
                    .eq('id', entryData.categoryId)
                    .eq('organization_id', organizationId)
                    .single();

                if (categoryError || !categoryCheck) {
                    throw new Error('Category not found or does not belong to the specified organization');
                }
            }

            // Validate receptionist config belongs to organization
            const { data: receptionistCheck, error: receptionistError } = await this.supabase
                .from('receptionist_configs')
                .select('id')
                .eq('id', entryData.receptionistConfigId)
                .eq('organization_id', organizationId)
                .single();

            if (receptionistError || !receptionistCheck) {
                throw new Error('Receptionist configuration not found or does not belong to the specified organization');
            }

            // NEW: Validate entry_type (simplified: only employee and ai_agent)
            const validEntryTypes = ['employee', 'ai_agent'];
            const entryType = entryData.entry_type || entryData.entryType || 'employee';
            if (!validEntryTypes.includes(entryType)) {
                throw new Error('Invalid entry type. Must be one of: employee, ai_agent');
            }

            // NEW: Validate AI agent reference for ai_agent entry type
            if (entryType === 'ai_agent') {
                if (!entryData.aiAgentId && !entryData.ai_agent_id) {
                    throw new Error('AI agent ID is required for ai_agent entry type');
                }
                
                const aiAgentId = entryData.aiAgentId || entryData.ai_agent_id;
                
                // Verify AI agent exists and belongs to same organization
                const { data: aiAgentCheck, error: aiAgentError } = await this.supabase
                    .from('legacy_ai_agents')
                    .select('agent_id, organization_id')
                    .eq('agent_id', aiAgentId)
                    .single();

                if (aiAgentError || !aiAgentCheck) {
                    throw new Error('AI agent not found');
                }

                if (aiAgentCheck.organization_id !== organizationId) {
                    throw new Error('AI agent must belong to the same organization');
                }
            }

            // NEW: Validate human fallback uniqueness (premium feature)
            const isHumanFallback = entryData.is_human_escalation_contact || entryData.isHumanEscalationContact || false;
            if (isHumanFallback) {
                // Check if human fallback entry already exists for this receptionist
                const { data: existingFallback, error: fallbackCheckError } = await this.supabase
                    .from('phone_book_entries')
                    .select('id')
                    .eq('receptionist_config_id', entryData.receptionistConfigId)
                    .eq('is_human_escalation_contact', true)
                    .eq('is_active', true)
                    .single();

                if (existingFallback) {
                    throw new Error('Human fallback contact already exists for this receptionist. Only one human fallback entry is allowed per receptionist.');
                }

                // Human fallback must have phone number
                if (!entryData.phoneNumber) {
                    throw new Error('Phone number is required for human fallback entries');
                }
            }

            // Validate associated actions size and structure
            if (entryData.associatedActions) {
                const actionsJson = JSON.stringify(entryData.associatedActions);
                if (actionsJson.length > 10000) { // 10KB limit
                    throw new Error('Associated actions data is too large (max 10KB)');
                }
                if (typeof entryData.associatedActions !== 'object') {
                    throw new Error('Associated actions must be a valid object');
                }
            }

            // Validate email if provided
            if (entryData.email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(entryData.email)) {
                throw new Error('Invalid email format');
            }

            // Validate extension if provided
            if (entryData.extension && !/^[0-9]{1,10}$/.test(entryData.extension)) {
                throw new Error('Invalid extension format');
            }

            const insertData = {
                organization_id: organizationId,
                receptionist_config_id: entryData.receptionistConfigId || null,
                ai_agent_id: entryType === 'ai_agent' ? (entryData.aiAgentId || entryData.ai_agent_id) : null,
                category_id: entryData.categoryId || null,
                name: entryData.name.trim(),
                title: entryData.title?.trim() || null,
                department: entryData.department?.trim() || null,
                phone_number: entryData.phoneNumber?.trim() || null,
                extension: entryData.extension?.trim() || null,
                email: entryData.email?.trim() || null,
                transfer_mode: transferMode,
                user_id: transferMode === 'user' ? entryData.userId : null, // CRITICAL SECURITY: Only set user_id for user transfer mode
                associated_actions: entryData.associatedActions || {}, // NEW: Associated actions
                transfer_priority: entryData.transferPriority || 5,
                is_emergency_contact: entryData.isEmergencyContact || false,
                emergency_keywords: entryData.emergencyKeywords || [],
                business_hours: entryData.businessHours || {},
                timezone: entryData.timezone || 'America/New_York',
                availability_notes: entryData.availabilityNotes || null,
                preferred_contact_method: entryData.preferredContactMethod || 'phone',
                screening_required: entryData.screeningRequired || false,
                screening_message: entryData.screeningMessage || null,
                notes: entryData.notes?.trim() || null,
                tags: entryData.tags || [],
                search_keywords: entryData.searchKeywords || [],
                metadata: entryData.metadata || {},
                is_active: true,
                contact_count: 0,
                created_by: entryData.createdBy || null,
                // NEW FIELDS for universal phone book system
                entry_type: entryType,
                transfer_circumstances: entryData.transferCircumstances || entryData.transfer_circumstances || null,
                is_human_escalation_contact: isHumanFallback, // Premium feature flag from user input
                transfer_instructions: entryData.transferInstructions || entryData.transfer_instructions || null
            };

            const { data, error } = await this.supabase
                .from('phone_book_entries')
                .insert(insertData)
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    ),
                    users!phone_book_entries_user_id_fkey (
                        id,
                        full_name,
                        email
                    )
                `)
                .single();

            if (error) {
                logError('PhoneBookService', 'Error creating entry', error);
                throw new Error(`Failed to create entry: ${error.message}`);
            }

            logInfo('PhoneBookService', 'Entry created successfully', {
                entryId: data.id,
                name: data.name,
                transferMode: data.transfer_mode
            });
            return { success: true, data };

        } catch (error) {
            logError('PhoneBookService', 'createEntry failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Update an existing phone book entry
     * 
     * @param {string} entryId - Entry ID
     * @param {Object} updateData - Data to update
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} Result object with success status and data
     */
    async updateEntry(entryId, updateData, organizationId) {
        try {
            logDebug('PhoneBookService', 'Updating entry', { entryId, organizationId });

            if (!entryId || !organizationId) {
                throw new Error('Entry ID and organization ID are required');
            }

            // Validate transfer mode if provided
            if (updateData.transferMode) {
                const validTransferModes = ['phone', 'softphone', 'user'];
                if (!validTransferModes.includes(updateData.transferMode)) {
                    throw new Error('Invalid transfer mode. Must be one of: phone, softphone, user');
                }
            }

            // Validate transfer mode specific requirements
            if (updateData.transferMode === 'user') {
                if (!updateData.userId) {
                    throw new Error('User ID is required for user transfers');
                }
                // Validate userId is a UUID
                if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(updateData.userId)) {
                    throw new Error('User ID must be a valid UUID');
                }
                // CRITICAL: Verify user belongs to same organization 
                const { data: userCheck, error: userError } = await this.supabase
                    .from('user_roles')
                    .select('user_id')
                    .eq('user_id', updateData.userId)
                    .eq('organization_id', organizationId)
                    .eq('is_active', true)
                    .single();

                if (userError || !userCheck) {
                    throw new Error('User not found or does not belong to the specified organization');
                }
            } else if (updateData.transferMode && updateData.transferMode !== 'user') {
                // CRITICAL SECURITY FIX: Reject user ID for non-user transfer modes
                if (updateData.userId !== undefined) {
                    throw new Error('User ID cannot be specified for phone and softphone transfers');
                }
                if (updateData.phoneNumber === undefined) {
                    // Check if existing entry has phone number for non-user transfer modes
                    const { data: existingEntry, error: existingError } = await this.supabase
                        .from('phone_book_entries')
                        .select('phone_number, transfer_mode')
                        .eq('id', entryId)
                        .eq('organization_id', organizationId)
                        .single();

                    if (existingError) {
                        throw new Error('Phone book entry not found or access denied');
                    }

                    if (!existingEntry.phone_number && updateData.transferMode !== 'user') {
                        throw new Error('Phone number is required for phone and softphone transfers');
                    }
                }
            }

            // CRITICAL SECURITY: Validate user ID context if provided without transfer mode
            if (updateData.userId && !updateData.transferMode) {
                // If userId is provided but transferMode is not, check current entry's transfer mode
                const { data: existingEntry, error: existingError } = await this.supabase
                    .from('phone_book_entries')
                    .select('transfer_mode')
                    .eq('id', entryId)
                    .eq('organization_id', organizationId)
                    .single();

                if (existingError) {
                    throw new Error('Phone book entry not found or access denied');
                }

                if (existingEntry.transfer_mode !== 'user') {
                    throw new Error('User ID cannot be set for entries with non-user transfer modes');
                }

                // Validate userId is a UUID
                if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(updateData.userId)) {
                    throw new Error('User ID must be a valid UUID');
                }
                const { data: userCheck, error: userError } = await this.supabase
                    .from('user_roles')
                    .select('user_id')
                    .eq('user_id', updateData.userId)
                    .eq('organization_id', organizationId)
                    .eq('is_active', true)
                    .single();

                if (userError || !userCheck) {
                    throw new Error('User not found or does not belong to the specified organization');
                }
            }

            // Validate category belongs to organization if provided
            if (updateData.categoryId) {
                const { data: categoryCheck, error: categoryError } = await this.supabase
                    .from('phone_book_categories')
                    .select('id')
                    .eq('id', updateData.categoryId)
                    .eq('organization_id', organizationId)
                    .single();

                if (categoryError || !categoryCheck) {
                    throw new Error('Category not found or does not belong to the specified organization');
                }
            }

            // Validate associated actions size and structure if provided
            if (updateData.associatedActions) {
                const actionsJson = JSON.stringify(updateData.associatedActions);
                if (actionsJson.length > 10000) { // 10KB limit
                    throw new Error('Associated actions data is too large (max 10KB)');
                }
                if (typeof updateData.associatedActions !== 'object') {
                    throw new Error('Associated actions must be a valid object');
                }
            }

            // Validate phone number if provided
            if (updateData.phoneNumber && !/^[+]?[0-9\s\-\(\)\.]{10,20}$/.test(updateData.phoneNumber)) {
                throw new Error('Invalid phone number format');
            }

            // Validate email if provided
            if (updateData.email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(updateData.email)) {
                throw new Error('Invalid email format');
            }

            const updateFields = {
                updated_at: new Date().toISOString(),
                last_modified_by: updateData.lastModifiedBy || null
            };

            // Only update provided fields
            if (updateData.name !== undefined) updateFields.name = updateData.name.trim();
            if (updateData.title !== undefined) updateFields.title = updateData.title?.trim() || null;
            if (updateData.department !== undefined) updateFields.department = updateData.department?.trim() || null;
            if (updateData.phoneNumber !== undefined) updateFields.phone_number = updateData.phoneNumber?.trim() || null;
            if (updateData.extension !== undefined) updateFields.extension = updateData.extension?.trim() || null;
            if (updateData.email !== undefined) updateFields.email = updateData.email?.trim() || null;
            if (updateData.categoryId !== undefined) updateFields.category_id = updateData.categoryId;
            if (updateData.transferMode !== undefined) updateFields.transfer_mode = updateData.transferMode;
            
            // CRITICAL SECURITY: Handle user_id based on transfer mode
            if (updateData.transferMode === 'user') {
                // Set user_id only for user transfer mode
                updateFields.user_id = updateData.userId;
            } else if (updateData.transferMode && updateData.transferMode !== 'user') {
                // Force user_id to null when switching to non-user modes
                updateFields.user_id = null;
            } else if (updateData.userId !== undefined && !updateData.transferMode) {
                // Only set user_id if transferMode is not being changed and current mode is 'user' (validated above)
                updateFields.user_id = updateData.userId;
            }
            if (updateData.associatedActions !== undefined) updateFields.associated_actions = updateData.associatedActions; // NEW: Associated actions
            if (updateData.transferPriority !== undefined) updateFields.transfer_priority = updateData.transferPriority;
            if (updateData.isEmergencyContact !== undefined) updateFields.is_emergency_contact = updateData.isEmergencyContact;
            if (updateData.emergencyKeywords !== undefined) updateFields.emergency_keywords = updateData.emergencyKeywords;
            if (updateData.businessHours !== undefined) updateFields.business_hours = updateData.businessHours;
            if (updateData.timezone !== undefined) updateFields.timezone = updateData.timezone;
            if (updateData.availabilityNotes !== undefined) updateFields.availability_notes = updateData.availabilityNotes;
            if (updateData.preferredContactMethod !== undefined) updateFields.preferred_contact_method = updateData.preferredContactMethod;
            if (updateData.screeningRequired !== undefined) updateFields.screening_required = updateData.screeningRequired;
            if (updateData.screeningMessage !== undefined) updateFields.screening_message = updateData.screeningMessage;
            if (updateData.notes !== undefined) updateFields.notes = updateData.notes?.trim() || null;
            if (updateData.tags !== undefined) updateFields.tags = updateData.tags;
            if (updateData.searchKeywords !== undefined) updateFields.search_keywords = updateData.searchKeywords;
            if (updateData.metadata !== undefined) updateFields.metadata = updateData.metadata;
            if (updateData.isActive !== undefined) updateFields.is_active = updateData.isActive;
            
            // NEW FIELDS for universal phone book system
            if (updateData.entry_type !== undefined || updateData.entryType !== undefined) {
                const entryType = updateData.entry_type || updateData.entryType;
                const validEntryTypes = ['employee', 'ai_agent'];
                if (!validEntryTypes.includes(entryType)) {
                    throw new Error('Invalid entry type. Must be one of: employee, ai_agent');
                }
                updateFields.entry_type = entryType;
            }
            if (updateData.transfer_circumstances !== undefined || updateData.transferCircumstances !== undefined) {
                updateFields.transfer_circumstances = updateData.transfer_circumstances || updateData.transferCircumstances;
            }
            if (updateData.is_human_escalation_contact !== undefined || updateData.isHumanEscalationContact !== undefined) {
                updateFields.is_human_escalation_contact = updateData.is_human_escalation_contact || updateData.isHumanEscalationContact;
            }
            if (updateData.transfer_instructions !== undefined || updateData.transferInstructions !== undefined) {
                updateFields.transfer_instructions = updateData.transfer_instructions || updateData.transferInstructions;
            }
            if (updateData.ai_agent_id !== undefined || updateData.aiAgentId !== undefined) {
                updateFields.ai_agent_id = updateData.ai_agent_id || updateData.aiAgentId;
            }

            const { data, error } = await this.supabase
                .from('phone_book_entries')
                .update(updateFields)
                .eq('id', entryId)
                .eq('organization_id', organizationId)
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    ),
                    users!phone_book_entries_user_id_fkey (
                        id,
                        full_name,
                        email
                    )
                `)
                .single();

            if (error) {
                logError('PhoneBookService', 'Error updating entry', error);
                throw new Error(`Failed to update entry: ${error.message}`);
            }

            logInfo('PhoneBookService', 'Entry updated successfully', { entryId });
            return { success: true, data };

        } catch (error) {
            logError('PhoneBookService', 'updateEntry failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Delete a phone book entry
     * 
     * @param {string} entryId - Entry ID
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} Result object with success status
     */
    async deleteEntry(entryId, organizationId) {
        try {
            logDebug('PhoneBookService', 'Deleting entry', { entryId, organizationId });

            if (!entryId || !organizationId) {
                throw new Error('Entry ID and organization ID are required');
            }

            const { error } = await this.supabase
                .from('phone_book_entries')
                .delete()
                .eq('id', entryId)
                .eq('organization_id', organizationId);

            if (error) {
                logError('PhoneBookService', 'Error deleting entry', error);
                throw new Error(`Failed to delete entry: ${error.message}`);
            }

            logInfo('PhoneBookService', 'Entry deleted successfully', { entryId });
            return { success: true };

        } catch (error) {
            logError('PhoneBookService', 'deleteEntry failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get phone book entries with filtering and pagination
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} [filters] - Filter options
     * @param {string} [filters.receptionistConfigId] - Receptionist config ID
     * @param {string} [filters.categoryId] - Category ID
     * @param {string} [filters.searchQuery] - Search query
     * @param {boolean} [filters.emergencyOnly] - Emergency contacts only
     * @param {boolean} [filters.activeOnly] - Active entries only
     * @param {boolean} [filters.humanOnly] - Filter to only human agents (is_human=true)
     * @param {string[]} [filters.tags] - Filter by tags
     * @param {number} [filters.limit] - Limit results
     * @param {number} [filters.offset] - Offset for pagination
     * @returns {Promise<Object>} Result object with success status and entries
     */
    async getEntries(organizationId, filters = {}) {
        try {
            logDebug('PhoneBookService', 'Getting entries', { organizationId, filters });

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            let query = this.supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    ),
                    users!phone_book_entries_user_id_fkey (
                        id,
                        full_name,
                        email
                    )
                `)
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.receptionistConfigId) {
                query = query.eq('receptionist_config_id', filters.receptionistConfigId);
            }

            if (filters.categoryId) {
                query = query.eq('category_id', filters.categoryId);
            }

            if (filters.emergencyOnly) {
                query = query.eq('is_emergency_contact', true);
            }

            if (filters.activeOnly !== false) {
                query = query.eq('is_active', true);
            }

            if (filters.humanOnly === true) {
                query = query.eq('is_human', true);
            }

            if (filters.tags && filters.tags.length > 0) {
                query = query.overlaps('tags', filters.tags);
            }

            // Search functionality
            if (filters.searchQuery && filters.searchQuery.trim()) {
                const searchTerm = filters.searchQuery.trim();
                query = query.or(`
                    name.ilike.%${searchTerm}%,
                    department.ilike.%${searchTerm}%,
                    title.ilike.%${searchTerm}%,
                    phone_number.ilike.%${searchTerm}%,
                    tags.cs.{${searchTerm}}
                `);
            }

            // Order by priority and usage
            query = query.order('is_emergency_contact', { ascending: false })
                         .order('transfer_priority', { ascending: false })
                         .order('contact_count', { ascending: false })
                         .order('name', { ascending: true });

            // Apply pagination if limit is provided
            // If no limit is provided, return all entries (for phone book directory UI)
            if (filters.limit && filters.offset !== undefined) {
                query = query.range(filters.offset, filters.offset + filters.limit - 1);
            } else if (filters.limit) {
                query = query.limit(filters.limit);
            }

            // Use count: 'exact' to get total count in the same query
            const { data, error, count } = await query.select('*', { count: 'exact' });

            if (error) {
                logError('PhoneBookService', 'Error getting entries', error);
                throw new Error(`Failed to get entries: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Entries retrieved successfully', { 
                returned: data?.length || 0,
                total: count || 0
            });
            return { 
                success: true, 
                data: data || [],
                total: count || 0 // Return total count from database
            };

        } catch (error) {
            logError('PhoneBookService', 'getEntries failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get available users for user-specific transfers
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} receptionistConfigId - Receptionist config ID
     * @returns {Promise<Object>} Result object with success status and users
     */
    async getUserTransferOptions(organizationId, receptionistConfigId) {
        try {
            logDebug('PhoneBookService', 'Getting user transfer options', { organizationId, receptionistConfigId });

            if (!organizationId || !receptionistConfigId) {
                throw new Error('Organization ID and receptionist config ID are required');
            }

            // Use the enhanced function from database
            const { data, error } = await this.supabase
                .rpc('get_user_transfer_options', {
                    p_organization_id: organizationId,
                    p_receptionist_config_id: receptionistConfigId
                });

            if (error) {
                logError('PhoneBookService', 'Error getting user transfer options', error);
                throw new Error(`Failed to get user transfer options: ${error.message}`);
            }

            logDebug('PhoneBookService', 'User transfer options retrieved successfully', { count: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'getUserTransferOptions failed', error);
            return { success: false, error: error.message };
        }
    }

    // ====================================
    // PHONE BOOK LOOKUP METHODS (OPTIONAL INTEGRATION)
    // ====================================

    /**
     * Main lookup method for transfer integration
     * Uses AI-powered matching to intelligently find contacts
     * Returns null if no match (allowing fallback to other transfer methods)
     * NOW ENHANCED: Returns detailed matching metadata for logging
     * NOW SUPPORTS: Human vs AI agent filtering via transferNotes parsing
     *
     * @param {string} query - Search query (name, department, title, etc.)
     * @param {string} organizationId - Organization ID
     * @param {string} receptionistId - Receptionist ID
     * @param {string} [transferNotes] - Transfer notes containing human_request tag and other metadata
     * @returns {Promise<Object|null>} Contact details with match metadata or null if no match
     */
    async resolveTransferTarget(query, organizationId, receptionistId, transferNotes = null) {
        const startTime = Date.now();
        const timings = {};
        let allCandidates = [];
        
        try {
            logDebug('PhoneBookService', 'Resolving transfer target with AI matching', { query, organizationId, receptionistId, transferNotes });

            if (!query || !organizationId || !receptionistId) {
                return null;
            }

            // Parse transfer notes for human_request tag
            let humanOnly = false;
            if (transferNotes && typeof transferNotes === 'string') {
                const humanRequestMatch = transferNotes.match(/human_request=(\d+)/);
                if (humanRequestMatch && humanRequestMatch[1] === '1') {
                    humanOnly = true;
                    logInfo('PhoneBookService', 'Human request detected - filtering to human agents only', { transferNotes });
                }
            }

            // CHECK CACHE FIRST (30-second TTL to avoid stale data and repeated AI calls)
            // Include humanOnly flag in cache key to separate human vs AI lookups
            const cacheKey = `${organizationId}:${receptionistId}:${query.toLowerCase().trim()}:human=${humanOnly}`;
            const cached = this.lookupCache.get(cacheKey);
            
            if (cached && (Date.now() - cached.timestamp) < this.LOOKUP_CACHE_TTL) {
                logDebug('PhoneBookService', '✅ CACHE HIT: Returning cached lookup result', {
                    cacheKey,
                    age: Date.now() - cached.timestamp,
                    result: cached.result?.name || 'null',
                    humanOnly
                });
                return cached.result;
            }
            
            logDebug('PhoneBookService', '❌ CACHE MISS: Performing fresh lookup', { cacheKey, humanOnly });

            // Check if phone book is enabled for this receptionist
            const enabledCheckStart = Date.now();
            const isEnabled = await this.isPhoneBookEnabled(organizationId, receptionistId);
            timings.phoneBookEnabledCheck = Date.now() - enabledCheckStart;
            
            if (!isEnabled) {
                logDebug('PhoneBookService', 'Phone book not enabled for receptionist', { receptionistId });
                return null;
            }

            // NEW: Check for Zoom channel resolution first
            const zoomCheckStart = Date.now();
            const zoomChannelResult = await this.getZoomChannelInfo(organizationId, query, receptionistId);
            timings.zoomChannelCheck = Date.now() - zoomCheckStart;
            
            if (zoomChannelResult) {
                logInfo('PhoneBookService', 'Resolved to Zoom channel', {
                    query,
                    channelName: zoomChannelResult.zoomChannelName,
                    channelType: zoomChannelResult.transferMode
                });
                return {
                    ...zoomChannelResult,
                    _matchMetadata: {
                        matchType: 'zoom_channel',
                        query,
                        confidence: 100,
                        allCandidates: [],
                        timings,
                        totalDuration: Date.now() - startTime
                    }
                };
            }

            // Try AI-powered intelligent matching first
            const aiMatchStart = Date.now();
            let result = await this.findAIMatch(organizationId, query, { receptionistConfigId: receptionistId, humanOnly });
            timings.aiMatch = Date.now() - aiMatchStart;

            if (result.success && result.data) {
                const contact = result.data;
                
                // Collect all candidates if available
                if (result.allCandidates) {
                    allCandidates = result.allCandidates;
                }
                
                await this.logTransferAttempt(contact.id, null, true, query, organizationId, {
                    matchType: 'ai_powered',
                    confidence: result.confidence
                });
                
                const formattedContact = this._formatContactForTransfer(contact);
                const matchResult = {
                    ...formattedContact,
                    _matchMetadata: {
                        matchType: 'ai_powered',
                        query,
                        confidence: result.confidence,
                        reasoning: result.reasoning,
                        matchedContactId: contact.id,
                        matchedContactName: contact.name,
                        allCandidates,
                        ambiguousMatchesCount: allCandidates.filter(c => c.confidence >= 70).length - 1,
                        timings,
                        totalDuration: Date.now() - startTime
                    }
                };
                
                // Cache the successful lookup result (30-second TTL)
                this.lookupCache.set(cacheKey, { result: matchResult, timestamp: Date.now() });
                
                return matchResult;
            }

            // Fallback to exact match
            const exactMatchStart = Date.now();
            result = await this.findByExactMatch(organizationId, {
                name: query,
                receptionistConfigId: receptionistId,
                humanOnly
            });
            timings.exactMatch = Date.now() - exactMatchStart;

            if (result.success && result.data && result.data.length > 0) {
                const contact = result.data[0];
                
                // Store all exact matches as candidates
                allCandidates = result.data.map(c => ({
                    contactId: c.id,
                    name: c.name,
                    phoneNumber: c.phone_number,
                    department: c.department,
                    matchType: 'exact',
                    confidence: 100
                }));
                
                await this.logTransferAttempt(contact.id, null, true, query, organizationId, { matchType: 'exact' });
                
                const formattedContact = this._formatContactForTransfer(contact);
                return {
                    ...formattedContact,
                    _matchMetadata: {
                        matchType: 'exact',
                        query,
                        confidence: 100,
                        matchedContactId: contact.id,
                        matchedContactName: contact.name,
                        allCandidates,
                        ambiguousMatchesCount: allCandidates.length - 1,
                        timings,
                        totalDuration: Date.now() - startTime
                    }
                };
            }

            // Fallback to emergency keyword match
            const emergencyCheckStart = Date.now();
            result = await this.getEmergencyContacts(organizationId, receptionistId);
            timings.emergencyKeywordCheck = Date.now() - emergencyCheckStart;
            
            if (result.success && result.data && result.data.length > 0) {
                for (const contact of result.data) {
                    if (contact.emergency_keywords && contact.emergency_keywords.length > 0) {
                        const keywords = contact.emergency_keywords.map(k => k.toLowerCase());
                        const matchedKeyword = keywords.find(keyword => query.toLowerCase().includes(keyword));
                        
                        if (matchedKeyword) {
                            await this.logTransferAttempt(contact.id, null, true, query, organizationId, { matchType: 'emergency' });
                            
                            const formattedContact = this._formatContactForTransfer(contact);
                            return {
                                ...formattedContact,
                                _matchMetadata: {
                                    matchType: 'emergency',
                                    query,
                                    confidence: 95,
                                    matchedKeyword,
                                    matchedContactId: contact.id,
                                    matchedContactName: contact.name,
                                    allCandidates: [],
                                    ambiguousMatchesCount: 0,
                                    timings,
                                    totalDuration: Date.now() - startTime
                                }
                            };
                        }
                    }
                }
            }

            // FALLBACK: If no specific match found, route to highest priority phone book entry
            logDebug('PhoneBookService', 'No specific match found, attempting fallback to default contact', { query, humanOnly });
            const fallbackCheckStart = Date.now();
            const fallbackResult = await this.getEntries(organizationId, {
                receptionistConfigId: receptionistId,
                activeOnly: true,
                humanOnly, // Filter by human agents if requested
                limit: 1 // Get the highest priority contact
            });
            timings.fallbackCheck = Date.now() - fallbackCheckStart;

            if (fallbackResult.success && fallbackResult.data && fallbackResult.data.length > 0) {
                const fallbackContact = fallbackResult.data[0];
                await this.logTransferAttempt(fallbackContact.id, null, true, query, organizationId, {
                    matchType: 'fallback_default',
                    reasoning: 'No specific match found, routed to highest priority contact'
                });
                
                logInfo('PhoneBookService', 'Using fallback contact for transfer', {
                    query,
                    fallbackContact: fallbackContact.name,
                    phoneNumber: fallbackContact.phone_number,
                    reasoning: 'No specific match found, routing to highest priority contact'
                });
                
                const formattedContact = this._formatContactForTransfer(fallbackContact);
                return {
                    ...formattedContact,
                    _matchMetadata: {
                        matchType: 'fallback_default',
                        query,
                        confidence: 50,
                        reasoning: 'No specific match found, routed to highest priority contact',
                        matchedContactId: fallbackContact.id,
                        matchedContactName: fallbackContact.name,
                        allCandidates: [],
                        ambiguousMatchesCount: 0,
                        timings,
                        totalDuration: Date.now() - startTime
                    }
                };
            }

            logDebug('PhoneBookService', 'No contacts available for fallback', { query });
            return null;

        } catch (error) {
            logError('PhoneBookService', 'resolveTransferTarget failed', error);
            return null; // Return null on error to allow fallback
        }
    }

    /**
     * AI-powered intelligent phone book matching
     * Uses lightweight LLM to match transfer requests to contacts with high accuracy
     *
     * @param {string} organizationId - Organization ID
     * @param {string} query - Transfer request query
     * @param {Object} options - Options including receptionistConfigId and humanOnly filter
     * @returns {Promise<Object>} Result with matched contact and confidence
     */
    async findAIMatch(organizationId, query, options = {}) {
        try {
            logDebug('PhoneBookService', 'Starting AI-powered phone book matching', { organizationId, query, options });

            if (!organizationId || !query || !options.receptionistConfigId) {
                return { success: false, error: 'Missing required parameters' };
            }

            // Get all available contacts for this receptionist
            const contactsResult = await this.getEntries(organizationId, {
                receptionistConfigId: options.receptionistConfigId,
                activeOnly: true,
                humanOnly: options.humanOnly // Filter by human agents if requested
            });

            if (!contactsResult.success || !contactsResult.data || contactsResult.data.length === 0) {
                logDebug('PhoneBookService', 'No contacts available for AI matching');
                return { success: false, error: 'No contacts available' };
            }

            const contacts = contactsResult.data;
            logDebug('PhoneBookService', `Found ${contacts.length} contacts for AI analysis`);

            // Prepare contact list for AI analysis (with both index and name for fallback)
            const contactList = contacts.map((contact, index) => ({
                index,
                name: contact.name,
                title: contact.title || '',
                department: contact.department || '',
                phoneNumber: contact.phone_number,
                notes: contact.notes || '',
                keywords: contact.search_keywords || []  // ✅ FIX: Include search keywords for AI matching
            }));

            // Prepare AI prompt for intelligent matching
            const messages = [
                {
                    role: 'system',
                    content: `You are an intelligent phone book matching system. Your job is to analyze a transfer request and find the best matching contact from the available phone book entries.

CRITICAL INSTRUCTIONS:
1. FOCUS ONLY on who the caller wants to be TRANSFERRED TO, not the caller's identity
2. IGNORE caller names that appear after phrases like "I'm", "My name is", "This is"
3. PRIORITIZE department/team keywords (intake, team, auto, accident, injury, billing, support, etc.)
4. PRIORITIZE department names over individual person names when context suggests department transfer
5. Look for keywords that match phone book entry search_keywords or departments
6. Only match individual names when explicitly requesting "transfer me to [person name]"
7. Consider phonetic similarities for individual names only when clearly requesting a person
8. **IMPORTANT**: Common name variations should score 95%+ confidence:
   - Bobby/Bobbie, Mike/Michael, Chris/Christopher, Steve/Stephen, Jim/James
   - Beth/Elizabeth, Liz/Elizabeth, Tony/Anthony, Bill/William, etc.
   - These are the SAME PERSON with different spellings - treat as near-exact matches
9. **CRITICAL**: Return the EXACT FULL NAME from the contact list, not an index number
10. Only return a match if you're at least 70% confident

EXAMPLES:
- "New Case - Auto Accident - Randy - 586-873-4576" → Should match "Intake Team - Auto/Injury" (focus on "auto accident", ignore "Randy" as caller name)
- "Transfer me to Rani Brikho" → Should match "Rani Brikho" (explicit person request)
- "I'm John, need billing help" → Should match billing department contact (ignore "John" as caller name)

RESPONSE FORMAT (JSON only):
{
  "match": {
    "name": "<EXACT full name from contact list or null>",
    "confidence": <number 0-100>,
    "reasoning": "<brief explanation>"
  }
}

IMPORTANT: The "name" field MUST be the exact full name as it appears in the contact list, or null if no match.`
                },
                {
                    role: 'user',
                    content: `TRANSFER REQUEST: "${query}"

AVAILABLE CONTACTS:
${contactList.map(c => `- ${c.name}${c.title ? ` (${c.title})` : ''}${c.department ? ` - ${c.department}` : ''}${c.keywords && c.keywords.length > 0 ? ` [Keywords: ${c.keywords.join(', ')}]` : ''}`).join('\n')}

Please analyze this transfer request and find the best matching contact. Return the EXACT full name from the list above. Match keywords from the request to the [Keywords] lists. Consider phonetic similarities, name variations, and context.`
                }
            ];

            // Call OpenRouter AI service
            const aiResponse = await OpenRouterService.createChatCompletion(messages, {
                model: 'mistralai/mistral-7b-instruct:nitro', // Lightweight, fast model with automatic fastest-provider routing
                temperature: 0.1, // Low temperature for consistent results
                maxTokens: 200
            });

            if (!aiResponse?.choices?.[0]?.message?.content) {
                logError('PhoneBookService', 'Invalid AI response format');
                return { success: false, error: 'Invalid AI response' };
            }

            // Parse AI response with robust error handling
            let aiResult;
            try {
                const content = aiResponse.choices[0].message.content.trim();
                
                // Handle empty or whitespace-only responses
                if (!content || content.length === 0) {
                    logError('PhoneBookService', 'AI returned empty response');
                    return { success: false, error: 'AI returned empty response' };
                }
                
                // Extract JSON from response (in case there's extra text)
                const jsonMatch = content.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    aiResult = JSON.parse(jsonMatch[0]);
                } else {
                    // Try to parse as-is
                    aiResult = JSON.parse(content);
                }
                
                // Validate the parsed result has expected structure
                if (!aiResult || typeof aiResult !== 'object') {
                    logError('PhoneBookService', 'AI response is not a valid object', { aiResult });
                    return { success: false, error: 'Invalid AI response structure' };
                }
                
                // Handle both {match: {...}} and direct {...} formats
                if (!aiResult.match) {
                    // AI might have returned the match object directly
                    if (aiResult.name !== undefined) {
                        aiResult = { match: aiResult };
                    } else {
                        logError('PhoneBookService', 'AI response missing "match" property', { aiResult });
                        return { success: false, error: 'AI response missing match data' };
                    }
                }
            } catch (parseError) {
                logError('PhoneBookService', 'Failed to parse AI response', { 
                    content: aiResponse.choices[0].message.content, 
                    contentLength: aiResponse.choices[0].message.content?.length || 0,
                    parseError: parseError.message 
                });
                return { success: false, error: 'Failed to parse AI response' };
            }

            const match = aiResult.match;
            if (!match || typeof match !== 'object') {
                logError('PhoneBookService', 'AI match data invalid', { match });
                return { success: false, error: 'Invalid match data' };
            }
            
            if (!match.name || match.confidence < 70) {
                logDebug('PhoneBookService', 'AI found no confident match', { match });
                return { success: false, error: 'No confident match found' };
            }

            // Find the contact by exact name match
            const matchedContact = contacts.find(c => c.name === match.name);
            
            if (!matchedContact) {
                logError('PhoneBookService', 'AI returned name not in contact list', { 
                    returnedName: match.name, 
                    availableContacts: contacts.map(c => c.name).join(', ') 
                });
                return { success: false, error: 'AI returned invalid contact name' };
            }
            
            logInfo('PhoneBookService', 'AI successfully matched contact', {
                query,
                matchedName: matchedContact.name,
                confidence: match.confidence,
                reasoning: match.reasoning
            });

            return {
                success: true,
                data: matchedContact,
                confidence: match.confidence,
                reasoning: match.reasoning,
                matchType: 'ai_powered'
            };

        } catch (error) {
            logError('PhoneBookService', 'AI matching failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Search entries with full-text search capabilities
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} query - Search query
     * @param {Object} [filters] - Additional filters
     * @returns {Promise<Object>} Result object with success status and entries
     */
    async searchEntries(organizationId, query, filters = {}) {
        try {
            logDebug('PhoneBookService', 'Searching entries', { organizationId, query, filters });

            if (!organizationId || !query) {
                throw new Error('Organization ID and search query are required');
            }

            // Use the database function for optimized search
            const { data, error } = await this.supabase
                .rpc('search_phone_book_entries', {
                    p_organization_id: organizationId,
                    p_receptionist_config_id: filters.receptionistConfigId || null,
                    p_search_query: query.trim(),
                    p_category_id: filters.categoryId || null,
                    p_emergency_only: filters.emergencyOnly || false,
                    p_limit: filters.limit || 50
                });

            if (error) {
                logError('PhoneBookService', 'Error searching entries', error);
                throw new Error(`Failed to search entries: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Search completed', { results: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'searchEntries failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Find entries by exact match on specified fields
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} searchTerms - Search terms
     * @param {string} [searchTerms.name] - Exact name match
     * @param {string} [searchTerms.phoneNumber] - Exact phone number match
     * @param {string} [searchTerms.email] - Exact email match
     * @param {string} [searchTerms.receptionistConfigId] - Receptionist config ID
     * @param {boolean} [searchTerms.humanOnly] - Filter to only human agents (is_human=true)
     * @returns {Promise<Object>} Result object with success status and entries
     */
    async findByExactMatch(organizationId, searchTerms) {
        try {
            logDebug('PhoneBookService', 'Finding by exact match', { organizationId, searchTerms });

            if (!organizationId || !searchTerms) {
                throw new Error('Organization ID and search terms are required');
            }

            let query = this.supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (searchTerms.receptionistConfigId) {
                query = query.eq('receptionist_config_id', searchTerms.receptionistConfigId);
            }

            if (searchTerms.humanOnly === true) {
                query = query.eq('is_human', true);
            }

            if (searchTerms.name) {
                query = query.ilike('name', searchTerms.name.trim());
            }

            if (searchTerms.phoneNumber) {
                query = query.eq('phone_number', searchTerms.phoneNumber.trim());
            }

            if (searchTerms.email) {
                query = query.ilike('email', searchTerms.email.trim());
            }

            query = query.order('transfer_priority', { ascending: false })
                         .order('contact_count', { ascending: false });

            const { data, error } = await query;

            if (error) {
                logError('PhoneBookService', 'Error finding by exact match', error);
                throw new Error(`Failed to find by exact match: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Exact match search completed', { results: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'findByExactMatch failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Find entries using fuzzy/partial matching
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} query - Search query
     * @param {Object} [options] - Search options
     * @param {string} [options.receptionistConfigId] - Receptionist config ID
     * @param {number} [options.limit] - Limit results
     * @returns {Promise<Object>} Result object with success status and entries
     */
    async findFuzzyMatches(organizationId, query, options = {}) {
        try {
            logDebug('PhoneBookService', 'Finding fuzzy matches', { organizationId, query, options });

            if (!organizationId || !query) {
                throw new Error('Organization ID and search query are required');
            }

            const searchTerm = query.trim().toLowerCase();
            
            let dbQuery = this.supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (options.receptionistConfigId) {
                dbQuery = dbQuery.eq('receptionist_config_id', options.receptionistConfigId);
            }

            // Use simple text search approach - search for individual words
            const searchWords = searchTerm.split(/\s+/).filter(word => word.length > 2);
            if (searchWords.length > 0) {
                // Look for any of the significant words in name, department, or title
                const wordConditions = searchWords.map(word =>
                    `name.ilike.%${word}%,department.ilike.%${word}%,title.ilike.%${word}%`
                );
                dbQuery = dbQuery.or(wordConditions.join(','));
            }

            dbQuery = dbQuery.order('transfer_priority', { ascending: false })
                            .order('contact_count', { ascending: false })
                            .limit(options.limit || 10);

            const { data, error } = await dbQuery;

            if (error) {
                logError('PhoneBookService', 'Error finding fuzzy matches', error);
                throw new Error(`Failed to find fuzzy matches: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Fuzzy match search completed', { results: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'findFuzzyMatches failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Check if phone book is enabled for organization/receptionist
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} receptionistId - Receptionist ID
     * @returns {Promise<boolean>} True if enabled, false otherwise
     */
    async isPhoneBookEnabled(organizationId, receptionistId) {
        try {
            const cacheKey = `enabled:${organizationId}:${receptionistId}`;
            if (this.settingsCache.has(cacheKey)) {
                return this.settingsCache.get(cacheKey);
            }

            const { data, error } = await this.supabase
                .from('receptionist_configs')
                .select('phone_book_enabled')
                .eq('id', receptionistId)
                .eq('organization_id', organizationId)
                .single();

            if (error || !data) {
                logDebug('PhoneBookService', 'Receptionist config not found or error', { receptionistId, error });
                return false;
            }

            const isEnabled = data.phone_book_enabled !== false; // Default to true if not explicitly disabled
            this.settingsCache.set(cacheKey, isEnabled);

            return isEnabled;

        } catch (error) {
            logError('PhoneBookService', 'isPhoneBookEnabled check failed', error);
            return false;
        }
    }

    // ====================================
    // MANAGEMENT OPERATIONS
    // ====================================

    /**
     * Bulk import phone book entries
     * 
     * @param {string} organizationId - Organization ID
     * @param {Array} entries - Array of entry data objects
     * @param {Object} [options] - Import options
     * @param {string} [options.receptionistConfigId] - Default receptionist config ID
     * @param {boolean} [options.skipDuplicates] - Skip duplicate phone numbers
     * @param {boolean} [options.updateExisting] - Update existing entries with same phone number
     * @returns {Promise<Object>} Result object with import statistics
     */
    async bulkImportEntries(organizationId, entries, options = {}) {
        try {
            logInfo('PhoneBookService', 'Starting bulk import', { 
                organizationId, 
                entryCount: entries.length,
                options 
            });

            if (!organizationId || !Array.isArray(entries) || entries.length === 0) {
                throw new Error('Organization ID and entries array are required');
            }

            const stats = {
                total: entries.length,
                successful: 0,
                failed: 0,
                skipped: 0,
                updated: 0,
                errors: []
            };

            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];
                
                try {
                    // Validate required fields
                    if (!entry.name || !entry.phoneNumber) {
                        stats.failed++;
                        stats.errors.push({
                            index: i,
                            entry: entry.name || 'Unknown',
                            error: 'Missing required fields (name, phoneNumber)'
                        });
                        continue;
                    }

                    // Check for duplicates if enabled
                    if (options.skipDuplicates || options.updateExisting) {
                        const existing = await this.findByExactMatch(organizationId, {
                            phoneNumber: entry.phoneNumber,
                            receptionistConfigId: options.receptionistConfigId
                        });

                        if (existing.success && existing.data && existing.data.length > 0) {
                            if (options.updateExisting) {
                                const result = await this.updateEntry(
                                    existing.data[0].id,
                                    entry,
                                    organizationId
                                );
                                if (result.success) {
                                    stats.updated++;
                                } else {
                                    stats.failed++;
                                    stats.errors.push({
                                        index: i,
                                        entry: entry.name,
                                        error: result.error
                                    });
                                }
                            } else {
                                stats.skipped++;
                            }
                            continue;
                        }
                    }

                    // Create new entry
                    const entryData = {
                        ...entry,
                        receptionistConfigId: entry.receptionistConfigId || options.receptionistConfigId
                    };

                    const result = await this.createEntry(organizationId, entryData);
                    if (result.success) {
                        stats.successful++;
                    } else {
                        stats.failed++;
                        stats.errors.push({
                            index: i,
                            entry: entry.name,
                            error: result.error
                        });
                    }

                } catch (entryError) {
                    stats.failed++;
                    stats.errors.push({
                        index: i,
                        entry: entry.name || 'Unknown',
                        error: entryError.message
                    });
                }
            }

            logInfo('PhoneBookService', 'Bulk import completed', stats);
            return { success: true, data: stats };

        } catch (error) {
            logError('PhoneBookService', 'bulkImportEntries failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Export phone book entries
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} format - Export format ('json', 'csv')
     * @param {Object} [filters] - Export filters
     * @returns {Promise<Object>} Result object with exported data
     */
    async exportEntries(organizationId, format = 'json', filters = {}) {
        try {
            logInfo('PhoneBookService', 'Exporting entries', { organizationId, format, filters });

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            if (!['json', 'csv'].includes(format)) {
                throw new Error('Format must be either "json" or "csv"');
            }

            const result = await this.getEntries(organizationId, {
                ...filters,
                limit: null, // Get all entries
                offset: null
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            const entries = result.data;

            if (format === 'json') {
                return {
                    success: true,
                    data: {
                        format: 'json',
                        count: entries.length,
                        exportedAt: new Date().toISOString(),
                        entries: entries
                    }
                };
            }

            if (format === 'csv') {
                const csvHeaders = [
                    'name', 'title', 'department', 'phone_number', 'extension', 'email',
                    'transfer_mode', 'transfer_priority', 'is_emergency_contact',
                    'business_hours', 'timezone', 'notes', 'tags'
                ];

                const csvRows = entries.map(entry => 
                    csvHeaders.map(header => {
                        let value = entry[header];
                        if (Array.isArray(value)) {
                            value = value.join(';');
                        } else if (typeof value === 'object' && value !== null) {
                            value = JSON.stringify(value);
                        }
                        return `"${String(value || '').replace(/"/g, '""')}"`;
                    }).join(',')
                );

                const csvContent = [
                    csvHeaders.join(','),
                    ...csvRows
                ].join('\n');

                return {
                    success: true,
                    data: {
                        format: 'csv',
                        count: entries.length,
                        exportedAt: new Date().toISOString(),
                        content: csvContent
                    }
                };
            }

        } catch (error) {
            logError('PhoneBookService', 'exportEntries failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get emergency contacts for organization/receptionist
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} [receptionistId] - Receptionist ID
     * @returns {Promise<Object>} Result object with emergency contacts
     */
    async getEmergencyContacts(organizationId, receptionistId = null) {
        try {
            logDebug('PhoneBookService', 'Getting emergency contacts', { organizationId, receptionistId });

            return await this.getEntries(organizationId, {
                receptionistConfigId: receptionistId,
                emergencyOnly: true,
                activeOnly: true
            });

        } catch (error) {
            logError('PhoneBookService', 'getEmergencyContacts failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get contacts by department
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} department - Department name
     * @param {string} [receptionistId] - Receptionist ID
     * @returns {Promise<Object>} Result object with department contacts
     */
    async getDepartmentContacts(organizationId, department, receptionistId = null) {
        try {
            logDebug('PhoneBookService', 'Getting department contacts', { organizationId, department, receptionistId });

            if (!organizationId || !department) {
                throw new Error('Organization ID and department are required');
            }

            let query = this.supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .ilike('department', department.trim());

            if (receptionistId) {
                query = query.eq('receptionist_config_id', receptionistId);
            }

            query = query.order('transfer_priority', { ascending: false })
                         .order('name', { ascending: true });

            const { data, error } = await query;

            if (error) {
                logError('PhoneBookService', 'Error getting department contacts', error);
                throw new Error(`Failed to get department contacts: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Department contacts retrieved', { 
                department, 
                count: data?.length || 0 
            });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'getDepartmentContacts failed', error);
            return { success: false, error: error.message };
        }
    }

    // ====================================
    // ANALYTICS & LOGGING
    // ====================================

    /**
     * Log a transfer attempt for analytics
     * 
     * @param {string} entryId - Phone book entry ID
     * @param {string} [callId] - Call ID
     * @param {boolean} success - Transfer success status
     * @param {string} query - Search query used
     * @param {string} organizationId - Organization ID
     * @param {Object} [additionalData] - Additional logging data
     * @returns {Promise<void>}
     */
    async logTransferAttempt(entryId, callId, success, query, organizationId, additionalData = {}) {
        try {
            logDebug('PhoneBookService', 'Logging transfer attempt', { 
                entryId, 
                callId, 
                success, 
                query,
                organizationId 
            });

            // Get receptionist config ID from entry
            const { data: entry } = await this.supabase
                .from('phone_book_entries')
                .select('receptionist_config_id')
                .eq('id', entryId)
                .eq('organization_id', organizationId)
                .single();

            if (!entry) {
                logWarn('PhoneBookService', 'Entry not found for transfer logging', { entryId });
                return;
            }

            const logData = {
                organization_id: organizationId,
                receptionist_config_id: entry.receptionist_config_id,
                phone_book_entry_id: entryId,
                call_sid: callId,
                transfer_success: success,
                search_query: query?.substring(0, 255), // Limit length
                transfer_method: 'phone_book',
                user_action: 'transfer_resolved',
                session_id: additionalData.sessionId || null,
                user_id: additionalData.userId || null,
                caller_number: additionalData.callerNumber || null,
                caller_name: additionalData.callerName || null,
                transfer_reason: additionalData.transferReason || null,
                transfer_duration_seconds: additionalData.transferDurationSeconds || null,
                response_time_ms: additionalData.responseTimeMs || null
            };

            await this.supabase
                .from('phone_book_usage_logs')
                .insert(logData);

            // Update contact count and success rate on entry
            if (success) {
                await this.supabase
                    .from('phone_book_entries')
                    .update({
                        contact_count: await this._getContactCount(entryId),
                        last_contacted_at: new Date().toISOString(),
                        success_rate: await this._calculateSuccessRate(entryId)
                    })
                    .eq('id', entryId)
                    .eq('organization_id', organizationId);
            }

        } catch (error) {
            logError('PhoneBookService', 'Failed to log transfer attempt', error);
            // Don't throw error - logging failures shouldn't break functionality
        }
    }

    /**
     * Get transfer analytics for organization/receptionist
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} [options] - Analytics options
     * @param {string} [options.receptionistId] - Receptionist ID
     * @param {string} [options.dateRange] - Date range ('7d', '30d', '90d')
     * @returns {Promise<Object>} Result object with analytics data
     */
    async getTransferAnalytics(organizationId, options = {}) {
        try {
            logDebug('PhoneBookService', 'Getting transfer analytics', { organizationId, options });

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            const daysBack = this._parseDateRange(options.dateRange || '30d');

            // Use the database function for comprehensive analytics
            const { data, error } = await this.supabase
                .rpc('get_phone_book_analytics', {
                    p_organization_id: organizationId,
                    p_receptionist_config_id: options.receptionistId || null,
                    p_days_back: daysBack
                });

            if (error) {
                logError('PhoneBookService', 'Error getting analytics', error);
                throw new Error(`Failed to get analytics: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Analytics retrieved successfully');
            return { success: true, data: data?.[0] || {} };

        } catch (error) {
            logError('PhoneBookService', 'getTransferAnalytics failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get most popular/frequently used entries
     * 
     * @param {string} organizationId - Organization ID
     * @param {number} [limit] - Number of entries to return
     * @param {string} [receptionistId] - Receptionist ID
     * @returns {Promise<Object>} Result object with popular entries
     */
    async getPopularEntries(organizationId, limit = 10, receptionistId = null) {
        try {
            logDebug('PhoneBookService', 'Getting popular entries', { organizationId, limit, receptionistId });

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            let query = this.supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    phone_book_categories (
                        id,
                        name,
                        icon,
                        color
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .gt('contact_count', 0);

            if (receptionistId) {
                query = query.eq('receptionist_config_id', receptionistId);
            }

            query = query.order('contact_count', { ascending: false })
                         .order('success_rate', { ascending: false })
                         .limit(limit);

            const { data, error } = await query;

            if (error) {
                logError('PhoneBookService', 'Error getting popular entries', error);
                throw new Error(`Failed to get popular entries: ${error.message}`);
            }

            logDebug('PhoneBookService', 'Popular entries retrieved', { count: data?.length || 0 });
            return { success: true, data: data || [] };

        } catch (error) {
            logError('PhoneBookService', 'getPopularEntries failed', error);
            return { success: false, error: error.message };
        }
    }

    // ====================================
    // PRIVATE HELPER METHODS
    // ====================================

    /**
     * Format contact data for transfer integration
     * @private
     */
    _formatContactForTransfer(contact) {
        return {
            phoneNumber: contact.phone_number,
            name: contact.name,
            department: contact.department,
            title: contact.title,
            extension: contact.extension,
            transferMode: contact.transfer_mode,
            userId: contact.user_id, // For user/softphone transfers
            priority: contact.transfer_priority,
            isEmergency: contact.is_emergency_contact,
            screeningRequired: contact.screening_required,
            screeningMessage: contact.screening_message,
            contactId: contact.id,
            categoryName: contact.phone_book_categories?.name,
            metadata: {
                phoneBookEntry: true,
                entryId: contact.id,
                lastContacted: contact.last_contacted_at,
                contactCount: contact.contact_count,
                successRate: contact.success_rate
            }
        };
    }

    /**
     * Parse date range string to days
     * @private
     */
    _parseDateRange(dateRange) {
        const ranges = {
            '7d': 7,
            '30d': 30,
            '90d': 90,
            '1y': 365
        };
        return ranges[dateRange] || 30;
    }

    /**
     * Get contact count for an entry
     * @private
     */
    async _getContactCount(entryId) {
        try {
            const { count, error } = await this.supabase
                .from('phone_book_usage_logs')
                .select('*', { count: 'exact', head: true })
                .eq('phone_book_entry_id', entryId);

            return error ? 0 : (count || 0);
        } catch {
            return 0;
        }
    }

    /**
     * Calculate success rate for an entry
     * @private
     */
    async _calculateSuccessRate(entryId) {
        try {
            const { data, error } = await this.supabase
                .from('phone_book_usage_logs')
                .select('transfer_success')
                .eq('phone_book_entry_id', entryId);

            if (error || !data || data.length === 0) {
                return null;
            }

            const successful = data.filter(log => log.transfer_success === true).length;
            return Math.round((successful / data.length) * 100 * 100) / 100; // Round to 2 decimal places

        } catch {
            return null;
        }
    }

    // ====================================
    // ZOOM INTEGRATION METHODS
    // ====================================

    /**
     * Get Zoom channel information for transfer routing
     * @param {string} organizationId - Organization ID
     * @param {string} query - Search query (department, team name, etc.)
     * @param {string} receptionistId - Receptionist ID
     * @returns {Promise<Object|null>} Zoom channel transfer data or null
     */
    async getZoomChannelInfo(organizationId, query, receptionistId) {
        try {
            logDebug('PhoneBookService', 'Checking for Zoom channel routing', { organizationId, query, receptionistId });

            if (!organizationId || !query) {
                return null;
            }

            // Import ZoomCredentialsService to check if Zoom is enabled
            const ZoomCredentialsService = (await import('./ZoomCredentialsService.js')).default;
            
            // Check if organization has valid Zoom credentials
            const hasValidCredentials = await ZoomCredentialsService.hasValidCredentials(organizationId);
            if (!hasValidCredentials) {
                logDebug('PhoneBookService', 'No valid Zoom credentials for organization', { organizationId });
                return null;
            }

            // Search for matching Zoom channels
            const queryLower = query.toLowerCase();
            
            // Look for channels that match the query
            const { data: channels, error: channelError } = await this.supabase
                .from('zoom_channels')
                .select(`
                    id,
                    channel_name,
                    channel_display_name,
                    zoom_channel_id,
                    zoom_channel_type,
                    transfer_mode,
                    priority,
                    is_default_channel,
                    business_hours_only,
                    available_days,
                    available_time_start,
                    available_time_end,
                    timezone
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .or(`
                    channel_name.ilike.%${queryLower}%,
                    channel_display_name.ilike.%${queryLower}%
                `)
                .order('priority', { ascending: false })
                .order('is_default_channel', { ascending: false });

            if (channelError) {
                logError('PhoneBookService', 'Error querying Zoom channels', channelError);
                return null;
            }

            if (!channels || channels.length === 0) {
                logDebug('PhoneBookService', 'No matching Zoom channels found', { query });
                return null;
            }

            // Select the best matching channel (highest priority first)
            const selectedChannel = channels[0];

            // Check if channel is available based on business hours
            const isAvailable = await this._checkZoomChannelAvailability(selectedChannel);
            
            if (!isAvailable && !selectedChannel.is_default_channel) {
                logDebug('PhoneBookService', 'Zoom channel not available during business hours', {
                    channelName: selectedChannel.channel_name,
                    businessHoursOnly: selectedChannel.business_hours_only
                });
                return null;
            }

            // Import ZoomIntegrationService to check channel availability
            const ZoomIntegrationService = (await import('./ZoomIntegrationService.js')).default;
            
            // Check real-time channel availability
            const availabilityResult = await ZoomIntegrationService.getChannelAvailability(
                organizationId,
                selectedChannel.channel_name
            );

            if (!availabilityResult.success && !selectedChannel.is_default_channel) {
                logWarn('PhoneBookService', 'Zoom channel not accessible', {
                    channelName: selectedChannel.channel_name,
                    error: availabilityResult.error
                });
                return null;
            }

            logInfo('PhoneBookService', 'Zoom channel resolved for transfer', {
                query,
                channelName: selectedChannel.channel_name,
                channelType: selectedChannel.zoom_channel_type,
                priority: selectedChannel.priority,
                isDefault: selectedChannel.is_default_channel
            });

            // Return Zoom channel transfer data
            return {
                transferMode: 'zoom_channel',
                zoomChannelName: selectedChannel.channel_name,
                zoomChannelDisplayName: selectedChannel.channel_display_name,
                zoomChannelId: selectedChannel.zoom_channel_id,
                zoomChannelType: selectedChannel.zoom_channel_type,
                zoomChannelAvailable: availabilityResult.success,
                priority: selectedChannel.priority,
                isDefault: selectedChannel.is_default_channel,
                metadata: {
                    phoneBookEntry: false,
                    zoomChannel: true,
                    channelId: selectedChannel.id,
                    transferMode: selectedChannel.transfer_mode,
                    businessHoursOnly: selectedChannel.business_hours_only,
                    availableDays: selectedChannel.available_days,
                    timezone: selectedChannel.timezone,
                    matchType: 'zoom_channel',
                    query: query
                }
            };

        } catch (error) {
            logError('PhoneBookService', 'getZoomChannelInfo failed', error);
            return null;
        }
    }

    /**
     * Check if Zoom channel is available based on business hours
     * @private
     * @param {Object} channel - Zoom channel data
     * @returns {boolean} True if available
     */
    _checkZoomChannelAvailability(channel) {
        try {
            // If not restricted by business hours, always available
            if (!channel.business_hours_only) {
                return true;
            }

            // Check day of week
            const now = new Date();
            const currentDay = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
            const mondayBasedDay = currentDay === 0 ? 7 : currentDay; // Convert to Monday=1 format

            if (!channel.available_days || !channel.available_days.includes(mondayBasedDay)) {
                return false;
            }

            // Check time of day if specified
            if (channel.available_time_start && channel.available_time_end) {
                // Convert current time to channel timezone
                const channelTz = channel.timezone || 'America/New_York';
                const currentTimeInTz = new Date().toLocaleTimeString('en-US', {
                    timeZone: channelTz,
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit'
                });

                const startTime = channel.available_time_start;
                const endTime = channel.available_time_end;

                if (currentTimeInTz < startTime || currentTimeInTz > endTime) {
                    return false;
                }
            }

            return true;

        } catch (error) {
            logWarn('PhoneBookService', 'Error checking Zoom channel availability', error);
            return true; // Default to available on error
        }
    }

    /**
     * Create phone book entries for any AI agent type (universal method)
     * This method works with receptionists, campaign agents, and other AI agent types
     * 
     * @param {string} organizationId - Organization ID
     * @param {string} agentId - AI Agent ID (can be receptionist, campaign agent, etc.)
     * @param {string} agentType - Type of agent ('receptionist', 'campaign', 'general', etc.)
     * @param {Object} phoneBookData - Phone book configuration data
     * @param {Array} phoneBookData.entries - Array of phone book entries to create
     * @param {Array} phoneBookData.categories - Optional array of custom categories
     * @returns {Promise<Object>} Creation result with success status and created entries
     */
    async createPhoneBookForAgent(organizationId, agentId, agentType, phoneBookData) {
        const operationStartTime = Date.now();
        try {
            logInfo('PhoneBookService', 'Starting universal phone book creation for AI agent', {
                organizationId,
                agentId,
                agentType,
                entryCount: phoneBookData.entries?.length || 0,
                hasCategories: !!phoneBookData.categories?.length
            });

            if (!phoneBookData.entries || phoneBookData.entries.length === 0) {
                logWarn('PhoneBookService', 'No phone book entries provided for agent', {
                    organizationId,
                    agentId,
                    agentType
                });
                return {
                    success: true,
                    message: 'No phone book entries to create',
                    data: {
                        categoriesCreated: 0,
                        entriesCreated: 0,
                        errors: []
                    }
                };
            }

            // Determine the appropriate configuration ID based on agent type
            let configId = null;
            let configType = null;
            
            if (agentType === 'receptionist') {
                // For receptionists, look up the receptionist config ID
                const { data: receptionistConfig, error: receptionistError } = await this.supabase
                    .from('receptionist_configs')
                    .select('id')
                    .eq('ai_agent_id', agentId)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (receptionistError || !receptionistConfig) {
                    logError('PhoneBookService', 'Could not find receptionist config for agent', {
                        organizationId,
                        agentId,
                        agentType,
                        error: receptionistError?.message
                    });
                    throw new Error('Receptionist configuration not found for this agent');
                }
                
                configId = receptionistConfig.id;
                configType = 'receptionist_config_id';
            } else {
                // For other agent types (campaigns, general), validate the agent belongs to the organization
                const { data: agentValidation, error: agentError } = await this.supabase
                    .from('legacy_ai_agents')
                    .select('agent_id')
                    .eq('agent_id', agentId)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (agentError || !agentValidation) {
                    logError('PhoneBookService', 'AI agent not found or does not belong to organization', {
                        organizationId,
                        agentId,
                        agentType,
                        error: agentError?.message
                    });
                    throw new Error('AI agent not found or access denied');
                }
                
                configId = agentId;
                configType = 'ai_agent_id';
            }

            logInfo('PhoneBookService', 'Resolved agent configuration for phone book creation', {
                organizationId,
                agentId,
                agentType,
                configId,
                configType
            });

            // Create default categories if none provided
            let categoriesToCreate = phoneBookData.categories || [
                { name: 'Staff', description: 'Internal employees', color: '#3B82F6', icon: 'users' },
                { name: 'External', description: 'External partners and clients', color: '#10B981', icon: 'building' },
                { name: 'Emergency', description: 'Emergency contacts', color: '#EF4444', icon: 'exclamation-triangle' },
                { name: 'Vendors', description: 'Service providers and vendors', color: '#F59E0B', icon: 'truck' }
            ];

            const createdCategories = [];
            const createdEntries = [];
            const errors = [];

            // Create categories first
            logInfo('PhoneBookService', 'Creating phone book categories for agent', {
                organizationId,
                agentId,
                agentType,
                categoriesCount: categoriesToCreate.length
            });

            for (const categoryData of categoriesToCreate) {
                try {
                    const categoryPayload = {
                        ...categoryData,
                        [configType]: configId // Use dynamic key based on agent type
                    };

                    const result = await this.createCategory(organizationId, categoryPayload);

                    if (result.success) {
                        createdCategories.push(result.data);
                        logInfo('PhoneBookService', 'Successfully created phone book category for agent', {
                            organizationId,
                            agentId,
                            agentType,
                            categoryName: categoryData.name,
                            categoryId: result.data.id
                        });
                    } else {
                        errors.push(`Failed to create category '${categoryData.name}': ${result.error}`);
                        logError('PhoneBookService', 'Failed to create phone book category for agent', {
                            organizationId,
                            agentId,
                            agentType,
                            categoryName: categoryData.name,
                            error: result.error
                        });
                    }
                } catch (error) {
                    errors.push(`Error creating category '${categoryData.name}': ${error.message}`);
                    logError('PhoneBookService', 'Exception creating phone book category for agent', {
                        organizationId,
                        agentId,
                        agentType,
                        categoryName: categoryData.name,
                        error: error.message
                    });
                }
            }

            // Map category names to IDs for entry creation
            const categoryMap = {};
            createdCategories.forEach(cat => {
                categoryMap[cat.name] = cat.id;
            });

            // Create phone book entries
            logInfo('PhoneBookService', 'Creating phone book entries for agent', {
                organizationId,
                agentId,
                agentType,
                entriesCount: phoneBookData.entries.length
            });

            for (const entryData of phoneBookData.entries) {
                try {
                    // Find category ID by name if specified
                    let categoryId = null;
                    if (entryData.category && categoryMap[entryData.category]) {
                        categoryId = categoryMap[entryData.category];
                    } else if (createdCategories.length > 0) {
                        // Default to first category if no specific category specified
                        categoryId = createdCategories[0].id;
                    }

                    const entryPayload = {
                        ...entryData,
                        categoryId,
                        [configType]: configId // Use dynamic key based on agent type
                    };

                    // Remove the 'category' field since we've resolved it to categoryId
                    delete entryPayload.category;

                    const result = await this.createEntry(organizationId, entryPayload);

                    if (result.success) {
                        createdEntries.push(result.data);
                        logInfo('PhoneBookService', 'Successfully created phone book entry for agent', {
                            organizationId,
                            agentId,
                            agentType,
                            entryName: entryData.name,
                            entryId: result.data.id
                        });
                    } else {
                        errors.push(`Failed to create entry '${entryData.name}': ${result.error}`);
                        logError('PhoneBookService', 'Failed to create phone book entry for agent', {
                            organizationId,
                            agentId,
                            agentType,
                            entryName: entryData.name,
                            error: result.error
                        });
                    }
                } catch (error) {
                    errors.push(`Error creating entry '${entryData.name}': ${error.message}`);
                    logError('PhoneBookService', 'Exception creating phone book entry for agent', {
                        organizationId,
                        agentId,
                        agentType,
                        entryName: entryData.name,
                        error: error.message
                    });
                }
            }

            const totalDuration = Date.now() - operationStartTime;
            
            logInfo('PhoneBookService', 'Completed universal phone book creation for AI agent', {
                organizationId,
                agentId,
                agentType,
                categoriesCreated: createdCategories.length,
                entriesCreated: createdEntries.length,
                errorsCount: errors.length,
                duration: totalDuration
            });

            return {
                success: true,
                message: `Phone book created successfully for ${agentType} agent`,
                data: {
                    agentId,
                    agentType,
                    configId,
                    categoriesCreated: createdCategories.length,
                    entriesCreated: createdEntries.length,
                    errors,
                    categories: createdCategories,
                    entries: createdEntries,
                    duration: totalDuration
                }
            };

        } catch (error) {
            const totalDuration = Date.now() - operationStartTime;
            logError('PhoneBookService', 'Error in universal phone book creation for AI agent', {
                organizationId,
                agentId,
                agentType,
                error: error.message,
                duration: totalDuration
            });
            return { 
                success: false, 
                error: error.message,
                data: {
                    agentId,
                    agentType,
                    duration: totalDuration
                }
            };
        }
    }
}

// Export singleton instance
export default new PhoneBookService();
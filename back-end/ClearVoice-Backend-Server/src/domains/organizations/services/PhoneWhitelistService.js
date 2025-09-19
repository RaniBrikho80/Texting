/**
 * Phone Whitelist Service
 * Manages phone number whitelisting for development organizations
 * Ensures development environments can only call approved numbers
 */

import { createClient } from '@supabase/supabase-js';
import environmentService from './EnvironmentService.js';

class PhoneWhitelistService {
    constructor() {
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
        
        // Cache for whitelisted numbers (refreshed periodically)
        this.whitelistCache = new Map();
        this.cacheExpiry = 5 * 60 * 1000; // 5 minutes
        this.lastCacheUpdate = 0;
    }

    /**
     * Check if a phone number is whitelisted for an organization
     * @param {string} phoneNumber - Phone number to check
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} True if whitelisted
     */
    async isWhitelisted(phoneNumber, organizationId) {
        // First check if this is a development organization
        const org = await this.getOrganization(organizationId);
        
        // If not a dev org and not in dev environment, allow all numbers
        if (!environmentService.isDevelopment() && !environmentService.isDevOrganization(org)) {
            return true;
        }
        
        // Normalize the phone number
        const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
        
        // Check environment whitelist first
        if (environmentService.isPhoneWhitelisted(normalizedNumber)) {
            return true;
        }
        
        // Check organization-specific whitelist
        const orgWhitelist = await this.getOrganizationWhitelist(organizationId);
        return orgWhitelist.includes(normalizedNumber);
    }

    /**
     * Add a phone number to organization whitelist
     * @param {string} phoneNumber - Phone number to add
     * @param {string} organizationId - Organization ID
     * @param {string} addedBy - User ID adding the number
     * @returns {Promise<boolean>} Success status
     */
    async addToWhitelist(phoneNumber, organizationId, addedBy) {
        try {
            const normalized = this.normalizePhoneNumber(phoneNumber);
            
            // Get current whitelist
            const { data: org, error: fetchError } = await this.supabase
                .from('organizations')
                .select('whitelisted_phones, is_development_org')
                .eq('id', organizationId)
                .single();
            
            if (fetchError) {
                throw new Error(`Failed to fetch organization: ${fetchError.message}`);
            }
            
            // Only allow whitelist management for dev organizations
            if (!org.is_development_org) {
                throw new Error('Whitelist management is only available for development organizations');
            }
            
            const currentWhitelist = org.whitelisted_phones || [];
            
            // Check if already whitelisted
            if (currentWhitelist.includes(normalized)) {
                console.log(`[PhoneWhitelistService] Number ${normalized} already whitelisted for org ${organizationId}`);
                return true;
            }
            
            // Add to whitelist
            const updatedWhitelist = [...currentWhitelist, normalized];
            
            const { error: updateError } = await this.supabase
                .from('organizations')
                .update({ 
                    whitelisted_phones: updatedWhitelist,
                    updated_at: new Date().toISOString()
                })
                .eq('id', organizationId);
            
            if (updateError) {
                throw new Error(`Failed to update whitelist: ${updateError.message}`);
            }
            
            // Clear cache
            this.clearCache(organizationId);
            
            // Log the action
            await this.logWhitelistAction('add', phoneNumber, organizationId, addedBy);
            
            console.log(`[PhoneWhitelistService] Added ${normalized} to whitelist for org ${organizationId}`);
            return true;
        } catch (error) {
            console.error('[PhoneWhitelistService] Error adding to whitelist:', error.message);
            throw error;
        }
    }

    /**
     * Remove a phone number from organization whitelist
     * @param {string} phoneNumber - Phone number to remove
     * @param {string} organizationId - Organization ID
     * @param {string} removedBy - User ID removing the number
     * @returns {Promise<boolean>} Success status
     */
    async removeFromWhitelist(phoneNumber, organizationId, removedBy) {
        try {
            const normalized = this.normalizePhoneNumber(phoneNumber);
            
            // Get current whitelist
            const { data: org, error: fetchError } = await this.supabase
                .from('organizations')
                .select('whitelisted_phones, is_development_org')
                .eq('id', organizationId)
                .single();
            
            if (fetchError) {
                throw new Error(`Failed to fetch organization: ${fetchError.message}`);
            }
            
            // Only allow whitelist management for dev organizations
            if (!org.is_development_org) {
                throw new Error('Whitelist management is only available for development organizations');
            }
            
            const currentWhitelist = org.whitelisted_phones || [];
            const updatedWhitelist = currentWhitelist.filter(phone => phone !== normalized);
            
            if (currentWhitelist.length === updatedWhitelist.length) {
                console.log(`[PhoneWhitelistService] Number ${normalized} not in whitelist for org ${organizationId}`);
                return true;
            }
            
            const { error: updateError } = await this.supabase
                .from('organizations')
                .update({ 
                    whitelisted_phones: updatedWhitelist,
                    updated_at: new Date().toISOString()
                })
                .eq('id', organizationId);
            
            if (updateError) {
                throw new Error(`Failed to update whitelist: ${updateError.message}`);
            }
            
            // Clear cache
            this.clearCache(organizationId);
            
            // Log the action
            await this.logWhitelistAction('remove', phoneNumber, organizationId, removedBy);
            
            console.log(`[PhoneWhitelistService] Removed ${normalized} from whitelist for org ${organizationId}`);
            return true;
        } catch (error) {
            console.error('[PhoneWhitelistService] Error removing from whitelist:', error.message);
            throw error;
        }
    }

    /**
     * Get all whitelisted numbers for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Array of whitelisted phone numbers
     */
    async getOrganizationWhitelist(organizationId) {
        // Check cache first
        const cacheKey = `whitelist_${organizationId}`;
        if (this.isCacheValid(cacheKey)) {
            return this.whitelistCache.get(cacheKey).data;
        }
        
        try {
            const { data: org, error } = await this.supabase
                .from('organizations')
                .select('whitelisted_phones, is_development_org')
                .eq('id', organizationId)
                .single();
            
            if (error) {
                console.error('[PhoneWhitelistService] Error fetching whitelist:', error.message);
                return [];
            }
            
            const whitelist = org?.whitelisted_phones || [];
            
            // Update cache
            this.whitelistCache.set(cacheKey, {
                data: whitelist,
                timestamp: Date.now()
            });
            
            return whitelist;
        } catch (error) {
            console.error('[PhoneWhitelistService] Error getting organization whitelist:', error.message);
            return [];
        }
    }

    /**
     * Validate a phone number before whitelisting
     * @param {string} phoneNumber - Phone number to validate
     * @returns {Object} Validation result
     */
    validatePhoneNumber(phoneNumber) {
        const normalized = this.normalizePhoneNumber(phoneNumber);
        
        // Basic validation
        if (!normalized || normalized.length < 10) {
            return {
                valid: false,
                reason: 'Phone number too short'
            };
        }
        
        // Check for test number patterns (always allow these)
        const testPatterns = [
            /\+1555[0-9]{7}/, // US test numbers
            /\+44[78]700[0-9]{6}/, // UK test numbers
        ];
        
        const isTestNumber = testPatterns.some(pattern => pattern.test(normalized));
        
        // Check for premium/special numbers (block these in dev)
        const premiumPatterns = [
            /\+1900[0-9]{7}/, // US premium rate
            /\+44[89]0[0-9]{8}/, // UK premium rate
        ];
        
        const isPremium = premiumPatterns.some(pattern => pattern.test(normalized));
        
        if (isPremium) {
            return {
                valid: false,
                reason: 'Premium rate numbers not allowed in development'
            };
        }
        
        return {
            valid: true,
            normalized,
            isTestNumber
        };
    }

    /**
     * Bulk update whitelist for an organization
     * @param {Array} phoneNumbers - Array of phone numbers
     * @param {string} organizationId - Organization ID
     * @param {string} updatedBy - User ID making the update
     * @returns {Promise<Object>} Update results
     */
    async bulkUpdateWhitelist(phoneNumbers, organizationId, updatedBy) {
        const results = {
            added: [],
            failed: [],
            skipped: []
        };
        
        try {
            // Validate all numbers first
            const validNumbers = [];
            for (const number of phoneNumbers) {
                const validation = this.validatePhoneNumber(number);
                if (validation.valid) {
                    validNumbers.push(validation.normalized);
                } else {
                    results.failed.push({
                        number,
                        reason: validation.reason
                    });
                }
            }
            
            // Get current whitelist
            const currentWhitelist = await this.getOrganizationWhitelist(organizationId);
            
            // Filter out already whitelisted numbers
            const newNumbers = validNumbers.filter(num => {
                if (currentWhitelist.includes(num)) {
                    results.skipped.push(num);
                    return false;
                }
                return true;
            });
            
            if (newNumbers.length === 0) {
                return results;
            }
            
            // Update whitelist
            const updatedWhitelist = [...currentWhitelist, ...newNumbers];
            
            const { error } = await this.supabase
                .from('organizations')
                .update({ 
                    whitelisted_phones: updatedWhitelist,
                    updated_at: new Date().toISOString()
                })
                .eq('id', organizationId);
            
            if (error) {
                throw new Error(`Failed to update whitelist: ${error.message}`);
            }
            
            results.added = newNumbers;
            
            // Clear cache
            this.clearCache(organizationId);
            
            // Log the action
            await this.logWhitelistAction('bulk_update', newNumbers, organizationId, updatedBy);
            
            return results;
        } catch (error) {
            console.error('[PhoneWhitelistService] Bulk update error:', error.message);
            throw error;
        }
    }

    /**
     * Get organization by ID
     * @private
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Organization object
     */
    async getOrganization(organizationId) {
        const cacheKey = `org_${organizationId}`;
        if (this.isCacheValid(cacheKey)) {
            return this.whitelistCache.get(cacheKey).data;
        }
        
        const { data: org, error } = await this.supabase
            .from('organizations')
            .select('*')
            .eq('id', organizationId)
            .single();
        
        if (error) {
            console.error('[PhoneWhitelistService] Error fetching organization:', error.message);
            return null;
        }
        
        // Update cache
        this.whitelistCache.set(cacheKey, {
            data: org,
            timestamp: Date.now()
        });
        
        return org;
    }

    /**
     * Normalize a phone number
     * @private
     * @param {string} phoneNumber - Phone number to normalize
     * @returns {string} Normalized phone number
     */
    normalizePhoneNumber(phoneNumber) {
        if (!phoneNumber) return '';
        
        // Remove all non-digit characters except +
        let normalized = phoneNumber.replace(/[^\d+]/g, '');
        
        // Ensure E.164 format
        if (!normalized.startsWith('+')) {
            // Assume US number if no country code
            if (normalized.length === 10) {
                normalized = `+1${normalized}`;
            } else if (normalized.length === 11 && normalized.startsWith('1')) {
                normalized = `+${normalized}`;
            }
        }
        
        return normalized;
    }

    /**
     * Check if cache is valid
     * @private
     * @param {string} key - Cache key
     * @returns {boolean} True if cache is valid
     */
    isCacheValid(key) {
        const cached = this.whitelistCache.get(key);
        if (!cached) return false;
        
        return (Date.now() - cached.timestamp) < this.cacheExpiry;
    }

    /**
     * Clear cache for an organization
     * @private
     * @param {string} organizationId - Organization ID
     */
    clearCache(organizationId) {
        this.whitelistCache.delete(`whitelist_${organizationId}`);
        this.whitelistCache.delete(`org_${organizationId}`);
    }

    /**
     * Log whitelist action
     * @private
     * @param {string} action - Action type
     * @param {any} phoneNumbers - Phone number(s) affected
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User performing action
     */
    async logWhitelistAction(action, phoneNumbers, organizationId, userId) {
        try {
            await this.supabase
                .from('rbac_audit_logs')
                .insert({
                    id: crypto.randomUUID(),
                    organization_id: organizationId,
                    user_id: userId,
                    action: `whitelist_${action}`,
                    entity_type: 'phone_whitelist',
                    entity_id: organizationId,
                    details: {
                        action,
                        phoneNumbers: Array.isArray(phoneNumbers) ? phoneNumbers : [phoneNumbers],
                        timestamp: new Date().toISOString()
                    },
                    created_at: new Date().toISOString()
                });
        } catch (error) {
            console.error('[PhoneWhitelistService] Failed to log action:', error.message);
        }
    }
}

// Export singleton instance
export default new PhoneWhitelistService();
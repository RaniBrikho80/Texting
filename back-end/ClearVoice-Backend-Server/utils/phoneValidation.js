/**
 * Phone Number Validation Utility
 * 
 * Provides E.164 format validation and normalization for phone numbers
 * used in ClearVoice AI telephony system.
 * 
 * E.164 Format: +[country code][subscriber number]
 * Example: +14155552671 (US number)
 * 
 * Rules:
 * - Must start with +
 * - Must contain only digits after +
 * - Maximum 15 digits (including country code)
 * - Minimum 7 digits (for shortest valid international numbers)
 */

/**
 * Validates if a phone number is in valid E.164 format
 * @param {string} phoneNumber - Phone number to validate
 * @returns {boolean} - True if valid E.164 format
 */
export function isValidE164(phoneNumber) {
    if (!phoneNumber || typeof phoneNumber !== 'string') {
        return false;
    }
    
    // E.164 regex: + followed by 7-15 digits
    const e164Regex = /^\+[1-9]\d{6,14}$/;
    return e164Regex.test(phoneNumber);
}

/**
 * Normalizes a phone number to E.164 format
 * Handles common formats and converts them to E.164
 * 
 * @param {string} phoneNumber - Phone number in various formats
 * @param {string} defaultCountryCode - Default country code if not provided (e.g., '1' for US)
 * @returns {{success: boolean, phoneNumber?: string, error?: string}} - Normalized phone number or error
 */
export function normalizeToE164(phoneNumber, defaultCountryCode = '1') {
    if (!phoneNumber || typeof phoneNumber !== 'string') {
        return { success: false, error: 'Phone number is required' };
    }
    
    // Remove all whitespace, dashes, parentheses, and dots
    let cleaned = phoneNumber.replace(/[\s\-\(\)\.\[\]]/g, '');
    
    // If already in E.164 format, validate and return
    if (cleaned.startsWith('+')) {
        if (isValidE164(cleaned)) {
            return { success: true, phoneNumber: cleaned };
        } else {
            return { 
                success: false, 
                error: 'Invalid E.164 format. Must be +[country code][number] with 7-15 total digits' 
            };
        }
    }
    
    // Handle numbers without country code
    // Remove leading 1 if present (US/Canada convention)
    if (cleaned.startsWith('1') && cleaned.length === 11) {
        cleaned = cleaned.substring(1);
    }
    
    // Add country code
    const withCountryCode = `+${defaultCountryCode}${cleaned}`;
    
    // Validate the result
    if (isValidE164(withCountryCode)) {
        return { success: true, phoneNumber: withCountryCode };
    } else {
        return { 
            success: false, 
            error: `Could not normalize to E.164 format. Resulted in: ${withCountryCode}. Must have 7-15 digits total.` 
        };
    }
}

/**
 * Validates and normalizes a phone number for Twilio usage
 * This is the main function to use when validating phone numbers for campaigns
 * 
 * @param {string} phoneNumber - Phone number to validate
 * @param {string} fieldName - Name of the field (for error messages)
 * @param {string} defaultCountryCode - Default country code (default: '1' for US)
 * @returns {{valid: boolean, phoneNumber?: string, error?: string}} - Validation result
 */
export function validatePhoneNumber(phoneNumber, fieldName = 'Phone number', defaultCountryCode = '1') {
    if (!phoneNumber) {
        return { 
            valid: false, 
            error: `${fieldName} is required` 
        };
    }
    
    // Attempt normalization
    const result = normalizeToE164(phoneNumber, defaultCountryCode);
    
    if (result.success) {
        return { 
            valid: true, 
            phoneNumber: result.phoneNumber 
        };
    } else {
        return { 
            valid: false, 
            error: `${fieldName}: ${result.error}` 
        };
    }
}

/**
 * Validates a phone number and throws an error if invalid
 * Useful for synchronous validation in API endpoints
 * 
 * @param {string} phoneNumber - Phone number to validate
 * @param {string} fieldName - Name of the field (for error messages)
 * @param {string} defaultCountryCode - Default country code (default: '1' for US)
 * @returns {string} - Normalized E.164 phone number
 * @throws {Error} - If phone number is invalid
 */
export function validatePhoneNumberOrThrow(phoneNumber, fieldName = 'Phone number', defaultCountryCode = '1') {
    const result = validatePhoneNumber(phoneNumber, fieldName, defaultCountryCode);
    
    if (!result.valid) {
        throw new Error(result.error);
    }
    
    return result.phoneNumber;
}

/**
 * Batch validates multiple phone numbers
 * @param {string[]} phoneNumbers - Array of phone numbers to validate
 * @param {string} defaultCountryCode - Default country code (default: '1' for US)
 * @returns {{valid: string[], invalid: Array<{phoneNumber: string, error: string}>}} - Validation results
 */
export function batchValidatePhoneNumbers(phoneNumbers, defaultCountryCode = '1') {
    const valid = [];
    const invalid = [];
    
    for (const phoneNumber of phoneNumbers) {
        const result = normalizeToE164(phoneNumber, defaultCountryCode);
        
        if (result.success) {
            valid.push(result.phoneNumber);
        } else {
            invalid.push({
                phoneNumber,
                error: result.error
            });
        }
    }
    
    return { valid, invalid };
}

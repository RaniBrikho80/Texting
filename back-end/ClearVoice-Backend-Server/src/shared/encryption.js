import crypto from 'crypto';
import { logError, logDebug, logWarn } from './logger.js';

// Lazy evaluation - get the key only when needed, not at module load time
const getEncryptionKey = () => process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY;
const getOAuthEncryptionKey = () => process.env.OAUTH_ENCRYPTION_KEY;

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // GCM recommended IV length is 12 bytes (96 bits)
const AUTH_TAG_LENGTH_BYTES = 16; // GCM produces a 16-byte auth tag by default
const SALT_LENGTH = 32; // For OAuth key derivation
const KEY_LENGTH = 32; // 256 bits

export function encrypt(text) {
  if (!text) return null;
  const ENCRYPTION_KEY_HEX = getEncryptionKey();
  if (!ENCRYPTION_KEY_HEX || ENCRYPTION_KEY_HEX.length !== 64) {
    console.warn('Encryption skipped: TWILIO_CREDENTIALS_ENCRYPTION_KEY is not properly configured.');
    return text; // Fallback: store plaintext (NOT RECOMMENDED FOR PRODUCTION)
  }
  try {
    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY_HEX, 'hex'), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    // Store as iv:authtag:encrypteddata
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    console.error('Encryption failed:', error);
    return null; // Or throw error, depending on desired handling
  }
}

export function decrypt(encryptedText) {
  if (!encryptedText) return null;
  const ENCRYPTION_KEY_HEX = getEncryptionKey();
  if (!ENCRYPTION_KEY_HEX || ENCRYPTION_KEY_HEX.length !== 64) {
    console.warn('Decryption skipped: TWILIO_CREDENTIALS_ENCRYPTION_KEY is not properly configured.');
    return encryptedText; // Fallback: return as is (if it was stored plaintext)
  }
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      console.error('Decryption failed: Invalid encrypted text format. Expected iv:authTag:data');
      return encryptedText; // Return original if format is wrong (likely unencrypted)
    }
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encryptedData = parts[2];
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY_HEX, 'hex'), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Decryption failed:', error);
    // If decryption fails, it might be because the data was not encrypted or used a different key/format.
    // Returning the original encryptedText might be a fallback if it could be plaintext.
    // However, for sensitive data, failing explicitly might be safer.
    return null; // Or throw error
  }
}

// =============================================================================
// OAuth Token Encryption Service
// Provides secure encryption/decryption for OAuth tokens (access_token, refresh_token)
// Uses stronger key derivation with PBKDF2 and salt
// =============================================================================

/**
 * Derives a key from the OAuth master key using PBKDF2
 * @param {Buffer} salt - Salt for key derivation
 * @returns {Buffer} Derived key
 */
function deriveOAuthKey(salt) {
    const masterKey = getOAuthEncryptionKey();
    if (!masterKey) {
        throw new Error('OAUTH_ENCRYPTION_KEY environment variable is required');
    }
    if (masterKey.length < 32) {
        throw new Error('OAUTH_ENCRYPTION_KEY must be at least 32 characters for security');
    }
    return crypto.pbkdf2Sync(masterKey, salt, 100000, KEY_LENGTH, 'sha256');
}

/**
 * Encrypts OAuth tokens with strong encryption
 * @param {string} text - Plain text to encrypt
 * @returns {string} Base64 encoded encrypted data with salt, iv, and auth tag
 */
export function encryptOAuthToken(text) {
    if (!text) return null;
    
    // Validate encryption key - fail fast
    const oauthKey = getOAuthEncryptionKey();
    if (!oauthKey) {
        logError('OAUTH_ENCRYPTION', 'OAUTH_ENCRYPTION_KEY not configured - cannot store OAuth tokens securely');
        throw new Error('OAUTH_ENCRYPTION_KEY must be configured to store OAuth tokens');
    }
    
    if (oauthKey.length < 32) {
        logError('OAUTH_ENCRYPTION', 'OAUTH_ENCRYPTION_KEY too short - must be at least 32 characters');
        throw new Error('OAUTH_ENCRYPTION_KEY must be at least 32 characters for security');
    }
    
    try {
        // Generate random salt and IV
        const salt = crypto.randomBytes(SALT_LENGTH);
        const iv = crypto.randomBytes(IV_LENGTH_BYTES);
        
        // Derive key from master key and salt
        const key = deriveOAuthKey(salt);
        
        // Create cipher
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
        
        // Encrypt the text
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        // Get the authentication tag
        const authTag = cipher.getAuthTag();
        
        // Combine salt + iv + tag + encrypted data
        const combined = Buffer.concat([
            salt,
            iv, 
            authTag,
            Buffer.from(encrypted, 'hex')
        ]);
        
        // Return base64 encoded result
        return combined.toString('base64');
        
    } catch (error) {
        logError('OAUTH_ENCRYPTION', 'Error encrypting OAuth token:', error);
        // Propagate the error instead of returning null - fail fast
        throw new Error(`Failed to encrypt OAuth token: ${error.message}`);
    }
}

/**
 * Decrypts OAuth tokens
 * @param {string} encryptedData - Base64 encoded encrypted data
 * @returns {string} Decrypted plain text
 */
export function decryptOAuthToken(encryptedData) {
    if (!encryptedData) return null;
    
    // Validate encryption key OUTSIDE try-catch to ensure fail-fast behavior
    const oauthKey = getOAuthEncryptionKey();
    if (!oauthKey) {
        logError('OAUTH_ENCRYPTION', 'OAUTH_ENCRYPTION_KEY not configured - cannot decrypt OAuth tokens');
        throw new Error('OAUTH_ENCRYPTION_KEY must be configured to decrypt OAuth tokens');
    }
    
    if (oauthKey.length < 32) {
        logError('OAUTH_ENCRYPTION', 'OAUTH_ENCRYPTION_KEY too short - must be at least 32 characters');
        throw new Error('OAUTH_ENCRYPTION_KEY must be at least 32 characters for security');
    }
    
    // Check if data looks encrypted (base64 format) - with valid key only
    if (!isValidBase64(encryptedData)) {
        logWarn('OAUTH_ENCRYPTION', 'Data does not appear to be encrypted - this may be legacy plaintext data');
        // For migration compatibility, allow plaintext data to pass through ONLY when key is properly configured
        // TODO: Remove this fallback after migration period
        return encryptedData; 
    }
    
    try {
        
        // Decode from base64
        const combined = Buffer.from(encryptedData, 'base64');
        
        // Minimum length check
        const minLength = SALT_LENGTH + IV_LENGTH_BYTES + AUTH_TAG_LENGTH_BYTES;
        if (combined.length < minLength) {
            logDebug('OAUTH_ENCRYPTION', 'Data too short to be encrypted, returning as-is');
            return encryptedData; // Assume plaintext
        }
        
        // Extract components
        const salt = combined.slice(0, SALT_LENGTH);
        const iv = combined.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH_BYTES);
        const authTag = combined.slice(SALT_LENGTH + IV_LENGTH_BYTES, SALT_LENGTH + IV_LENGTH_BYTES + AUTH_TAG_LENGTH_BYTES);
        const encrypted = combined.slice(SALT_LENGTH + IV_LENGTH_BYTES + AUTH_TAG_LENGTH_BYTES);
        
        // Derive the same key
        const key = deriveOAuthKey(salt);
        
        // Create decipher
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);
        
        // Decrypt
        let decrypted = decipher.update(encrypted, null, 'utf8');
        decrypted += decipher.final('utf8');
        
        return decrypted;
        
    } catch (error) {
        logError('OAUTH_ENCRYPTION', 'Error decrypting OAuth token - data may be corrupted or tampered with:', error);
        // Fail hard on decryption errors - don't assume plaintext for security
        throw new Error('Failed to decrypt OAuth token - data may be corrupted or key may be incorrect');
    }
}

/**
 * Encrypts OAuth token data for storage
 * @param {Object} tokenData - Object containing access_token, refresh_token, etc.
 * @returns {Object} Object with encrypted tokens
 */
export function encryptOAuthTokens(tokenData) {
    try {
        const encrypted = {};
        
        if (tokenData.access_token) {
            encrypted.access_token = encryptOAuthToken(tokenData.access_token);
        }
        
        if (tokenData.refresh_token) {
            encrypted.refresh_token = encryptOAuthToken(tokenData.refresh_token);
        }
        
        // Copy other non-sensitive fields as-is
        Object.keys(tokenData).forEach(key => {
            if (key !== 'access_token' && key !== 'refresh_token') {
                encrypted[key] = tokenData[key];
            }
        });
        
        logDebug('OAUTH_ENCRYPTION', 'OAuth tokens encrypted successfully');
        return encrypted;
        
    } catch (error) {
        logError('OAUTH_ENCRYPTION', 'Error encrypting OAuth tokens:', error);
        throw error;
    }
}

/**
 * Decrypts OAuth token data for use
 * @param {Object} encryptedTokenData - Object containing encrypted tokens
 * @returns {Object} Object with decrypted tokens
 */
export function decryptOAuthTokens(encryptedTokenData) {
    try {
        const decrypted = {};
        
        if (encryptedTokenData.access_token) {
            decrypted.access_token = decryptOAuthToken(encryptedTokenData.access_token);
        }
        
        if (encryptedTokenData.refresh_token) {
            decrypted.refresh_token = decryptOAuthToken(encryptedTokenData.refresh_token);
        }
        
        // Copy other non-sensitive fields as-is
        Object.keys(encryptedTokenData).forEach(key => {
            if (key !== 'access_token' && key !== 'refresh_token') {
                decrypted[key] = encryptedTokenData[key];
            }
        });
        
        logDebug('OAUTH_ENCRYPTION', 'OAuth tokens decrypted successfully');
        return decrypted;
        
    } catch (error) {
        logError('OAUTH_ENCRYPTION', 'Error decrypting OAuth tokens:', error);
        throw error;
    }
}

/**
 * Generates a secure random OAuth encryption key for new installations
 * @returns {string} Random base64 OAuth encryption key
 */
export function generateOAuthEncryptionKey() {
    return crypto.randomBytes(64).toString('base64');
}

/**
 * Checks if a string is valid base64 (indicates encrypted data)
 * @param {string} str - String to check
 * @returns {boolean} True if valid base64
 */
function isValidBase64(str) {
    try {
        if (!str || typeof str !== 'string') return false;
        // In Node.js, use Buffer instead of btoa/atob
        return Buffer.from(str, 'base64').toString('base64') === str;
    } catch (err) {
        return false;
    }
}
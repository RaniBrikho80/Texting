import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
import { decrypt } from '../../../shared/encryption.js';
import DIDService from './DIDService.js';
import { BillingService } from '../../billing/services/BillingService.js';
import AuditService from '../../organizations/services/AuditService.js';
import DIDCallLimitService from './DIDCallLimitService.js';
import CampaignLogger from '../../../../utils/CampaignLogger.js';
import { DISABLE_DID_LOOKUP_LOGS } from '../../../shared/logging-config.js';

// Supabase configuration - Use SERVICE_ROLE_KEY for backend operations to bypass RLS
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
// Validate required environment variables
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);  // Export the client

// Twilio configuration
// const DEFAULT_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER; // Removed global default
const MASTER_TWILIO_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID; // Corrected name
const MASTER_TWILIO_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;  // Corrected name

// Import twilio client
import twilio from 'twilio';

// Function to get a Twilio client for a specific organization's subaccount

export async function getTwilioClientForOrganization(organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required to get Twilio client for subaccount.');
    }
    const { data: orgCredentials, error: credError } = await supabase
        .from('organizations')
        .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
        .eq('id', organization_id)
        .single();

    if (credError || !orgCredentials || !orgCredentials.twilio_account_sid) {
        console.error(`Error fetching Twilio credentials for organization ${organization_id}:`, credError || 'Credentials not found');
        throw new Error(`Twilio credentials not configured for organization ${organization_id}.`);
    }

    // Prefer API Key/Secret if present (decrypt if needed)
    if (orgCredentials.twilio_api_key && orgCredentials.twilio_api_secret) {
        let decryptedApiSecret = orgCredentials.twilio_api_secret;
        if (typeof decrypt === 'function') {
            try {
                decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
            } catch (e) {
                console.error(`Failed to decrypt Twilio API secret for org ${organization_id}:`, e);
                throw new Error('Failed to decrypt Twilio API secret.');
            }
        }
        return twilio(
            orgCredentials.twilio_api_key,
            decryptedApiSecret,
            { accountSid: orgCredentials.twilio_account_sid }
        );
    }

    // Fallback to Auth Token (legacy, decrypt if needed)
    if (orgCredentials.twilio_auth_token) {
        let decryptedAuthToken = orgCredentials.twilio_auth_token;
        if (typeof decrypt === 'function') {
            try {
                decryptedAuthToken = decrypt(orgCredentials.twilio_auth_token);
            } catch (e) {
                console.error(`Failed to decrypt Twilio Auth Token for org ${organization_id}:`, e);
                throw new Error('Failed to decrypt Twilio Auth Token.');
            }
        }
        return twilio(orgCredentials.twilio_account_sid, decryptedAuthToken);
    }

    throw new Error(`No valid Twilio credentials found for organization ${organization_id}.`);
}

// The global twilioClient might be for master account operations or could be removed if all ops are subaccount based.
// For now, let's assume it might still be used for non-org-specific Twilio tasks.
let masterTwilioClient = null;

// Only initialize Twilio client if credentials are available (for production)
if (MASTER_TWILIO_ACCOUNT_SID && MASTER_TWILIO_AUTH_TOKEN) {
    try {
        masterTwilioClient = twilio(MASTER_TWILIO_ACCOUNT_SID, MASTER_TWILIO_AUTH_TOKEN);
        console.log('[Twilio] Master client initialized successfully');
    } catch (error) {
        console.warn('[Twilio] Failed to initialize master client:', error.message);
    }
} else {
    console.warn('[Twilio] Master credentials not configured. Twilio functionality will be limited in development mode.');
}

// Initialize service instances
const didService = new DIDService(supabase);
const billingService = new BillingService(supabase);
const auditService = new AuditService(supabase);


// Add area code fallback mapping
// For area codes where we don't have DIDs, specify alternative area codes to use
const areaCodeFallbackMap = {
    // Connecticut area codes
    '203': '860', // Connecticut: 203 -> 860
    '475': '860', // Connecticut: 475 -> 860
    '959': '860', // Connecticut: 959 -> 860
    // Add more mappings as needed
};

// Add ANSI color codes
const colors = {
    red: '\x1b[31m',
    green: '\x1b[32m',
    reset: '\x1b[0m'
};

// Function to configure DID with TwiML App
async function configureDIDWithTwiMLApp(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to configure DID with TwiML App');
        }
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);

        // Fetch the org's TwiML App SID
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('twiml_app_sid')
            .eq('id', organization_id)
            .single();

        if (orgError || !orgData || !orgData.twiml_app_sid) {
            console.error(`Error fetching org TwiML App SID for org ${organization_id}:`, orgError || 'Not found');
            throw new Error(`Organization TwiML App SID not found for org ${organization_id}.`);
        }
        const orgTwimlAppSid = orgData.twiml_app_sid;

        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 1
        });

        if (numbers.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`DID ${phoneNumber} not found in Twilio subaccount for org ${organization_id} during TwiML app configuration.`);
            }
            return false;
        }

        // Update the phone number to use the org's TwiML App
        await orgTwilioClient.incomingPhoneNumbers(numbers[0].sid).update({
            voiceApplicationSid: orgTwimlAppSid
        });
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully configured DID ${phoneNumber} for org ${organization_id} with TwiML App ${orgTwimlAppSid}.`);
        }
        return true;
    } catch (error) {
        console.error(`Error configuring DID ${phoneNumber} for org ${organization_id}:`, error.message);
        return false;
    }
}

// Function to verify if an organization owns a DID in their Twilio subaccount
async function verifyTwilioDIDOwnership(phoneNumber, organization_id) {
    if (!organization_id) {
        console.error('verifyTwilioDIDOwnership: organization_id is required.');
        return false;
    }

    // Check cache first for high-speed dialing performance
    const cacheKey = getCacheKey('twilio_ownership', organization_id, phoneNumber);
    const cachedResult = getCacheEntry(twilioOwnershipCache, cacheKey, TWILIO_OWNERSHIP_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    try {
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
        // Debug: print the phone number being checked
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`[verifyTwilioDIDOwnership] Checking DID ownership for org ${organization_id}, phoneNumber: "${phoneNumber}"`);
        }
        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 5 // Get up to 5 for debug
        });
        // Debug: print the numbers returned
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`[verifyTwilioDIDOwnership] Numbers returned from Twilio for org ${organization_id}:`, numbers.map(n => n.phoneNumber));
        }
        const isOwned = numbers.length > 0;
        
        // Cache the result for future fast lookups
        setCacheEntry(twilioOwnershipCache, cacheKey, isOwned, TWILIO_OWNERSHIP_CACHE_TTL);
        
        return isOwned;
    } catch (error) {
        console.error(`Error verifying DID ownership for org ${organization_id}, number ${phoneNumber}:`, error.message);
        // If error is due to invalid credentials for the subaccount, this will also return false.
        return false;
    }
}

// Remove initialDIDs array and replace with Supabase query functions
async function getDIDByAreaCode(areaCode, organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }
    const { data, error } = await supabase
        .from('phone_numbers')
        .select('phone_number')
        .eq('area_code', areaCode)
        .eq('is_active', true)
        .eq('organization_id', organization_id)
        .limit(1);

    if (error) {
        console.error('Error fetching DID from Supabase:', error);
        return null;
    }

    return data && data.length > 0 ? data[0].phone_number : null;
}

// New function to get all DIDs for an area code (for call limit cycling)
async function getAllDIDsByAreaCode(areaCode, organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }

    // Check cache first for high-speed dialing performance
    const cacheKey = getCacheKey('available_dids', organization_id, areaCode);
    const cachedResult = getCacheEntry(didAvailabilityCache, cacheKey, DID_AVAILABILITY_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    const { data, error } = await supabase
        .from('phone_numbers')
        .select('phone_number')
        .eq('area_code', areaCode)
        .eq('is_active', true)
        .eq('organization_id', organization_id)
        .order('phone_number');

    if (error) {
        console.error('Error fetching DIDs from Supabase:', error);
        return [];
    }

    const dids = data ? data.map(row => row.phone_number) : [];
    
    // Cache the result for future fast lookups
    setCacheEntry(didAvailabilityCache, cacheKey, dids, DID_AVAILABILITY_CACHE_TTL);
    
    return dids;
}

// Performance caches for high-speed dialing (3 calls/second requirement)
const didRotationCache = new Map();
const twilioOwnershipCache = new Map(); // Cache Twilio ownership verification
const didAvailabilityCache = new Map(); // Cache available DIDs per area code
const callLimitCache = new Map(); // Cache call limit checks

const DID_ROTATION_RESET_INTERVAL = 60 * 60 * 1000; // Reset rotation every hour
const TWILIO_OWNERSHIP_CACHE_TTL = 60 * 60 * 1000; // Cache Twilio ownership for 1 hour
const DID_AVAILABILITY_CACHE_TTL = 5 * 60 * 1000; // Cache available DIDs for 5 minutes
const CALL_LIMIT_CACHE_TTL = 30 * 1000; // Cache call limits for 30 seconds

// Performance cache helper functions
function getCacheKey(prefix, organization_id, ...args) {
    return `${prefix}:${organization_id}:${args.join(':')}`;
}

function isValidCacheEntry(entry, ttl) {
    return entry && (Date.now() - entry.timestamp) < ttl;
}

function setCacheEntry(cache, key, value, ttl = null) {
    cache.set(key, {
        value,
        timestamp: Date.now(),
        ttl: ttl || 0
    });
}

function getCacheEntry(cache, key, ttl) {
    const entry = cache.get(key);
    if (isValidCacheEntry(entry, ttl)) {
        return entry.value;
    }
    return null;
}

// Cache invalidation functions for manual cache management
function clearTwilioOwnershipCache(organization_id = null, phoneNumber = null) {
    if (organization_id && phoneNumber) {
        // Clear specific entry
        const cacheKey = getCacheKey('twilio_ownership', organization_id, phoneNumber);
        twilioOwnershipCache.delete(cacheKey);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared Twilio ownership cache for org ${organization_id}, phone ${phoneNumber}`);
        }
    } else if (organization_id) {
        // Clear all entries for organization
        for (const [key] of twilioOwnershipCache) {
            if (key.startsWith(`twilio_ownership:${organization_id}:`)) {
                twilioOwnershipCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all Twilio ownership cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        twilioOwnershipCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire Twilio ownership cache');
        }
    }
}

function clearDIDAvailabilityCache(organization_id = null, areaCode = null) {
    if (organization_id && areaCode) {
        // Clear specific entry
        const cacheKey = getCacheKey('available_dids', organization_id, areaCode);
        didAvailabilityCache.delete(cacheKey);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared DID availability cache for org ${organization_id}, area code ${areaCode}`);
        }
    } else if (organization_id) {
        // Clear all entries for organization
        for (const [key] of didAvailabilityCache) {
            if (key.startsWith(`available_dids:${organization_id}:`)) {
                didAvailabilityCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all DID availability cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        didAvailabilityCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire DID availability cache');
        }
    }
}

function clearCallLimitCache(organization_id = null) {
    if (organization_id) {
        // Clear all entries for organization
        for (const [key] of callLimitCache) {
            if (key.startsWith(`call_count:${organization_id}:`)) {
                callLimitCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all call limit cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        callLimitCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire call limit cache');
        }
    }
}

function clearAllDIDCaches(organization_id = null) {
    clearTwilioOwnershipCache(organization_id);
    clearDIDAvailabilityCache(organization_id);
    clearCallLimitCache(organization_id);
    if (!DISABLE_DID_LOOKUP_LOGS) {
        console.log(`Cleared all DID caches${organization_id ? ` for org ${organization_id}` : ''}`);
    }
}

// Performance monitoring function
function getDIDCacheStats() {
    return {
        twilioOwnershipCache: {
            size: twilioOwnershipCache.size,
            entries: Array.from(twilioOwnershipCache.keys())
        },
        didAvailabilityCache: {
            size: didAvailabilityCache.size,
            entries: Array.from(didAvailabilityCache.keys())
        },
        callLimitCache: {
            size: callLimitCache.size,
            entries: Array.from(callLimitCache.keys())
        }
    };
}

// Debug function to get rotation state for monitoring
export function getDIDRotationState(areaCode, organization_id) {
    const rotationKey = `${areaCode}:${organization_id}`;
    const state = didRotationCache.get(rotationKey);
    if (!state) return null;
    
    return {
        lastUsedIndex: state.lastUsedIndex,
        availableDIDs: state.availableDIDs,
        usageCount: Object.fromEntries(state.usageCount),
        lastUsedTimes: Object.fromEntries(state.lastUsedTimes || new Map()),
        lastReset: new Date(state.lastReset).toISOString()
    };
}

// Debug function to reset rotation state (for testing)
export function resetDIDRotationState(areaCode, organization_id) {
    const rotationKey = `${areaCode}:${organization_id}`;
    didRotationCache.delete(rotationKey);
    if (!DISABLE_DID_LOOKUP_LOGS) {
        console.log(`Reset DID rotation state for area code ${areaCode}, org ${organization_id}`);
    }
}

// HIGH-PERFORMANCE: Function to find an available DID with optimized caching and bulk operations
async function getAvailableDIDByAreaCode(areaCode, organization_id, suppressLogs = false) {
    const startTime = Date.now();
    
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }

    try {
        // Try high-performance DID selection first using the optimized service
        const optimalResult = await didCallLimitService.selectOptimalDIDForAreaCode(organization_id, areaCode);
        
        if (optimalResult) {
            const duration = Date.now() - startTime;
            if (!suppressLogs) {
                CampaignLogger.logDIDSelection(
                    `⚡ Fast DID selected: ${optimalResult.didNumber} for area ${areaCode} (${duration}ms, ${optimalResult.isMatchingAreaCode ? 'exact match' : 'fallback'})`
                );
            }
            
            // Update rotation tracking for consistency
            updateRotationState(areaCode, organization_id, optimalResult.didNumber);
            
            return optimalResult.didNumber;
        }

        // Fallback to original logic with optimizations
        return await getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs);
        
    } catch (error) {
        const duration = Date.now() - startTime;
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`High-performance DID selection failed (${duration}ms), using fallback: ${error.message}`);
        
        // Fallback to original logic
        return await getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs);
    }
}

// Optimized fallback function (refactored original logic with performance improvements)
async function getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs = false) {
    const startTime = Date.now();
    
    const allDIDs = await getAllDIDsByAreaCode(areaCode, organization_id);
    if (!allDIDs || allDIDs.length === 0) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`No DIDs found for area code ${areaCode} in organization ${organization_id}`);
        return null;
    }

    if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`Found ${allDIDs.length} DID(s) for area code ${areaCode}: ${allDIDs.join(', ')}`);

    // Get rotation state for this area code + organization
    const rotationKey = `${areaCode}:${organization_id}`;
    let rotationState = didRotationCache.get(rotationKey);
    
    // Initialize or reset rotation state if needed
    if (!rotationState || (Date.now() - rotationState.lastReset) > DID_ROTATION_RESET_INTERVAL) {
        rotationState = {
            lastUsedIndex: -1,
            usageCount: new Map(),
            lastUsedTimes: new Map(),
            lastReset: Date.now(),
            availableDIDs: [...allDIDs]
        };
        didRotationCache.set(rotationKey, rotationState);
    }

    // HIGH-PERFORMANCE: Use bulk operations instead of sequential checks
    let availableDIDs = [];
    let didCallCounts = new Map();

    try {
        // Bulk check availability using optimized service
        const bulkResults = await didCallLimitService.bulkCheckDIDsAvailability(allDIDs, organization_id);
        
        // Process bulk results
        const availableSet = new Set(bulkResults.map(r => r.did_number));
        
        // Parallel verification of Twilio ownership for available DIDs only
        const verificationPromises = allDIDs
            .filter(did => availableSet.has(did))
            .map(async (did) => {
                try {
                    const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                    return { did, isOwned };
                } catch (error) {
                    if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.warn(`Verification failed for ${did}: ${error.message}`);
                    return { did, isOwned: false };
                }
            });

        const verificationResults = await Promise.all(verificationPromises);
        
        // Build final available DIDs list with call counts
        for (const { did, isOwned } of verificationResults) {
            if (isOwned) {
                const bulkResult = bulkResults.find(r => r.did_number === did);
                if (bulkResult) {
                    didCallCounts.set(did, bulkResult.current_calls || 0);
                    availableDIDs.push(did);
                }
            }
        }
        
    } catch (bulkError) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.warn(`Bulk operations failed, using sequential fallback: ${bulkError.message}`);
        
        // Fallback to sequential processing
        for (const did of allDIDs) {
            try {
                if (await verifyTwilioDIDOwnership(did, organization_id)) {
                    if (!didCallLimitTablesExist || await canDIDMakeCall(did, organization_id, true)) {
                        const callCount = await getCurrentDIDCallCount(did, organization_id);
                        didCallCounts.set(did, callCount);
                        availableDIDs.push(did);
                    }
                }
            } catch (error) {
                if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`Error checking DID ${did}: ${error.message}`);
                continue;
            }
        }
    }

    if (availableDIDs.length === 0) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code ${areaCode} - all ${allDIDs.length} DID(s) have reached daily limits or are not in Twilio`);
        return null;
    }

    // Sort available DIDs by call count (ascending) to prefer least used DIDs
    availableDIDs.sort((a, b) => {
        const countA = didCallCounts.get(a) || 0;
        const countB = didCallCounts.get(b) || 0;
        return countA - countB;
    });

    // Update rotation state with current available DIDs
    rotationState.availableDIDs = [...availableDIDs];

    // Implement high-performance round-robin rotation
    let selectedDID;
    let rotationIndex;

    if (availableDIDs.length === 1) {
        selectedDID = availableDIDs[0];
        rotationIndex = 0;
    } else {
        // Multiple DIDs available - use optimized round-robin with load balancing
        const currentTime = Date.now();
        
        // Get the next DID in rotation
        let nextIndex = (rotationState.lastUsedIndex + 1) % availableDIDs.length;
        let candidateDID = availableDIDs[nextIndex];
        
        // Check if we used this DID very recently (within last 30 seconds) and have alternatives
        const lastUsedTime = rotationState.lastUsedTimes?.get(candidateDID) || 0;
        const timeSinceLastUse = currentTime - lastUsedTime;
        const MIN_REUSE_INTERVAL = 30 * 1000; // 30 seconds minimum between reusing same DID
        
        if (timeSinceLastUse < MIN_REUSE_INTERVAL && availableDIDs.length > 1) {
            // Find next available DID that hasn't been used recently
            let attempts = 0;
            while (attempts < availableDIDs.length) {
                nextIndex = (nextIndex + 1) % availableDIDs.length;
                candidateDID = availableDIDs[nextIndex];
                const candidateLastUsed = rotationState.lastUsedTimes?.get(candidateDID) || 0;
                if ((currentTime - candidateLastUsed) >= MIN_REUSE_INTERVAL) {
                    break;
                }
                attempts++;
            }
        }
        
        selectedDID = candidateDID;
        rotationIndex = nextIndex;
    }

    // Update rotation state efficiently
    rotationState.lastUsedIndex = rotationIndex;
    if (!rotationState.lastUsedTimes) {
        rotationState.lastUsedTimes = new Map();
    }
    rotationState.lastUsedTimes.set(selectedDID, Date.now());

    // Update usage count for analytics
    const currentUsage = rotationState.usageCount.get(selectedDID) || 0;
    rotationState.usageCount.set(selectedDID, currentUsage + 1);

    // Save updated rotation state
    didRotationCache.set(rotationKey, rotationState);

    const callCount = didCallCounts.get(selectedDID) || 0;
    const duration = Date.now() - startTime;

    if (!suppressLogs) {
        CampaignLogger.logDIDSelection(
            `Selected DID ${selectedDID} for area code ${areaCode} (${callCount} calls today, ${availableDIDs.length} available, rotation index: ${rotationIndex}, ${duration}ms)`
        );
    }

    return selectedDID;
}

// HIGH-PERFORMANCE: Helper function to update rotation state efficiently
function updateRotationState(areaCode, organization_id, selectedDID) {
    const rotationKey = `${areaCode}:${organization_id}`;
    let rotationState = didRotationCache.get(rotationKey);
    
    if (!rotationState) {
        rotationState = {
            lastUsedIndex: 0,
            usageCount: new Map(),
            lastUsedTimes: new Map(),
            lastReset: Date.now(),
            availableDIDs: [selectedDID]
        };
    }
    
    // Update last used time and usage count
    rotationState.lastUsedTimes.set(selectedDID, Date.now());
    const currentUsage = rotationState.usageCount.get(selectedDID) || 0;
    rotationState.usageCount.set(selectedDID, currentUsage + 1);
    
    // Update index if this DID is in the available list
    const index = rotationState.availableDIDs.indexOf(selectedDID);
    if (index !== -1) {
        rotationState.lastUsedIndex = index;
    }
    
    didRotationCache.set(rotationKey, rotationState);
}

// HIGH-PERFORMANCE: Batch Twilio ownership verification
async function batchVerifyTwilioDIDOwnership(didNumbers, organization_id) {
    try {
        // Check cache first for all DIDs
        const cacheResults = new Map();
        const uncachedDIDs = [];
        
        for (const did of didNumbers) {
            const cacheKey = getCacheKey('twilio_ownership', organization_id, did);
            const cachedResult = getCacheEntry(twilioOwnershipCache, cacheKey, TWILIO_OWNERSHIP_CACHE_TTL);
            
            if (cachedResult !== null) {
                cacheResults.set(did, cachedResult);
            } else {
                uncachedDIDs.push(did);
            }
        }
        
        // If all are cached, return immediately
        if (uncachedDIDs.length === 0) {
            return cacheResults;
        }
        
        // Batch verify uncached DIDs with Twilio
        const verificationPromises = uncachedDIDs.map(async (did) => {
            try {
                const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                const cacheKey = getCacheKey('twilio_ownership', organization_id, did);
                setCacheEntry(twilioOwnershipCache, cacheKey, isOwned, TWILIO_OWNERSHIP_CACHE_TTL);
                return { did, isOwned };
            } catch (error) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.warn(`Twilio verification failed for ${did}: ${error.message}`);
                }
                return { did, isOwned: false };
            }
        });
        
        const verificationResults = await Promise.all(verificationPromises);
        
        // Combine cached and verified results
        const finalResults = new Map(cacheResults);
        for (const { did, isOwned } of verificationResults) {
            finalResults.set(did, isOwned);
        }
        
        return finalResults;
        
    } catch (error) {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.error('Batch Twilio verification failed:', error);
        }
        // Fallback to individual verification
        const results = new Map();
        for (const did of didNumbers) {
            try {
                const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                results.set(did, isOwned);
            } catch (err) {
                results.set(did, false);
            }
        }
        return results;
    }
}

// Helper function to get current call count for a DID
async function getCurrentDIDCallCount(didNumber, organization_id) {
    // Check cache first for high-speed dialing performance
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = getCacheKey('call_count', organization_id, didNumber, today);
    const cachedResult = getCacheEntry(callLimitCache, cacheKey, CALL_LIMIT_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    try {
        if (!didCallLimitTablesExist) {
            setCacheEntry(callLimitCache, cacheKey, 0, CALL_LIMIT_CACHE_TTL);
            return 0;
        }

        // Get phone number ID
        const { data: phoneData, error: phoneError } = await supabase
            .from('phone_numbers')
            .select('id')
            .eq('phone_number', didNumber)
            .eq('organization_id', organization_id)
            .single();

        if (phoneError || !phoneData) {
            setCacheEntry(callLimitCache, cacheKey, 0, CALL_LIMIT_CACHE_TTL);
            return 0;
        }

        // Get current call count
        const { data: countData, error: countError } = await supabase
            .from('did_daily_call_tracking')
            .select('call_count')
            .eq('organization_id', organization_id)
            .eq('phone_number_id', phoneData.id)
            .eq('date', today)
            .single();

        const callCount = countError ? 0 : (countData?.call_count || 0);
        
        // Cache the result
        setCacheEntry(callLimitCache, cacheKey, callCount, CALL_LIMIT_CACHE_TTL);
        
        return callCount;
    } catch (error) {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.error(`Error getting call count for DID ${didNumber}:`, error);
        }
        return 0;
    }
}

// Function to get any active DID for a given organization
async function getAnyActiveDIDForOrg(organization_id) {
    if (!organization_id) {
        console.error(`${colors.red}Error: getAnyActiveDIDForOrg called without organization_id.${colors.reset}`);
        return null;
    }
    try {
        const { data, error } = await supabase
            .from('phone_numbers')
            .select('phone_number')
            .eq('organization_id', organization_id)
            .eq('is_active', true)
            .limit(1); // Get any one active DID

        if (error) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.error(`${colors.red}Error fetching any active DID for org ${organization_id} from Supabase: ${error.message}${colors.reset}`);
            }
            return null;
        }

        return data && data.length > 0 ? data[0].phone_number : null;
    } catch (e) {
        console.error(`${colors.red}Unexpected error in getAnyActiveDIDForOrg for org ${organization_id}: ${e.message}${colors.reset}`);
        return null;
    }
}

// Initialize DID call limit service
const didCallLimitService = new DIDCallLimitService(supabase);

// Check if DID call limit tables exist
let didCallLimitTablesExist = false;
async function checkDIDCallLimitTables() {
    try {
        const { data, error } = await supabase
            .from('did_daily_call_tracking')
            .select('id')
            .limit(1);
        
        didCallLimitTablesExist = !error;
        if (!didCallLimitTablesExist) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log('DID call limit tables not found, call limits disabled until migrations are run');
            }
        }
    } catch (e) {
        didCallLimitTablesExist = false;
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID call limit tables not found, call limits disabled until migrations are run');
        }
    }
}

// Initialize the check
checkDIDCallLimitTables();

// Cache for DID phone number IDs to reduce database lookups
const didPhoneIdCache = new Map();
const CACHE_EXPIRY = 5 * 60 * 1000; // 5 minutes

// Helper function to check if a DID can make calls (under daily limit)
async function canDIDMakeCall(didNumber, organization_id, suppressLogs = false) {
    try {
        // If call limit tables don't exist, allow all calls
        if (!didCallLimitTablesExist) {
            return true;
        }

        // Check cache first for phone number ID
        const cacheKey = `${didNumber}:${organization_id}`;
        const cached = didPhoneIdCache.get(cacheKey);
        let phoneData;

        if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY) {
            phoneData = cached.data;
        } else {
            // Get phone number ID for the DID
            const { data, error } = await supabase
                .from('phone_numbers')
                .select('id')
                .eq('phone_number', didNumber)
                .eq('organization_id', organization_id)
                .single();

            if (error || !data) {
                if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`Could not find phone number ID for DID ${didNumber} in organization ${organization_id}`);
                return true; // Allow call if we can't check (fail open)
            }

            phoneData = data;
            // Cache the result
            didPhoneIdCache.set(cacheKey, {
                data: phoneData,
                timestamp: Date.now()
            });
        }

        const canMakeCall = await didCallLimitService.canDIDMakeCall(organization_id, phoneData.id);
        if (!suppressLogs && !canMakeCall && !DISABLE_DID_LOOKUP_LOGS) {
            console.log(`DID ${didNumber} has reached daily call limit, skipping`);
        }
        return canMakeCall;
    } catch (error) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`Error checking DID call limit for ${didNumber}:`, error);
        return true; // Allow call on error (fail open)
    }
}

// Function to get a matching DID for a given phone number
async function getMatchingDID(toNumber, organization_id, suppressLogs = false) {
    // suppressLogs is not actively used but kept for signature compatibility
    try {
        if (!organization_id) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.error(`${colors.red}Error: getMatchingDID called without organization_id. Cannot perform organization-scoped DID lookup.${colors.reset}`);
            }
            return null;
        }

        const normalizedToNumber = toNumber.replace(/\D/g, '');
        const targetAreaCode = normalizedToNumber.startsWith('1') ?
            normalizedToNumber.substring(1, 4) :
            normalizedToNumber.substring(0, 3);

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n${colors.green}=== Local Presence DID Lookup ===${colors.reset}`);
            console.log(`Attempting to find DID for: ${toNumber} (Area Code: ${targetAreaCode}) for Organization ID: ${organization_id}`);
        }

        let didToReturn = null;
        let didSource = ""; // For logging how the DID was found

        // 1. Special handling for area code '586' (if applicable, or other specific DIDs)
        if (targetAreaCode === '586') {
            if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Special handling for area code 586, Org ID: ${organization_id}.`);
            const preferredDID = await getAvailableDIDByAreaCode('586', organization_id, suppressLogs);
            if (preferredDID) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using available DID for area code 586: ${preferredDID}`);
                didToReturn = preferredDID;
                didSource = "preferred 586";
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code 586 (all may have reached daily limits).`);
            }
        }

        // 2. Standard area code matching (now cycles through multiple DIDs)
        if (!didToReturn) {
            if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Looking for available DID matching area code ${targetAreaCode} for Org ID: ${organization_id}.`);
            const areaMatchDID = await getAvailableDIDByAreaCode(targetAreaCode, organization_id, suppressLogs);
            if (areaMatchDID) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using available DID matching area code ${targetAreaCode}: ${areaMatchDID}`);
                didToReturn = areaMatchDID;
                didSource = `area code match (${targetAreaCode})`;
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code ${targetAreaCode} (all may have reached daily limits).`);
            }
        }

        // 3. Fallback area code mapping
        if (!didToReturn) {
            const fallbackMappedAreaCode = areaCodeFallbackMap[targetAreaCode];
            if (fallbackMappedAreaCode) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Checking fallback area code mapping: ${targetAreaCode} -> ${fallbackMappedAreaCode} for Org ID: ${organization_id}.`);
                const fallbackDID = await getAvailableDIDByAreaCode(fallbackMappedAreaCode, organization_id, suppressLogs);
                if (fallbackDID) {
                    if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using fallback DID ${fallbackDID} (for original area code ${targetAreaCode} via ${fallbackMappedAreaCode})`);
                    didToReturn = fallbackDID;
                    didSource = `fallback area code (${fallbackMappedAreaCode} for ${targetAreaCode})`;
                } else {
                    if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No available fallback DIDs found for ${fallbackMappedAreaCode} (all may have reached daily limits).`);
                }
            }
        }

        // 4. Fallback: Any active DID for the organization
        if (!didToReturn) {
            if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No specific area code match. Attempting to find any active DID for Org ID: ${organization_id}.`);
            
            // Use simple fallback logic for speed - get any active DID
            const anyOrgDID = await getAnyActiveDIDForOrg(organization_id);
            if (anyOrgDID) {
                if (await verifyTwilioDIDOwnership(anyOrgDID, organization_id)) {
                    // Quick call limit check - if tables don't exist, allow call
                    if (!didCallLimitTablesExist || await canDIDMakeCall(anyOrgDID, organization_id, true)) {
                        if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using any active DID for organization ${organization_id}: ${anyOrgDID}`);
                        didToReturn = anyOrgDID;
                        didSource = "any active org DID";
                    } else {
                        if (!DISABLE_DID_LOOKUP_LOGS) console.log(`DID ${anyOrgDID} has reached daily call limit, no available DIDs for organization ${organization_id}.`);
                    }
                } else {
                    if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Found an active DID for org ${organization_id} (${anyOrgDID}) but not owned in Twilio.`);
                }
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No active DIDs found for organization ${organization_id} as a last resort.`);
            }
        }

        // If a DID was found, update tracking and return it
        if (didToReturn) {
            try {
                // Update last_used_at timestamp (fast operation)
                const updatePromise = supabase
                    .from('phone_numbers')
                    .update({ last_used_at: new Date().toISOString() })
                    .eq('phone_number', didToReturn)
                    .eq('organization_id', organization_id);

                // Increment the daily call count for this DID (only if call limit tables exist)
                let incrementPromise = null;
                if (didCallLimitTablesExist) {
                    // Get phone ID from cache if available
                    const cacheKey = `${didToReturn}:${organization_id}`;
                    const cached = didPhoneIdCache.get(cacheKey);
                    
                    if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY) {
                        // Use cached phone ID for faster increment
                        incrementPromise = didCallLimitService.incrementDIDCallCount(
                            organization_id,
                            cached.data.id,
                            didToReturn
                        );
                    } else {
                        // Need to fetch phone ID first
                        incrementPromise = supabase
                            .from('phone_numbers')
                            .select('id')
                            .eq('phone_number', didToReturn)
                            .eq('organization_id', organization_id)
                            .single()
                            .then(({ data: phoneData, error }) => {
                                if (error || !phoneData) {
                                    throw new Error(`Could not find phone ID for ${didToReturn}`);
                                }
                                
                                // Cache the phone ID for future use
                                didPhoneIdCache.set(cacheKey, {
                                    data: phoneData,
                                    timestamp: Date.now()
                                });
                                
                                return didCallLimitService.incrementDIDCallCount(
                                    organization_id,
                                    phoneData.id,
                                    didToReturn
                                );
                            });
                    }
                }

                // Execute both operations in parallel but wait for completion
                const promises = [updatePromise];
                if (incrementPromise) {
                    promises.push(incrementPromise);
                }

                await Promise.all(promises);

                if (!DISABLE_DID_LOOKUP_LOGS) {
                    CampaignLogger.logDIDSelection(didToReturn, organization_id, didSource);
                }
                return didToReturn;
            } catch (trackingError) {
                console.error(`Error updating DID tracking for ${didToReturn}, but returning DID anyway: ${trackingError.message}`);
                // Still return the DID even if tracking fails
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    CampaignLogger.logDIDSelection(didToReturn, organization_id, `${didSource} (tracking failed)`);
                }
                return didToReturn;
            }
        }
 
        // 5. If no DIDs are available at all for the organization after all checks
        if (!didToReturn) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`No suitable DID found for organization ${organization_id} for number ${toNumber} after all checks. Returning null.`);
            }
            return null; // Explicitly return null if no DID is found after all strategies
        }
        // This part should not be reached if didToReturn is null due to the check above.
        // The existing logic for returning didToReturn if found (and updating last_used_at) is correct.
        // The final 'return null' below is if an unhandled error occurs.

    } catch (error) {
        console.error(`Critical error in getMatchingDID for Org ID ${organization_id}, ToNumber ${toNumber}: ${error.message}`);
        return null; // Return null on any unhandled exception
    }
}

// Function to add a new DID
async function addDID(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to add a DID');
        }
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        const formattedNumber = `+1${normalizedNumber}`;
        const areaCode = normalizedNumber.substring(0, 3);

        const { error } = await supabase
            .from('phone_numbers')
            .insert({
                phone_number: formattedNumber,
                area_code: areaCode,
                is_active: true,
                created_at: new Date().toISOString(),
                organization_id
            });

        if (error) {
            console.error('Error adding DID:', error);
            throw error;
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID added successfully:', formattedNumber, 'for org:', organization_id);
        }
        return { success: true, phoneNumber: formattedNumber, organization_id };
    } catch (error) {
        console.error('Failed to add DID:', error);
        throw error;
    }
}

// Function to remove a DID (soft delete by setting is_active to false)
async function removeDID(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to remove a DID');
        }
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        const formattedNumber = `+1${normalizedNumber}`;

        const { error } = await supabase
            .from('phone_numbers')
            .update({ is_active: false })
            .eq('phone_number', formattedNumber)
            .eq('organization_id', organization_id);

        if (error) {
            console.error('Error removing DID:', error);
            throw error;
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID removed successfully:', formattedNumber, 'for org:', organization_id);
        }
        return { success: true, phoneNumber: formattedNumber, organization_id };
    } catch (error) {
        console.error('Failed to remove DID:', error);
        throw error;
    }
}

// Function to list all active DIDs
async function listActiveDIDs(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to list DIDs');
        }
        const { data, error } = await supabase
            .from('phone_numbers')
            .select('*')
            .eq('is_active', true)
            .eq('organization_id', organization_id)
            .order('area_code', { ascending: true });

        if (error) {
            console.error('Error listing DIDs:', error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error('Failed to list DIDs:', error);
        throw error;
    }
}

// Function to check DID coverage
async function checkDIDCoverage(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to check DID coverage');
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n=== Local Presence Coverage Report for Org: ${organization_id} ===`);
        }

        // Get all required area codes for this specific organization
        const { data: requiredCodes, error: requiredError } = await supabase
            .from('required_area_codes')
            .select('*')
            .eq('organization_id', organization_id) // Filter by organization_id
            .order('state');

        if (requiredError) {
            console.error(`Error fetching required area codes for org ${organization_id}:`, requiredError);
            // Depending on desired behavior, might return empty/error or continue if some DIDs exist
            return { missingCoverage: [], fallbackCoverage: [], fullCoverage: [], totalRequired: 0 };
        }
        if (!requiredCodes || requiredCodes.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`No required area codes found for organization ${organization_id}. Coverage check might be incomplete.`);
            }
            // Continue to check DIDs against an empty requirement list, or return specific status
        }


        // Get all active DIDs for this specific org
        const { data: activeDIDs, error: didsError } = await supabase
            .from('phone_numbers')
            .select('area_code') // Only need area_code for coverage check
            .eq('is_active', true)
            .eq('organization_id', organization_id); // Filter by organization_id

        if (didsError) {
            console.error(`Error fetching active DIDs for org ${organization_id}:`, didsError);
            return { missingCoverage: requiredCodes || [], fallbackCoverage: [], fullCoverage: [], totalRequired: requiredCodes?.length || 0 };
        }

        // Create a map of available area codes
        const availableAreaCodes = new Set(activeDIDs.map(did => did.area_code));
        
        // Track missing coverage
        const missingCoverage = [];
        const fallbackCoverage = [];
        const fullCoverage = [];

        // Check each required area code
        for (const required of requiredCodes) {
            const hasDirectDID = availableAreaCodes.has(required.area_code);
            const hasFallbackDID = required.fallback_area_code && availableAreaCodes.has(required.fallback_area_code);

            if (!hasDirectDID && !hasFallbackDID) {
                missingCoverage.push(required);
            } else if (!hasDirectDID && hasFallbackDID) {
                fallbackCoverage.push(required);
            } else {
                fullCoverage.push(required);
            }
        }

        // Print results
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n🟢 Full Coverage:', fullCoverage.length);
            fullCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) - Org: ${organization_id}`);
            });

            console.log('\n🟡 Fallback Coverage:', fallbackCoverage.length);
            fallbackCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) -> ${code.fallback_area_code} - Org: ${organization_id}`);
            });

            console.log('\n🔴 Missing Coverage:', missingCoverage.length);
            missingCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) - Org: ${organization_id}`);
            });

            console.log(`\n=== Coverage Summary for Org: ${organization_id} ===`);
            console.log(`Total Required: ${requiredCodes.length}`);
            console.log(`Full Coverage: ${fullCoverage.length}`);
            console.log(`Fallback Coverage: ${fallbackCoverage.length}`);
            console.log(`Missing Coverage: ${missingCoverage.length}`);
            console.log('========================\n');
        }

        return {
            missingCoverage,
            fallbackCoverage,
            fullCoverage,
            totalRequired: requiredCodes.length
        };
    } catch (error) {
        console.error('Error checking DID coverage:', error);
        throw error;
    }
}

// Function to purchase a new DID for a given area code
async function purchaseNewDID(areaCode, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to purchase a DID');
        }
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n=== Attempting to purchase DID for area code ${areaCode} for org ${organization_id} using subaccount ===`);
        }

        // Fetch the org's TwiML App SID
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('twiml_app_sid') // This is the TwiML App *within the subaccount*
            .eq('id', organization_id)
            .single();

        if (orgError || !orgData || !orgData.twiml_app_sid) {
            console.error(`Error fetching org TwiML App SID for org ${organization_id}:`, orgError || 'Not found');
            throw new Error(`Organization TwiML App SID not found for org ${organization_id}.`);
        }
        const orgTwimlAppSid = orgData.twiml_app_sid;

        // Search for available numbers in the area code using the subaccount's client
        const availableNumbers = await orgTwilioClient.availablePhoneNumbers('US')
            .local.list({
                areaCode: areaCode,
                // voiceEnabled: true, // some SDK versions use this
                // smsEnabled: false, // example
                limit: 1
            });

        if (availableNumbers.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`No available numbers found for area code ${areaCode} in subaccount for org ${organization_id}`);
            }
            return null;
        }

        // Purchase the first available number within the subaccount, associating with its TwiML App
        const purchasedNumber = await orgTwilioClient.incomingPhoneNumbers
            .create({
                phoneNumber: availableNumbers[0].phoneNumber,
                voiceApplicationSid: orgTwimlAppSid // TwiML App SID specific to this subaccount
            });
if (!DISABLE_DID_LOOKUP_LOGS) {
    console.log(`Successfully purchased number: ${purchasedNumber.phoneNumber} for org ${organization_id} in their subaccount.`);
}


        // Add to our database
        const { data, error } = await supabase
            .from('phone_numbers')
            .insert({
                phone_number: purchasedNumber.phoneNumber,
                area_code: areaCode,
                is_active: true,
                created_at: new Date().toISOString(),
                organization_id
            });

        if (error) {
            console.error('Error adding number to database:', error);
            return null;
        }

        return purchasedNumber.phoneNumber;
    } catch (error) {
        console.error(`Error purchasing number for area code ${areaCode}:`, error);
        return null;
    }
}

class Mutex {
    constructor() {
        this._locked = false;
        this._waiting = [];
    }

    acquire() {
        return new Promise(resolve => {
            if (!this._locked) {
                this._locked = true;
                resolve();
            } else {
                this._waiting.push(resolve);
            }
        });
    }

    release() {
        if (this._waiting.length > 0) {
            const nextResolve = this._waiting.shift();
            nextResolve();
        } else {
            this._locked = false;
        }
    }
}

const provisionMutex = new Mutex();

// Function to automatically purchase DIDs for missing coverage
async function autoProvisionDIDs() {
    await provisionMutex.acquire();
    try {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n=== Auto-Provisioning DIDs ===');
        }

        // Get all required area codes
        const { data: requiredCodes, error: requiredError } = await supabase
            .from('required_area_codes')
            .select('*')
            .order('state');

        if (requiredError) throw requiredError;

        // Get all active DIDs
        const { data: activeDIDs, error: didsError } = await supabase
            .from('phone_numbers')
            .select('*')
            .eq('is_active', true);

        if (didsError) throw didsError;

        // Create a set of available area codes
        const availableAreaCodes = new Set(activeDIDs.map(did => did.area_code));
        
        // Track results
        const results = {
            attempted: 0,
            successful: 0,
            failed: 0,
            skipped: 0
        };

        // Process each required area code
        for (const required of requiredCodes) {
            if (!availableAreaCodes.has(required.area_code)) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`\nAttempting to provision DID for ${required.area_code} (${required.state})`);
                }
                results.attempted++;

                const purchasedNumber = await purchaseNewDID(required.area_code);
                
                if (purchasedNumber) {
                    if (!DISABLE_DID_LOOKUP_LOGS) {
                        console.log(`✅ Successfully provisioned ${purchasedNumber} for ${required.area_code}`);
                    }
                    results.successful++;
                } else {
                    if (!DISABLE_DID_LOOKUP_LOGS) {
                        console.log(`❌ Failed to provision number for ${required.area_code}`);
                    }
                    results.failed++;
                }

                // Add a small delay between purchases to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));
            } else {
                results.skipped++;
            }
        }

        // Log final results
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n=== Auto-Provisioning Results ===');
            console.log(`Total Required: ${requiredCodes.length}`);
            console.log(`Already Covered: ${results.skipped}`);
            console.log(`Attempted: ${results.attempted}`);
            console.log(`Successful: ${results.successful}`);
            console.log(`Failed: ${results.failed}`);
            console.log('================================\n');
        }

        return results;
    } catch (error) {
        console.error('Error in auto-provisioning:', error);
        throw error;
    }
}

// --- Reporting Implementations ---

// Helper to extract area code (assuming 'area_code' column exists)
// Reusing logic from checkDIDCoverage implicitly
// function extractAreaCode(phoneNumber) { ... } // Not needed if area_code column exists

export async function getDIDsAreaCodes(organization_id) {
  try {
    if (!organization_id) {
      // console.error('getDIDsAreaCodes: organization_id is required'); // Optional log
      return []; // Or throw error, depending on desired strictness
    }
    // Query the 'phone_numbers' table for active DIDs for the specific organization
    const { data, error } = await supabase
      .from('phone_numbers')
      .select('area_code') // Select the area_code column directly
      .eq('is_active', true)
      .eq('organization_id', organization_id); // Filter by organization_id

    if (error) {
      if (!DISABLE_DID_LOOKUP_LOGS) {
        console.error(`Error fetching DIDs for area codes for org ${organization_id}:`, error);
      }
      return [];
    }

    // Extract unique area codes
    const areaCodes = new Set(data.map(did => did.area_code).filter(code => code)); // Filter out null/empty codes

    return Array.from(areaCodes);

  } catch (err) {
    console.error(`Unexpected error in getDIDsAreaCodes for org ${organization_id}:`, err);
    return [];
  }
}

export async function getMissingAreaCodes(organization_id) {
  try {
    if (!organization_id) {
      // console.error('getMissingAreaCodes: organization_id is required'); // Optional log
      return [];
    }
    // Reuse the existing coverage check logic, now passing organization_id
    const coverageResult = await checkDIDCoverage(organization_id);
    // Extract just the area code strings from the missingCoverage array
    // Ensure coverageResult and missingCoverage are not null before mapping
    return coverageResult && coverageResult.missingCoverage ? coverageResult.missingCoverage.map(code => code.area_code) : [];
  } catch (err) {
    console.error(`Unexpected error in getMissingAreaCodes for org ${organization_id}:`, err);
    // Return empty array or re-throw based on desired error handling
    return [];
  }
}

// New enhanced functions using the DID service architecture

/**
 * Search for available DIDs using the new architecture
 */
async function searchAvailableDIDs(organization_id, filters = {}, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔍 [searchAvailableDIDs] Starting DID search for org: ${organization_id}`);
            console.log(`   Filters:`, JSON.stringify(filters, null, 2));
        }

        const searchResult = await didService.searchAvailableNumbers(organization_id, filters);
        
        // Log the raw search result
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`📋 [searchAvailableDIDs] Search result:`, {
                success: searchResult.success,
                error: searchResult.error,
                numbersCount: searchResult.numbers?.length || 0,
                hasMetadata: !!searchResult.metadata
            });
        }

        if (searchResult.success && searchResult.numbers && searchResult.numbers.length > 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`✅ [searchAvailableDIDs] Found ${searchResult.numbers.length} available numbers`);
                console.log(`   First 5 results:`);
                searchResult.numbers.slice(0, 5).forEach((num, i) => {
                    console.log(`   ${i + 1}. ${num.phoneNumber} - ${num.locality}, ${num.region} ($${num.monthlyPrice}/mo)`);
                });
            }
        } else if (!searchResult.success) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`❌ [searchAvailableDIDs] Search failed:`, searchResult.error);
            }
        } else {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`⚠️  [searchAvailableDIDs] No numbers found matching criteria`);
            }
        }
        
        if (userId) {
            await auditService.logAction({
                organization_id,
                user_id: userId,
                action: 'search',
                resource_type: 'did',
                status: searchResult.success ? 'success' : 'failed',
                details: { filters, results_count: searchResult.numbers?.length || 0 }
            });
        }

        return searchResult;
    } catch (error) {
        console.error('❌ [searchAvailableDIDs] Error searching available DIDs:', error);
        console.error('   Error stack:', error.stack);
        throw error;
    }
}

/**
 * Purchase a DID using the new architecture
 */
async function purchaseDIDEnhanced(organization_id, phoneNumber, config = {}, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const purchaseResult = await didService.purchaseNumber(organization_id, phoneNumber, config, userId);
        
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully purchased DID: ${phoneNumber} for org ${organization_id} using new architecture`);
        }
        return {
            success: true,
            phoneNumber: purchaseResult.phoneNumber,
            id: purchaseResult.id,
            costs: purchaseResult.costs,
            carrier: purchaseResult.carrier
        };
    } catch (error) {
        console.error(`Failed to purchase DID ${phoneNumber} for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Release a DID using the new architecture
 */
async function releaseDIDEnhanced(organization_id, phoneNumberId, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const releaseResult = await didService.releaseNumber(organization_id, phoneNumberId, userId);
        
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully released DID ID: ${phoneNumberId} for org ${organization_id}`);
        }
        return releaseResult;
    } catch (error) {
        console.error(`Failed to release DID ${phoneNumberId} for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get organization balance and usage information
 */
async function getOrganizationBalance(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const balance = await billingService.getOrganizationBalance(organization_id);
        return balance;
    } catch (error) {
        console.error(`Failed to get balance for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get DID usage records for an organization
 */
async function getDIDUsageRecords(organization_id, filters = {}) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const { data: usageRecords, error } = await supabase
            .from('did_usage_records')
            .select(`
                *,
                phone_numbers(phone_number, area_code)
            `)
            .eq('organization_id', organization_id)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        return usageRecords;
    } catch (error) {
        console.error(`Failed to get usage records for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get organization DID quotas and limits
 */
async function getOrganizationQuotas(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const { data: quotas, error } = await supabase
            .from('organization_did_quotas')
            .select('*')
            .eq('organization_id', organization_id)
            .eq('is_active', true);

        if (error) {
            throw error;
        }

        return quotas;
    } catch (error) {
        console.error(`Failed to get quotas for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Provision a dedicated voicemail number for an organization
 * @param {string} organizationId - Organization ID
 * @param {string} areaCode - Optional area code preference for voicemail number
 * @returns {Promise<Object>} Provisioned voicemail number details
 */
async function provisionVoicemailNumber(organizationId, areaCode = null) {
    try {
        if (!organizationId) {
            throw new Error('organizationId is required to provision voicemail number');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔊 [provisionVoicemailNumber] Starting voicemail number provisioning for org: ${organizationId}`);
        }

        // Check if organization already has a voicemail number
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('default_voicemail_number, name')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            throw new Error(`Failed to fetch organization: ${orgError.message}`);
        }

        if (orgData.default_voicemail_number) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`🔊 Organization ${organizationId} already has voicemail number: ${orgData.default_voicemail_number}`);
            }
            return {
                success: true,
                voicemail_number: orgData.default_voicemail_number,
                action: 'existing',
                organization_id: organizationId
            };
        }

        // Try to assign an existing available number first
        let voicemailNumber = null;
        
        if (areaCode) {
            // Try to get an available number for the specified area code
            voicemailNumber = await getAvailableDIDByAreaCode(areaCode, organizationId, true);
            if (voicemailNumber) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`🔊 Using existing DID ${voicemailNumber} from area code ${areaCode} for voicemail`);
                }
            }
        }

        // If no existing number found, try to purchase a new one
        if (!voicemailNumber) {
            const targetAreaCode = areaCode || '800'; // Default to toll-free if no preference
            voicemailNumber = await purchaseNewDID(targetAreaCode, organizationId);
            
            if (!voicemailNumber) {
                throw new Error(`Failed to purchase new DID for voicemail (area code: ${targetAreaCode})`);
            }
            
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`🔊 Purchased new DID ${voicemailNumber} for voicemail (area code: ${targetAreaCode})`);
            }
        }

        // Configure the number for voicemail webhooks
        const webhookConfigured = await configureVoicemailNumberWebhook(voicemailNumber, organizationId);
        
        if (!webhookConfigured) {
            console.warn(`⚠️ Failed to configure voicemail webhook for ${voicemailNumber}, but continuing with provisioning`);
        }

        // Update database using the existing provision_voicemail_number function
        const dbResult = await updateOrganizationVoicemailNumber(organizationId, voicemailNumber);
        
        if (!dbResult.success) {
            throw new Error(`Failed to update database with voicemail number: ${dbResult.error}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Successfully provisioned voicemail number ${voicemailNumber} for organization ${organizationId}`);
        }

        // Log the provisioning event
        await auditService.logAction({
            organization_id: organizationId,
            action: 'provision_voicemail_number',
            resource_type: 'voicemail',
            status: 'success',
            details: {
                voicemail_number: voicemailNumber,
                area_code: areaCode,
                webhook_configured: webhookConfigured,
                organization_name: orgData.name
            }
        });

        return {
            success: true,
            voicemail_number: voicemailNumber,
            webhook_configured: webhookConfigured,
            action: 'provisioned',
            organization_id: organizationId
        };

    } catch (error) {
        console.error(`❌ [provisionVoicemailNumber] Error provisioning voicemail number for org ${organizationId}:`, error);
        
        // Log the failed attempt
        await auditService.logAction({
            organization_id: organizationId,
            action: 'provision_voicemail_number_failed',
            resource_type: 'voicemail',
            status: 'failed',
            details: {
                error: error.message,
                area_code: areaCode
            }
        });

        throw error;
    }
}

/**
 * Assign an existing phone number for voicemail use
 * @param {string} organizationId - Organization ID
 * @param {string} phoneNumber - Phone number to assign for voicemail
 * @returns {Promise<Object>} Assignment result
 */
async function assignExistingNumberForVoicemail(organizationId, phoneNumber) {
    try {
        if (!organizationId || !phoneNumber) {
            throw new Error('organizationId and phoneNumber are required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔊 [assignExistingNumberForVoicemail] Assigning ${phoneNumber} for voicemail to org: ${organizationId}`);
        }

        // Verify the organization owns this number
        const isOwned = await verifyTwilioDIDOwnership(phoneNumber, organizationId);
        if (!isOwned) {
            throw new Error(`Organization ${organizationId} does not own phone number ${phoneNumber}`);
        }

        // Configure for voicemail webhooks
        const webhookConfigured = await configureVoicemailNumberWebhook(phoneNumber, organizationId);
        
        if (!webhookConfigured) {
            console.warn(`⚠️ Failed to configure voicemail webhook for ${phoneNumber}, but continuing with assignment`);
        }

        // Update database
        const dbResult = await updateOrganizationVoicemailNumber(organizationId, phoneNumber);
        
        if (!dbResult.success) {
            throw new Error(`Failed to update database: ${dbResult.error}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Successfully assigned ${phoneNumber} for voicemail to organization ${organizationId}`);
        }

        return {
            success: true,
            voicemail_number: phoneNumber,
            webhook_configured: webhookConfigured,
            action: 'assigned',
            organization_id: organizationId
        };

    } catch (error) {
        console.error(`❌ [assignExistingNumberForVoicemail] Error assigning ${phoneNumber} for voicemail:`, error);
        throw error;
    }
}

/**
 * Update organization voicemail number in database
 * @param {string} organizationId - Organization ID
 * @param {string} voicemailNumber - Voicemail phone number
 * @returns {Promise<Object>} Update result
 */
async function updateOrganizationVoicemailNumber(organizationId, voicemailNumber) {
    try {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`📊 [updateOrganizationVoicemailNumber] Updating database for org ${organizationId} with voicemail number ${voicemailNumber}`);
        }

        // Use the database function to update both organizations and receptionist_configs
        const { error: provisionError } = await supabase
            .rpc('provision_voicemail_number', {
                org_id: organizationId,
                phone_number: voicemailNumber
            });

        if (provisionError) {
            throw new Error(`Database provisioning failed: ${provisionError.message}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Database updated successfully for voicemail number ${voicemailNumber}`);
        }

        return {
            success: true,
            organization_id: organizationId,
            voicemail_number: voicemailNumber
        };

    } catch (error) {
        console.error(`❌ [updateOrganizationVoicemailNumber] Database update failed:`, error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Configure Twilio webhook for voicemail number
 * @param {string} phoneNumber - Phone number to configure
 * @param {string} organizationId - Organization ID
 * @returns {Promise<boolean>} Configuration success
 */
async function configureVoicemailNumberWebhook(phoneNumber, organizationId) {
    try {
        if (!phoneNumber || !organizationId) {
            throw new Error('phoneNumber and organizationId are required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔗 [configureVoicemailNumberWebhook] Configuring webhook for ${phoneNumber}`);
        }

        const orgTwilioClient = await getTwilioClientForOrganization(organizationId);

        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 1
        });

        if (numbers.length === 0) {
            console.warn(`⚠️ Phone number ${phoneNumber} not found in Twilio subaccount for org ${organizationId}`);
            return false;
        }

        // Get the base URL for webhooks - this would typically come from environment config
        const baseUrl = process.env.WEBHOOK_BASE_URL || process.env.BASE_URL || 'https://your-domain.com';
        const voicemailWebhookUrl = `${baseUrl}/api/voicemail/incoming`;

        // Configure the phone number for voicemail
        await orgTwilioClient.incomingPhoneNumbers(numbers[0].sid).update({
            voiceUrl: voicemailWebhookUrl,
            voiceMethod: 'POST',
            voiceFallbackUrl: `${baseUrl}/api/voicemail/fallback`,
            voiceFallbackMethod: 'POST'
        });

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Configured voicemail webhook for ${phoneNumber}: ${voicemailWebhookUrl}`);
        }

        return true;

    } catch (error) {
        console.error(`❌ [configureVoicemailNumberWebhook] Error configuring webhook for ${phoneNumber}:`, error);
        return false;
    }
}

/**
 * Get organization's voicemail number and settings
 * @param {string} organizationId - Organization ID
 * @returns {Promise<Object>} Voicemail configuration
 */
async function getOrganizationVoicemailConfig(organizationId) {
    try {
        if (!organizationId) {
            throw new Error('organizationId is required');
        }

        // Get organization voicemail settings
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('default_voicemail_number, voicemail_settings')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            throw new Error(`Failed to fetch organization: ${orgError.message}`);
        }

        // Get receptionist voicemail settings
        const { data: receptionistConfigs, error: configError } = await supabase
            .from('receptionist_configs')
            .select('voicemail_enabled, voicemail_number, voicemail_greeting, voicemail_max_duration, agent_id')
            .eq('organization_id', organizationId)
            .eq('voicemail_enabled', true);

        if (configError) {
            console.warn(`Warning: Failed to fetch receptionist configs: ${configError.message}`);
        }

        return {
            success: true,
            organization_id: organizationId,
            default_voicemail_number: orgData.default_voicemail_number,
            voicemail_settings: orgData.voicemail_settings || {},
            receptionist_configs: receptionistConfigs || [],
            has_voicemail: !!orgData.default_voicemail_number
        };

    } catch (error) {
        console.error(`❌ [getOrganizationVoicemailConfig] Error getting voicemail config for org ${organizationId}:`, error);
        throw error;
    }
}

// Export all necessary functions
export {
    getMatchingDID,
    addDID,
    removeDID,
    listActiveDIDs,
    verifyTwilioDIDOwnership,
    configureDIDWithTwiMLApp,
    getDIDByAreaCode,
    getAllDIDsByAreaCode,
    getAvailableDIDByAreaCode,
    checkDIDCoverage,
    autoProvisionDIDs,
    purchaseNewDID,
    // New enhanced functions
    searchAvailableDIDs,
    purchaseDIDEnhanced,
    releaseDIDEnhanced,
    getOrganizationBalance,
    getDIDUsageRecords,
    getOrganizationQuotas,
    // Voicemail provisioning functions
    provisionVoicemailNumber,
    assignExistingNumberForVoicemail,
    updateOrganizationVoicemailNumber,
    configureVoicemailNumberWebhook,
    getOrganizationVoicemailConfig,
    // Performance cache management functions
    clearTwilioOwnershipCache,
    clearDIDAvailabilityCache,
    clearCallLimitCache,
    clearAllDIDCaches,
    getDIDCacheStats
    // getDIDsAreaCodes and getMissingAreaCodes are exported above as named exports
};

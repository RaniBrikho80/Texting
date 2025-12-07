/**
 * TCPA Compliance Service
 * Ensures outbound calls comply with TCPA regulations for calling hours
 * 
 * TCPA requires that telemarketing calls be made only between 8:00 AM and 9:00 PM
 * in the RECIPIENT'S local time zone.
 * 
 * This service:
 * 1. Maps US area codes to timezones
 * 2. Determines if a call can be made based on the recipient's local time
 * 3. Calculates when a blocked lead can be called next
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import moment from 'moment-timezone';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// TCPA Legal calling hours
// FCC regulation allows calls between 8:00 AM and 9:00 PM in recipient's local time
// The call must be INITIATED before 9:01 PM, meaning calls during the 9 PM hour (21:00-21:59) are NOT allowed
// We use hour < 21 to block at 9:00 PM and later
const TCPA_START_HOUR = 8;  // 8:00 AM local time (calls allowed starting at 8:00 AM)
const TCPA_END_HOUR = 21;   // 9:00 PM local time - calls must end BEFORE this hour

// US Area Code to Timezone mapping
// This covers the major US area codes and their primary timezones
// Format: { areaCode: 'IANA_Timezone' }
const AREA_CODE_TIMEZONE_MAP = {
    // Eastern Time (ET) - America/New_York
    '201': 'America/New_York', '202': 'America/New_York', '203': 'America/New_York',
    '207': 'America/New_York', '212': 'America/New_York', '215': 'America/New_York',
    '216': 'America/New_York', '229': 'America/New_York', '231': 'America/New_York',
    '234': 'America/New_York', '239': 'America/New_York', '240': 'America/New_York',
    '248': 'America/New_York', '252': 'America/New_York', '267': 'America/New_York',
    '269': 'America/New_York', '276': 'America/New_York', '278': 'America/New_York',
    '301': 'America/New_York', '302': 'America/New_York', '304': 'America/New_York',
    '305': 'America/New_York', '307': 'America/New_York', '313': 'America/New_York',
    '315': 'America/New_York', '321': 'America/New_York', '330': 'America/New_York',
    '332': 'America/New_York', '336': 'America/New_York', '339': 'America/New_York',
    '347': 'America/New_York', '351': 'America/New_York', '352': 'America/New_York',
    '386': 'America/New_York', '401': 'America/New_York', '404': 'America/New_York',
    '407': 'America/New_York', '410': 'America/New_York', '412': 'America/New_York',
    '413': 'America/New_York', '414': 'America/New_York', '419': 'America/New_York',
    '423': 'America/New_York', '434': 'America/New_York', '440': 'America/New_York',
    '443': 'America/New_York', '456': 'America/New_York', '470': 'America/New_York',
    '475': 'America/New_York', '478': 'America/New_York', '484': 'America/New_York',
    '502': 'America/New_York', '513': 'America/New_York', '516': 'America/New_York',
    '517': 'America/New_York', '518': 'America/New_York', '540': 'America/New_York',
    '551': 'America/New_York', '561': 'America/New_York', '567': 'America/New_York',
    '570': 'America/New_York', '571': 'America/New_York', '574': 'America/New_York',
    '585': 'America/New_York', '586': 'America/New_York', '603': 'America/New_York',
    '607': 'America/New_York', '609': 'America/New_York', '610': 'America/New_York',
    '614': 'America/New_York', '616': 'America/New_York', '617': 'America/New_York',
    '631': 'America/New_York', '646': 'America/New_York', '657': 'America/New_York',
    '667': 'America/New_York', '678': 'America/New_York', '679': 'America/New_York',
    '681': 'America/New_York', '689': 'America/New_York', '703': 'America/New_York',
    '704': 'America/New_York', '706': 'America/New_York', '716': 'America/New_York',
    '717': 'America/New_York', '718': 'America/New_York', '724': 'America/New_York',
    '727': 'America/New_York', '732': 'America/New_York', '734': 'America/New_York',
    '740': 'America/New_York', '754': 'America/New_York', '757': 'America/New_York',
    '762': 'America/New_York', '763': 'America/New_York', '769': 'America/New_York',
    '770': 'America/New_York', '772': 'America/New_York', '774': 'America/New_York',
    '781': 'America/New_York', '786': 'America/New_York', '802': 'America/New_York',
    '803': 'America/New_York', '804': 'America/New_York', '810': 'America/New_York',
    '813': 'America/New_York', '828': 'America/New_York', '843': 'America/New_York',
    '845': 'America/New_York', '848': 'America/New_York', '856': 'America/New_York',
    '857': 'America/New_York', '859': 'America/New_York', '860': 'America/New_York',
    '862': 'America/New_York', '863': 'America/New_York', '864': 'America/New_York',
    '865': 'America/New_York', '872': 'America/New_York', '878': 'America/New_York',
    '904': 'America/New_York', '908': 'America/New_York', '910': 'America/New_York',
    '912': 'America/New_York', '914': 'America/New_York', '917': 'America/New_York',
    '919': 'America/New_York', '920': 'America/New_York', '929': 'America/New_York',
    '931': 'America/New_York', '934': 'America/New_York', '937': 'America/New_York',
    '941': 'America/New_York', '947': 'America/New_York', '954': 'America/New_York',
    '959': 'America/New_York', '973': 'America/New_York', '978': 'America/New_York',
    '980': 'America/New_York', '984': 'America/New_York',
    
    // Central Time (CT) - America/Chicago
    '205': 'America/Chicago', '210': 'America/Chicago', '214': 'America/Chicago',
    '217': 'America/Chicago', '218': 'America/Chicago', '219': 'America/Chicago',
    '224': 'America/Chicago', '225': 'America/Chicago', '228': 'America/Chicago',
    '251': 'America/Chicago', '254': 'America/Chicago', '256': 'America/Chicago',
    '260': 'America/Chicago', '262': 'America/Chicago', '270': 'America/Chicago',
    '281': 'America/Chicago', '309': 'America/Chicago', '312': 'America/Chicago',
    '314': 'America/Chicago', '316': 'America/Chicago', '317': 'America/Chicago',
    '318': 'America/Chicago', '319': 'America/Chicago', '320': 'America/Chicago',
    '325': 'America/Chicago', '331': 'America/Chicago', '334': 'America/Chicago',
    '337': 'America/Chicago', '346': 'America/Chicago', '361': 'America/Chicago',
    '364': 'America/Chicago', '385': 'America/Chicago', '402': 'America/Chicago',
    '405': 'America/Chicago', '409': 'America/Chicago', '417': 'America/Chicago',
    '430': 'America/Chicago', '432': 'America/Chicago', '469': 'America/Chicago',
    '479': 'America/Chicago', '501': 'America/Chicago', '504': 'America/Chicago',
    '507': 'America/Chicago', '512': 'America/Chicago', '515': 'America/Chicago',
    '520': 'America/Chicago', '531': 'America/Chicago', '534': 'America/Chicago',
    '539': 'America/Chicago', '563': 'America/Chicago', '573': 'America/Chicago',
    '580': 'America/Chicago', '601': 'America/Chicago', '605': 'America/Chicago',
    '608': 'America/Chicago', '612': 'America/Chicago', '615': 'America/Chicago',
    '618': 'America/Chicago', '620': 'America/Chicago', '629': 'America/Chicago',
    '630': 'America/Chicago', '636': 'America/Chicago', '641': 'America/Chicago',
    '651': 'America/Chicago', '660': 'America/Chicago', '662': 'America/Chicago',
    '682': 'America/Chicago', '701': 'America/Chicago', '708': 'America/Chicago',
    '713': 'America/Chicago', '715': 'America/Chicago', '719': 'America/Chicago',
    '731': 'America/Chicago', '737': 'America/Chicago', '756': 'America/Chicago',
    '765': 'America/Chicago', '779': 'America/Chicago', '785': 'America/Chicago',
    '806': 'America/Chicago', '815': 'America/Chicago', '816': 'America/Chicago',
    '817': 'America/Chicago', '830': 'America/Chicago', '832': 'America/Chicago',
    '847': 'America/Chicago', '850': 'America/Chicago', '870': 'America/Chicago',
    '901': 'America/Chicago', '903': 'America/Chicago', '913': 'America/Chicago',
    '915': 'America/Chicago', '918': 'America/Chicago', '936': 'America/Chicago',
    '940': 'America/Chicago', '956': 'America/Chicago', '972': 'America/Chicago',
    '979': 'America/Chicago', '985': 'America/Chicago',
    
    // Mountain Time (MT) - America/Denver
    '303': 'America/Denver', '307': 'America/Denver', '385': 'America/Denver',
    '406': 'America/Denver', '435': 'America/Denver', '480': 'America/Denver',
    '505': 'America/Denver', '520': 'America/Denver', '575': 'America/Denver',
    '602': 'America/Denver', '623': 'America/Denver', '719': 'America/Denver',
    '720': 'America/Denver', '801': 'America/Denver', '928': 'America/Denver',
    '970': 'America/Denver',
    
    // Pacific Time (PT) - America/Los_Angeles
    '206': 'America/Los_Angeles', '209': 'America/Los_Angeles', '213': 'America/Los_Angeles',
    '253': 'America/Los_Angeles', '279': 'America/Los_Angeles', '310': 'America/Los_Angeles',
    '323': 'America/Los_Angeles', '341': 'America/Los_Angeles', '360': 'America/Los_Angeles',
    '369': 'America/Los_Angeles', '408': 'America/Los_Angeles', '415': 'America/Los_Angeles',
    '424': 'America/Los_Angeles', '425': 'America/Los_Angeles', '442': 'America/Los_Angeles',
    '458': 'America/Los_Angeles', '503': 'America/Los_Angeles', '509': 'America/Los_Angeles',
    '510': 'America/Los_Angeles', '530': 'America/Los_Angeles', '541': 'America/Los_Angeles',
    '559': 'America/Los_Angeles', '562': 'America/Los_Angeles', '564': 'America/Los_Angeles',
    '619': 'America/Los_Angeles', '626': 'America/Los_Angeles', '628': 'America/Los_Angeles',
    '650': 'America/Los_Angeles', '657': 'America/Los_Angeles', '661': 'America/Los_Angeles',
    '669': 'America/Los_Angeles', '707': 'America/Los_Angeles', '714': 'America/Los_Angeles',
    '725': 'America/Los_Angeles', '747': 'America/Los_Angeles', '760': 'America/Los_Angeles',
    '775': 'America/Los_Angeles', '805': 'America/Los_Angeles', '818': 'America/Los_Angeles',
    '831': 'America/Los_Angeles', '858': 'America/Los_Angeles', '909': 'America/Los_Angeles',
    '916': 'America/Los_Angeles', '925': 'America/Los_Angeles', '949': 'America/Los_Angeles',
    '951': 'America/Los_Angeles', '971': 'America/Los_Angeles',
    
    // Alaska Time (AKT) - America/Anchorage
    '907': 'America/Anchorage',
    
    // Hawaii Time (HST) - Pacific/Honolulu
    '808': 'Pacific/Honolulu',
    
    // Puerto Rico / US Virgin Islands (AST) - America/Puerto_Rico
    '787': 'America/Puerto_Rico', '939': 'America/Puerto_Rico', '340': 'America/Puerto_Rico',
    
    // Guam (ChST) - Pacific/Guam
    '671': 'Pacific/Guam'
};

// Default timezone when area code is not found (conservative approach - use Eastern)
const DEFAULT_TIMEZONE = 'America/New_York';

class TCPAComplianceService {
    constructor() {
        this.cache = new Map();
        this.cacheExpiry = 60000; // 1 minute cache for timezone lookups
        this.statsCache = {
            checksPerformed: 0,
            callsBlocked: 0,
            callsAllowed: 0,
            lastReset: Date.now()
        };
    }

    /**
     * Extract area code from a phone number
     * @param {string} phoneNumber - Phone number (any format)
     * @returns {string|null} - 3-digit area code or null
     */
    extractAreaCode(phoneNumber) {
        if (!phoneNumber) return null;
        
        // Remove all non-digit characters
        const digits = phoneNumber.replace(/\D/g, '');
        
        // Handle different formats
        if (digits.length === 10) {
            // 10-digit number: (XXX) XXX-XXXX
            return digits.substring(0, 3);
        } else if (digits.length === 11 && digits.startsWith('1')) {
            // 11-digit with country code: 1-XXX-XXX-XXXX
            return digits.substring(1, 4);
        } else if (digits.length > 11 && digits.startsWith('1')) {
            // International format with +1
            return digits.substring(1, 4);
        }
        
        // Try to extract 3 digits after any leading 1
        if (digits.length >= 3) {
            const match = digits.match(/^1?(\d{3})/);
            if (match) return match[1];
        }
        
        return null;
    }

    /**
     * Get timezone for a phone number based on area code
     * @param {string} phoneNumber - Phone number
     * @returns {string} - IANA timezone string
     */
    getTimezoneForPhoneNumber(phoneNumber) {
        const areaCode = this.extractAreaCode(phoneNumber);
        
        if (!areaCode) {
            logWarn('TCPACompliance', `Could not extract area code from phone number: ${phoneNumber?.substring(0, 6)}...`);
            return DEFAULT_TIMEZONE;
        }
        
        const timezone = AREA_CODE_TIMEZONE_MAP[areaCode];
        
        if (!timezone) {
            logDebug('TCPACompliance', `No timezone mapping for area code ${areaCode}, using default ${DEFAULT_TIMEZONE}`);
            return DEFAULT_TIMEZONE;
        }
        
        return timezone;
    }

    /**
     * Get current time in the recipient's local timezone
     * @param {string} phoneNumber - Recipient's phone number
     * @returns {Object} - { localTime: moment, timezone: string, hour: number }
     */
    getRecipientLocalTime(phoneNumber) {
        const timezone = this.getTimezoneForPhoneNumber(phoneNumber);
        const localTime = moment().tz(timezone);
        
        return {
            localTime,
            timezone,
            hour: localTime.hour(),
            minute: localTime.minute(),
            formattedTime: localTime.format('h:mm A'),
            dayOfWeek: localTime.format('dddd')
        };
    }

    /**
     * Check if a call can be made to a phone number based on TCPA calling hours
     * @param {string} phoneNumber - Recipient's phone number
     * @param {Object} options - Optional configuration
     * @param {number} options.startHour - Override start hour (default: 8)
     * @param {number} options.endHour - Override end hour (default: 21)
     * @returns {Object} - { canCall: boolean, reason: string, nextCallableTime: Date|null, recipientLocalTime: Object }
     */
    canCallNumber(phoneNumber, options = {}) {
        const startHour = options.startHour || TCPA_START_HOUR;
        const endHour = options.endHour || TCPA_END_HOUR;
        
        this.statsCache.checksPerformed++;
        
        const recipientTime = this.getRecipientLocalTime(phoneNumber);
        const { hour, timezone, formattedTime, dayOfWeek } = recipientTime;
        
        // Check if within legal calling hours
        // TCPA allows calls between 8:00 AM and 9:00 PM local time
        // Conservative interpretation: block at hour 21 (9:00 PM) or later
        // This means calls at 8:59:59 PM are allowed, calls at 9:00:00 PM are blocked
        const isWithinHours = hour >= startHour && hour < endHour;
        
        if (isWithinHours) {
            this.statsCache.callsAllowed++;
            return {
                canCall: true,
                reason: `Within TCPA calling hours (${startHour}:00 AM - 8:59 PM)`,
                recipientLocalTime: recipientTime,
                nextCallableTime: null
            };
        }
        
        // Calculate when we can call next
        this.statsCache.callsBlocked++;
        const now = moment().tz(timezone);
        let nextCallableTime;
        
        if (hour < startHour) {
            // Before 8 AM - can call at 8 AM today
            nextCallableTime = now.clone().hour(startHour).minute(0).second(0);
        } else {
            // After 9 PM - can call at 8 AM tomorrow
            nextCallableTime = now.clone().add(1, 'day').hour(startHour).minute(0).second(0);
        }
        
        const waitTimeMinutes = nextCallableTime.diff(now, 'minutes');
        const waitTimeHours = Math.floor(waitTimeMinutes / 60);
        const waitTimeRemainingMinutes = waitTimeMinutes % 60;
        
        return {
            canCall: false,
            reason: `Outside TCPA calling hours. Recipient's local time is ${formattedTime} ${timezone}. ` +
                    `Legal calling hours are ${startHour}:00 AM - 8:59 PM local time.`,
            recipientLocalTime: recipientTime,
            nextCallableTime: nextCallableTime.toDate(),
            nextCallableTimeFormatted: nextCallableTime.format('h:mm A z'),
            waitTime: {
                hours: waitTimeHours,
                minutes: waitTimeRemainingMinutes,
                totalMinutes: waitTimeMinutes
            }
        };
    }

    /**
     * Batch check multiple phone numbers for TCPA compliance
     * @param {Array<string>} phoneNumbers - Array of phone numbers
     * @returns {Object} - { callable: Array, blocked: Array, summary: Object }
     */
    batchCheckNumbers(phoneNumbers) {
        const results = {
            callable: [],
            blocked: [],
            summary: {
                total: phoneNumbers.length,
                callable: 0,
                blocked: 0,
                byTimezone: {}
            }
        };
        
        for (const phoneNumber of phoneNumbers) {
            const check = this.canCallNumber(phoneNumber);
            
            // Track by timezone
            const tz = check.recipientLocalTime.timezone;
            if (!results.summary.byTimezone[tz]) {
                results.summary.byTimezone[tz] = { callable: 0, blocked: 0 };
            }
            
            if (check.canCall) {
                results.callable.push({ phoneNumber, ...check });
                results.summary.callable++;
                results.summary.byTimezone[tz].callable++;
            } else {
                results.blocked.push({ phoneNumber, ...check });
                results.summary.blocked++;
                results.summary.byTimezone[tz].blocked++;
            }
        }
        
        return results;
    }

    /**
     * Get TCPA compliance statistics
     * @returns {Object} - Statistics
     */
    getStats() {
        const uptime = Date.now() - this.statsCache.lastReset;
        return {
            ...this.statsCache,
            uptimeMinutes: Math.floor(uptime / 60000),
            blockRate: this.statsCache.checksPerformed > 0 
                ? ((this.statsCache.callsBlocked / this.statsCache.checksPerformed) * 100).toFixed(2) + '%'
                : '0%'
        };
    }

    /**
     * Reset statistics
     */
    resetStats() {
        this.statsCache = {
            checksPerformed: 0,
            callsBlocked: 0,
            callsAllowed: 0,
            lastReset: Date.now()
        };
    }

    /**
     * Get a summary of current TCPA calling windows across all US timezones
     * @returns {Object} - Current status for each timezone
     */
    getCurrentCallingWindows() {
        const timezones = [
            'America/New_York',
            'America/Chicago', 
            'America/Denver',
            'America/Los_Angeles',
            'America/Anchorage',
            'Pacific/Honolulu'
        ];
        
        const windows = {};
        
        for (const tz of timezones) {
            const now = moment().tz(tz);
            const hour = now.hour();
            const canCall = hour >= TCPA_START_HOUR && hour < TCPA_END_HOUR;
            
            let nextWindow;
            if (canCall) {
                // Calculate time until window closes
                const closeTime = now.clone().hour(TCPA_END_HOUR).minute(0).second(0);
                const minutesUntilClose = closeTime.diff(now, 'minutes');
                nextWindow = {
                    status: 'open',
                    closesIn: `${Math.floor(minutesUntilClose / 60)}h ${minutesUntilClose % 60}m`
                };
            } else {
                // Calculate time until window opens
                let openTime;
                if (hour < TCPA_START_HOUR) {
                    openTime = now.clone().hour(TCPA_START_HOUR).minute(0).second(0);
                } else {
                    openTime = now.clone().add(1, 'day').hour(TCPA_START_HOUR).minute(0).second(0);
                }
                const minutesUntilOpen = openTime.diff(now, 'minutes');
                nextWindow = {
                    status: 'closed',
                    opensIn: `${Math.floor(minutesUntilOpen / 60)}h ${minutesUntilOpen % 60}m`
                };
            }
            
            windows[tz] = {
                localTime: now.format('h:mm A'),
                canCall,
                ...nextWindow
            };
        }
        
        return windows;
    }
}

// Export singleton instance
const tcpaComplianceService = new TCPAComplianceService();
export default tcpaComplianceService;
export { TCPAComplianceService, AREA_CODE_TIMEZONE_MAP, TCPA_START_HOUR, TCPA_END_HOUR };

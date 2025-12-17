/**
 * Logging Configuration
 * 
 * This file allows you to control the verbosity level of logging in the system.
 * Adjusting the LOG_LEVEL will filter logs based on importance.
 * 
 * Debug logs are ENABLED by default. Use DISABLE_*=true env vars to turn them off.
 * 
 * Environment Variables (all optional):
 * - LOG_LEVEL: "CRITICAL", "IMPORTANT", "INFO", "DEBUG", or "TRACE" (default: "IMPORTANT")
 * - DISABLE_AUTODIALER_DEBUG_LOGS: "true" to disable (default: enabled)
 * - DISABLE_ACTIVE_CALLS_DEBUG_LOGS: "true" to disable (default: enabled)
 * - DISABLE_CAMPAIGN_DEBUG_LOGS: "true" to disable (default: enabled)
 * - DISABLE_WEBHOOK_DEBUG_LOGS: "true" to disable (default: enabled)
 * 
 * Available log levels:
 * - LOG_LEVELS.CRITICAL (0): Only critical errors and failures
 * - LOG_LEVELS.IMPORTANT (1): Important operations plus critical errors
 * - LOG_LEVELS.INFO (2): General information plus important and critical
 * - LOG_LEVELS.DEBUG (3): Detailed debugging information plus all above
 * - LOG_LEVELS.TRACE (4): Extremely verbose logging (all messages)
 */
import { createClient } from '@supabase/supabase-js';

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzkzMDU1MjEsImV4cCI6MjA1NDg4MTUyMX0.BupFX99LZwtFu_6ZYXeHj8pFcZStey6rd9zjT81QJGI';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Check if running in production environment
const IS_PRODUCTION = process.env.APP_ENVIRONMENT === 'production' || process.env.NODE_ENV === 'production';

// Helper to parse boolean environment variables (default false = logs enabled)
const parseBoolEnv = (envVar, defaultValue = false) => {
    const value = process.env[envVar];
    if (value === undefined || value === null || value === '') return defaultValue;
    return value.toLowerCase() === 'true' || value === '1';
};

// Helper to parse log level from environment
// In production, default to IMPORTANT (1) unless explicitly set
const parseLogLevel = (envVar, defaultLevel) => {
    const value = process.env[envVar];
    if (!value) {
        // In production, force IMPORTANT level unless explicitly overridden
        return IS_PRODUCTION ? 1 : defaultLevel;
    }
    const levels = { CRITICAL: 0, IMPORTANT: 1, INFO: 2, DEBUG: 3, TRACE: 4 };
    return levels[value.toUpperCase()] ?? defaultLevel;
};

// Export production flag for other modules
export const IS_PRODUCTION_MODE = IS_PRODUCTION;

export const LOG_LEVELS = {
    CRITICAL: 0,  // Always show - errors, failures, critical state changes
    IMPORTANT: 1, // Show in most cases - key state transitions, transfers
    INFO: 2,      // General information - agent status, call progress
    DEBUG: 3,     // Detailed debugging - heartbeats, routine checks, etc.
    TRACE: 4      // Extremely verbose - all internal state changes
};

// Set the desired log level here (controllable via LOG_LEVEL env var)
// PRODUCTION: Use IMPORTANT (1) for normal operation - shows key events without verbose debug output
// DEBUG: Use DEBUG (3) or INFO (2) only when actively troubleshooting
export const CURRENT_LOG_LEVEL = parseLogLevel('LOG_LEVEL', LOG_LEVELS.IMPORTANT);

// Special filter for high-frequency events
// Debug logs are ENABLED by default. Set DISABLE_*=true in .env to turn them OFF.
export const DISABLE_HEARTBEAT_LOGS = parseBoolEnv('DISABLE_HEARTBEAT_LOGS', true);
export const DISABLE_STATUS_BROADCAST_LOGS = parseBoolEnv('DISABLE_STATUS_BROADCAST_LOGS', true);
export const DISABLE_DEVICE_STATUS_LOGS = parseBoolEnv('DISABLE_DEVICE_STATUS_LOGS', true);
export const DISABLE_CLEANUP_LOGS = parseBoolEnv('DISABLE_CLEANUP_LOGS', true);
export const DISABLE_HTTP_REQUEST_LOGS = parseBoolEnv('DISABLE_HTTP_REQUEST_LOGS', true);
export const DISABLE_AUTH_LOGS = parseBoolEnv('DISABLE_AUTH_LOGS', true);

// Set to true to disable debug logs from autodialer master dial loop
// PRODUCTION: Should be TRUE to reduce log volume during heavy campaign activity
export const DISABLE_AUTODIALER_DEBUG_LOGS = parseBoolEnv('DISABLE_AUTODIALER_DEBUG_LOGS', true);
export const DISABLE_CLEANUP_OPERATION_LOGS = parseBoolEnv('DISABLE_CLEANUP_OPERATION_LOGS', true);
export const DISABLE_TWILIO_SYNC_LOGS = parseBoolEnv('DISABLE_TWILIO_SYNC_LOGS', true);

// Set to true to disable active calls debug logs
export const DISABLE_ACTIVE_CALLS_DEBUG_LOGS = parseBoolEnv('DISABLE_ACTIVE_CALLS_DEBUG_LOGS', true);

// Campaign logging controls
// PRODUCTION: All should be TRUE to reduce log volume during heavy campaign activity
export const DISABLE_CAMPAIGN_DEBUG_LOGS = parseBoolEnv('DISABLE_CAMPAIGN_DEBUG_LOGS', true);
export const DISABLE_DID_LOOKUP_LOGS = parseBoolEnv('DISABLE_DID_LOOKUP_LOGS', true);
export const DISABLE_CAMPAIGN_QUEUE_LOGS = parseBoolEnv('DISABLE_CAMPAIGN_QUEUE_LOGS', true);
export const DISABLE_WEBHOOK_DEBUG_LOGS = parseBoolEnv('DISABLE_WEBHOOK_DEBUG_LOGS', true);

// Set to true to disable billing debug logs
export const DISABLE_BILLING_DEBUG_LOGS = parseBoolEnv('DISABLE_BILLING_DEBUG_LOGS', true);

// Set to true to disable receptionist debug logs
// PRODUCTION: Should be TRUE to reduce log volume
export const DISABLE_RECEPTIONIST_DEBUG_LOGS = parseBoolEnv('DISABLE_RECEPTIONIST_DEBUG_LOGS', true);
export const DISABLE_RECEPTIONIST_WEBHOOK_LOGS = parseBoolEnv('DISABLE_RECEPTIONIST_WEBHOOK_LOGS', true);
export const DISABLE_RECEPTIONIST_SERVICE_LOGS = parseBoolEnv('DISABLE_RECEPTIONIST_SERVICE_LOGS', true);

// Set to true to disable phone book service logs
// PRODUCTION: Should be TRUE to reduce log volume
export const DISABLE_PHONE_BOOK_LOGS = parseBoolEnv('DISABLE_PHONE_BOOK_LOGS', true);

// Business Intelligence logging controls
// PRODUCTION: Should be TRUE to reduce log volume
export const DISABLE_BUSINESS_INTELLIGENCE_LOGS = parseBoolEnv('DISABLE_BUSINESS_INTELLIGENCE_LOGS', true);
export const DISABLE_ONBOARDING_INTELLIGENCE_LOGS = parseBoolEnv('DISABLE_ONBOARDING_INTELLIGENCE_LOGS', true);
export const DISABLE_PROMPT_ENHANCEMENT_LOGS = parseBoolEnv('DISABLE_PROMPT_ENHANCEMENT_LOGS', true);

// Reporting and analytics logging controls
// PRODUCTION: Should be TRUE to reduce log volume during heavy dashboard usage
export const DISABLE_REPORTING_DEBUG_LOGS = parseBoolEnv('DISABLE_REPORTING_DEBUG_LOGS', true);
export const DISABLE_ADMIN_STATUS_LOGS = parseBoolEnv('DISABLE_ADMIN_STATUS_LOGS', true);
export const DISABLE_ONLINE_USERS_LOGS = parseBoolEnv('DISABLE_ONLINE_USERS_LOGS', true);
export const DISABLE_TRANSFER_METRICS_LOGS = parseBoolEnv('DISABLE_TRANSFER_METRICS_LOGS', true);

// --- Reporting Implementation ---
// Export LOGGING_CONFIG object for compatibility
export const LOGGING_CONFIG = {
  LOG_LEVELS,
  CURRENT_LOG_LEVEL,
  IS_PRODUCTION_MODE,
  DISABLE_HEARTBEAT_LOGS,
  DISABLE_STATUS_BROADCAST_LOGS,
  DISABLE_DEVICE_STATUS_LOGS,
  DISABLE_CLEANUP_LOGS,
  DISABLE_HTTP_REQUEST_LOGS,
  DISABLE_AUTH_LOGS,
  DISABLE_AUTODIALER_DEBUG_LOGS,
  DISABLE_CLEANUP_OPERATION_LOGS,
  DISABLE_TWILIO_SYNC_LOGS,
  DISABLE_ACTIVE_CALLS_DEBUG_LOGS,
  DISABLE_CAMPAIGN_DEBUG_LOGS,
  DISABLE_DID_LOOKUP_LOGS,
  DISABLE_CAMPAIGN_QUEUE_LOGS,
  DISABLE_WEBHOOK_DEBUG_LOGS,
  DISABLE_BILLING_DEBUG_LOGS,
  DISABLE_RECEPTIONIST_DEBUG_LOGS,
  DISABLE_RECEPTIONIST_WEBHOOK_LOGS,
  DISABLE_RECEPTIONIST_SERVICE_LOGS,
  DISABLE_PHONE_BOOK_LOGS,
  DISABLE_BUSINESS_INTELLIGENCE_LOGS,
  DISABLE_ONBOARDING_INTELLIGENCE_LOGS,
  DISABLE_PROMPT_ENHANCEMENT_LOGS,
  DISABLE_REPORTING_DEBUG_LOGS,
  DISABLE_ADMIN_STATUS_LOGS,
  DISABLE_ONLINE_USERS_LOGS,
  DISABLE_TRANSFER_METRICS_LOGS
};

// Helper logging functions
export const debugLog = (message, data = null) => {
  if (CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[DEBUG] ${message}`, data);
    } else {
      console.log(`[DEBUG] ${message}`);
    }
  }
};

export const webhookLog = (message, data = null) => {
  if (!DISABLE_WEBHOOK_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[WEBHOOK] ${message}`, data);
    } else {
      console.log(`[WEBHOOK] ${message}`);
    }
  }
};

export const campaignLog = (message, data = null) => {
  if (!DISABLE_CAMPAIGN_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[CAMPAIGN] ${message}`, data);
    } else {
      console.log(`[CAMPAIGN] ${message}`);
    }
  }
};

export const logCampaignDebug = (message, data = null) => {
  if (!DISABLE_CAMPAIGN_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[CAMPAIGN DEBUG] ${message}`, data);
    } else {
      console.log(`[CAMPAIGN DEBUG] ${message}`);
    }
  }
};

export const logWebhookDebug = (message, data = null) => {
  if (!DISABLE_WEBHOOK_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[WEBHOOK DEBUG] ${message}`, data);
    } else {
      console.log(`[WEBHOOK DEBUG] ${message}`);
    }
  }
};

export const logDIDDebug = (message, data = null) => {
  if (!DISABLE_DID_LOOKUP_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[DID DEBUG] ${message}`, data);
    } else {
      console.log(`[DID DEBUG] ${message}`);
    }
  }
};

export const billingLog = (message, data = null) => {
  if (!DISABLE_BILLING_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[BILLING DEBUG] ${message}`, data);
    } else {
      console.log(`[BILLING DEBUG] ${message}`);
    }
  }
};

export const receptionistLog = (message, data = null) => {
  if (!DISABLE_RECEPTIONIST_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[RECEPTIONIST DEBUG] ${message}`, data);
    } else {
      console.log(`[RECEPTIONIST DEBUG] ${message}`);
    }
  }
};

export const receptionistWebhookLog = (message, data = null) => {
  if (!DISABLE_RECEPTIONIST_WEBHOOK_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[RECEPTIONIST WEBHOOK] ${message}`, data);
    } else {
      console.log(`[RECEPTIONIST WEBHOOK] ${message}`);
    }
  }
};

export const receptionistServiceLog = (message, data = null) => {
  if (!DISABLE_RECEPTIONIST_SERVICE_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[RECEPTIONIST SERVICE] ${message}`, data);
    } else {
      console.log(`[RECEPTIONIST SERVICE] ${message}`);
    }
  }
};

// Business Intelligence logging functions
export const businessIntelligenceLog = (message, data = null) => {
  if (!DISABLE_BUSINESS_INTELLIGENCE_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    if (data) {
      console.log(`[${timestamp}] [BUSINESS_INTELLIGENCE] ${message}`, data);
    } else {
      console.log(`[${timestamp}] [BUSINESS_INTELLIGENCE] ${message}`);
    }
  }
};

export const onboardingIntelligenceLog = (message, data = null) => {
  if (!DISABLE_ONBOARDING_INTELLIGENCE_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    if (data) {
      console.log(`[${timestamp}] [ONBOARDING_INTELLIGENCE] ${message}`, data);
    } else {
      console.log(`[${timestamp}] [ONBOARDING_INTELLIGENCE] ${message}`);
    }
  }
};

export const promptEnhancementLog = (message, data = null) => {
  if (!DISABLE_PROMPT_ENHANCEMENT_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    if (data) {
      console.log(`[${timestamp}] [PROMPT_ENHANCEMENT] ${message}`, data);
    } else {
      console.log(`[${timestamp}] [PROMPT_ENHANCEMENT] ${message}`);
    }
  }
};

// Enhanced business intelligence logging with step tracking
export const businessIntelligenceStepLog = (step, organizationId, message, data = {}) => {
  if (!DISABLE_BUSINESS_INTELLIGENCE_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    const logData = {
      step,
      organizationId,
      timestamp,
      ...data
    };
    console.log(`[${timestamp}] [BI_STEP_${step.toUpperCase()}] [ORG:${organizationId}] ${message}`, logData);
  }
};

// Business intelligence error logging (always visible)
export const businessIntelligenceErrorLog = (operation, organizationId, error, context = {}) => {
  const timestamp = new Date().toISOString();
  const logData = {
    operation,
    organizationId,
    error: error.message,
    stack: error.stack,
    timestamp,
    ...context
  };
  console.error(`[${timestamp}] [BI_ERROR] [ORG:${organizationId}] [${operation}] ${error.message}`, logData);
};

// Business intelligence performance logging
export const businessIntelligencePerfLog = (operation, organizationId, duration, context = {}) => {
  if (!DISABLE_BUSINESS_INTELLIGENCE_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [BI_PERF] [ORG:${organizationId}] [${operation}] Duration: ${duration}ms`, context);
  }
};

// Enhanced receptionist logging with detailed context
export const receptionistDetailLog = (operation, message, context = {}) => {
  if (DISABLE_RECEPTIONIST_DEBUG_LOGS) return;
  const timestamp = new Date().toISOString();
  const logData = {
    operation,
    timestamp,
    ...context
  };
  console.log(`[${timestamp}] [RECEPTIONIST_DETAIL] [${operation}] ${message}`, logData);
};

// Receptionist error logging
export const receptionistErrorLog = (operation, error, context = {}) => {
  const timestamp = new Date().toISOString();
  const logData = {
    operation,
    error: error.message,
    stack: error.stack,
    timestamp,
    ...context
  };
  console.error(`[${timestamp}] [RECEPTIONIST_ERROR] [${operation}] ${error.message}`, logData);
};

// Receptionist performance logging
export const receptionistPerfLog = (operation, duration, context = {}) => {
  if (DISABLE_RECEPTIONIST_DEBUG_LOGS) return;
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [RECEPTIONIST_PERF] [${operation}] Duration: ${duration}ms`, context);
};

// Phone Book logging functions
export const phoneBookLog = (message, data = null) => {
  if (!DISABLE_PHONE_BOOK_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    if (data) {
      console.log(`[${timestamp}] [PHONE_BOOK] ${message}`, data);
    } else {
      console.log(`[${timestamp}] [PHONE_BOOK] ${message}`);
    }
  }
};

export const phoneBookDetailLog = (operation, message, context = {}) => {
  if (!DISABLE_PHONE_BOOK_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    const timestamp = new Date().toISOString();
    const logData = {
      operation,
      timestamp,
      ...context
    };
    console.log(`[${timestamp}] [PHONE_BOOK_DETAIL] [${operation}] ${message}`, logData);
  }
};

export const phoneBookErrorLog = (operation, error, context = {}) => {
  const timestamp = new Date().toISOString();
  const logData = {
    operation,
    error: error.message,
    stack: error.stack,
    timestamp,
    ...context
  };
  console.error(`[${timestamp}] [PHONE_BOOK_ERROR] [${operation}] ${error.message}`, logData);
};

export const phoneBookPerfLog = (operation, duration, context = {}) => {
  if (!DISABLE_PHONE_BOOK_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [PHONE_BOOK_PERF] [${operation}] Duration: ${duration}ms`, context);
  }
};

// Helper function to determine if a log should be shown based on the current log level
export const shouldLog = (level) => {
  return CURRENT_LOG_LEVEL >= level;
};

// ============================================================================
// GENERIC STRUCTURED LOGGING FUNCTIONS
// ============================================================================
// These functions provide a consistent, structured logging API that:
// 1. Respects the CURRENT_LOG_LEVEL setting
// 2. Provides a unified interface for all logging needs
// 3. Includes category tags for easier log filtering
// 4. Outputs structured data for log aggregation tools

/**
 * Log a DEBUG level message - detailed debugging information
 * @param {string} category - Log category (e.g., 'Transfers', 'Autodialer')
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logDebug = (category, message, data = null) => {
    if (CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
        const logLine = `[${category}] ${message}`;
        if (data) {
            console.log(logLine, data);
        } else {
            console.log(logLine);
        }
    }
};

/**
 * Log an INFO level message - general information about system state
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logInfo = (category, message, data = null) => {
    if (CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
        const logLine = `[${category}] ${message}`;
        if (data) {
            console.log(logLine, data);
        } else {
            console.log(logLine);
        }
    }
};

/**
 * Log an IMPORTANT level message - key state transitions and significant events
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logImportant = (category, message, data = null) => {
    if (CURRENT_LOG_LEVEL >= LOG_LEVELS.IMPORTANT) {
        const logLine = `[${category}] ${message}`;
        if (data) {
            console.log(logLine, data);
        } else {
            console.log(logLine);
        }
    }
};

/**
 * Log a CRITICAL level message - always shown, for errors and failures
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logCritical = (category, message, data = null) => {
    const logLine = `[CRITICAL][${category}] ${message}`;
    if (data) {
        console.error(logLine, data);
    } else {
        console.error(logLine);
    }
};

/**
 * Log an ERROR - always shown, uses console.error
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object|Error} error - Error object or structured data
 */
export const logError = (category, message, error = null) => {
    const logLine = `[ERROR][${category}] ${message}`;
    if (error) {
        console.error(logLine, error);
    } else {
        console.error(logLine);
    }
};

/**
 * Log a WARNING - shown at INFO level and above
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logWarn = (category, message, data = null) => {
    if (CURRENT_LOG_LEVEL >= LOG_LEVELS.INFO) {
        const logLine = `[WARN][${category}] ${message}`;
        if (data) {
            console.warn(logLine, data);
        } else {
            console.warn(logLine);
        }
    }
};

/**
 * Log a TRACE level message - extremely verbose, internal state changes
 * @param {string} category - Log category
 * @param {string} message - Log message
 * @param {object} data - Optional structured data
 */
export const logTrace = (category, message, data = null) => {
    if (CURRENT_LOG_LEVEL >= LOG_LEVELS.TRACE) {
        const logLine = `[TRACE][${category}] ${message}`;
        if (data) {
            console.log(logLine, data);
        } else {
            console.log(logLine);
        }
    }
};
// ============================================================================

// Reporting and analytics logging functions
export const reportingLog = (message, data = null) => {
  if (!DISABLE_REPORTING_DEBUG_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    const timestamp = new Date().toISOString();
    if (data) {
      console.log(`[${timestamp}] [Reporting] ${message}`, data);
    } else {
      console.log(`[${timestamp}] [Reporting] ${message}`);
    }
  }
};

export const adminStatusLog = (message, data = null) => {
  if (!DISABLE_ADMIN_STATUS_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[AdminStatus] ${message}`, data);
    } else {
      console.log(`[AdminStatus] ${message}`);
    }
  }
};

export const onlineUsersLog = (message, data = null) => {
  if (!DISABLE_ONLINE_USERS_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`[OnlineUsers] ${message}`, data);
    } else {
      console.log(`[OnlineUsers] ${message}`);
    }
  }
};

export const transferMetricsLog = (message, data = null) => {
  if (!DISABLE_TRANSFER_METRICS_LOGS && CURRENT_LOG_LEVEL >= LOG_LEVELS.DEBUG) {
    if (data) {
      console.log(`DEBUG: ${message}`, data);
    } else {
      console.log(`DEBUG: ${message}`);
    }
  }
};

// ============================================================================
// PRODUCTION-AWARE VERBOSE LOGGING
// ============================================================================
// Use these for noisy operational logs that should be silenced in production

/**
 * Production-aware verbose log - only shows in development
 * Use for detailed operational logs like "Debited $X from org", "Using DID +X"
 */
export const verboseLog = (message, data = null) => {
    if (IS_PRODUCTION) return; // Silent in production
    if (data) {
        console.log(message, data);
    } else {
        console.log(message);
    }
};

/**
 * Production-aware verbose log with category prefix
 */
export const verboseCategoryLog = (category, message, data = null) => {
    if (IS_PRODUCTION) return; // Silent in production
    const logLine = `[${category}] ${message}`;
    if (data) {
        console.log(logLine, data);
    } else {
        console.log(logLine);
    }
};

/**
 * Dial loop specific verbose log - silenced in production
 * For high-frequency dial loop operations
 */
export const dialLoopVerboseLog = (message, data = null) => {
    if (IS_PRODUCTION || DISABLE_AUTODIALER_DEBUG_LOGS) return;
    if (data) {
        console.log(`[DialLoop] ${message}`, data);
    } else {
        console.log(`[DialLoop] ${message}`);
    }
};

/**
 * Billing verbose log - silenced in production
 */
export const billingVerboseLog = (message, data = null) => {
    if (IS_PRODUCTION || DISABLE_BILLING_DEBUG_LOGS) return;
    if (data) {
        console.log(`[Billing] ${message}`, data);
    } else {
        console.log(`[Billing] ${message}`);
    }
};

/**
 * DID lookup verbose log - silenced in production
 */
export const didVerboseLog = (message, data = null) => {
    if (IS_PRODUCTION || DISABLE_DID_LOOKUP_LOGS) return;
    if (data) {
        console.log(`[DID] ${message}`, data);
    } else {
        console.log(`[DID] ${message}`);
    }
};

/**
 * Webhook verbose log - silenced in production
 */
export const webhookVerboseLog = (message, data = null) => {
    if (IS_PRODUCTION || DISABLE_WEBHOOK_DEBUG_LOGS) return;
    if (data) {
        console.log(`[Webhook] ${message}`, data);
    } else {
        console.log(`[Webhook] ${message}`);
    }
};

// ============================================================================
// WHISPER TRANSFER LOGGING
// ============================================================================
// These logs are ALWAYS shown (not silenced in production) for debugging whisper transfers

/**
 * Whisper transfer log - always visible for debugging transfer issues
 * Use [WHISPER] prefix for easy grep filtering in production logs
 */
export const whisperLog = (message, data = null) => {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [WHISPER] ${message}`;
    if (data) {
        console.log(logLine, data);
    } else {
        console.log(logLine);
    }
};

/**
 * Whisper transfer error log - always visible
 */
export const whisperErrorLog = (message, error = null) => {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [WHISPER ERROR] ${message}`;
    if (error) {
        console.error(logLine, error);
    } else {
        console.error(logLine);
    }
};

/**
 * Whisper transfer phase log - tracks transfer lifecycle phases
 */
export const whisperPhaseLog = (phase, transferId, data = null) => {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [WHISPER][PHASE:${phase}] transferId=${transferId}`;
    if (data) {
        console.log(logLine, data);
    } else {
        console.log(logLine);
    }
};

// ============================================================================

// --- Reporting Implementation ---
export async function getErrorMetrics(organization_id) {
  if (!organization_id) {
    return { total_errors: 0, critical_errors: 0 }; // Return zero for safety
  }
  
  // Since error_logs table doesn't exist, return default metrics
  // In the future, this could be implemented when error logging is set up
  try {
    return {
      total_errors: 0,
      critical_errors: 0
    };
  } catch (err) {
    console.error(`Unexpected error in getErrorMetrics for org ${organization_id}:`, err);
    return { total_errors: 0, critical_errors: 0 };
  }
}
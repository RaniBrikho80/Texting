import { authenticateToken } from "../../../shared/middleware/auth.js";
import {
    logError,
    logTrace,
    logWarn,
    logInfo,
    logCritical,
    logImportant,
    logDebug,
} from "../../../../logger.js";
import { loggingConfig } from "../../../shared/index.js";
const { DISABLE_ACTIVE_CALLS_DEBUG_LOGS } = loggingConfig;
import { createClient } from "@supabase/supabase-js";
import express from "express";
import twilio from "twilio";
import dotenv from "dotenv";
import { v4 as uuidv4 } from "uuid";
import SmartTransferService from "./SmartTransferService.js";
import ZoomCredentialsService from "./ZoomCredentialsService.js";
import ZoomIntegrationService from "./ZoomIntegrationService.js";
import CallTranscriptService from "../../analytics/services/CallTranscriptService.js";
import PhoneBookService from "./PhoneBookService.js";
import {
    emitCallStarted,
    emitCallUpdated,
    emitCallEnded,
} from "./campaign-monitor-socket.js";
import activeCallsSocketEmitter from "./ActiveCallsSocketEmitter.js";
import orgAdminEmailService from "../../notifications/services/OrgAdminEmailService.js";

// Load environment variables
dotenv.config();

// Initialize all environment variables first
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID; // Renamed
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN; // Renamed
const TWILIO_MASTER_API_KEY = process.env.TWILIO_MASTER_API_KEY; // Renamed
const TWILIO_MASTER_API_SECRET = process.env.TWILIO_MASTER_API_SECRET; // Renamed
// These globals are likely to be deprecated for org-specific operations
const GLOBAL_TWILIO_TWIML_APP_SID = process.env.TWILIO_TWIML_APP_SID;
const GLOBAL_TWILIO_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER;

// Add maximum wait time for calls on hold (10 minutes)
const MAX_WAIT_TIME_MS = 10 * 60 * 1000;

// Validate required Master environment variables
if (!TWILIO_MASTER_ACCOUNT_SID || !TWILIO_MASTER_AUTH_TOKEN) {
    logCritical(
        "Transfers",
        "FATAL: Missing Master Twilio credentials (TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN)",
    );
    process.exit(1);
}
// Warn if other global Twilio vars are missing, as their necessity is under review
if (!TWILIO_MASTER_API_KEY || !TWILIO_MASTER_API_SECRET) {
    logWarn(
        "Transfers",
        "TWILIO_MASTER_API_KEY or TWILIO_MASTER_API_SECRET missing. Master operations requiring these may fail.",
    );
}
if (!GLOBAL_TWILIO_TWIML_APP_SID) {
    logWarn(
        "Transfers",
        "Global TWILIO_TWIML_APP_SID missing. Ensure TwiML apps are handled per organization.",
    );
}
if (!GLOBAL_TWILIO_PHONE_NUMBER) {
    logWarn(
        "Transfers",
        "Global TWILIO_PHONE_NUMBER missing. Ensure caller IDs are handled per organization.",
    );
}

// Reference existing Supabase config
// Validate required environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables",
    );
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
});

// Add debug mode configuration
const DEBUG_MODE = process.env.DEBUG_MODE === "true";

// Import logging configuration
import {
    LOG_LEVELS,
    CURRENT_LOG_LEVEL,
    DISABLE_HEARTBEAT_LOGS,
    DISABLE_STATUS_BROADCAST_LOGS,
    DISABLE_DEVICE_STATUS_LOGS,
} from "../../../shared/logging-config.js";
import { getTwilioClientForOrganization, getMatchingDID } from "./dids.js"; // Import for org-specific clients and DIDs

// Using imported logging functions from logger.js

// Modify debugLog utility to only log errors and failures using structured logger
const debugLog = (category, ...args) => {
    // Only log errors and failed calls
    if (
        category === "error" ||
        (category === "call-status" && args[0]?.includes?.("failed")) ||
        (category === "transfer" && args[0]?.includes?.("failed"))
    ) {
        logError("Transfers", category, ...args);
    }
};

// TransferQueue class for managing concurrent transfers
class TransferQueue {
    constructor() {
        this.pendingTransfers = []; // Flat array of all pending transfers (legacy compatibility)
        this.pendingTransfersByOrg = new Map(); // Key: organization_id, Value: array of transfer requests
        this.isProcessing = false;
        this.mutex = new Mutex(); // Global mutex for now, consider per-org if contention is high
        this.maxRetries = 3;
        this.processorInterval = null;
    }

    /**
     * Add a transfer request to the queue
     */
    add(transferRequest, organization_id) {
        if (!organization_id) {
            logCritical(
                "QUEUE_ADD",
                "organization_id is required to add a transfer request",
            );
            throw new Error(
                "organization_id is required to add a transfer request",
            );
        }
        // Ensure request has a unique ID and timestamp, and includes organization_id
        const request = {
            ...transferRequest,
            id: transferRequest.id || uuidv4(),
            timestamp: transferRequest.timestamp || Date.now(),
            retries: 0,
            organization_id, // Store organization_id with the request
        };

        if (!this.pendingTransfersByOrg.has(organization_id)) {
            this.pendingTransfersByOrg.set(organization_id, []);
        }
        const orgQueue = this.pendingTransfersByOrg.get(organization_id);

        // Deduplication (org-scoped)
        const exists = orgQueue.some(
            (t) =>
                (t.callSid &&
                    request.callSid &&
                    t.callSid === request.callSid) ||
                (t.callId && request.callId && t.callId === request.callId),
        );

        if (exists) {
            logInfo(
                "QUEUE",
                `Duplicate transfer request detected for org ${organization_id}, skipping add`,
                {
                    callSid: request.callSid,
                    transferTo: request.transferTo,
                    organization_id,
                },
            );
            return request;
        }

        logInfo("QUEUE", `Adding request to queue for org ${organization_id}`, {
            callSid: request.callSid,
            transferTo: request.transferTo,
            organization_id,
            position: orgQueue.length + 1,
        });

        orgQueue.push(request);

        // Start the queue processor if it's not already running
        if (!this.isProcessing) {
            this.startProcessor();
        }

        // If queue is running but idle, and mutex is free, trigger immediate processing
        if (this.isProcessing && !this.mutex.isLocked()) {
            this.processNext();
        }

        return request;
    }

    /**
     * Start processing the queue
     */
    startProcessor() {
        if (this.isProcessing) return;

        this.isProcessing = true;
        logInfo("QUEUE", "Starting queue processor");

        // Process immediately and then set up interval
        this.processNext();

        // Set up interval to check queue every 5 seconds
        this.processorInterval = setInterval(() => this.processNext(), 5000);
    }

    /**
     * Stop the queue processor
     */
    stopProcessor() {
        if (!this.isProcessing) return;

        clearInterval(this.processorInterval);
        this.processorInterval = null;
        this.isProcessing = false;
        logInfo("QUEUE", "Stopped queue processor");
    }

    /**
     * Process the next pending transfer in the queue
     */
    async processNext() {
        this.isProcessing = true;

        try {
            let processedThisCycle = false;
            let reasonForNoProcessing = "no-pending-transfers-across-orgs";

            // Iterate over a copy of keys in case an org's queue becomes empty and is deleted during processing
            const orgIds = Array.from(this.pendingTransfersByOrg.keys());

            for (const orgId of orgIds) {
                const orgQueue = this.pendingTransfersByOrg.get(orgId);
                if (orgQueue && orgQueue.length > 0) {
                    reasonForNoProcessing = "mutex-locked-or-handler-error"; // Default if we enter loop but don't process
                    // Check if we can obtain the mutex (global for now)
                    if (this.mutex.isLocked()) {
                        logInfo(
                            "QUEUE",
                            `Queue mutex locked, will try again later for org ${orgId}`,
                        );
                        continue; // Try next org or wait for next interval
                    }

                    logDebug(
                        "QUEUE",
                        `Attempting to acquire queue mutex for org ${orgId}`,
                    );
                    await this.mutex.acquire();
                    logDebug("QUEUE", `Queue mutex acquired for org ${orgId}`);

                    try {
                        // Re-check queue length after acquiring mutex
                        const currentOrgQueue =
                            this.pendingTransfersByOrg.get(orgId); // Get fresh reference
                        if (!currentOrgQueue || currentOrgQueue.length === 0) {
                            logInfo(
                                "QUEUE",
                                `Queue for org ${orgId} empty after acquiring mutex`,
                            );
                            if (
                                this.pendingTransfersByOrg.get(orgId)
                                    ?.length === 0
                            ) {
                                // defensive check
                                this.pendingTransfersByOrg.delete(orgId);
                            }
                            this.mutex.release();
                            continue;
                        }

                        const transfer = currentOrgQueue[0];
                        logInfo(
                            "QUEUE",
                            `Processing next transfer in queue for org ${orgId}`,
                            {
                                transferId: transfer.id,
                                callSid: transfer.callSid,
                                transferTo: transfer.transferTo,
                                retries: transfer.retries,
                                organization_id: transfer.organization_id,
                            },
                        );

                        try {
                            if (transfer.handler) {
                                // Ensure handler is aware of the organization context if needed
                                // The transfer object itself now carries organization_id
                                await transfer.handler(transfer);
                                currentOrgQueue.shift(); // Remove from this org's queue
                                processedThisCycle = true;
                                logInfo(
                                    "QUEUE",
                                    `Successfully processed and removed transfer from org ${orgId} queue, remaining: ${currentOrgQueue.length}`,
                                );
                                if (currentOrgQueue.length === 0) {
                                    this.pendingTransfersByOrg.delete(orgId);
                                }
                                // Potentially process more for this org if mutex allows and fairness is desired
                                // For now, we process one per org per `processNext` call to ensure fairness across orgs
                                this.mutex.release();
                                break; // Processed one, move to next `processNext` cycle for fairness
                            } else {
                                throw new Error(
                                    "No handler defined for transfer request",
                                );
                            }
                        } catch (error) {
                            transfer.retries++;
                            transfer.lastError = error.message;
                            logCritical(
                                "QUEUE",
                                `Transfer processing error for org ${orgId}: ${error.message}`,
                                {
                                    /* ... */
                                },
                            );
                            if (transfer.retries >= this.maxRetries) {
                                currentOrgQueue.shift();
                                if (currentOrgQueue.length === 0) {
                                    this.pendingTransfersByOrg.delete(orgId);
                                }
                                logCritical(
                                    "QUEUE",
                                    `Transfer failed after maximum retries for org ${orgId}`,
                                    {
                                        /* ... */
                                    },
                                );
                            }
                            // Keep it in the queue for retry if not maxed out
                        }
                    } finally {
                        if (this.mutex.isLocked()) this.mutex.release(); // Ensure mutex is released
                        logDebug(
                            "QUEUE",
                            `Queue processing mutex released for org ${orgId}`,
                        );
                    }
                } else if (orgQueue && orgQueue.length === 0) {
                    // Cleanup empty queue for the org
                    this.pendingTransfersByOrg.delete(orgId);
                }
            }

            const totalPending = Array.from(
                this.pendingTransfersByOrg.values(),
            ).reduce((sum, q) => sum + q.length, 0);
            if (totalPending === 0 && this.isProcessing) {
                this.stopProcessor();
                reasonForNoProcessing = "all-org-queues-empty";
            }

            if (!processedThisCycle) {
                return { processed: false, reason: reasonForNoProcessing };
            }
            return { processed: true }; // Indicate something was processed in this cycle

            // Check if we can obtain the mutex
            if (this.mutex.isLocked()) {
                logInfo("QUEUE", "Queue mutex locked, will try again later");
                return { processed: false, reason: "mutex-locked" };
            }

            logDebug("QUEUE", "Attempting to acquire queue mutex");
            await this.mutex.acquire();
            logDebug("QUEUE", "Queue mutex acquired");

            // This block is now part of the loop inside the try block above.
            // The logic for acquiring mutex, getting a transfer, calling handler,
            // and handling retries/success is now per-organization within the loop.
        } catch (error) {
            logCritical("QUEUE", "Critical error in queue processor", {
                error: error.message,
                stack: error.stack,
            });
            return { processed: false, error: error.message };
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Get the total queue length across all organizations
     */
    getQueueLength() {
        let totalLength = 0;
        if (this.pendingTransfersByOrg) {
            for (const [orgId, queue] of this.pendingTransfersByOrg) {
                totalLength += queue.length;
            }
        }
        return totalLength;
    }

    /**
     * Get the queue length for a specific organization
     */
    getQueueLengthForOrg(organization_id) {
        if (!this.pendingTransfersByOrg || !organization_id) {
            return 0;
        }
        const orgQueue = this.pendingTransfersByOrg.get(organization_id);
        return orgQueue ? orgQueue.length : 0;
    }
}

// Mutex implementation for critical sections
class Mutex {
    constructor() {
        this.queue = [];
        this.locked = false;
        this.lockTimestamp = null;

        // Start watchdog timer to detect stale locks
        setInterval(() => {
            if (this.locked && this.lockTimestamp) {
                const heldMs = Date.now() - this.lockTimestamp;
                if (heldMs > 30000) {
                    // 30 seconds
                    logWarn(
                        "Transfers",
                        `Lock held for ${heldMs}ms (>30s), forcibly releasing to prevent deadlock`,
                    );
                    this.forceRelease();
                }
            }
        }, 10000); // Check every 10 seconds
    }

    async acquire() {
        if (!this.locked) {
            this.locked = true;
            this.lockTimestamp = Date.now();
            return;
        }

        return new Promise((resolve) => {
            this.queue.push(() => {
                this.locked = true;
                this.lockTimestamp = Date.now();
                resolve();
            });
        });
    }

    release() {
        if (this.queue.length > 0) {
            const nextResolver = this.queue.shift();
            nextResolver();
        } else {
            this.locked = false;
            this.lockTimestamp = null;
        }
    }

    forceRelease() {
        logWarn("Transfers", "Forcibly releasing lock and clearing queue");
        this.locked = false;
        this.lockTimestamp = null;
        while (this.queue.length > 0) {
            const nextResolver = this.queue.shift();
            nextResolver();
        }
    }

    // Add isLocked method to check if mutex is currently locked
    isLocked() {
        return this.locked;
    }
}

// Initialize Twilio client inside the class constructor instead
class CallTracker {
    constructor() {
        this.activeCalls = new Map(); // Restored temporarily - many parts of code still depend on this
        this.clients = new Set(); // Client management needs org-scoping during addClient
        // this.client is now deprecated for org-specific operations.
        // Operations should use getTwilioClientForOrganization(orgId).
        // A master client can be instantiated if needed for true master account tasks.
        // this.masterTwilioClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
        // REMOVED: this.activeAgents = new Map(); // Supabase is the source of truth
        this.heartbeatIntervals = new Map(); // Key: agentId (email), Value: intervalId. Assumes agent email is unique enough for this.
        this.callCheckQueuesByOrg = new Map(); // Org-scoped: Map<orgId, Map<callSid, checkData>>
        // this.voicemailDetectionQueue = new Map(); // Consider if this needs org-scoping or different handling
        // this.transferQueue = new Map(); // Replaced by TransferQueue class instance
        this.processingCallCheckQueue = false; // Flag specific to _processCallCheckQueue
        this.isMassCallMode = false;
        this.lastBroadcastByOrg = new Map(); // Org-scoped: Map<orgId, timestamp>
        this.broadcastDebounceTime = 1000; // 1 second

        // Add transfer queue system
        this.transferQueueSystem = new TransferQueue();

        // Add mutex for agent selection and updates
        this.agentMutex = new Mutex();

        // Add mapping between Ultravox call IDs and Twilio call SIDs
        this.ultravoxToTwilioMap = new Map();

        // Performance metrics
        this.metrics = {
            totalCalls: 0,
            successfulCalls: 0,
            failedCalls: 0,
            averageCallDuration: 0,
            lastMinuteCalls: 0,
            lastMinuteTimestamp: Date.now(),
        };

        // Process call check queue every 2.5 seconds to allow proper call progression
        setInterval(() => this._processCallCheckQueue(), 5000); // Changed from 2.5s to 5s

        // Cleanup intervals
        setInterval(() => this.cleanupStaleCalls(), 30000);
        setInterval(() => this.cleanupInactiveAgents(), 15000); // Changed from 5s to 15s
        // setInterval(() => this._logActiveAgents(), 15000); // Disabled active agent logging as per request

        // Log credentials availability for debugging
        debugLog(
            "system",
            "Master Twilio credentials for transfers.js loaded:",
            {
                masterAccountSid: TWILIO_MASTER_ACCOUNT_SID
                    ? "Present"
                    : "Missing",
                masterAuthToken: TWILIO_MASTER_AUTH_TOKEN
                    ? "Present"
                    : "Missing",
                masterApiKey: TWILIO_MASTER_API_KEY ? "Present" : "Missing",
                // apiSecret is sensitive
            },
        );

        // Start monitoring intervals - reduced frequency to prevent database overload
        setInterval(() => this._monitorCalls(), 30000); // Changed from 5s to 30s
        // setInterval(() => this._checkMassCallMode(), 60000); // Commented out: _checkMassCallMode method does not exist
    }

    // Modify _logActiveAgents to only show when there are active agents and not in mass call mode
    /**
     * Log active agents, org-scoped.
     * If organization_id is provided, only show agents for that org.
     */
    async _logActiveAgents(organization_id = null) {
        if (this.isMassCallMode) return;

        let agents = [];
        try {
            let query = supabase
                .from("softphone_extensions")
                .select(
                    "user_email, extension, status, last_seen, organization_id",
                );
            if (organization_id) {
                query = query.eq("organization_id", organization_id);
            }
            const { data, error } = await query;
            if (!error && data) {
                agents = data.map((agent) => ({
                    agentId: agent.user_email,
                    extension: agent.extension,
                    status: agent.status,
                    lastUpdated: agent.last_seen,
                    organization_id: agent.organization_id,
                }));
            }
        } catch (err) {
            logError(
                "Transfers",
                "Error fetching active agents for logging:",
                err,
            );
        }

        // Only show the table if there are active agents
        if (agents.length > 0) {
            logDebug(
                "Transfers",
                `=== Active Agents Status === Org: ${organization_id || "all"} | Total: ${agents.length}`,
                { agents },
            );
        }
    }

    async addClient(client, organization_id = null) {
        this.clients.add(client);
        // Send initial data to new client, org-scoped if provided
        // Fetch active calls from Supabase instead of in-memory storage
        try {
            let query = supabase
                .from("calls")
                .select("*")
                .not(
                    "status",
                    "in",
                    '("completed","failed","busy","no-answer","canceled")',
                );

            if (organization_id) {
                query = query.eq("organization_id", organization_id);
            }

            const { data: calls, error } = await query;
            const callsData = calls || [];

            client.write(`data: ${JSON.stringify(callsData)}\n\n`);
        } catch (error) {
            logError(
                "Transfers",
                "Error fetching active calls for client:",
                error,
            );
            client.write(`data: ${JSON.stringify([])}\n\n`);
        }
    }

    removeClient(client) {
        this.clients.delete(client);
    }

    // Add method to register active agents
    async registerAgent(
        email,
        extension,
        organization_id,
        initialStatus = "offline",
    ) {
        logDebug("Transfers", "Registering agent:", {
            email,
            extension,
            organization_id,
            initialStatus,
        });

        const now = new Date();
        let retryCount = 0;
        const maxRetries = 3;

        // First, fetch the existing extension data from Supabase (org-scoped)
        const { data: extensionData, error: extensionError } = await supabase
            .from("softphone_extensions")
            .select("client_name")
            .eq("extension", extension)
            .eq("organization_id", organization_id)
            .maybeSingle();

        if (extensionError) {
            logError(
                "Transfers",
                "Error fetching extension data:",
                extensionError,
            );
            throw new Error("Failed to fetch extension data");
        }

        // Use the client name from Supabase, or create a new one with the correct format
        const clientName =
            extensionData?.client_name || `client:extension${extension}`;

        // Create agent object with consistent device status
        const agentPayload = {
            // Renamed to avoid confusion with a stateful agent object
            agentId: email,
            extension: extension,
            organization_id: organization_id, // Add organization_id here
            status: initialStatus,
            deviceStatus:
                initialStatus === "available" ? "available" : "offline",
            lastHeartbeat: now.getTime(),
            lastUpdated: now.toISOString(),
            clientName: clientName.startsWith("client:")
                ? clientName
                : `client:${clientName}`,
        };

        while (retryCount < maxRetries) {
            try {
                const { data, error } = await supabase
                    .from("softphone_extensions")
                    .upsert(
                        {
                            user_email: email,
                            extension: extension,
                            organization_id: organization_id,
                            status: initialStatus,
                            last_seen: now.toISOString(),
                            device_status: agentPayload.deviceStatus, // Use agentPayload
                            client_name: clientName,
                        },
                        {
                            onConflict: "user_email,organization_id", // Ensure this conflict target is correct for your schema
                        },
                    )
                    .select()
                    .single();

                if (error) {
                    // Log error but continue if it's just the missing column
                    if (
                        error.code === "PGRST204" &&
                        error.message.includes("device_status")
                    ) {
                        logDebug(
                            "Transfers",
                            "Ignoring device_status column error - continuing with registration",
                        );
                        break;
                    }
                    throw error;
                }
                logDebug("Transfers", "Supabase update successful:", data);
                break;
            } catch (error) {
                logError(
                    "Transfers",
                    `Error updating Supabase (attempt ${retryCount + 1}):`,
                    error,
                );
                retryCount++;
                if (retryCount < maxRetries) {
                    await new Promise((resolve) =>
                        setTimeout(resolve, 1000 * retryCount),
                    );
                }
            }
        }

        // Set up heartbeat interval only if agent is available
        if (
            !this.heartbeatIntervals.has(email) &&
            initialStatus === "available"
        ) {
            const heartbeatInterval = setInterval(
                () => this._checkAgentHeartbeat(email),
                5000,
            );
            logDebug("Transfers", `Created heartbeat interval for ${email}`);
            this.heartbeatIntervals.set(email, heartbeatInterval);
        }

        // REMOVED: Do not store agent in this.activeAgents. Supabase is the source of truth.
        // The 'agent' variable here was a temporary payload for the upsert.
        logDebug(
            "Transfers",
            "Agent registration processed for Supabase:",
            agentPayload,
        );

        await this._broadcastAgentStatus();

        // If agent is available after registration, trigger transfer queue processing
        // Use initialStatus and organization_id for this check, as 'agent' is just a payload
        if (initialStatus === "available") {
            logDebug(
                "Transfers",
                `Agent ${email} (org: ${organization_id}) registered as available - triggering transfer queue processing`,
            );
            // Schedule processing without holding any mutexes to avoid deadlock
            setTimeout(async () => {
                try {
                    await this.processNextQueuedTransfer(organization_id); // Pass organization_id
                } catch (err) {
                    logError(
                        "Transfers",
                        `Error processing transfer queue for org ${organization_id}:`,
                        err,
                    );
                }
            }, 0);
        }

        return agentPayload;
    }

    // Enhanced cleanupInactiveAgents method with improved queue checking and better logging
    cleanupInactiveAgents() {
        logDebug("CLEANUP", "Starting inactive agents cleanup");
        const now = Date.now();
        let agentsChecked = 0;
        let statusChanges = 0;

        // Iterate through all active agents and check if they're still active
        // Org-scoped cleanup: For each organization, only clean up agents belonging to that org.
        (async () => {
            const { data: orgs, error: orgsError } = await supabase
                .from("organizations")
                .select("id");

            if (orgsError) {
                logError(
                    "CLEANUP_AGENTS",
                    "Failed to fetch organizations for agent cleanup.",
                    orgsError,
                );
                return;
            }
            if (!orgs || orgs.length === 0) {
                logInfo(
                    "CLEANUP_AGENTS",
                    "No organizations found to cleanup agents for.",
                );
                return;
            }

            let totalAgentsCheckedThisRun = 0;
            let totalStatusChangesThisRun = 0;

            for (const org of orgs) {
                const orgId = org.id;
                let orgSpecificStatusChanges = 0;
                logTrace(
                    "CLEANUP_AGENTS",
                    `Checking agents for organization: ${orgId}`,
                );

                const { data: agentsInOrg, error: agentsError } = await supabase
                    .from("softphone_extensions")
                    .select("user_email, status, last_seen, device_status")
                    .eq("organization_id", orgId);

                if (agentsError) {
                    logError(
                        "CLEANUP_AGENTS",
                        `Failed to fetch agents for org ${orgId}.`,
                        agentsError,
                    );
                    continue;
                }
                if (!agentsInOrg || agentsInOrg.length === 0) {
                    logTrace(
                        "CLEANUP_AGENTS",
                        `No agents found for org ${orgId}.`,
                    );
                    continue;
                }

                for (const agentData of agentsInOrg) {
                    totalAgentsCheckedThisRun++;
                    const agentId = agentData.user_email;
                    const lastSeen = agentData.last_seen
                        ? new Date(agentData.last_seen).getTime()
                        : 0;
                    const timeSinceLastSeen = now - lastSeen;
                    const longInactivityThreshold = 60 * 60 * 1000; // 1 hour
                    const shortInactivityThreshold = 35 * 1000; // 35 seconds (slightly more than heartbeat check)

                    let newStatus = agentData.status;
                    const previousStatus = agentData.status;
                    let statusReason = "";

                    if (
                        timeSinceLastSeen > longInactivityThreshold &&
                        agentData.status !== "offline"
                    ) {
                        newStatus = "offline";
                        statusReason = `Long inactivity (>1hr), last seen: ${agentData.last_seen}`;
                    } else if (
                        timeSinceLastSeen > shortInactivityThreshold &&
                        agentData.status === "available" &&
                        (agentData.device_status === "available" ||
                            agentData.device_status === "registered")
                    ) {
                        // If agent was available but missed a few heartbeats (covered by _checkAgentHeartbeat usually, but this is a fallback)
                        newStatus = "offline";
                        statusReason = `Short inactivity (>35s) while available, last seen: ${agentData.last_seen}`;
                    } else {
                        // Check for in-transfer status if not marked offline by inactivity
                        let isInTransfer = false;
                        try {
                            const {
                                data: transferCalls,
                                error: transferError,
                            } = await supabase
                                .from("call_transfers")
                                .select("call_sid", { count: "exact" })
                                .eq("agent_id", agentId)
                                .eq("organization_id", orgId)
                                .in("transfer_status", [
                                    "in-progress",
                                    "initiated",
                                ]) // Actively in transfer
                                .filter(
                                    "transfer_status",
                                    "not.eq",
                                    "completed",
                                )
                                .filter("transfer_status", "not.eq", "failed")
                                .filter("transfer_status", "not.eq", "busy")
                                .filter(
                                    "transfer_status",
                                    "not.eq",
                                    "no-answer",
                                )
                                .filter("transfer_status", "not.eq", "canceled")
                                .filter(
                                    "transfer_status",
                                    "not.eq",
                                    "voicemail",
                                );
                            if (transferError) throw transferError;
                            if (transferCalls && transferCalls.length > 0) {
                                isInTransfer = true;
                            }
                        } catch (err) {
                            logError(
                                "CLEANUP_AGENTS",
                                `[Org ${orgId}] Error checking active transfers for agent ${agentId}`,
                                err,
                            );
                        }

                        if (isInTransfer) {
                            if (newStatus !== "in-transfer") {
                                newStatus = "in-transfer";
                                statusReason = "Active transfer detected";
                            }
                        } else if (previousStatus === "in-transfer") {
                            // Was in transfer, but no active transfer now
                            newStatus =
                                agentData.device_status === "registered" ||
                                agentData.device_status === "available"
                                    ? "available"
                                    : "offline";
                            statusReason = `Transfer ended, device status: ${agentData.device_status}`;
                        }
                        // If not inactive, and not in transfer/exiting transfer, maintain current status unless device dictates otherwise
                        else if (
                            agentData.status !== "offline" &&
                            (agentData.device_status === "offline" ||
                                agentData.device_status === "unregistered")
                        ) {
                            newStatus = "offline";
                            statusReason = `Device is ${agentData.device_status}`;
                        } else if (
                            agentData.status === "offline" &&
                            (agentData.device_status === "registered" ||
                                agentData.device_status === "available") &&
                            !isInTransfer
                        ) {
                            newStatus = "available"; // Device came back online
                            statusReason = `Device became ${agentData.device_status} while agent was offline and not in transfer`;
                        }
                    }

                    if (newStatus !== previousStatus) {
                        logImportant(
                            "CLEANUP_AGENTS",
                            `[Org ${orgId}] Agent ${agentId} status changing: ${previousStatus} -> ${newStatus}. Reason: ${statusReason}`,
                        );
                        try {
                            await supabase
                                .from("softphone_extensions")
                                .update({
                                    status: newStatus,
                                    device_status:
                                        newStatus === "offline"
                                            ? "offline"
                                            : agentData.device_status,
                                    last_seen: new Date().toISOString(),
                                })
                                .eq("user_email", agentId)
                                .eq("organization_id", orgId);
                            orgSpecificStatusChanges++;
                            totalStatusChangesThisRun++;

                            if (
                                newStatus === "available" &&
                                previousStatus !== "available"
                            ) {
                                const orgQueue =
                                    this.transferQueueSystem.pendingTransfersByOrg.get(
                                        orgId,
                                    ) || [];
                                if (orgQueue.length > 0) {
                                    logImportant(
                                        "CLEANUP_AGENTS",
                                        `[Org ${orgId}] Agent ${agentId} became available. Queue length: ${orgQueue.length}. Triggering process.`,
                                    );
                                    setTimeout(async () => {
                                        try {
                                            await this.processNextQueuedTransfer(
                                                orgId,
                                            );
                                        } catch (e) {
                                            logError(
                                                "CLEANUP_AGENTS",
                                                `Error processing queue for org ${orgId} after agent ${agentId} available`,
                                                e,
                                            );
                                        }
                                    }, 500);
                                }
                            }
                        } catch (error) {
                            logError(
                                "CLEANUP_AGENTS",
                                `[Org ${orgId}] Failed to update agent ${agentId} status to ${newStatus}.`,
                                error,
                            );
                        }
                    }
                }
                if (orgSpecificStatusChanges > 0) {
                    await this._broadcastAgentStatus(orgId);
                }
            }
            logInfo(
                "CLEANUP_AGENTS",
                `Inactive agent cleanup finished. Total checked: ${totalAgentsCheckedThisRun}, Total DB status changes: ${totalStatusChangesThisRun}.`,
            );
        })();
        // Global statusChanges variable is not accurately reflecting total changes anymore due to per-org logic.
        // The logDebug at the end might be misleading.
        logDebug(
            "CLEANUP",
            `Cleanup initiated. Detailed logs above will show per-org changes.`,
        );
    }

    // Agent heartbeat check with transfer queue processing and structured logging
    async _checkAgentHeartbeat(agentId) {
        // Fetch agent from Supabase instead of in-memory
        let agent = null;
        try {
            const { data: agentData, error: agentError } = await supabase
                .from("softphone_extensions")
                .select("*")
                .eq("user_email", agentId)
                .maybeSingle();
            if (!agentError && agentData) {
                agent = {
                    agentId: agentData.user_email,
                    extension: agentData.extension,
                    status: agentData.status,
                    deviceStatus: agentData.device_status,
                    lastHeartbeat: agentData.last_seen,
                    clientName: agentData.client_name,
                    isInTransfer: false, // Default, will be set below if needed
                };
            }
        } catch (fetchErr) {
            logError(
                "Transfers",
                "Error fetching agent from Supabase:",
                fetchErr,
            );
        }
        if (!agent) return;

        const previousStatus = agent.status;
        const timeSinceLastHeartbeat = Math.floor(
            (Date.now() - agent.lastHeartbeat) / 1000,
        );

        // Check for active transfers by querying Supabase for in-progress calls assigned to this agent
        let isInTransfer = false;
        try {
            const { data: transferCalls, error } = await supabase
                .from("call_transfers")
                .select("call_sid")
                .eq("agent_id", agentId)
                .in("transfer_status", ["in-progress", "initiated"])
                .filter("transfer_status", "not.eq", "completed")
                .filter("transfer_status", "not.eq", "failed")
                .filter("transfer_status", "not.eq", "busy")
                .filter("transfer_status", "not.eq", "no-answer")
                .filter("status", "not.eq", "canceled");
            if (!error && transferCalls && transferCalls.length > 0) {
                isInTransfer = true;
            }
        } catch (err) {
            logError(
                "Transfers",
                `Error checking active transfers for agent ${agentId}:`,
                err,
            );
        }

        logTrace("HEARTBEAT", `Check for ${agentId}`, {
            timeSinceLastHeartbeat: timeSinceLastHeartbeat + "s",
            currentStatus: agent.status,
            deviceStatus: agent.deviceStatus,
            isInTransfer,
        });

        // Mark inactive agents as offline after 30 seconds without heartbeat
        if (timeSinceLastHeartbeat > 30 && agent.status !== "offline") {
            logImportant(
                "HEARTBEAT",
                `Agent ${agentId} inactive for ${timeSinceLastHeartbeat}s - marking offline`,
            );
            agent.status = "offline";
            agent.deviceStatus = "offline";
            agent.lastUpdated = new Date().toISOString();
            // No longer update agent in memory. All agent state is managed in Supabase.
            await this._broadcastAgentStatus();

            // Update database
            try {
                await supabase
                    .from("softphone_extensions")
                    .update({
                        status: "offline",
                        device_status: "offline",
                        last_seen: new Date().toISOString(),
                    })
                    .eq("user_email", agentId);

                logDebug(
                    "HEARTBEAT",
                    `Updated agent ${agentId} to offline in database due to inactivity`,
                );
            } catch (error) {
                logCritical(
                    "HEARTBEAT",
                    `Failed to update agent status in Supabase: ${error.message}`,
                );
            }

            return;
        }

        // Reset status if transfer ended
        if (agent.status === "in-transfer" && !isInTransfer) {
            logImportant(
                "HEARTBEAT",
                `Transfer ended for agent ${agentId} - resetting status`,
            );
            // Check device status to determine the correct status
            if (
                agent.deviceStatus === "registered" ||
                agent.deviceStatus === "available"
            ) {
                agent.status = "available";
            } else {
                agent.status = "offline";
            }
            agent.lastUpdated = new Date().toISOString();
            this.activeAgents.set(agentId, agent);

            // Update Supabase with the new status
            try {
                await supabase
                    .from("softphone_extensions")
                    .update({
                        status: agent.status,
                        last_seen: new Date().toISOString(),
                    })
                    .eq("user_email", agentId);

                logDebug(
                    "HEARTBEAT",
                    `Updated agent ${agentId} status to ${agent.status} in database`,
                );
            } catch (error) {
                logCritical(
                    "HEARTBEAT",
                    `Failed to update agent status in Supabase: ${error.message}`,
                );
            }

            // Broadcast agent status update
            await this._broadcastAgentStatus();

            // Check if agent became available and we should process queued transfers
            if (
                agent.status === "available" &&
                previousStatus !== "available"
            ) {
                logImportant(
                    "HEARTBEAT",
                    `Agent ${agentId} became available - checking transfer queue`,
                );

                // Check and process the transfer queue if there are waiting calls
                let totalQueuedCalls = 0;
                if (
                    this.transferQueueSystem &&
                    this.transferQueueSystem.pendingTransfersByOrg
                ) {
                    for (const [orgId, queue] of this.transferQueueSystem
                        .pendingTransfersByOrg) {
                        totalQueuedCalls += queue.length;
                    }
                    if (totalQueuedCalls > 0) {
                        logInfo(
                            "HEARTBEAT",
                            `Found ${totalQueuedCalls} calls in queue across all organizations`,
                        );
                    }

                    // Process the next queued transfer in a non-blocking way
                    setTimeout(async () => {
                        try {
                            const result =
                                await this.processNextQueuedTransfer();
                            logImportant(
                                "HEARTBEAT",
                                `Queue processing result: ${result ? "transferred" : "no action taken"}`,
                            );
                        } catch (error) {
                            logCritical(
                                "HEARTBEAT",
                                "Failed to process queued transfer",
                                {
                                    error: error.message,
                                    stack: error.stack,
                                    agentId,
                                },
                            );
                        }
                    }, 500);
                } else {
                    logInfo("HEARTBEAT", "No calls waiting in transfer queue");
                }
            }
        } else if (isInTransfer) {
            // Just update the flag if not already set
            if (!agent.isInTransfer) {
                logDebug(
                    "HEARTBEAT",
                    `Agent ${agentId} is in transfer - maintaining status`,
                );
                agent.isInTransfer = true;
                // REMOVED: No longer update agent in memory. All agent state is managed in Supabase.
            }
        }
    }

    // Update agent device status
    /**
     * Explicitly handle agent disconnect event.
     * Immediately resets agent status, clears transfer flags, stops heartbeat, updates DB, and broadcasts.
     */
    /**
     * Explicitly handle agent disconnect event, org-scoped.
     * Immediately resets agent status, clears transfer flags, stops heartbeat, updates DB, and broadcasts.
     * @param {string} agentId
     * @param {string} organization_id
     */
    async handleAgentDisconnect(agentId, organization_id) {
        await this.agentMutex.acquire();
        try {
            if (!organization_id) {
                logCritical(
                    "DISCONNECT_HANDLER",
                    `Organization ID is required to handle agent disconnect for ${agentId}`,
                );
                return;
            }
            // Fetch agent from Supabase, org-scoped
            let agentInfo = null; // Temporary info object, not for state
            try {
                const { data: agentData, error: agentError } = await supabase
                    .from("softphone_extensions")
                    .select("*")
                    .eq("user_email", agentId)
                    .eq("organization_id", organization_id)
                    .single();
                if (agentError) throw agentError;
                if (agentData) {
                    agentInfo = agentData; // Use fetched data
                }
            } catch (fetchErr) {
                logError(
                    "Transfers",
                    `Error fetching agent ${agentId} (org: ${organization_id}) from Supabase:`,
                    fetchErr,
                );
                // If agent not found, we might not need to proceed, or handle specific errors
                if (fetchErr.code === "PGRST116") {
                    // PostgREST error for "Not Found"
                    logWarn(
                        "Transfers",
                        `Agent ${agentId} (org: ${organization_id}) not found in Supabase during fetch.`,
                    );
                }
                // Depending on policy, might return or continue to ensure cleanup if partial state exists
            }

            // It's possible agentInfo is null if fetch failed or agent was already removed.
            // We'll still attempt cleanup like clearing heartbeat intervals as they are keyed by agentId.

            logDebug(
                "Transfers",
                `Cleaning up disconnect for agent ${agentId} (org: ${organization_id})`,
            );

            // Clear heartbeat interval if exists (keyed by agentId, not org-specific map for intervals)
            if (this.heartbeatIntervals.has(agentId)) {
                clearInterval(this.heartbeatIntervals.get(agentId));
                this.heartbeatIntervals.delete(agentId);
                logDebug(
                    "Transfers",
                    `Cleared heartbeat interval for ${agentId} (org: ${organization_id})`,
                );
            }

            // Update Supabase to set agent offline
            try {
                const { error: updateError } = await supabase
                    .from("softphone_extensions")
                    .update({
                        status: "offline",
                        device_status: "offline",
                        last_seen: new Date().toISOString(),
                    })
                    .eq("user_email", agentId)
                    .eq("organization_id", organization_id);
                if (updateError) throw updateError;
                logDebug(
                    "Transfers",
                    `Updated Supabase for agent ${agentId} (org: ${organization_id}) to offline.`,
                );
            } catch (error) {
                logError(
                    "Transfers",
                    `Failed to update Supabase for agent ${agentId} (org: ${organization_id}):`,
                    error,
                );
            }

            // Reassign or re-queue any calls assigned to this agent (org-scoped)
            try {
                const { data: callsToRequeue, error: callsError } =
                    await supabase
                        .from("call_transfers")
                        .select("call_sid") // Select call_sid for re-queuing
                        .eq("agent_id", agentId)
                        .eq("organization_id", organization_id)
                        .in("transfer_status", [
                            "waiting",
                            "queued",
                            "in-progress",
                        ]);

                if (callsError) {
                    logError(
                        "Transfers",
                        `Error fetching calls for agent ${agentId} (org: ${organization_id}):`,
                        callsError,
                    );
                } else if (callsToRequeue && callsToRequeue.length > 0) {
                    for (const call of callsToRequeue) {
                        logDebug(
                            "Transfers",
                            `Re-queuing call ${call.call_sid} (org: ${organization_id}) assigned to disconnected agent ${agentId}`,
                        );
                        // Update call_transfers table to mark the transfer as queued
                        await supabase
                            .from("call_transfers")
                            .update({
                                agent_id: null,
                                transfer_status: "queued",
                                updated_at: new Date().toISOString(),
                            })
                            .eq("call_sid", call.call_sid)
                            .eq("organization_id", organization_id);

                        this.cleanupCallMonitors(call.call_sid); // This is currently a no-op

                        const orgQueue =
                            this.transferQueueSystem.pendingTransfersByOrg.get(
                                organization_id,
                            ) || [];
                        const alreadyQueued = orgQueue.some(
                            (t) =>
                                t.callSid === call.call_sid ||
                                t.callId === call.call_sid,
                        );

                        if (!alreadyQueued) {
                            this.transferQueueSystem.add(
                                {
                                    callSid: call.call_sid,
                                    callId: call.call_sid, // Ensure callId is consistent
                                    tempConferenceName: call.conference_room,
                                    originalCallerNumber:
                                        call.original_caller_number ||
                                        call.phone_number ||
                                        call.to_number, // Fallback
                                    organization_id, // Ensure organization_id is passed
                                    handler: async (request) => {
                                        await this._processTransferRequest(
                                            request,
                                        );
                                    },
                                },
                                organization_id,
                            ); // Pass organization_id to add method
                            logDebug(
                                "Transfers",
                                `Call ${call.call_sid} (org: ${organization_id}) added back to transfer queue`,
                            );
                        } else {
                            logDebug(
                                "Transfers",
                                `Call ${call.call_sid} (org: ${organization_id}) already in transfer queue`,
                            );
                        }
                    }
                }
            } catch (requeueError) {
                logError(
                    "Transfers",
                    `Error re-queuing calls for agent ${agentId} (org: ${organization_id}):`,
                    requeueError,
                );
            }

            // Broadcast updated status for the specific organization
            await this._broadcastAgentStatus(organization_id);

            // Trigger transfer queue processing for the specific organization
            logDebug(
                "Transfers",
                `Triggering transfer queue processing for org ${organization_id} after disconnect of ${agentId}`,
            );
            setTimeout(() => {
                this.processNextQueuedTransfer(organization_id).catch((err) =>
                    logError(
                        "Transfers",
                        `Error processing transfer queue for org ${organization_id}:`,
                        err,
                    ),
                );
            }, 500); // Small delay to allow DB updates to propagate if needed, and to release mutex quickly
        } finally {
            this.agentMutex.release();
        }
    }

    /**
     * Cleanup transfer and queue monitor intervals for a call
     */
    // Monitoring intervals were previously used for in-memory real-time call state.
    // In the new Supabase-only architecture, all call and agent state is persistent and org-scoped.
    // This function is now a no-op, but left here for reference and future real-time enhancements.
    cleanupCallMonitors(callSid) {
        // No action needed; all monitoring is now persistent and org-scoped in Supabase.
        // If you need real-time or periodic background processing, use process-level intervals
        // that operate on Supabase data, not in-memory call objects.
        /*
        const call = this.activeCalls.get(callSid);
        if (!call) return;

        if (call.transferMonitorInterval) {
            clearInterval(call.transferMonitorInterval);
            delete call.transferMonitorInterval;
            console.log(`[Cleanup] Cleared transfer monitor interval for call ${callSid}`);
        }
        if (call.queueMonitorInterval) {
            clearInterval(call.queueMonitorInterval);
            delete call.queueMonitorInterval;
            console.log(`[Cleanup] Cleared queue monitor interval for call ${callSid}`);
        }
        */
    }

    async updateDeviceStatus(agentId, deviceStatus, organization_id) {
        await this.agentMutex.acquire();
        try {
            logDebug("Transfers", "Updating agent device status:", {
                agentId,
                deviceStatus,
                organization_id,
                timestamp: new Date().toISOString(),
            });

            if (!organization_id) {
                logCritical(
                    "UPDATE_DEVICE_STATUS",
                    `Organization ID is required for agent ${agentId}`,
                );
                this.agentMutex.release(); // Release mutex before returning
                return;
            }

            const now = new Date();
            let agent = null; // This will be a temporary representation of the agent's state from DB

            try {
                const { data: agentData, error: agentError } = await supabase
                    .from("softphone_extensions")
                    .select("*")
                    .eq("user_email", agentId)
                    .eq("organization_id", organization_id)
                    .single();

                if (agentError && agentError.code !== "PGRST116") {
                    // PGRST116: No rows found
                    throw agentError;
                }
                if (agentData) {
                    agent = {
                        // Populate agent with fetched data
                        agentId: agentData.user_email,
                        extension: agentData.extension,
                        status: agentData.status, // This is the status *before* this update
                        deviceStatus: agentData.device_status, // This is the deviceStatus *before* this update
                        lastHeartbeat: agentData.last_seen,
                        clientName: agentData.client_name,
                        organization_id: agentData.organization_id,
                    };
                }
            } catch (fetchErr) {
                logError(
                    "Transfers",
                    `Error fetching agent ${agentId} (org: ${organization_id}) from Supabase:`,
                    fetchErr,
                );
                // If fetch fails critically, release mutex and return
                this.agentMutex.release();
                return;
            }

            logDebug(
                "Transfers",
                `Current agent DB state for ${agentId} (org: ${organization_id}):`,
                {
                    exists: !!agent,
                    currentDBStatus: agent?.status,
                    currentDBDeviceStatus: agent?.deviceStatus,
                    extension: agent?.extension,
                    hasHeartbeatInterval:
                        !!this.heartbeatIntervals.get(agentId),
                },
            );

            if (!agent) {
                logDebug(
                    "Transfers",
                    `Agent ${agentId} (org: ${organization_id}) not found - attempting registration.`,
                );
                try {
                    // registerAgent is org-scoped. It handles upsert and returns the agent payload.
                    const registeredAgentPayload = await this.registerAgent(
                        agentId,
                        null,
                        organization_id,
                        deviceStatus === "registered" ? "available" : "offline",
                    );
                    if (
                        !registeredAgentPayload ||
                        !registeredAgentPayload.agentId
                    ) {
                        throw new Error(
                            "Failed to register agent or retrieve necessary data post-registration.",
                        );
                    }
                    // After registration, use the payload from registerAgent to constitute 'agent' for subsequent logic
                    // This ensures we have the most up-to-date info if it was just created.
                    agent = {
                        // Re-assign agent with data from registration
                        agentId: registeredAgentPayload.agentId,
                        extension: registeredAgentPayload.extension,
                        status: registeredAgentPayload.status, // Status set by registerAgent
                        deviceStatus: registeredAgentPayload.deviceStatus, // Device status set by registerAgent
                        lastHeartbeat: registeredAgentPayload.lastHeartbeat,
                        clientName: registeredAgentPayload.clientName,
                        organization_id: registeredAgentPayload.organization_id,
                    };
                    logDebug(
                        "Transfers",
                        `Agent ${agentId} (org: ${organization_id}) successfully registered/fetched after initial miss. New status: ${agent.status}, device: ${agent.deviceStatus}`,
                    );
                } catch (error) {
                    logError(
                        "Transfers",
                        `Error registering agent ${agentId} (org: ${organization_id}):`,
                        error,
                    );
                    this.agentMutex.release();
                    return;
                }
            }

            const previousStatus = agent.status; // Status from DB before this logic runs
            const previousDeviceStatus = agent.deviceStatus; // Device status from DB before this logic runs

            // Determine new agent.status based on the *new* deviceStatus and isInTransfer
            let newCalculatedStatus = agent.status; // Start with current status

            let isInTransfer = false;
            try {
                const { data: transferCalls, error: transferError } =
                    await supabase
                        .from("call_transfers")
                        .select("call_sid")
                        .eq("agent_id", agentId)
                        .eq("organization_id", organization_id)
                        .in("transfer_status", ["in-progress"])
                        .filter("transfer_status", "not.eq", "completed")
                        .filter("transfer_status", "not.eq", "failed")
                        .filter("transfer_status", "not.eq", "busy")
                        .filter("transfer_status", "not.eq", "no-answer")
                        .filter("status", "not.eq", "canceled");
                if (transferError) throw transferError;
                if (transferCalls && transferCalls.length > 0) {
                    isInTransfer = true;
                }
            } catch (err) {
                logError(
                    "Transfers",
                    `Error checking active transfers for agent ${agentId} (org: ${organization_id}):`,
                    err,
                );
            }

            if (isInTransfer) {
                newCalculatedStatus = "in-transfer";
                logDebug(
                    "Transfers",
                    `Agent ${agentId} (org: ${organization_id}) is in transfer - calculated status: in-transfer.`,
                );
            } else if (deviceStatus === "registered") {
                newCalculatedStatus = "available";
                logDebug(
                    "Transfers",
                    `Agent ${agentId} (org: ${organization_id}) device registered - calculated status: available.`,
                );
                if (!this.heartbeatIntervals.has(agentId)) {
                    const heartbeatInterval = setInterval(
                        () =>
                            this._checkAgentHeartbeat(agentId, organization_id),
                        5000,
                    );
                    this.heartbeatIntervals.set(agentId, heartbeatInterval);
                    logDebug(
                        "Transfers",
                        `Created heartbeat interval for agent ${agentId} (org: ${organization_id})`,
                    );
                }
            } else if (
                deviceStatus === "offline" ||
                deviceStatus === "unregistered"
            ) {
                newCalculatedStatus = "offline";
                logDebug(
                    "Transfers",
                    `Agent ${agentId} (org: ${organization_id}) device ${deviceStatus} - calculated status: offline.`,
                );
                if (this.heartbeatIntervals.has(agentId)) {
                    clearInterval(this.heartbeatIntervals.get(agentId));
                    this.heartbeatIntervals.delete(agentId);
                    logDebug(
                        "Transfers",
                        `Cleared heartbeat interval for agent ${agentId} (org: ${organization_id})`,
                    );
                }
            }

            logDebug(
                "Transfers",
                `Status change summary for agent ${agentId} (org: ${organization_id}):`,
                {
                    previousDBStatus: previousStatus,
                    newCalculatedStatus: newCalculatedStatus,
                    previousDBDeviceStatus: previousDeviceStatus,
                    newReportedDeviceStatus: deviceStatus,
                    isInTransfer,
                },
            );

            let retryCount = 0;
            const maxRetries = 3;
            const baseDelay = 1000;
            let updateSuccessful = false;

            while (retryCount < maxRetries && !updateSuccessful) {
                try {
                    const { error: updateError } = await supabase
                        .from("softphone_extensions")
                        .update({
                            status: newCalculatedStatus, // Use the calculated status
                            last_seen: now.toISOString(),
                            device_status: deviceStatus, // Persist the reported device status
                        })
                        .eq("user_email", agentId)
                        .eq("organization_id", organization_id);

                    if (updateError) {
                        if (
                            updateError.code === "PGRST204" &&
                            updateError.message.includes("device_status")
                        ) {
                            logDebug(
                                "Transfers",
                                `Ignoring specific error for agent ${agentId} (org: ${organization_id}) - continuing: ${updateError.message}`,
                            );
                            updateSuccessful = true;
                        } else {
                            throw updateError;
                        }
                    } else {
                        logDebug(
                            "Transfers",
                            `Supabase update successful for agent ${agentId} (org: ${organization_id})`,
                        );
                        updateSuccessful = true;
                    }
                } catch (error) {
                    logError(
                        "Transfers",
                        `Error updating Supabase for agent ${agentId} (org: ${organization_id}) (attempt ${retryCount + 1}):`,
                        error,
                    );
                    retryCount++;
                    if (retryCount < maxRetries) {
                        const delay = baseDelay * Math.pow(2, retryCount);
                        await new Promise((resolve) =>
                            setTimeout(resolve, delay),
                        );
                    } else {
                        logError(
                            "Transfers",
                            `Max retries reached for updating Supabase for agent ${agentId} (org: ${organization_id}).`,
                        );
                    }
                }
            }

            // Use the newCalculatedStatus and deviceStatus for subsequent logic
            const finalStatusForLogic = newCalculatedStatus;
            const finalDeviceStatusForLogic = deviceStatus;

            logDebug(
                "Transfers",
                `Final agent status for ${agentId} (org: ${organization_id}) after DB update attempt: ${finalStatusForLogic}, device: ${finalDeviceStatusForLogic}`,
            );

            await this._broadcastAgentStatus(organization_id);

            if (
                finalStatusForLogic === "available" &&
                (previousStatus !== "available" ||
                    previousDeviceStatus !== "registered")
            ) {
                logDebug(
                    "Transfers",
                    `Agent ${agentId} (org: ${organization_id}) became available - checking for queued transfers.`,
                );
                setTimeout(async () => {
                    try {
                        const orgQueue =
                            this.transferQueueSystem.pendingTransfersByOrg.get(
                                organization_id,
                            ) || [];
                        if (this.transferQueueSystem && orgQueue.length > 0) {
                            logImportant(
                                "UPDATE_DEVICE_STATUS",
                                `Agent ${agentId} (org: ${organization_id}) available - processing transfer queue for org. Queue length: ${orgQueue.length}`,
                            );
                            await this.processNextQueuedTransfer(
                                organization_id,
                            );
                        } else {
                            logInfo(
                                "UPDATE_DEVICE_STATUS",
                                `No calls waiting in transfer queue for org ${organization_id}`,
                            );
                        }
                    } catch (error) {
                        logCritical(
                            "UPDATE_DEVICE_STATUS",
                            `Failed to process queued transfer for org ${organization_id}`,
                            {
                                error: error.message,
                                stack: error.stack,
                                agentId,
                                organization_id,
                            },
                        );
                    }
                }, 500);
            }

            logDebug("Transfers", "Device Status Update Complete");
            return {
                agentId,
                status: finalStatusForLogic,
                deviceStatus: finalDeviceStatusForLogic,
                organization_id,
            };
        } finally {
            this.agentMutex.release();
        }
    }

    // Get available agents
    async getAvailableAgents(organization_id = null) {
        // Query Supabase for available agents, org-scoped
        let query = supabase
            .from("softphone_extensions")
            .select(
                "user_email, extension, client_name, status, device_status, last_seen, organization_id",
            )
            .eq("status", "available")
            .in("device_status", ["available", "registered"]);
        if (organization_id) {
            query = query.eq("organization_id", organization_id);
        }
        const { data, error } = await query;
        if (error) {
            logError(
                "Transfers",
                "Error fetching available agents from Supabase:",
                error,
            );
            return [];
        }
        return data.map((agent) => ({
            id: agent.user_email,
            extension: agent.extension,
            clientName: agent.client_name,
            lastUpdated: agent.last_seen,
            organization_id: agent.organization_id,
        }));
    }

    // Modify _processCallCheckQueue to add better error logging
    async _processCallCheckQueue() {
        if (this.processingCallCheckQueue) return;

        let anOrgHasCallsToCheck = false;
        this.callCheckQueuesByOrg.forEach((queue) => {
            if (queue.size > 0) anOrgHasCallsToCheck = true;
        });
        if (!anOrgHasCallsToCheck) return;

        this.processingCallCheckQueue = true;
        try {
            for (const [
                orgId,
                orgCallQueue,
            ] of this.callCheckQueuesByOrg.entries()) {
                if (orgCallQueue.size === 0) continue;

                const [callSid, checkData] = Array.from(
                    orgCallQueue.entries(),
                )[0];
                // Do NOT delete from queue here. Delete only after terminal status or max attempts.

                const organization_id = checkData?.organization_id || orgId; // Prefer checkData's org_id

                if (!organization_id) {
                    logError(
                        "CALL_CHECK_QUEUE",
                        `Missing organization_id for call ${callSid}. Removing from queue.`,
                    );
                    orgCallQueue.delete(callSid);
                    continue;
                }

                let currentCallState;
                try {
                    const { data: callDataFromDB, error: fetchError } =
                        await supabase
                            .from("calls")
                            .select("*")
                            .eq("call_sid", callSid)
                            .eq("organization_id", organization_id)
                            .single();
                    if (fetchError || !callDataFromDB) {
                        logWarn(
                            "CALL_CHECK_QUEUE",
                            `Call ${callSid} (org ${organization_id}) not found in Supabase for check. Removing from queue.`,
                            fetchError?.message,
                        );
                        orgCallQueue.delete(callSid);
                        continue;
                    }
                    currentCallState = callDataFromDB;
                } catch (dbError) {
                    logError(
                        "CALL_CHECK_QUEUE",
                        `DB Error fetching call ${callSid} for org ${organization_id}: ${dbError.message}`,
                    );
                    continue; // Skip this call, try next in outer loop or next cycle
                }

                // If call is already in a terminal state in DB, remove from check queue
                if (
                    [
                        "completed",
                        "failed",
                        "busy",
                        "no-answer",
                        "canceled",
                        "voicemail",
                    ].includes(currentCallState.status)
                ) {
                    logInfo(
                        "CALL_CHECK_QUEUE",
                        `Call ${callSid} (org: ${organization_id}) already in terminal state '${currentCallState.status}'. Removing from check queue.`,
                    );
                    orgCallQueue.delete(callSid);
                    continue;
                }

                // Handle in-progress calls separately - update status but keep call alive
                if (currentCallState.status === "in-progress") {
                    logInfo(
                        "CALL_CHECK_QUEUE",
                        `Call ${callSid} (org: ${organization_id}) is in-progress - keeping alive for transfers`,
                    );
                    orgCallQueue.delete(callSid); // Remove from check queue but don't end call
                    continue;
                }

                let twilioCall;
                let orgClientForCheck;
                try {
                    orgClientForCheck =
                        await getTwilioClientForOrganization(organization_id);
                    if (!orgClientForCheck) {
                        logError(
                            "CALL_CHECK_QUEUE",
                            `Failed to get Twilio client for org ${organization_id}. Cannot check call ${callSid}.`,
                        );
                        // Decide if we should retry or remove from queue
                        if (checkData.remainingAttempts > 0)
                            checkData.remainingAttempts--;
                        else orgCallQueue.delete(callSid);
                        continue;
                    }
                    twilioCall = await orgClientForCheck.calls(callSid).fetch();
                } catch (twilioError) {
                    if (twilioError.status === 404) {
                        logWarn(
                            "CALL_CHECK_QUEUE",
                            `Call ${callSid} (org: ${organization_id}) not found on Twilio. Attempts left: ${checkData.remainingAttempts}`,
                        );
                        if (checkData.remainingAttempts <= 0) {
                            logImportant(
                                "CALL_CHECK_QUEUE",
                                `Max attempts for non-existent Twilio call ${callSid} (org: ${organization_id}). Marking failed.`,
                            );
                            await this.endCall(
                                callSid,
                                organization_id,
                                "failed",
                                {
                                    reason: "Not found on Twilio after multiple checks",
                                },
                            );
                            orgCallQueue.delete(callSid); // Remove after marking failed
                        } else {
                            checkData.remainingAttempts--;
                            // orgCallQueue.set(callSid, checkData); // Update attempts if map stores copies
                        }
                    } else {
                        logError(
                            "CALL_CHECK_QUEUE",
                            `Twilio API Error for call ${callSid} (org: ${organization_id}): ${twilioError.message}`,
                            twilioError.code
                                ? `(Code: ${twilioError.code})`
                                : "",
                        );
                        if (checkData.remainingAttempts <= 0) {
                            await this.endCall(
                                callSid,
                                organization_id,
                                "failed",
                                {
                                    reason: `Twilio API error: ${twilioError.message}`,
                                },
                            );
                            orgCallQueue.delete(callSid); // Remove after marking failed
                        } else {
                            checkData.remainingAttempts--;
                        }
                    }
                    continue; // Next call in this org's queue or next org
                }

                const previousStatusInDB = currentCallState.status;
                const updatedFields = {
                    status: twilioCall.status,
                    updated_at: new Date().toISOString(),
                    duration: parseInt(twilioCall.duration) || 0,
                    answered_by: twilioCall.answeredBy || null,
                };

                try {
                    await supabase
                        .from("calls")
                        .update(updatedFields)
                        .eq("call_sid", callSid)
                        .eq("organization_id", organization_id);
                } catch (updateErr) {
                    logError(
                        "CALL_CHECK_QUEUE",
                        `Failed to update call ${callSid} (org: ${organization_id}) in Supabase after Twilio check: ${updateErr.message}`,
                    );
                    if (checkData.remainingAttempts > 0)
                        checkData.remainingAttempts--;
                    else orgCallQueue.delete(callSid);
                    continue; // Skip to next, or it will be retried
                }

                // Update local representation for subsequent logic in this cycle
                currentCallState.status = twilioCall.status;
                currentCallState.answered_by = twilioCall.answeredBy;
                currentCallState.duration = parseInt(twilioCall.duration) || 0;

                if (previousStatusInDB !== twilioCall.status) {
                    logInfo(
                        "CALL",
                        `Call ${callSid} (org: ${organization_id}) status changed: ${previousStatusInDB} -> ${twilioCall.status}`,
                        {
                            duration: twilioCall.duration,
                            answeredBy: twilioCall.answeredBy,
                        },
                    );
                }

                const machineDetectionResponses = [
                    "machine_start",
                    "machine_end_beep",
                    "machine_end_other",
                    "machine_end_silence",
                    "human",
                    "fax",
                    "unknown",
                ];
                if (
                    twilioCall.answeredBy &&
                    machineDetectionResponses.includes(
                        twilioCall.answeredBy.toLowerCase(),
                    )
                ) {
                    logImportant(
                        "CALL",
                        `Machine/Answering System for ${callSid} (org: ${organization_id}), AnsweredBy: ${twilioCall.answeredBy}`,
                    );
                    // The status might already be 'voicemail' if machine_start was quick, or we set it here.
                    // endCall will handle the final DB update and removal from queue.
                    this.endCall(callSid, organization_id, "voicemail", {
                        duration: currentCallState.duration,
                        answered_by: currentCallState.answered_by,
                    });
                    orgCallQueue.delete(callSid); // Explicitly remove as it's handled by endCall
                } else if (
                    [
                        "completed",
                        "failed",
                        "busy",
                        "no-answer",
                        "canceled",
                    ].includes(twilioCall.status)
                ) {
                    logImportant(
                        "CALL",
                        `Call ${callSid} (org: ${organization_id}) ended via Twilio: ${twilioCall.status}`,
                    );
                    this.endCall(callSid, organization_id, twilioCall.status, {
                        duration: currentCallState.duration,
                        answered_by: currentCallState.answered_by,
                    });
                    orgCallQueue.delete(callSid); // Explicitly remove
                } else if (twilioCall.status === "in-progress") {
                    logImportant(
                        "CALL",
                        `Call ${callSid} (org: ${organization_id}) is active (in-progress) - keeping alive for transfers`,
                    );
                    // Update status but don't end call - inbound calls need to stay active for transfers
                    await this.updateCallStatus(
                        callSid,
                        twilioCall.status,
                        {
                            duration: currentCallState.duration,
                            answered_by: currentCallState.answered_by,
                        },
                        organization_id,
                    );
                    orgCallQueue.delete(callSid); // Remove from check queue but keep call alive
                } else if (checkData.remainingAttempts > 0) {
                    checkData.remainingAttempts--;
                    const nextCheckDelay = 2500; // Consistent 2.5 second intervals for ~60 second total
                    logInfo(
                        "CALL_CHECK_QUEUE",
                        `Re-scheduling check for ${callSid} (org: ${organization_id}), attempts left: ${checkData.remainingAttempts}, current Twilio status: ${twilioCall.status}`,
                    );
                    // No explicit re-add to queue here, it's still there unless deleted.
                    // The main setInterval will pick it up again.
                } else {
                    // Max attempts reached for a non-terminal call
                    logImportant(
                        "CALL_CHECK_QUEUE",
                        `Max attempts for ${callSid} (org: ${organization_id}), Twilio status ${twilioCall.status}. Marking failed.`,
                    );
                    await this.endCall(callSid, organization_id, "failed", {
                        reason:
                            "Max check attempts, final Twilio status: " +
                            twilioCall.status,
                        duration: currentCallState.duration,
                    });
                    orgCallQueue.delete(callSid); // Explicitly remove
                }
                this._broadcastUpdate(organization_id);
            }
        } catch (error) {
            logError(
                "Transfers",
                "Outer error in _processCallCheckQueue:",
                error,
            );
        } finally {
            this.processingCallCheckQueue = false;
            // Let the main 2.5-second interval handle processing - no aggressive re-triggering
            // This prevents calls from being processed too frequently
        }
    }

    // Modify addCall to use the queue system
    async addCall(
        callSid,
        phoneNumber,
        joinUrl,
        leadData,
        ultravoxCallId,
        organization_id,
        transferSettings = {},
    ) {
        if (!organization_id) {
            throw new Error(
                "organization_id is required for org-scoped call tracking",
            );
        }
        logDebug("Transfers", "Adding Call to Tracker:", {
            callSid,
            phoneNumber,
            leadId: leadData?.id,
            ultravoxCallId: ultravoxCallId || leadData?.ultravox_call_id,
            organization_id,
            transferMode: transferSettings?.transfer_mode,
            transferNumber: transferSettings?.transfer_number,
        });

        try {
            // Ensure consistent phone number format
            const formattedPhoneNumber = phoneNumber?.toString().trim();

            // Store Ultravox to Twilio mapping if we have an Ultravox call ID
            const effectiveUltravoxCallId =
                ultravoxCallId || leadData?.ultravox_call_id;
            if (effectiveUltravoxCallId) {
                logDebug("Transfers", "Adding Ultravox to Twilio mapping:", {
                    ultravoxCallId: effectiveUltravoxCallId,
                    twilioCallSid: callSid,
                });
                this.ultravoxToTwilioMap.set(effectiveUltravoxCallId, callSid);
            }

            // Store call in Supabase immediately (org-scoped, no in-memory call object)
            // Validate lead exists before creating call record to prevent foreign key constraint violations
            let validatedLeadId = null;
            if (leadData?.id) {
                const { data: leadExists, error: leadCheckError } =
                    await supabase
                        .from("leads")
                        .select("id")
                        .eq("id", leadData.id)
                        .eq("organization_id", organization_id)
                        .maybeSingle();

                if (leadCheckError) {
                    logError(
                        "ADD_CALL",
                        `Error checking lead existence for ${leadData.id}`,
                        leadCheckError,
                    );
                } else if (leadExists) {
                    validatedLeadId = leadData.id;
                } else {
                    logError(
                        "ADD_CALL",
                        `Lead ${leadData.id} no longer exists in database - creating call without lead reference`,
                        {
                            callSid,
                            organization_id,
                            leadData: leadData
                                ? {
                                      full_name: leadData.full_name,
                                      phone_number: leadData.phone_number,
                                  }
                                : null,
                        },
                    );
                }
            }

            // Try to insert first, if it fails due to duplicate key, update the existing record
            let { data, error: supabaseError } = await supabase
                .from("calls")
                .insert({
                    call_sid: callSid,
                    to_number: formattedPhoneNumber,
                    status: "initiated",
                    duration: 0,
                    lead_id: validatedLeadId, // Use validated lead ID or null
                    ultravox_call_id: effectiveUltravoxCallId,
                    temp_id: leadData?.temp_id || null, // RACE CONDITION FIX: Store temp_id for webhook fallback lookup
                    amd_pending: leadData?.amd_pending || false, // Track if waiting for AMD result
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(), // Also set updated_at on creation
                    organization_id,
                    transfer_mode: transferSettings?.transfer_mode || null,
                    transfer_number: transferSettings?.transfer_number || null,
                    metadata: {
                        joinUrl,
                        ai_agent_id:
                            leadData?.ai_agent_id ||
                            transferSettings?.ai_agent_id ||
                            null, // CRITICAL: Store agent ID in metadata for phone book lookup
                        leadData: leadData
                            ? {
                                  // Consider sanitizing/selecting specific fields
                                  full_name: leadData.full_name,
                                  credit_score: leadData.credit_score,
                                  email_address: leadData.email_address,
                                  property_address: leadData.property_address,
                                  annual_income: leadData.annual_income,
                                  lead_validation_status: validatedLeadId
                                      ? "valid"
                                      : "deleted_from_db",
                                  ai_agent_id: leadData.ai_agent_id, // Also store in leadData for redundancy
                              }
                            : null,
                    },
                })
                .select()
                .single();

            // If insert failed due to duplicate key, update the existing record
            if (supabaseError && supabaseError.code === "23505") {
                logInfo(
                    "ADD_CALL",
                    `Call ${callSid} already exists, updating with Ultravox call ID: ${effectiveUltravoxCallId}`,
                );

                const updateData = {
                    updated_at: new Date().toISOString(),
                };

                // Only update ultravox_call_id if we have one and it's not already set
                if (effectiveUltravoxCallId) {
                    updateData.ultravox_call_id = effectiveUltravoxCallId;
                }

                // Update lead_id if we have a validated one
                if (validatedLeadId) {
                    updateData.lead_id = validatedLeadId;
                }

                // Update metadata if we have leadData or agent ID
                if (
                    leadData ||
                    leadData?.ai_agent_id ||
                    transferSettings?.ai_agent_id
                ) {
                    updateData.metadata = {
                        joinUrl,
                        ai_agent_id:
                            leadData?.ai_agent_id ||
                            transferSettings?.ai_agent_id ||
                            null, // Store agent ID in metadata
                        leadData: leadData
                            ? {
                                  full_name: leadData.full_name,
                                  credit_score: leadData.credit_score,
                                  email_address: leadData.email_address,
                                  property_address: leadData.property_address,
                                  annual_income: leadData.annual_income,
                                  lead_validation_status: validatedLeadId
                                      ? "valid"
                                      : "deleted_from_db",
                                  ai_agent_id: leadData.ai_agent_id, // Store agent ID in leadData too
                              }
                            : null,
                    };
                }

                const { data: updateResult, error: updateError } =
                    await supabase
                        .from("calls")
                        .update(updateData)
                        .eq("call_sid", callSid)
                        .eq("organization_id", organization_id)
                        .select()
                        .single();

                if (updateError) {
                    logError(
                        "ADD_CALL",
                        `Error updating existing call ${callSid} (org: ${organization_id}) in Supabase`,
                        updateError,
                    );
                    throw updateError;
                }

                data = updateResult;
                supabaseError = null;
            } else if (supabaseError) {
                logError(
                    "ADD_CALL",
                    `Error storing call ${callSid} (org: ${organization_id}) in Supabase`,
                    supabaseError,
                );
                throw supabaseError;
            }
            logInfo(
                "ADD_CALL",
                `Call ${callSid} (org: ${organization_id}) successfully stored in Supabase.`,
                { phoneNumber: formattedPhoneNumber, leadId: leadData?.id },
            );

            // Add to organization-specific call check queue with a small delay to ensure DB commit
            setTimeout(() => {
                if (!this.callCheckQueuesByOrg.has(organization_id)) {
                    this.callCheckQueuesByOrg.set(organization_id, new Map());
                }
                this.callCheckQueuesByOrg
                    .get(organization_id)
                    .set(callSid, { remainingAttempts: 25, organization_id });
                logInfo(
                    "CALL_CHECK_QUEUE",
                    `Call ${callSid} added to check queue for org ${organization_id}`,
                );
            }, 100); // 100ms delay to ensure DB transaction is committed

            // Let the main 2.5-second interval handle processing - no immediate triggering
            // This ensures consistent timing and prevents premature call failures

            this._broadcastUpdate(organization_id); // Broadcast initial call state for this org

            // Emit real-time Socket.io event for master admin monitor
            try {
                emitCallStarted(callSid, organization_id, {
                    to: formattedPhoneNumber,
                    phone_number: formattedPhoneNumber,
                    lead_name: leadData?.full_name || "Unknown",
                    campaign_id: leadData?.campaign_id || null,
                    status: data.status,
                    created_at: data.created_at,
                });
            } catch (socketError) {
                logWarn(
                    "ADD_CALL",
                    `Socket.io emission failed for call ${callSid}`,
                    socketError,
                );
            }

            // Metrics updates might need to be org-scoped if metrics are per-organization
            this.metrics.totalCalls++; // Global metric for now
            this._updateMinuteMetrics(); // Global metric for now

            logInfo(
                "ADD_CALL",
                `Call ${callSid} (org: ${organization_id}) processing complete. Status: ${data.status}.`,
            );
            return data;
        } catch (error) {
            logCritical(
                "ADD_CALL",
                `Error adding call ${callSid} (org: ${organization_id})`,
                { message: error.message, callSid },
            );
            throw error;
        }
    }

    // Get all active calls, optionally filtered by organization_id
    async getActiveCalls(organization_id = null) {
        // Query Supabase for truly active calls that are using phone line resources
        // Only count calls that are ringing or in-progress AND created within the last 30 minutes
        // This prevents old orphaned calls from being counted as active
        const thirtyMinutesAgo = new Date(
            Date.now() - 30 * 60 * 1000,
        ).toISOString();

        // Query active calls - lead_name is NOT stored on the call record
        // We fetch lead names in a separate query below using lead_id to avoid joins
        // NOTE: Do NOT use leads(full_name) join - it requires a foreign key relationship
        // that may not exist in production, causing the entire query to fail with 400 error
        let query = supabase
            .from("calls")
            .select("*")
            .in("status", ["initiated", "ringing", "in-progress"])
            .gt("created_at", thirtyMinutesAgo); // Only calls created in the last 30 minutes

        if (organization_id) {
            query = query.eq("organization_id", organization_id);
        }
        const { data, error } = await query;
        if (error) {
            logError(
                "Transfers",
                "Error fetching active calls from Supabase:",
                error,
            );
            return [];
        }

        // Fetch lead names separately to avoid problematic joins
        // The calls table doesn't have lead_name column, so we look it up via lead_id
        let leadNamesMap = {};
        if (data && data.length > 0) {
            const leadIds = [
                ...new Set(data.filter((c) => c.lead_id).map((c) => c.lead_id)),
            ];
            if (leadIds.length > 0) {
                const { data: leads, error: leadsError } = await supabase
                    .from("leads")
                    .select("id, full_name, first_name, last_name")
                    .in("id", leadIds);

                if (!leadsError && leads) {
                    leads.forEach((lead) => {
                        leadNamesMap[lead.id] =
                            lead.full_name ||
                            (lead.first_name && lead.last_name
                                ? `${lead.first_name} ${lead.last_name}`
                                : lead.first_name) ||
                            "Unknown";
                    });
                }
            }
        }

        // Debug logging for active calls query - only log if excessive calls or in debug mode
        const callCount = data?.length || 0;
        if (callCount > 50) {
            logWarn(
                "Transfers",
                `getActiveCalls for org ${organization_id}: Found ${callCount} active calls (created after ${thirtyMinutesAgo}) - this may indicate orphaned calls`,
            );
        } else if (callCount > 0) {
            if (!DISABLE_ACTIVE_CALLS_DEBUG_LOGS) {
                logDebug(
                    "Transfers",
                    `getActiveCalls for org ${organization_id}: Found ${callCount} active calls (created after ${thirtyMinutesAgo})`,
                );
            }
        } else {
            if (!DISABLE_ACTIVE_CALLS_DEBUG_LOGS) {
                logDebug(
                    "Transfers",
                    `getActiveCalls for org ${organization_id}: No active calls found (created after ${thirtyMinutesAgo})`,
                );
            }
        }

        // Only log call details if there are fewer than 10 calls to avoid log flooding
        if (data && data.length > 0 && data.length <= 10) {
            if (!DISABLE_ACTIVE_CALLS_DEBUG_LOGS) {
                logDebug(
                    "Transfers",
                    "Active calls statuses:",
                    data.map((call) => ({
                        call_sid: call.call_sid,
                        status: call.status,
                        created_at: call.created_at,
                    })),
                );
            }
        }

        // Calculate real-time duration for active calls and add lead_name from lookup
        const callsWithDuration =
            data?.map((call) => {
                // Add lead_name from our separate lookup
                const lead_name = call.lead_id
                    ? leadNamesMap[call.lead_id] || "Unknown"
                    : null;

                // For in-progress calls, calculate duration dynamically
                if (call.status === "in-progress") {
                    const startTime = call.answered_at || call.created_at;
                    const currentTime = new Date();
                    const startDate = new Date(startTime);
                    const durationSeconds = Math.floor(
                        (currentTime - startDate) / 1000,
                    );

                    return {
                        ...call,
                        lead_name,
                        duration: durationSeconds,
                        duration_calculated: true,
                    };
                }

                // For ringing/initiated calls, duration should be 0
                if (call.status === "ringing" || call.status === "initiated") {
                    return {
                        ...call,
                        lead_name,
                        duration: 0,
                        duration_calculated: false,
                    };
                }

                // For other statuses (shouldn't happen based on query), use stored duration
                return {
                    ...call,
                    lead_name,
                    duration: call.duration || 0,
                    duration_calculated: false,
                };
            }) || [];

        return callsWithDuration;
    }

    // Modify updateCallStatus to reduce logging duplication
    async updateCallStatus(callSid, status, details = {}) {
        // Fetch the call from Supabase
        const { data: call, error: fetchError } = await supabase
            .from("calls")
            .select("*")
            .eq("call_sid", callSid)
            .single();

        if (fetchError || !call) {
            // Silently ignore calls that don't exist in our database (likely orphaned from previous sessions)
            return;
        }

        const organization_id = call?.organization_id;
        if (!organization_id) {
            logWarn(
                "Transfers",
                `No organization_id found for call ${callSid} in updateCallStatus`,
            );
            return;
        }

        // Track previous status to detect completed calls
        const previousStatus = call.status;

        // Update call data
        const updatedDuration =
            details.duration !== undefined ? details.duration : call.duration;
        const updatedAnsweredBy =
            details.answeredBy !== undefined
                ? details.answeredBy
                : call.answered_by;

        // Check if call just completed (status changed to a terminal state)
        const justCompleted =
            ![
                "completed",
                "failed",
                "busy",
                "no-answer",
                "canceled",
                "in-progress",
            ].includes(previousStatus) &&
            [
                "completed",
                "failed",
                "busy",
                "no-answer",
                "canceled",
                "in-progress",
            ].includes(status);

        // Handle transfer history for transferred calls
        if (call.wasTransferred) {
            logDebug(
                "TRANSFER_HISTORY",
                `Call ${callSid} was transferred, inserting transfer history`,
            );
            await insertTransferHistory(callSid, call, organization_id);
        }

        // Store transferredTo agent info before potential call removal
        const transferredToAgent = call.transferredTo;

        // Update metrics (optional: can be removed if not needed)
        if (status === "completed") {
            this.metrics.successfulCalls++;
            this.metrics.averageCallDuration =
                (this.metrics.averageCallDuration *
                    (this.metrics.successfulCalls - 1) +
                    updatedDuration) /
                this.metrics.successfulCalls;
        } else if (
            ["failed", "busy", "no-answer", "canceled"].includes(status)
        ) {
            this.metrics.failedCalls++;
        }

        // Update call status in Supabase
        try {
            // Check if status actually changed to avoid unnecessary database updates
            const statusChanged = previousStatus !== status;
            const durationChanged = call.duration !== updatedDuration;
            const answeredByChanged = call.answered_by !== updatedAnsweredBy;
            const streamStatusChanged =
                details.streamStatus !== undefined &&
                call.stream_status !== details.streamStatus;
            const transferStatusChanged =
                details.transferStatus !== undefined &&
                call.transfer_status !== details.transferStatus;

            // Only update if something actually changed
            if (
                !statusChanged &&
                !durationChanged &&
                !answeredByChanged &&
                !streamStatusChanged &&
                !transferStatusChanged
            ) {
                logDebug(
                    "CALL_STATUS",
                    `No changes detected for call ${callSid}, skipping database update`,
                );
                return;
            }

            // Determine if this is a terminal state that should set ended_at
            const terminalStates = [
                "completed",
                "failed",
                "busy",
                "no-answer",
                "canceled",
            ];
            const isTerminalState = terminalStates.includes(status);

            const updateData = {
                status: status,
                duration: updatedDuration,
                answered_by: updatedAnsweredBy,
                stream_status:
                    details.streamStatus !== undefined
                        ? details.streamStatus
                        : call.stream_status,
                transfer_status:
                    details.transferStatus !== undefined
                        ? details.transferStatus
                        : call.transfer_status,
                transfer_id:
                    details.transferId !== undefined
                        ? details.transferId
                        : call.transfer_id,
                conference_room:
                    details.conferenceRoom !== undefined
                        ? details.conferenceRoom
                        : call.conference_room,
                metadata:
                    details.metadata !== undefined
                        ? details.metadata
                        : call.metadata,
                updated_at: new Date().toISOString(),
            };

            // Set ended_at timestamp for terminal states
            if (isTerminalState && !call.ended_at) {
                updateData.ended_at = new Date().toISOString();
            }

            const { error: supabaseError } = await supabase
                .from("calls")
                .update(updateData)
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id);

            if (supabaseError) {
                logError(
                    "Transfers",
                    "Error updating call status in Supabase:",
                    supabaseError,
                );
            } else {
                // Only log status changes for terminal states or significant transitions to reduce log spam
                if (
                    terminalStates.includes(status) ||
                    (statusChanged && previousStatus !== "in-progress")
                ) {
                    logDebug(
                        "CALL_STATUS",
                        `Updated call ${callSid} status to ${status}`,
                        {
                            duration: updatedDuration,
                            answeredBy: updatedAnsweredBy,
                        },
                    );
                }

                // Add detailed logging for call classification debugging - only log on actual status change
                if (terminalStates.includes(status) && statusChanged) {
                    logInfo(
                        "Transfers",
                        `TERMINAL STATE UPDATE - Call ${callSid}:`,
                        {
                            callId: call.id,
                            previousStatus: previousStatus,
                            newStatus: status,
                            answeredBy: updatedAnsweredBy,
                            duration: updatedDuration,
                            organizationId: organization_id,
                            classification:
                                updatedAnsweredBy === "human"
                                    ? "CONNECTED"
                                    : (updatedAnsweredBy &&
                                            updatedAnsweredBy.includes(
                                                "machine",
                                            )) ||
                                        status === "voicemail"
                                      ? "VOICEMAIL"
                                      : "OTHER",
                        },
                    );
                }
            }
        } catch (error) {
            logError(
                "Transfers",
                "Failed to update call status in Supabase:",
                error,
            );
        }

        // Update lead status if we have the data
        if (call.lead_id) {
            await supabase
                .from("leads")
                .update({
                    status: status,
                    last_call_attempt: new Date().toISOString(),
                })
                .eq("id", call.lead_id);
        }
    }

    // Get call status with enhanced data
    getCallStatus(callSid) {
        // Refactored: fetch call status from Supabase using async/await
    }
    /**
     * Get call status with enhanced data, org-scoped.
     * @param {string} callSid
     * @param {string} organization_id
     */
    async getCallStatus(callSid, organization_id) {
        try {
            if (!organization_id) {
                logError(
                    "Transfers",
                    "organization_id is required for getCallStatus",
                );
                return null;
            }
            const { data: call, error } = await supabase
                .from("calls")
                .select("*")
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .single();
            if (error || !call) return null;
            return {
                callSid: call.call_sid,
                status: call.status,
                transferStatus: call.transfer_status,
                startTime: call.start_time,
                duration: call.duration,
                streamStatus: call.stream_status,
                leadId: call.lead_id,
                metadata: call.metadata,
            };
        } catch (err) {
            logError(
                "Transfers",
                "Error fetching call status from Supabase:",
                err,
            );
            return null;
        }
    }

    // Get active calls with enhanced data
    // Remove duplicate getActiveCalls; use org-scoped version above

    // Remove a call by callSid and organization_id
    async removeCall(callSid, organization_id) {
        // Remove a call from Supabase by callSid and organization_id
        const { error } = await supabase
            .from("calls")
            .delete()
            .eq("call_sid", callSid)
            .eq("organization_id", organization_id);
        return !error;
    }

    // Get system status with enhanced metrics
    async getStatus() {
        // Fetch active calls count from Supabase
        const { data: activeCalls, error: callsError } = await supabase
            .from("calls")
            .select("call_sid", { count: "exact" })
            .not(
                "status",
                "in",
                '("completed","failed","busy","no-answer","canceled")',
            );

        // Fetch active agents count from Supabase
        const { data: activeAgents, error: agentsError } = await supabase
            .from("softphone_extensions")
            .select("user_email", { count: "exact" })
            .eq("status", "available");

        return {
            activeCalls: activeCalls?.length || 0,
            activeAgents: activeAgents?.length || 0,
            metrics: this.metrics,
        };
    }

    // Update minute metrics
    _updateMinuteMetrics() {
        const now = Date.now();
        if (now - this.metrics.lastMinuteTimestamp >= 60000) {
            this.metrics.lastMinuteCalls = 0;
            this.metrics.lastMinuteTimestamp = now;
        }
        this.metrics.lastMinuteCalls++;
    }

    // Modify cleanupStaleCalls to reduce logging
    async cleanupStaleCalls() {
        logTrace("STALE_CALL_CLEANUP", "Starting stale call cleanup process.");
        try {
            const now = new Date();
            // Consider calls older than 2 hours (or MAX_WAIT_TIME_MS if more appropriate) as stale
            const stalenessThreshold = new Date(
                now.getTime() - 2 * 60 * 60 * 1000,
            );
            const terminalStates = [
                "completed",
                "failed",
                "canceled",
                "busy",
                "no-answer",
                "voicemail",
            ];

            // Only check calls from the last 48 hours that are non-terminal
            // This prevents scanning the entire historical calls table
            const recentThreshold = new Date(now.getTime() - 48 * 60 * 60 * 1000); // 48 hours ago
            
            const { data: staleCalls, error } = await supabase
                .from("calls")
                .select(
                    "id, call_sid, organization_id, status, created_at, updated_at",
                )
                .gt("created_at", recentThreshold.toISOString()) // Only look at calls from last 48 hours
                .lt("created_at", stalenessThreshold.toISOString()) // That are older than 2 hours
                .not("status", "in", `(${terminalStates.join(",")})`)
                .limit(100); // Limit to prevent overload

            if (error) {
                logError(
                    "STALE_CALL_CLEANUP",
                    "Error fetching potentially stale calls from Supabase.",
                    error,
                );
                return;
            }

            if (staleCalls && staleCalls.length > 0) {
                logImportant(
                    "STALE_CALL_CLEANUP",
                    `Found ${staleCalls.length} potentially stale calls to process.`,
                );

                // Separate orphaned calls (null SID) from normal stale calls
                const orphanedCalls = staleCalls.filter(
                    (call) => !call.call_sid,
                );
                const normalStaleCalls = staleCalls.filter(
                    (call) => call.call_sid,
                );

                // Handle orphaned calls (no Twilio SID) - update database directly
                if (orphanedCalls.length > 0) {
                    logImportant(
                        "STALE_CALL_CLEANUP",
                        `Found ${orphanedCalls.length} orphaned calls (null SID) to clean up.`,
                    );
                    for (const call of orphanedCalls) {
                        try {
                            const duration = Math.floor(
                                (new Date(call.updated_at || now).getTime() -
                                    new Date(call.created_at).getTime()) /
                                    1000,
                            );
                            const { data, error: updateError } = await supabase
                                .from("calls")
                                .update({
                                    status: "failed",
                                    call_outcome: "failed",
                                    ended_at: now.toISOString(),
                                    updated_at: now.toISOString(),
                                    duration: duration,
                                    metadata: {
                                        ended_reason:
                                            "Orphaned call cleanup: Call never received Twilio SID",
                                    },
                                })
                                .eq("id", call.id);

                            if (updateError) {
                                logError(
                                    "STALE_CALL_CLEANUP",
                                    `Failed to update orphaned call ID ${call.id} (org: ${call.organization_id})`,
                                    updateError,
                                );
                            } else {
                                logInfo(
                                    "STALE_CALL_CLEANUP",
                                    `✅ Cleaned up orphaned call ID ${call.id} (org: ${call.organization_id}), status: ${call.status}, created: ${call.created_at}`,
                                );
                                this._broadcastUpdate(call.organization_id);
                            }
                        } catch (updateError) {
                            logError(
                                "STALE_CALL_CLEANUP",
                                `Exception updating orphaned call ID ${call.id} (org: ${call.organization_id})`,
                                updateError,
                            );
                        }
                    }
                }

                // Handle normal stale calls with Twilio SIDs
                for (const call of normalStaleCalls) {
                    logImportant(
                        "STALE_CALL_CLEANUP",
                        `Processing stale call ${call.call_sid} (org: ${call.organization_id}), current status: ${call.status}, created: ${call.created_at}`,
                    );
                    // endCall is now org-scoped and handles DB updates and broadcasts
                    await this.endCall(
                        call.call_sid,
                        call.organization_id,
                        "failed",
                        {
                            reason: "Stale call cleanup: Call exceeded maximum lifetime in a non-terminal state.",
                            duration:
                                call.duration ||
                                Math.floor(
                                    (new Date(
                                        call.updated_at || now,
                                    ).getTime() -
                                        new Date(call.created_at).getTime()) /
                                        1000,
                                ),
                        },
                    );
                }
            } else {
                logTrace(
                    "STALE_CALL_CLEANUP",
                    "No stale calls found meeting the criteria.",
                );
            }
        } catch (error) {
            logCritical(
                "STALE_CALL_CLEANUP",
                "Critical error during stale call cleanup process.",
                error,
            );
        }
    }

    // Update endCall method with enhanced logging
    async endCall(
        callSid,
        organization_id,
        finalStatus = "completed",
        details = {},
    ) {
        if (!organization_id) {
            logCritical(
                "END_CALL",
                `Organization ID missing for call ${callSid}. Cannot end call.`,
            );
            return;
        }
        if (!callSid) {
            logCritical(
                "END_CALL",
                `Call SID missing for org ${organization_id}. Cannot end call.`,
            );
            return;
        }
        logImportant(
            "END_CALL",
            `Ending call ${callSid} (org: ${organization_id}) with status: ${finalStatus}`,
            details,
        );

        let callInDB;
        try {
            const { data, error } = await supabase
                .from("calls")
                .select(
                    "status, duration, answered_by, transferred_to, transfer_status, metadata, created_at, updated_at",
                ) // Select all needed fields
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .order("created_at", { ascending: false })
                .limit(1);
            if (error || !data || data.length === 0) {
                logError(
                    "END_CALL",
                    `Call ${callSid} (org: ${organization_id}) not found in Supabase or error fetching.`,
                    error,
                );
                // Still attempt to remove from check queue if it was there
                this.callCheckQueuesByOrg.get(organization_id)?.delete(callSid);
                this._broadcastUpdate(organization_id); // Broadcast to reflect potential removal
                return;
            }
            callInDB = data[0]; // Get the first (most recent) record
        } catch (fetchErr) {
            logCritical(
                "END_CALL",
                `DB error fetching call ${callSid} (org: ${organization_id}) before ending.`,
                fetchErr,
            );
            return;
        }

        try {
            const orgClient =
                await getTwilioClientForOrganization(organization_id);
            if (!orgClient) {
                logError(
                    "END_CALL",
                    `Failed to get Twilio client for org ${organization_id}. Cannot update Twilio call status for ${callSid}.`,
                );
            } else {
                // Attempt to update Twilio call to 'completed' if it's still active
                const currentTwilioCallState = await orgClient
                    .calls(callSid)
                    .fetch()
                    .catch(() => null);
                if (
                    currentTwilioCallState &&
                    ![
                        "completed",
                        "failed",
                        "canceled",
                        "busy",
                        "no-answer",
                        "in-progress",
                    ].includes(currentTwilioCallState.status)
                ) {
                    await orgClient
                        .calls(callSid)
                        .update({ status: "completed" })
                        .catch((err) =>
                            logWarn(
                                "END_CALL",
                                `Minor error setting Twilio call ${callSid} (org: ${organization_id}) to completed: ${err.message}`,
                            ),
                        );
                    logInfo(
                        "END_CALL",
                        `Twilio call ${callSid} (org: ${organization_id}) explicitly set to completed via org client.`,
                    );
                }
            }
        } catch (twilioError) {
            logWarn(
                "END_CALL",
                `Error trying to update Twilio call ${callSid} (org: ${organization_id}) to completed (might already be ended): ${twilioError.message}`,
            );
        }

        const updatePayload = {
            status: finalStatus,
            updated_at: new Date().toISOString(),
            ended_at: new Date().toISOString(), // Set ended_at timestamp when ending call
            duration:
                details.duration !== undefined
                    ? details.duration
                    : callInDB.duration || 0,
            answered_by:
                details.answered_by !== undefined
                    ? details.answered_by
                    : callInDB.answered_by,
        };

        let existingMetadata = callInDB.metadata || {};
        if (details.reason) {
            updatePayload.metadata = {
                ...existingMetadata,
                ended_reason: details.reason,
            };
        } else if (Object.keys(existingMetadata).length > 0) {
            updatePayload.metadata = existingMetadata; // Preserve existing if no new reason
        }

        try {
            const { error: supabaseError } = await supabase
                .from("calls")
                .update(updatePayload)
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id);
            if (supabaseError) {
                logError(
                    "END_CALL",
                    `Error updating call ${callSid} (org: ${organization_id}) in Supabase to ${finalStatus}`,
                    supabaseError,
                );
            } else {
                logInfo(
                    "END_CALL",
                    `Call ${callSid} (org: ${organization_id}) status updated to ${finalStatus} in Supabase.`,
                );
            }
        } catch (error) {
            logCritical(
                "END_CALL",
                `Unexpected error updating call ${callSid} (org: ${organization_id}) in Supabase`,
                error,
            );
        }

        // Remove from the specific organization's check queue
        this.callCheckQueuesByOrg.get(organization_id)?.delete(callSid);
        logInfo(
            "END_CALL",
            `Call ${callSid} (org: ${organization_id}) removed from call check queue.`,
        );

        // 🔥 CRITICAL FIX: Remove call from activeCalls when it ends
        // This prevents memory leaks and ensures tool endpoints don't find completed calls
        // Try to find and remove by ultravox_call_id first (what tool endpoints use)
        const ultravoxCallId = callInDB.ultravox_call_id;
        let removedFromActiveCalls = false;

        if (ultravoxCallId && this.activeCalls.has(ultravoxCallId)) {
            this.activeCalls.delete(ultravoxCallId);
            removedFromActiveCalls = true;
            logInfo(
                "END_CALL",
                `Call removed from activeCalls by ultravox_call_id: ${ultravoxCallId}. Remaining: ${this.activeCalls.size}`,
            );
        }

        // Also remove by Twilio CallSid (some legacy code might use this)
        if (this.activeCalls.has(callSid)) {
            this.activeCalls.delete(callSid);
            removedFromActiveCalls = true;
            logInfo(
                "END_CALL",
                `Call removed from activeCalls by callSid: ${callSid}. Remaining: ${this.activeCalls.size}`,
            );
        }

        // Also remove from ultravoxToTwilioMap
        if (ultravoxCallId && this.ultravoxToTwilioMap.has(ultravoxCallId)) {
            this.ultravoxToTwilioMap.delete(ultravoxCallId);
            logInfo(
                "END_CALL",
                `Mapping removed from ultravoxToTwilioMap: ${ultravoxCallId}. Remaining: ${this.ultravoxToTwilioMap.size}`,
            );
        }

        if (!removedFromActiveCalls) {
            logTrace(
                "END_CALL",
                `Call ${callSid} (ultravox: ${ultravoxCallId || "none"}) was not in activeCalls map.`,
            );
        }

        this.cleanupCallMonitors(callSid); // Currently a no-op

        const transferredToAgentId = callInDB.transferred_to;
        if (
            transferredToAgentId &&
            (callInDB.transfer_status === "in-progress" ||
                callInDB.transfer_status === "pending" ||
                callInDB.transfer_status === "queued")
        ) {
            logInfo(
                "END_CALL",
                `Call ${callSid} (org: ${organization_id}) was transferred to agent ${transferredToAgentId}. Checking agent's other transfers.`,
            );
            try {
                // Check if this agent has other active transfers in this organization
                const { data: otherAgentCalls, error: otherCallsError } =
                    await supabase
                        .from("calls")
                        .select("call_sid", { count: "exact" })
                        .eq("transferred_to", transferredToAgentId)
                        .eq("organization_id", organization_id)
                        .neq("call_sid", callSid) // Exclude the current call
                        .in("status", [
                            "in-progress",
                            "ringing",
                            "queued",
                            "initiated",
                        ]); // Active call statuses

                if (otherCallsError) {
                    logError(
                        "END_CALL",
                        `Error checking other transfers for agent ${transferredToAgentId} (org: ${organization_id})`,
                        otherCallsError,
                    );
                } else if (otherAgentCalls && otherAgentCalls.length === 0) {
                    // No other active calls for this agent in this org
                    logInfo(
                        "END_CALL",
                        `No other active transfers for agent ${transferredToAgentId} (org: ${organization_id}). Setting to available.`,
                    );
                    // updateAgentStatus is org-scoped and will trigger queue processing if agent becomes available
                    await this.updateAgentStatus(
                        transferredToAgentId,
                        "available",
                        organization_id,
                    );
                } else {
                    logInfo(
                        "END_CALL",
                        `Agent ${transferredToAgentId} (org: ${organization_id}) has other active transfers (${otherAgentCalls?.length || 0}). Status not changed by this call ending.`,
                    );
                }
            } catch (agentCheckError) {
                logError(
                    "END_CALL",
                    `Error during agent status check for ${transferredToAgentId} (org: ${organization_id})`,
                    agentCheckError,
                );
            }
        }

        this._broadcastUpdate(organization_id);

        // Emit real-time Socket.io event for master admin monitor
        try {
            emitCallEnded(callSid, organization_id, {
                status: finalStatus,
                duration: updatePayload.duration,
                ended_at: updatePayload.ended_at,
            });
        } catch (socketError) {
            logWarn(
                "END_CALL",
                `Socket.io emission failed for call ${callSid}`,
                socketError,
            );
        }

        logImportant(
            "END_CALL",
            `Call ${callSid} (org: ${organization_id}) processing finished.`,
        );
    }

    _startDurationTimer(callSid) {
        const updateInterval = setInterval(() => {
            const call = this.activeCalls.get(callSid);
            if (call && call.status === "in-progress") {
                call.duration = Math.floor(
                    (Date.now() - call.startTime) / 1000,
                );
                this.activeCalls.set(callSid, call);
                this._broadcastUpdate();
            } else {
                clearInterval(updateInterval);
            }
        }, 1000);
    }

    async _broadcastUpdate(organization_id = null) {
        if (!organization_id) {
            // logWarn('BROADCAST', '_broadcastUpdate called without organization_id. Suppressing broadcast.');
            // In a strict multi-tenant system, broadcasting without an org_id might be disallowed.
            return;
        }

        try {
            // Fetch active calls for the specific organization from Supabase
            // Do this BEFORE debounce check so Socket.IO always gets fresh data
            const activeCallsForOrg =
                await this.getActiveCalls(organization_id); // getActiveCalls is now org-scoped

            // === EMIT SOCKET.IO UPDATE FOR ACTIVE CALLS ===
            // This replaces aggressive frontend polling with real-time WebSocket updates
            // CRITICAL: Emit BEFORE debounce check to ensure all state changes reach the frontend
            try {
                // Use batched emit - the emitter has its own debouncing (400ms)
                activeCallsSocketEmitter.emitActiveCallsUpdate(
                    organization_id,
                    activeCallsForOrg,
                );
                logInfo(
                    "BROADCAST",
                    `Socket.IO active calls update emitted for org ${organization_id}: ${activeCallsForOrg.length} calls`,
                );
            } catch (socketError) {
                logWarn(
                    "BROADCAST",
                    `Failed to emit socket update for org ${organization_id}: ${socketError.message}`,
                );
                // Don't fail the broadcast if socket emission fails
            }

            // Check debounce for legacy SSE broadcast only
            const lastOrgBroadcast =
                this.lastBroadcastByOrg.get(organization_id) || 0;
            // Allow 'force' as a special value for organization_id to bypass debounce
            if (
                organization_id !== "force" &&
                Date.now() - lastOrgBroadcast < this.broadcastDebounceTime
            ) {
                logTrace(
                    "BROADCAST",
                    `Debounced SSE broadcast for org ${organization_id} (Socket.IO already sent)`,
                );
                return;
            }

            if (DISABLE_STATUS_BROADCAST_LOGS && organization_id !== "force") {
                // Logging suppressed
            } else {
                logInfo(
                    "BROADCAST",
                    `Broadcasting ${activeCallsForOrg.length} active calls for org ${organization_id}`,
                );
                if (activeCallsForOrg.length > 0 && DEBUG_MODE) {
                    // Log call details only in debug mode
                    logDebug(
                        "BROADCAST_DETAILS",
                        `Details for org ${organization_id}:`,
                        activeCallsForOrg,
                    );
                }
            }

            this.clients.forEach((client) => {
                // Client needs to be associated with an organization_id when it connects
                if (client.organization_id === organization_id) {
                    try {
                        // Ensure the data being sent is what the client expects
                        client.write(
                            `data: ${JSON.stringify(activeCallsForOrg)}\n\n`,
                        );
                    } catch (clientError) {
                        logWarn(
                            "BROADCAST",
                            `Error sending to client for org ${organization_id}: ${clientError.message}. Removing client.`,
                        );
                        this.clients.delete(client);
                    }
                }
            });
            if (organization_id !== "force") {
                this.lastBroadcastByOrg.set(organization_id, Date.now());
            }
        } catch (e) {
            logError(
                "BROADCAST",
                `Exception in _broadcastUpdate for org ${organization_id}: ${e.message}`,
                e,
            );
        }
    }

    // _updateSupabase method is deprecated and removed.
    // All database operations are now direct, org-scoped Supabase queries within relevant methods.

    async monitorCall(callSid, supervisorNumber, organization_id) {
        // Added organization_id
        if (!organization_id) {
            logCritical(
                "MONITOR",
                `Organization ID is required to initiate a monitor call for ${callSid}.`,
            );
            throw new Error("Organization ID is required for monitorCall.");
        }

        // Fetch the call from Supabase to ensure we have the latest state and confirm it belongs to the org.
        // This replaces relying on this.activeCalls.get(callSid) which might be stale or not org-aware.
        const { data: callToMonitor, error: callFetchError } = await supabase
            .from("calls")
            .select("status, organization_id") // Select fields needed for validation
            .eq("call_sid", callSid)
            .eq("organization_id", organization_id) // Ensure call belongs to the specified org
            .single();

        if (callFetchError || !callToMonitor) {
            logError(
                "MONITOR",
                `Call ${callSid} not found or error fetching for org ${organization_id}.`,
                callFetchError,
            );
            throw new Error(
                `Call ${callSid} not found for organization ${organization_id}.`,
            );
        }

        if (
            callToMonitor.status === "completed" ||
            callToMonitor.status === "failed" ||
            callToMonitor.status === "canceled" ||
            callToMonitor.status === "in-progress"
        ) {
            logWarn(
                "MONITOR",
                `Attempted to monitor call ${callSid} for org ${organization_id} but it has already ended with status ${callToMonitor.status}.`,
            );
            throw new Error(`Call ${callSid} has already ended.`);
        }

        const orgClient = await getTwilioClientForOrganization(organization_id);
        if (!orgClient) {
            logCritical(
                "MONITOR",
                `Failed to get Twilio client for org ${organization_id}. Cannot initiate monitor call.`,
            );
            throw new Error(
                `Failed to get Twilio client for org ${organization_id}.`,
            );
        }

        const conferenceName = `conf_monitor_${callSid}`; // Ensure unique conference name

        // Move the existing call to a conference
        logInfo(
            "MONITOR",
            `Moving call ${callSid} to conference ${conferenceName} for monitoring (Org: ${organization_id}).`,
        );
        await orgClient.calls(callSid).update({
            twiml: `<Response><Dial><Conference startConferenceOnEnter="true" endConferenceOnExit="false">${conferenceName}</Conference></Dial></Response>`,
        });

        // Determine From number for the supervisor call leg
        let fromNumberForSupervisor = GLOBAL_TWILIO_PHONE_NUMBER; // Fallback
        try {
            const orgDids = await listActiveDIDs(organization_id); // Assuming listActiveDIDs is available
            if (orgDids && orgDids.length > 0) {
                fromNumberForSupervisor = orgDids[0].phone_number; // Use the first active DID for simplicity
            } else {
                logWarn(
                    "MONITOR",
                    `No active DIDs found for org ${organization_id} to use as From number for supervisor call. Using global default: ${fromNumberForSupervisor}`,
                );
            }
        } catch (e) {
            logWarn(
                "MONITOR",
                `Error fetching DIDs for supervisor call From number for org ${organization_id}. Using global default. Error: ${e.message}`,
            );
        }

        // Add supervisor in coaching mode
        logInfo(
            "MONITOR",
            `Creating supervisor call to ${supervisorNumber} from ${fromNumberForSupervisor} for conference ${conferenceName} (Org: ${organization_id}).`,
        );
        const supervisorCall = await orgClient.calls.create({
            twiml: `<Response><Dial><Conference beep="false" startConferenceOnEnter="true" coaching="true" endConferenceOnExit="true">${conferenceName}</Conference></Dial></Response>`,
            to: supervisorNumber,
            from: fromNumberForSupervisor,
        });
        logInfo(
            "MONITOR",
            `Supervisor call ${supervisorCall.sid} initiated for org ${organization_id} to monitor ${callSid} in conference ${conferenceName}.`,
        );

        return supervisorCall.sid;
    }

    // Modify generateStreamToken method to use API Key and Secret
    /**
     * Generate a Twilio stream token for a call, org-scoped.
     * @param {string} callSid
     * @param {string} clientName
     * @param {string} organization_id
     */
    async generateStreamToken(callSid, clientName, organization_id) {
        try {
            if (!organization_id) {
                throw new Error(
                    "organization_id is required for generateStreamToken",
                );
            }
            // Fetch call from Supabase, org-scoped
            const { data: call, error } = await supabase
                .from("calls")
                .select("*")
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .single();
            if (error || !call) {
                throw new Error("Call not found");
            }

            // Ensure clientName is properly formatted
            const formattedClientName = String(
                clientName || `monitor_${callSid}`,
            ).trim();

            // Fetch organization-specific Twilio credentials for token generation
            const { data: orgCredentials, error: credError } = await supabase
                .from("organizations")
                .select("twilio_account_sid, twilio_api_key, twilio_api_secret") // Ensure twilio_api_secret is decrypted if stored encrypted
                .eq("id", organization_id)
                .single();

            if (credError || !orgCredentials) {
                logError(
                    "TOKEN_GEN",
                    `Failed to fetch Twilio credentials for org ${organization_id} to generate stream token.`,
                    credError,
                );
                throw new Error(
                    `Could not retrieve Twilio credentials for organization ${organization_id}.`,
                );
            }

            // TODO: Decrypt orgCredentials.twilio_api_secret if it's encrypted in the DB
            // This requires the 'decrypt' function, which should be defined/imported.
            // Assuming 'decrypt' function is available:
            // const decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
            // For now, using it directly, assuming it's either plaintext or handled by a getter not shown.
            // If it's stored encrypted and not decrypted here, token generation will fail.
            const decryptedApiSecret = orgCredentials.twilio_api_secret; // Placeholder: ensure this is the DECRYPTED secret

            if (
                !orgCredentials.twilio_account_sid ||
                !orgCredentials.twilio_api_key ||
                !decryptedApiSecret
            ) {
                logError(
                    "TOKEN_GEN",
                    `Missing required Twilio credentials (subaccount SID, API Key, or decrypted API Secret) for org ${organization_id}.`,
                );
                throw new Error(
                    `Incomplete Twilio credentials for organization ${organization_id}.`,
                );
            }

            logDebug(
                "Transfers",
                "Generating stream token with org-specific credentials:",
                {
                    callSid,
                    clientName: formattedClientName,
                    orgAccountSid: orgCredentials.twilio_account_sid,
                    orgApiKey: orgCredentials.twilio_api_key,
                },
            );

            // Create a capability token using the organization's subaccount SID and its API Key/Secret
            const capability = new twilio.jwt.ClientCapability({
                accountSid: orgCredentials.twilio_account_sid,
                authToken: decryptedApiSecret, // For ClientCapability, authToken is used for the API Secret when using API Keys
                ttl: 3600,
            });

            // Add required scopes
            capability.addScope(
                new twilio.jwt.ClientCapability.IncomingClientScope(
                    formattedClientName,
                ),
            );

            // Fetch organization-specific TwiML App SID
            const { data: orgData, error: orgError } = await supabase
                .from("organizations")
                .select("twilio_twiml_app_sid")
                .eq("id", organization_id)
                .single();

            if (orgError || !orgData) {
                logError(
                    "Transfers",
                    `Error fetching TwiML App SID for organization ${organization_id}:`,
                    orgError,
                );
                throw new Error(
                    `Failed to fetch TwiML App SID for organization ${organization_id}. Cannot generate token.`,
                );
            }

            const orgSpecificTwiMLAppSid = orgData.twilio_twiml_app_sid;

            if (!orgSpecificTwiMLAppSid) {
                logCritical(
                    "Transfers",
                    `twilio_twiml_app_sid is not configured for organization ${organization_id}. Token generation aborted.`,
                );
                throw new Error(
                    `TwiML App SID not configured for organization ${organization_id}. Cannot generate token.`,
                );
            }

            logDebug(
                "Transfers",
                `Using TwiML App SID ${orgSpecificTwiMLAppSid} for organization ${organization_id} in OutgoingClientScope.`,
            );
            capability.addScope(
                new twilio.jwt.ClientCapability.OutgoingClientScope({
                    applicationSid: orgSpecificTwiMLAppSid, // Use organization-specific SID
                    clientName: formattedClientName,
                }),
            );

            const token = capability.toJwt();
            logDebug(
                "Transfers",
                "Token generated for client:",
                formattedClientName,
            );

            // Create TwiML for the connection
            const twiml = new twilio.twiml.VoiceResponse();
            twiml.connect().stream({
                url: call.streamUrl,
                track: "inbound_track",
                statusCallback: `${process.env.BASE_URL || "https://clearaivoice.com"}/api/v1/stream-status`,
                statusCallbackMethod: "POST",
                maxDuration: 14400,
            });

            return {
                token,
                identity: formattedClientName,
                callSid,
                streamUrl: call.streamUrl,
                accountSid: TWILIO_ACCOUNT_SID,
                twiml: twiml.toString(),
                twilioConfig: {
                    edge: "ashburn",
                    region: "us1",
                    logLevel: "debug",
                },
            };
        } catch (error) {
            logError("Transfers", "Error generating stream token:", error);
            throw error;
        }
    }

    /**
     * setupMonitorCall is deprecated. Monitoring calls is no longer supported.
     * This method is commented out for security and privacy reasons.
     */
    // async setupMonitorCall(callSid) {
    //     try {
    //         const call = await this.client.calls(callSid).fetch();
    //
    //         // Create a conference name based on the call SID
    //         const conferenceName = `monitor_${callSid}`;
    //
    //         // Update the call to join a conference
    //         await this.client.calls(callSid).update({
    //             twiml: `
    //                 <Response>
    //                     <Dial>
    //                         <Conference>
    //                             ${conferenceName}
    //                         </Conference>
    //                     </Dial>
    //                 </Response>
    //             `
    //         });
    //
    //         // Create a new call for monitoring
    //         const monitorCall = await this.client.calls.create({
    //             to: `client:monitor_${callSid}`,
    //             from: call.from,
    //             twiml: `
    //                 <Response>
    //                     <Dial>
    //                         <Conference startConferenceOnEnter="false" endConferenceOnExit="false">
    //                             ${conferenceName}
    //                         </Conference>
    //                     </Dial>
    //                 </Response>
    //             `
    //         });
    //
    //         return {
    //             success: true,
    //             monitorCallSid: monitorCall.sid
    //         };
    //     } catch (error) {
    //         console.error('Error setting up call monitoring:', error);
    //         return {
    //             success: false,
    //             error: error.message
    //         };
    //     }
    // }

    // Modified initiateTransfer method in transfers.js
    /**
     * Initiate a call transfer, org-scoped.
     * @param {string} callId
     * @param {string} agentId
     * @param {string} transferNotes
     * @param {string} organization_id
     * @param {string} transferMode - 'softphone' or 'phone' (optional, defaults to 'softphone')
     * @param {string} transferNumber - Phone number to transfer to when transferMode is 'phone'
     * @param {boolean} screened - Whether to use call screening (optional, defaults to false)
     * @param {string} phoneBookEntryId - Phone book entry ID for matched contact (optional)
     */
    async initiateTransfer(
        callId,
        agentId = null,
        transferNotes = null,
        organization_id,
        transferMode = "softphone",
        transferNumber = null,
        screened = false,
        phoneBookEntryId = null,
    ) {
        logInfo("Transfers", "Transfer Initiation:", {
            callId,
            agentId,
            organization_id,
            hasTransferNotes: !!transferNotes,
            transferMode,
            transferNumber: transferMode === "phone" ? transferNumber : "N/A",
            screened,
        });

        // Validate transfer mode and number
        if (transferMode === "phone" && !transferNumber) {
            throw new Error(
                "Transfer phone number is required when transfer mode is set to phone",
            );
        }

        // Enqueue transfer request without holding mutexes to avoid deadlock
        try {
            // Check if this is an Ultravox call ID and get corresponding Twilio call SID
            let twilioCallSid = callId;

            // If the call ID doesn't match the Twilio SID format (CA followed by 32 hex chars)
            if (!callId.match(/^CA[0-9a-f]{32}$/)) {
                logDebug(
                    "Transfers",
                    "Received non-Twilio call ID format, checking Ultravox mapping:",
                    {
                        originalCallId: callId,
                    },
                );

                // Look up in our mapping
                logDebug(
                    "Transfers",
                    "Looking up Ultravox-to-Twilio mapping:",
                    {
                        ultravoxCallId: callId,
                        mapSize: this.ultravoxToTwilioMap.size,
                        hasMapping: this.ultravoxToTwilioMap.has(callId),
                    },
                );

                twilioCallSid = this.ultravoxToTwilioMap.get(callId);

                if (!twilioCallSid) {
                    logDebug(
                        "Transfers",
                        "Map lookup failed, trying database fallback for Ultravox ID:",
                        callId,
                    );
                    logDebug(
                        "Transfers",
                        "Current in-memory map contents:",
                        Array.from(this.ultravoxToTwilioMap.entries()).slice(
                            0,
                            10,
                        ),
                    );

                    // 🔧 CRITICAL FIX: Retry database lookup with backoff (race condition protection)
                    // The AMD webhook may still be updating the database when transfer is attempted
                    let callsWithUltravoxId = null;
                    let searchError = null;
                    const maxRetries = 3;

                    for (let attempt = 1; attempt <= maxRetries; attempt++) {
                        logDebug(
                            "Transfers",
                            `Database lookup attempt ${attempt}/${maxRetries} for Ultravox ID: ${callId}`,
                        );

                        const { data, error } = await supabase
                            .from("calls")
                            .select(
                                "call_sid, ultravox_call_id, status, created_at, organization_id",
                            )
                            .eq("ultravox_call_id", callId)
                            .eq("organization_id", organization_id)
                            .order("created_at", { ascending: false })
                            .limit(1);

                        callsWithUltravoxId = data;
                        searchError = error;

                        if (data && data.length > 0) {
                            logDebug(
                                "Transfers",
                                `Found call on attempt ${attempt}:`,
                                data[0],
                            );
                            break;
                        }

                        // Wait before retry (exponential backoff: 100ms, 200ms, 400ms)
                        if (attempt < maxRetries) {
                            const delay = 100 * Math.pow(2, attempt - 1);
                            logDebug(
                                "Transfers",
                                `No results yet, waiting ${delay}ms before retry...`,
                            );
                            await new Promise((resolve) =>
                                setTimeout(resolve, delay),
                            );
                        }
                    }

                    logDebug("Transfers", "Final database lookup result:", {
                        ultravoxCallId: callId,
                        organization_id,
                        found: callsWithUltravoxId
                            ? callsWithUltravoxId.length
                            : 0,
                        error: searchError,
                        results: callsWithUltravoxId,
                    });

                    if (callsWithUltravoxId && callsWithUltravoxId.length > 0) {
                        const matchingCall = callsWithUltravoxId[0];
                        if (matchingCall) {
                            twilioCallSid = matchingCall.call_sid;
                            logDebug(
                                "Transfers",
                                "Found matching call by Ultravox ID:",
                                {
                                    ultravoxCallId: callId,
                                    twilioCallSid: matchingCall.call_sid,
                                    callStatus: matchingCall.status,
                                },
                            );

                            // Populate the in-memory map for future lookups
                            this.ultravoxToTwilioMap.set(callId, twilioCallSid);
                            logDebug(
                                "Transfers",
                                "Added missing mapping to in-memory cache",
                            );
                        }
                    }
                }

                if (!twilioCallSid) {
                    logError(
                        "Transfers",
                        "Could not find corresponding Twilio call SID:",
                        {
                            ultravoxCallId: callId,
                            mappings: Array.from(
                                this.ultravoxToTwilioMap.entries(),
                            ),
                        },
                    );
                    throw new Error(
                        `Could not find Twilio call SID for Ultravox call ID: ${callId}`,
                    );
                }

                logDebug(
                    "Transfers",
                    "Successfully mapped Ultravox call ID to Twilio call SID:",
                    {
                        ultravoxCallId: callId,
                        twilioCallSid,
                    },
                );
            }

            // Validate Twilio call ID format
            if (
                !twilioCallSid ||
                typeof twilioCallSid !== "string" ||
                !twilioCallSid.startsWith("CA")
            ) {
                logError("Transfers", "Invalid call ID format:", {
                    callId,
                    twilioCallSid,
                    type: typeof twilioCallSid,
                });
                throw new Error(`Invalid call ID format: ${twilioCallSid}`);
            }

            // Fetch call from Supabase, org-scoped
            const { data: call, error: callError } = await supabase
                .from("calls")
                .select("*")
                .eq("call_sid", twilioCallSid)
                .eq("organization_id", organization_id)
                .single();
            if (callError || !call) {
                logError("Transfers", "Call not found in Supabase:", {
                    originalCallId: callId,
                    twilioCallSid,
                    organization_id,
                });
                throw new Error(`Call not found in Supabase: ${twilioCallSid}`);
            }

            // Update call status to "Transferred" in Supabase
            try {
                const { error: callUpdateError } = await supabase
                    .from("calls")
                    .update({
                        status: "Transferred",
                        transfer_notes: transferNotes,
                        transferred_at: new Date().toISOString(),
                    })
                    .eq("call_sid", twilioCallSid)
                    .eq("organization_id", organization_id);

                if (callUpdateError) {
                    logError(
                        "Transfers",
                        "Error updating call status in Supabase:",
                        callUpdateError,
                    );
                }
            } catch (error) {
                logError(
                    "Transfers",
                    "Failed to update call status in Supabase:",
                    error,
                );
            }

            // Get the DID (from number) that was used for this call
            let originalCallerNumber;

            try {
                // Fetch Twilio call details to get the "from" number
                const orgClientForFetch =
                    await getTwilioClientForOrganization(organization_id);
                const twilioCall = await orgClientForFetch
                    .calls(twilioCallSid)
                    .fetch();
                originalCallerNumber = twilioCall.from; // This is the DID that was used for the call

                logDebug("Transfers", "Retrieved DID from Twilio call:", {
                    callSid: twilioCallSid,
                    from: twilioCall.from,
                    to: twilioCall.to,
                    direction: twilioCall.direction,
                });
            } catch (error) {
                logError("Transfers", "Error fetching Twilio call details:", {
                    callSid: twilioCallSid,
                    error: error.message,
                });
                // Fallback to a default phone number if needed
                originalCallerNumber = TWILIO_PHONE_NUMBER;
            }

            logDebug("Transfers", "Using DID for transfer:", {
                originalCallerNumber,
                leadPhoneNumber:
                    call.leadData?.phone_number ||
                    call.phone_number ||
                    call.to_number,
                note: "Using organization DID, not lead phone number",
            });

            // Create unique conference name for temporary hold
            const tempConferenceName = `temp_conf_${twilioCallSid}_${Date.now()}`;

            // Set transfer start time and notes
            call.transferStartTime = Date.now();
            call.transferNotes = transferNotes;
            call.wasTransferred = true; // Mark this call as having been transferred
            // Store original number in call object - using lead's phone number
            call.originalCallerNumber = originalCallerNumber;
            call.transferStatus = "pending"; // Set transfer status immediately
            // Update call status to Transferred in Supabase
            await supabase
                .from("calls")
                .update({
                    status: "transferred",
                    transfer_status: "completed",
                    updated_at: new Date().toISOString(),
                })
                .eq("call_sid", twilioCallSid)
                .eq("organization_id", organization_id);

            // === VICIDIAL INTEGRATION: Send lead data to Vicidial on campaign call transfer ===
            // This triggers immediately during transfer for campaign calls with Vicidial integration enabled
            if (call.campaign_id && call.lead_id) {
                try {
                    logInfo(
                        "VICIDIAL_TRANSFER",
                        `Campaign call transfer detected - checking Vicidial integration`,
                        {
                            callSid: twilioCallSid,
                            campaignId: call.campaign_id,
                            leadId: call.lead_id,
                            organizationId: organization_id,
                        },
                    );

                    // Fetch lead data with all Vicidial-required fields
                    const { data: leadData, error: leadError } = await supabase
                        .from("leads")
                        .select(
                            "first_name, last_name, phone_number, email_address, property_address, city, state, postal_code, credit_score, ssn",
                        )
                        .eq("id", call.lead_id)
                        .eq("organization_id", organization_id)
                        .single();

                    if (leadError || !leadData) {
                        logWarn(
                            "VICIDIAL_TRANSFER",
                            `Lead data not found for Vicidial webhook`,
                            {
                                leadId: call.lead_id,
                                error: leadError?.message,
                            },
                        );
                    } else {
                        // Import and trigger Vicidial webhook service
                        const { VicidialWebhookService } = await import(
                            "../../integrations/services/VicidialWebhookService.js"
                        );

                        // Get AI summary from transfer notes or call metadata (optional - may not be available yet during transfer)
                        // Pass null if no summary available - VicidialWebhookService will handle it gracefully
                        const aiSummary =
                            transferNotes || call.metadata?.ai_summary || null;

                        const vicidialResult =
                            await VicidialWebhookService.sendTransferWebhook({
                                organizationId: organization_id,
                                leadData: leadData,
                                phoneNumber:
                                    transferMode === "phone" && transferNumber
                                        ? transferNumber
                                        : null,
                                aiSummary: aiSummary,
                                callId: call.id,
                                ultravoxCallId: call.ultravox_call_id,
                            });

                        if (vicidialResult.success) {
                            logInfo(
                                "VICIDIAL_TRANSFER",
                                `✅ Vicidial webhook sent successfully during transfer`,
                                {
                                    callSid: twilioCallSid,
                                    leadId: call.lead_id,
                                    httpStatus: vicidialResult.httpStatus,
                                },
                            );
                        } else {
                            logWarn(
                                "VICIDIAL_TRANSFER",
                                `Vicidial webhook failed during transfer`,
                                {
                                    callSid: twilioCallSid,
                                    leadId: call.lead_id,
                                    error: vicidialResult.errorMessage,
                                },
                            );
                        }
                    }
                } catch (vicidialError) {
                    logError(
                        "VICIDIAL_TRANSFER",
                        `Error sending Vicidial webhook during transfer: ${vicidialError.message}`,
                        {
                            callSid: twilioCallSid,
                            error: vicidialError.message,
                            stack: vicidialError.stack,
                        },
                    );
                    // Don't fail the transfer if Vicidial webhook fails - just log it
                }

                // === GOHIGHLEVEL INTEGRATION: Send lead data to GoHighLevel on campaign call transfer ===
                // This runs alongside Vicidial - organizations can have BOTH integrations active
                try {
                    logInfo(
                        "GOHIGHLEVEL_TRANSFER",
                        `Campaign call transfer detected - checking GoHighLevel integration`,
                        {
                            callSid: twilioCallSid,
                            campaignId: call.campaign_id,
                            leadId: call.lead_id,
                            organizationId: organization_id,
                        },
                    );

                    // Import and trigger GoHighLevel webhook service
                    const { GoHighLevelWebhookService } = await import(
                        "../../integrations/services/GoHighLevelWebhookService.js"
                    );

                    // Fetch lead data for GoHighLevel webhook
                    const { data: ghlLeadData } = await supabase
                        .from("leads")
                        .select(
                            "first_name, last_name, phone_number, email_address, property_address, city, state, postal_code, credit_score, ssn",
                        )
                        .eq("id", call.lead_id)
                        .eq("organization_id", organization_id)
                        .single();

                    if (ghlLeadData) {
                        const aiSummary =
                            transferNotes || call.metadata?.ai_summary || null;

                        const ghlResult =
                            await GoHighLevelWebhookService.sendTransferWebhook(
                                {
                                    organizationId: organization_id,
                                    leadData: ghlLeadData,
                                    phoneNumber:
                                        transferMode === "phone" &&
                                        transferNumber
                                            ? transferNumber
                                            : null,
                                    aiSummary: aiSummary,
                                    callId: call.id,
                                    ultravoxCallId: call.ultravox_call_id,
                                },
                            );

                        if (ghlResult.success) {
                            logInfo(
                                "GOHIGHLEVEL_TRANSFER",
                                `✅ GoHighLevel webhook sent successfully during transfer`,
                                {
                                    callSid: twilioCallSid,
                                    leadId: call.lead_id,
                                    httpStatus: ghlResult.httpStatus,
                                },
                            );
                        } else if (
                            ghlResult.reason !== "integration_not_active"
                        ) {
                            logWarn(
                                "GOHIGHLEVEL_TRANSFER",
                                `GoHighLevel webhook failed during transfer`,
                                {
                                    callSid: twilioCallSid,
                                    leadId: call.lead_id,
                                    error: ghlResult.errorMessage,
                                },
                            );
                        }
                    }
                } catch (ghlError) {
                    logError(
                        "GOHIGHLEVEL_TRANSFER",
                        `Error sending GoHighLevel webhook during transfer: ${ghlError.message}`,
                        {
                            callSid: twilioCallSid,
                            error: ghlError.message,
                            stack: ghlError.stack,
                        },
                    );
                    // Don't fail the transfer if GoHighLevel webhook fails - just log it
                }
            }

            // Handle screened transfers using SmartTransferService
            if (screened && transferMode === "phone" && transferNumber) {
                logDebug("Transfers", "Initiating screened transfer:", {
                    originalCallId: callId,
                    twilioCallSid,
                    transferNumber,
                    screened: true,
                });

                try {
                    // Prepare call data for SmartTransferService
                    const callData = {
                        callId: twilioCallSid,
                        organizationId: organization_id,
                        fromNumber: originalCallerNumber,
                        callerName:
                            call.leadData?.first_name || "Unknown Caller",
                        transferReason:
                            transferNotes || "Call transfer requested",
                    };

                    // Initiate screened transfer
                    const screeningResult =
                        await SmartTransferService.initiateScreenedTransfer(
                            callData,
                            transferNumber,
                            {
                                businessName: "lojiq AI", // You might want to get this from organization settings
                            },
                        );

                    if (screeningResult.bypassScreening) {
                        logDebug(
                            "Transfers",
                            "Screening bypassed (emergency), proceeding with direct transfer",
                        );
                        // Continue with normal transfer flow
                    } else if (screeningResult.success) {
                        logDebug(
                            "Transfers",
                            "Screened transfer completed successfully:",
                            {
                                transferId: screeningResult.transferId,
                                connectedTo: screeningResult.connectedTo,
                            },
                        );

                        // Update call status to reflect successful screened transfer
                        await supabase
                            .from("calls")
                            .update({
                                transfer_status: "screened_completed",
                                screening_result: "accepted",
                                updated_at: new Date().toISOString(),
                            })
                            .eq("call_sid", twilioCallSid)
                            .eq("organization_id", organization_id);

                        // Send email notification to org admins
                        try {
                            await orgAdminEmailService.sendTransferNotification(
                                organization_id,
                                {
                                    callerNumber: originalCallerNumber,
                                    callerName:
                                        call.leadData?.first_name ||
                                        "Unknown Caller",
                                    transferredTo: transferNumber,
                                    transferType: "warm",
                                    callDuration: call?.duration || 0,
                                    timestamp: new Date().toISOString(),
                                    callSid: twilioCallSid,
                                    summary: call?.call_summary || null,
                                },
                            );
                        } catch (emailError) {
                            logWarn(
                                "TRANSFER",
                                `Failed to send screened transfer email notification: ${emailError.message}`,
                            );
                        }

                        // Return early as SmartTransferService handled the transfer
                        return {
                            success: true,
                            transferId: screeningResult.transferId,
                            message: "Screened transfer completed",
                            queuePosition: 0,
                            screeningResult: "accepted",
                            screened: true,
                        };
                    } else if (screeningResult.transferRejected) {
                        logDebug(
                            "Transfers",
                            "Transfer rejected by recipient:",
                            {
                                reason: screeningResult.message,
                            },
                        );

                        // Update call status to reflect rejection
                        await supabase
                            .from("calls")
                            .update({
                                transfer_status: "screened_rejected",
                                screening_result: "rejected",
                                updated_at: new Date().toISOString(),
                            })
                            .eq("call_sid", twilioCallSid)
                            .eq("organization_id", organization_id);

                        // Return rejection result
                        return {
                            success: false,
                            transferRejected: true,
                            message: screeningResult.message,
                            alternativeAction:
                                screeningResult.alternativeAction,
                            screened: true,
                            screeningResult: "rejected",
                        };
                    }
                } catch (screeningError) {
                    logError(
                        "Transfers",
                        "Screening error, falling back to regular transfer:",
                        {
                            error: screeningError.message,
                            callId: twilioCallSid,
                        },
                    );
                    // Fall back to regular transfer on error
                }
            }

            logDebug("Transfers", "Moving customer to temporary hold:", {
                originalCallId: callId,
                twilioCallSid,
                tempConferenceName,
                leadPhoneNumber: originalCallerNumber,
            });

            // Move the customer to a temporary conference with hold music
            try {
                const orgClient =
                    await getTwilioClientForOrganization(organization_id);
                if (!orgClient) {
                    throw new Error(
                        "No Twilio client configured for organization",
                    );
                }

                await orgClient.calls(twilioCallSid).update({
                    twiml: `
                        <Response>
                            <Say>Please hold while we connect your call.</Say>
                            <Dial>
                                <Conference 
                                    waitUrl="http://twimlets.com/holdmusic?Bucket=com.twilio.music.classical"
                                    waitMethod="GET"
                                    beep="false"
                                    startConferenceOnEnter="true"
                                    endConferenceOnExit="false">${tempConferenceName}</Conference>
                            </Dial>
                        </Response>
                    `,
                });
                logDebug(
                    "Transfers",
                    "Successfully moved call to hold conference:",
                    {
                        originalCallId: callId,
                        twilioCallSid,
                        tempConferenceName,
                    },
                );
            } catch (error) {
                logError(
                    "Transfers",
                    "Failed to move call to hold conference:",
                    {
                        error: error.message,
                        originalCallId: callId,
                        twilioCallSid,
                        tempConferenceName,
                    },
                );
                throw error;
            }

            // Wait for hold music to play for at least 4 seconds
            await new Promise((resolve) => setTimeout(resolve, 4000));

            // Enqueue the transfer request in our new queue system
            logInfo("TRANSFER", "Creating transfer request for queue");
            const transferRequest = {
                callSid: twilioCallSid,
                callId: twilioCallSid, // Ensure both callSid and callId are set for compatibility
                transferTo: agentId,
                transferNotes,
                tempConferenceName,
                originalCallerNumber,
                queuedAt: Date.now(),
                organization_id,
                transferMode,
                transferNumber,
                callerIdMode: call.caller_id_mode || "lojiq_number", // Include caller ID mode from call
                handler: async (request) => {
                    await this._processTransferRequest(request);
                },
            };

            const queuedRequest = this.transferQueueSystem.add(
                transferRequest,
                organization_id,
            );
            // Get the organization's queue to calculate position
            const orgQueue =
                this.transferQueueSystem.pendingTransfersByOrg.get(
                    organization_id,
                ) || [];

            logInfo("TRANSFER", "Added to transfer queue", {
                originalCallId: callId,
                twilioCallSid,
                queuePosition: orgQueue.length,
                timestamp: new Date().toISOString(),
            });

            // Insert initial transfer record into call_transfers table (single source of truth)
            try {
                const { error: insertError } = await supabase
                    .from("call_transfers")
                    .insert({
                        call_sid: twilioCallSid,
                        from_number: originalCallerNumber || call.from_number,
                        to_number: call.to_number || call.to_phone,
                        transfer_number: transferNumber,
                        transfer_type: transferMode || "phone", // 'phone' or 'zoom'
                        transfer_timestamp: new Date().toISOString(),
                        transfer_status: "initiated",
                        transfer_notes: transferNotes,
                        disposition: null,
                        organization_id,
                        lead_id: call.lead_id || null,
                        campaign_id: call.campaign_id || null,
                    });
                if (insertError) {
                    logError(
                        "Transfers",
                        "Error inserting initial call_transfers record:",
                        insertError,
                    );
                } else {
                    logDebug(
                        "Transfers",
                        "Inserted initial call_transfers record for call",
                        {
                            callSid: twilioCallSid,
                            from_number:
                                originalCallerNumber || call.from_number,
                            to_number: call.to_number || call.to_phone,
                            transfer_number: transferNumber,
                            transfer_type: transferMode || "phone",
                            campaign_id: call.campaign_id || null,
                        },
                    );
                }
            } catch (insertEx) {
                logError(
                    "Transfers",
                    "Exception inserting initial call_transfers record:",
                    insertEx,
                );
            }

            // Start monitoring this transfer
            this._monitorTransferStatus(twilioCallSid, organization_id);

            // Check if there are available agents immediately - trigger processing if so
            const availableAgents = await this.getAvailableAgents();
            if (availableAgents.length > 0) {
                logImportant(
                    "TRANSFER",
                    `Found ${availableAgents.length} available agents - processing transfer immediately`,
                );
                // Schedule transfer processing in a non-blocking way
                setTimeout(async () => {
                    try {
                        await this.processNextQueuedTransfer();
                    } catch (error) {
                        logCritical(
                            "TRANSFER",
                            `Error processing transfer during initiation: ${error.message}`,
                        );
                    }
                }, 1000);
            } else {
                logInfo(
                    "TRANSFER",
                    "No available agents - caller placed in queue",
                );
            }

            return {
                success: true,
                originalCallId: callId,
                transferId: twilioCallSid,
                status: "queued",
                queuePosition: orgQueue.length,
                phoneNumber: originalCallerNumber,
                screened: screened,
                screening_initiated: screened,
                screening_result: screened ? "pending" : null,
            };
        } catch (error) {
            logError("Transfers", "Transfer initiation error:", {
                error: error.message,
                stack: error.stack,
                callId,
            });
            throw error;
        } finally {
            // Schedule queue processing without holding locks
            setTimeout(async () => {
                try {
                    await this.processNextQueuedTransfer();
                } catch (err) {
                    logError(
                        "Transfers",
                        "Error processing transfer queue after initiation:",
                        err,
                    );
                }
            }, 0);
        }
    }

    // Enhanced _processTransferRequest method with improved error handling and tracking
    async _processTransferRequest(request) {
        logImportant("TRANSFER", "Starting transfer request processing");
        logInfo("TRANSFER", "Processing transfer request", {
            callSid: request.callSid,
            transferTo: request.transferTo || "any available",
            timestamp: new Date().toISOString(),
        });
        if (!DISABLE_ACTIVE_CALLS_DEBUG_LOGS) {
            logDebug("Transfers", "Transfer request object:", request);
        }

        // STEP 1: Validate call existence in active calls
        logDebug("TRANSFER", "Validating call existence");
        // Org-scoped: Fetch call from Supabase
        const organization_id = request.organization_id;
        if (!organization_id) {
            logCritical(
                "TRANSFER",
                `Organization ID missing in transfer request for call ${request.callSid}`,
            );
            throw new Error(
                "Organization ID is required for transfer processing",
            );
        }

        const { data: call, error: callError } = await supabase
            .from("calls")
            .select("*")
            .eq("call_sid", request.callSid)
            .eq("organization_id", organization_id)
            .single();

        if (callError || !call) {
            logCritical(
                "TRANSFER",
                `Call ${request.callSid} not found in Supabase for transfer (org: ${organization_id})`,
            );
            throw new Error(
                `Call ${request.callSid} not found in Supabase (org: ${organization_id})`,
            );
        }

        if (!call) {
            logCritical(
                "TRANSFER",
                `Call ${request.callSid} not found for transfer`,
            );
            throw new Error(
                `Call ${request.callSid} not found in active calls`,
            );
        }

        // STEP 2: Verify call is still in progress with Twilio
        logDebug("TRANSFER", "Verifying call status with Twilio");
        let orgClientForFetch;
        try {
            orgClientForFetch =
                await getTwilioClientForOrganization(organization_id);
            if (!orgClientForFetch) {
                logCritical(
                    "TRANSFER",
                    `Failed to get Twilio client for org ${organization_id} in _processTransferRequest. Cannot fetch call status.`,
                );
                throw new Error(
                    `Failed to get Twilio client for org ${organization_id}.`,
                );
            }
            const twilioCall = await orgClientForFetch
                .calls(request.callSid)
                .fetch();

            if (
                twilioCall.status !== "in-progress" &&
                twilioCall.status !== "ringing"
            ) {
                logCritical(
                    "TRANSFER",
                    `Call is not active: ${twilioCall.status}`,
                    {
                        callSid: request.callSid,
                        twilioStatus: twilioCall.status,
                        timestamp: new Date().toISOString(),
                    },
                );
                throw new Error(`Call no longer active: ${twilioCall.status}`);
            }
            logDebug("TRANSFER", "Twilio call is active", {
                callSid: request.callSid,
                twilioStatus: twilioCall.status,
            });
        } catch (error) {
            logCritical(
                "TRANSFER",
                `Failed to fetch Twilio call status: ${error.message}`,
                {
                    callSid: request.callSid,
                    error: error.message,
                    timestamp: new Date().toISOString(),
                },
            );
            // Continue with transfer attempt despite Twilio API error
            logInfo("TRANSFER", "Proceeding despite Twilio API error");
        }

        // STEP 3: Check if this is a Zoom channel transfer FIRST
        if (
            request.transferMode === "zoom_channel" ||
            request.zoomChannelName
        ) {
            logInfo("TRANSFER", "Processing Zoom channel transfer", {
                zoomChannelName: request.zoomChannelName,
                callSid: request.callSid,
                organizationId: organization_id,
            });

            try {
                // 1. Build rich call context using existing transcript services
                const callContext = await this.buildZoomCallContext(request);

                // 2. Send context via Zoom Chat API before transfer
                if (request.zoomRecipientEmail) {
                    const messageResult =
                        await ZoomIntegrationService.sendTeamChatMessage(
                            organization_id,
                            request.zoomRecipientEmail,
                            callContext.formattedMessage,
                        );

                    if (messageResult.success) {
                        logInfo(
                            "TRANSFER",
                            "Zoom context message sent successfully",
                            {
                                messageId: messageResult.messageId,
                                recipient: request.zoomRecipientEmail,
                            },
                        );
                    } else {
                        logWarn(
                            "TRANSFER",
                            "Failed to send Zoom context message",
                            {
                                error: messageResult.error,
                                recipient: request.zoomRecipientEmail,
                            },
                        );
                    }
                } else if (request.zoomChannelName) {
                    const channelResult =
                        await ZoomIntegrationService.sendCallContext(
                            organization_id,
                            request.zoomChannelName,
                            callContext.enrichedContext,
                        );

                    if (channelResult.success) {
                        logInfo(
                            "TRANSFER",
                            "Zoom channel context sent successfully",
                            {
                                messageId: channelResult.messageId,
                                channelName: request.zoomChannelName,
                            },
                        );
                    } else {
                        logWarn(
                            "TRANSFER",
                            "Failed to send Zoom channel context",
                            {
                                error: channelResult.error,
                                channelName: request.zoomChannelName,
                            },
                        );
                    }
                }

                // 3. Log the transfer attempt in zoom_transfer_logs
                await this.logZoomTransfer(request, callContext);

                // 4. Update call status to indicate Zoom transfer completed
                await supabase
                    .from("calls")
                    .update({
                        transfer_status: "zoom_completed",
                        transfer_mode: "zoom_channel",
                        zoom_channel_name: request.zoomChannelName,
                        zoom_message_sent: true,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("call_sid", request.callSid)
                    .eq("organization_id", organization_id);

                logImportant(
                    "TRANSFER",
                    "Zoom channel transfer completed successfully",
                    {
                        callSid: request.callSid,
                        channelName: request.zoomChannelName,
                        contextSent: true,
                    },
                );

                return {
                    success: true,
                    status: "zoom_completed",
                    transferMode: "zoom_channel",
                    channelName: request.zoomChannelName,
                    contextDelivered: true,
                };
            } catch (zoomError) {
                // Log error and fallback to existing transfer methods
                logWarn(
                    "TRANSFER",
                    "Zoom transfer failed, falling back to standard methods",
                    {
                        error: zoomError.message,
                        callSid: request.callSid,
                        channelName: request.zoomChannelName,
                    },
                );

                // Continue with existing transfer logic as fallback
            }
        }

        // STEP 4: Check if this is a phone number transfer
        if (request.transferMode === "phone" && request.transferNumber) {
            logInfo("TRANSFER", "Processing phone number transfer", {
                transferNumber: request.transferNumber,
                callSid: request.callSid,
            });

            // For phone transfers, we don't need to find or mark agents as busy
            // Just connect the call directly to the phone number
            logImportant(
                "TRANSFER",
                `Connecting call to phone number with Twilio API`,
            );
            let orgClientForConnect;
            try {
                orgClientForConnect =
                    await getTwilioClientForOrganization(organization_id);
                if (!orgClientForConnect) {
                    logCritical(
                        "TRANSFER",
                        `Failed to get Twilio client for org ${organization_id} in _processTransferRequest. Cannot connect call to phone.`,
                    );
                    throw new Error(
                        `Failed to get Twilio client for org ${organization_id}.`,
                    );
                }

                // Use the transfer phone number from the request
                // Format to E.164 if needed (Twilio requires +country code format)
                let transferPhoneNumber = request.transferNumber;

                // Remove any non-numeric characters first
                const digitsOnly = transferPhoneNumber.replace(/\D/g, "");

                // If it's a 10-digit US number, add +1
                if (digitsOnly.length === 10) {
                    transferPhoneNumber = `+1${digitsOnly}`;
                    logInfo("TRANSFER", "Formatted 10-digit number to E.164", {
                        original: request.transferNumber,
                        formatted: transferPhoneNumber,
                    });
                }
                // If it's 11 digits starting with 1, add +
                else if (
                    digitsOnly.length === 11 &&
                    digitsOnly.startsWith("1")
                ) {
                    transferPhoneNumber = `+${digitsOnly}`;
                    logInfo("TRANSFER", "Formatted 11-digit number to E.164", {
                        original: request.transferNumber,
                        formatted: transferPhoneNumber,
                    });
                }
                // If it's already in E.164 format, use as-is
                else if (request.transferNumber.startsWith("+")) {
                    transferPhoneNumber = request.transferNumber;
                }
                // Otherwise, assume it's international and add +
                else {
                    transferPhoneNumber = `+${digitsOnly}`;
                    logWarn(
                        "TRANSFER",
                        "Unknown phone format, adding + prefix",
                        {
                            original: request.transferNumber,
                            formatted: transferPhoneNumber,
                        },
                    );
                }

                // Determine which caller ID to show based on callerIdMode
                // Default to lojiq_number (show DID) if not specified
                const callerIdMode = request.callerIdMode || "lojiq_number";
                let displayCallerId;

                if (callerIdMode === "customer_number") {
                    // Show the customer's phone number being called
                    displayCallerId =
                        call.to_number ||
                        call.phone_number ||
                        request.originalCallerNumber;
                    logInfo("TRANSFER", "Using customer number as caller ID", {
                        displayCallerId,
                        mode: "customer_number",
                    });
                } else {
                    // Show Lojiq's DID (default)
                    displayCallerId = request.originalCallerNumber;
                    logInfo("TRANSFER", "Using Lojiq DID as caller ID", {
                        displayCallerId,
                        mode: "lojiq_number",
                    });
                }

                // Build webhook base URL for recording callback
                const webhookBaseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
                
                await orgClientForConnect.calls(request.callSid).update({
                    twiml: `
                        <Response>
                            <Say>Connecting you now. Please hold.</Say>
                            <Dial callerId="${displayCallerId}" record="record-from-answer-dual" recordingStatusCallback="${webhookBaseUrl}/api/v1/telephony/transfer-recording-status?call_sid=${request.callSid}&amp;org_id=${organization_id}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed">
                                <Number>${transferPhoneNumber}</Number>
                            </Dial>
                        </Response>
                    `,
                });

                logImportant(
                    "TRANSFER",
                    `Successfully initiated phone number transfer`,
                    {
                        callId: request.callId,
                        transferNumber: transferPhoneNumber,
                        leadPhoneNumber: request.originalCallerNumber,
                    },
                );

                // Update call status in database - only set disposition if it's currently NULL
                const { data: conditionalUpdate, error: conditionalError } =
                    await supabase
                        .from("calls")
                        .update({
                            transfer_status: "completed",
                            disposition: "transferred",
                            transfer_mode: "phone",
                            transfer_number: transferPhoneNumber,
                            updated_at: new Date().toISOString(),
                        })
                        .eq("call_sid", request.callSid)
                        .eq("organization_id", organization_id)
                        .is("disposition", null)
                        .select("id");

                // If conditional update didn't affect any rows (disposition wasn't NULL), update without disposition
                if (
                    !conditionalError &&
                    (!conditionalUpdate || conditionalUpdate.length === 0)
                ) {
                    await supabase
                        .from("calls")
                        .update({
                            transfer_status: "completed",
                            transfer_mode: "phone",
                            transfer_number: transferPhoneNumber,
                            updated_at: new Date().toISOString(),
                        })
                        .eq("call_sid", request.callSid)
                        .eq("organization_id", organization_id);
                } else if (conditionalError) {
                    throw conditionalError;
                }

                // Update call_transfers record
                await supabase
                    .from("call_transfers")
                    .update({ transfer_status: "completed" })
                    .eq("call_sid", request.callSid)
                    .eq("organization_id", organization_id);

                logImportant(
                    "TRANSFER",
                    "Phone transfer request processing complete",
                );

                // Send email notification to org admins
                try {
                    await orgAdminEmailService.sendTransferNotification(
                        organization_id,
                        {
                            callerNumber: request.originalCallerNumber,
                            callerName:
                                call?.lead_data?.full_name || "Unknown Caller",
                            transferredTo: transferPhoneNumber,
                            transferType: "cold",
                            callDuration: call?.duration || 0,
                            timestamp: new Date().toISOString(),
                            callSid: request.callSid,
                            summary: call?.call_summary || null,
                        },
                    );
                } catch (emailError) {
                    logWarn(
                        "TRANSFER",
                        `Failed to send transfer email notification: ${emailError.message}`,
                    );
                }

                return {
                    success: true,
                    status: "completed",
                    transferMode: "phone",
                    transferNumber: transferPhoneNumber,
                };
            } catch (error) {
                logCritical(
                    "TRANSFER",
                    `Failed to connect to phone number: ${error.message}`,
                    {
                        error: error.message,
                        callSid: request.callSid,
                        transferNumber: request.transferNumber,
                        stack: error.stack,
                    },
                );

                // Update call record to reflect phone transfer failure
                await supabase
                    .from("calls")
                    .update({
                        transfer_status: "failed",
                        transfer_mode: "phone",
                        transfer_number: request.transferNumber,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("call_sid", request.callSid)
                    .eq("organization_id", organization_id);

                // CRITICAL: Re-throw the error to prevent fallback to softphone logic
                // Phone transfers should NEVER fall back to "waiting" status
                throw new Error(`Phone transfer failed: ${error.message}`);
            }
        }

        // STEP 4: Find available agents (only for softphone transfers)
        // CRITICAL SAFEGUARD: This code should ONLY execute for softphone transfers
        // Phone transfers either succeed or fail - they never go to "waiting" status
        if (request.transferMode === "phone") {
            logCritical(
                "TRANSFER",
                "UNEXPECTED: Phone transfer reached softphone logic - this should never happen!",
                {
                    callSid: request.callSid,
                    transferMode: request.transferMode,
                    transferNumber: request.transferNumber,
                },
            );
            throw new Error(
                "Phone transfer logic error: reached softphone code path",
            );
        }

        logDebug("TRANSFER", "Finding available agents for softphone transfer");
        const availableAgents = await this.getAvailableAgents(organization_id);
        logDebug("TRANSFER", "Available agents check result", {
            count: availableAgents?.length || 0,
            agents: availableAgents?.map((agent) => ({
                id: agent.id,
                extension: agent.extension,
                lastUpdated: agent.lastUpdated,
            })),
        });

        if (!availableAgents || availableAgents.length === 0) {
            logInfo("TRANSFER", "No agents available, keeping in hold queue");

            // STEP 4A: Set up monitoring for queued call
            logDebug("TRANSFER", "Setting up transfer monitor");

            // STEP 4B: Update call status to waiting but ensure it stays in the queue
            call.transferStatus = "waiting";
            // Update call in Supabase
            await supabase
                .from("calls")
                .update({ transfer_status: "waiting" })
                .eq("call_sid", request.callSid)
                .eq("organization_id", organization_id);

            // CRITICAL: Ensure this call is in the transfer queue
            const orgQueue =
                this.transferQueueSystem.pendingTransfersByOrg.get(
                    request.organization_id,
                ) || [];
            const isInQueue = orgQueue.some(
                (t) =>
                    t.callSid === request.callSid ||
                    t.callId === request.callSid,
            );

            if (!isInQueue) {
                logCritical(
                    "TRANSFER",
                    `Call ${request.callSid} not found in transfer queue - adding it back`,
                );
                // Add it to the queue if it's not already there
                this.transferQueueSystem.add({
                    callSid: request.callSid,
                    callId: request.callSid,
                    tempConferenceName: request.tempConferenceName,
                    originalCallerNumber: request.originalCallerNumber,
                    handler: async (req) => {
                        await this._processTransferRequest(req);
                    },
                });
            }

            // Log queue status after ensuring call is in queue
            const queuePosition =
                orgQueue.findIndex(
                    (t) =>
                        t.callSid === request.callSid ||
                        t.callId === request.callSid,
                ) + 1;
            logImportant(
                "TRANSFER",
                `Call ${request.callSid} waiting in queue at position ${queuePosition}`,
            );

            logImportant(
                "TRANSFER",
                "Transfer request processing complete (WAITING)",
            );
            return {
                success: true,
                status: "waiting",
                queuePosition: queuePosition,
            };
        }

        // STEP 5: Select an agent - preferring the requested agent if available (for softphone transfers)
        logDebug("TRANSFER", "Selecting agent for softphone transfer");
        let selectedAgent = null;
        if (request.transferTo) {
            selectedAgent = availableAgents.find(
                (agent) => agent.id === request.transferTo,
            );
            if (selectedAgent) {
                logInfo(
                    "TRANSFER",
                    `Using requested agent ${request.transferTo}`,
                );
            } else {
                logInfo(
                    "TRANSFER",
                    `Requested agent ${request.transferTo} not available`,
                );
            }
        }

        // If requested agent not available, use the first available agent
        if (!selectedAgent && availableAgents.length > 0) {
            selectedAgent = availableAgents[0];
            logInfo(
                "TRANSFER",
                `Using first available agent ${selectedAgent.id}`,
            );
        }

        // STEP 5: Lock agent for assignment
        logDebug("TRANSFER", "Acquiring agent mutex");
        await this.agentMutex.acquire();
        logDebug("TRANSFER", "Agent mutex acquired");

        try {
            // STEP 6: Double-check agent is still available
            logDebug(
                "TRANSFER",
                `Double-checking agent ${selectedAgent.id} availability`,
            );
            // Fetch agent from Supabase (org-scoped)
            const { data: agent, error: agentError } = await supabase
                .from("softphone_extensions")
                .select("*")
                .eq("user_email", selectedAgent.id)
                .eq("organization_id", organization_id)
                .single();

            if (agentError || !agent || agent.status !== "available") {
                logImportant(
                    "TRANSFER",
                    `Agent no longer available, requeuing transfer`,
                    {
                        callId: request.callId,
                        agentId: selectedAgent.id,
                        agentStatus: agent?.status || "not found",
                        organization_id,
                    },
                );
                this.agentMutex.release();
                logDebug("TRANSFER", "Agent mutex released");
                throw new Error("Agent no longer available");
            }
            logDebug(
                "TRANSFER",
                `Agent ${selectedAgent.id} confirmed available`,
            );

            // STEP 7: Mark agent as busy
            logInfo("TRANSFER", `Marking agent ${selectedAgent.id} as busy`);
            agent.status = "busy";
            agent.isInTransfer = true;
            agent.lastUpdated = new Date().toISOString();
            // Agent status is updated in Supabase below, no in-memory update needed
            logDebug("TRANSFER", `Agent ${selectedAgent.id} marked as busy`);

            // STEP 8: Update Supabase with agent status
            logDebug("TRANSFER", `Updating agent status in database`);
            try {
                const { error } = await supabase
                    .from("softphone_extensions")
                    .update({
                        status: "busy",
                        last_seen: new Date().toISOString(),
                    })
                    .eq("user_email", selectedAgent.id)
                    .eq("organization_id", organization_id);

                if (error) {
                    logCritical(
                        "TRANSFER",
                        `Failed to update agent status in database: ${error}`,
                    );
                } else {
                    logDebug("TRANSFER", `Agent status updated in database`);
                }
            } catch (error) {
                logCritical(
                    "TRANSFER",
                    `Exception updating agent status in database: ${error}`,
                );
                // Continue with the transfer even if Supabase update fails
            }

            // Broadcast the update so UI is in sync
            await this._broadcastAgentStatus();
            logDebug(
                "TRANSFER",
                `Broadcasted updated agent status to all clients`,
            );

            // Update call data to link it to this agent
            call.transferredTo = selectedAgent.id;
            call.transferStatus = "in-progress";
            call.transferClientName = agent.clientName;
            // Update call in Supabase
            await supabase
                .from("calls")
                .update({
                    transferred_to: selectedAgent.id,
                    transfer_status: "in-progress",
                    transfer_client_name: agent.client_name,
                })
                .eq("call_sid", request.callSid)
                .eq("organization_id", organization_id);

            // STEP 9: Connect the call to the agent using Twilio
            logImportant(
                "TRANSFER",
                `Connecting call to agent with Twilio API`,
            );
            let orgClientForConnect;
            try {
                orgClientForConnect =
                    await getTwilioClientForOrganization(organization_id);
                if (!orgClientForConnect) {
                    logCritical(
                        "TRANSFER",
                        `Failed to get Twilio client for org ${organization_id} in _processTransferRequest. Cannot connect call to agent.`,
                    );
                    throw new Error(
                        `Failed to get Twilio client for org ${organization_id}.`,
                    );
                }
                // Build webhook base URL for recording callback  
                const softphoneWebhookBaseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
                
                await orgClientForConnect.calls(request.callSid).update({
                    twiml: `
                        <Response>
                            <Say>Connecting you with an agent now.</Say>
                            <Dial callerId="${request.originalCallerNumber}" record="record-from-answer-dual" recordingStatusCallback="${softphoneWebhookBaseUrl}/api/v1/telephony/transfer-recording-status?call_sid=${request.callSid}&amp;org_id=${organization_id}" recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed">
                                <Client>
                                    ${agent.clientName}
                                </Client>
                            </Dial>
                        </Response>
                    `,
                });
                logImportant(
                    "TRANSFER",
                    `Successfully initiated agent connection`,
                    {
                        callId: request.callId,
                        agentId: selectedAgent.id,
                        clientName: agent.clientName,
                        leadPhoneNumber: request.originalCallerNumber,
                    },
                );
            } catch (error) {
                logCritical(
                    "TRANSFER",
                    `Failed to connect to agent: ${error.message}`,
                    {
                        error: error.message,
                        callSid: request.callSid,
                        agentId: selectedAgent.id,
                        clientName: agent.clientName,
                    },
                );

                // STEP 9 RECOVERY: Mark agent as available again since connection failed
                logImportant(
                    "TRANSFER",
                    `Resetting agent ${selectedAgent.id} to available after connection failure`,
                );
                agent.status = "available";
                agent.isInTransfer = false;
                agent.lastUpdated = new Date().toISOString();
                // Agent status is updated in Supabase below, no in-memory update needed

                // Update Supabase
                try {
                    await supabase
                        .from("softphone_extensions")
                        .update({
                            status: "available",
                            last_seen: new Date().toISOString(),
                        })
                        .eq("user_email", selectedAgent.id)
                        .eq("organization_id", organization_id);

                    logDebug("TRANSFER", `Reset agent status in database`);
                } catch (dbError) {
                    logCritical(
                        "TRANSFER",
                        `Failed to reset agent status in database: ${dbError}`,
                    );
                }

                // Broadcast update
                await this._broadcastAgentStatus();

                throw error;
            }

            // STEP 10: Stop monitoring the transfer
            if (call.transferMonitorInterval) {
                clearInterval(call.transferMonitorInterval);
                delete call.transferMonitorInterval;
                logDebug(
                    "TRANSFER",
                    `Cleared monitoring interval for transferred call`,
                );
            }

            // STEP 11: Remove call from transfer queue if it's there
            const queueIndex =
                this.transferQueueSystem.pendingTransfers.findIndex(
                    (t) =>
                        t.callId === request.callSid ||
                        (t.twilioCallSid &&
                            t.twilioCallSid === request.callSid),
                );

            if (queueIndex !== -1) {
                logDebug("TRANSFER", `Removing call from transfer queue`);
                this.transferQueueSystem.pendingTransfers.splice(queueIndex, 1);
            }

            logImportant("TRANSFER", `Transfer processed successfully`, {
                callSid: request.callSid,
                agentId: selectedAgent.id,
                clientIdentifier: agent.clientName,
                leadPhoneNumber: request.originalCallerNumber,
                transferStatus: "in-progress",
            });

            logImportant(
                "TRANSFER",
                "Transfer request processing complete (SUCCESS)",
            );

            // STEP 12: Check if there are more transfers in the queue that need processing
            // We do NOT automatically process the next queued transfer here, because:
            // 1. There is only one agent available and we just assigned them to a call
            // 2. The next agent who becomes available will handle the next call via the updateAgentStatus method

            // Instead, just log the queue status
            let totalWaitingCalls = 0;
            if (
                this.transferQueueSystem &&
                this.transferQueueSystem.pendingTransfersByOrg
            ) {
                for (const [orgId, queue] of this.transferQueueSystem
                    .pendingTransfersByOrg) {
                    totalWaitingCalls += queue.length;
                }
                if (totalWaitingCalls > 0) {
                    logImportant(
                        "TRANSFER",
                        `There are still ${totalWaitingCalls} calls waiting in queue across all organizations`,
                    );
                }
            }

            return {
                success: true,
                transferId: request.callSid,
                status: "in-progress",
                agentId: selectedAgent.id,
                phoneNumber: request.originalCallerNumber,
            };
        } finally {
            // Always release the mutex
            this.agentMutex.release();
            logDebug("TRANSFER", "Agent mutex released");
        }
    }

    // Add helper method to monitor transfer with improved logging and queue management
    /**
     * Start monitoring a transfer, org-scoped.
     * @param {string} callSid
     * @param {string} conferenceName
     * @param {string} organization_id
     */
    async _startTransferMonitor(callSid, conferenceName, organization_id) {
        logImportant(
            "MONITOR",
            `Transfer monitor started for call ${callSid} (org: ${organization_id})`,
        );

        if (!organization_id) {
            logCritical(
                "MONITOR",
                `Organization ID missing for transfer monitor for call ${callSid}`,
            );
            return;
        }

        // Fetch call from Supabase, org-scoped
        const { data: call, error: callError } = await supabase
            .from("calls")
            .select("*")
            .eq("call_sid", callSid)
            .eq("organization_id", organization_id)
            .single();

        if (callError || !call) {
            logCritical(
                "MONITOR",
                `Call ${callSid} not found in Supabase, cannot monitor transfer (org: ${organization_id})`,
            );
            return;
        }

        const leadPhoneNumber =
            call.leadData?.phone_number || call.phone_number || call.to_number;

        // Store conference name in call data
        call.conferenceRoom = conferenceName;
        call.transferInitiatedAt = Date.now();
        call.transferStatus = "queued";
        // Update call in Supabase
        await supabase
            .from("calls")
            .update({
                conference_room: conferenceName,
                transfer_initiated_at: new Date(
                    call.transferInitiatedAt,
                ).toISOString(), // Ensure ISO string
                transfer_status: "queued",
            })
            .eq("call_sid", callSid)
            .eq("organization_id", organization_id);

        logInfo("MONITOR", "Initial transfer state", {
            callSid,
            conferenceName,
            leadId: call.leadData?.id,
            leadName: call.leadData?.full_name,
            phoneNumber: leadPhoneNumber,
            queuePosition:
                orgQueue.findIndex(
                    (t) => t.callSid === callSid || t.callId === callSid,
                ) + 1,
            maxWaitTime: `${MAX_WAIT_TIME_MS / 60000} minutes`,
        });

        // Ensure this call is in the transfer queue - check all organization queues
        let isInQueue = false;
        for (const [orgId, queue] of this.transferQueueSystem
            .pendingTransfersByOrg) {
            if (
                queue.some((t) => t.callSid === callSid || t.callId === callSid)
            ) {
                isInQueue = true;
                break;
            }
        }
        if (!isInQueue) {
            logCritical(
                "MONITOR",
                `Call ${callSid} is not in transfer queue - adding it`,
            );
            // Add it to the queue if it's not already there
            const transferRequest = {
                callSid: callSid,
                callId: callSid, // Ensure both are set for compatibility
                tempConferenceName: conferenceName,
                originalCallerNumber: leadPhoneNumber,
                organization_id, // Add organization_id to transfer request
                handler: async (request) => {
                    await this._processTransferRequest(request);
                },
            };
            this.transferQueueSystem.add(transferRequest);
        } else {
            // Ensure callSid is set correctly for existing queue entries
            const orgQueue =
                this.transferQueueSystem.pendingTransfersByOrg.get(
                    organization_id,
                ) || [];
            const existingTransfer = orgQueue.find(
                (t) => t.callId === callSid || t.callSid === callSid,
            );
            if (existingTransfer) {
                existingTransfer.callSid = callSid;
                logInfo(
                    "MONITOR",
                    `Updated existing transfer request with callSid ${callSid}`,
                );
            }
        }

        // Check for available agents immediately
        const availableAgents = await this.getAvailableAgents(organization_id);
        const orgQueue =
            this.transferQueueSystem.pendingTransfersByOrg.get(
                organization_id,
            ) || [];
        if (availableAgents.length > 0 && orgQueue.length > 0) {
            logImportant(
                "MONITOR",
                `Found ${availableAgents.length} available agents during monitor startup - processing queue`,
            );
            setTimeout(() => {
                this.processNextQueuedTransfer(organization_id).catch(
                    (error) => {
                        logCritical(
                            "MONITOR",
                            "Error processing queued transfer during monitor startup",
                            {
                                error: error.message,
                                callSid,
                                organization_id,
                            },
                        );
                    },
                );
            }, 1000);
        } else {
            const orgQueue =
                this.transferQueueSystem.pendingTransfersByOrg.get(
                    organization_id,
                ) || [];
            logInfo(
                "MONITOR",
                `No available agents at monitor startup - call queued at position ${
                    orgQueue.findIndex((t) => t.callSid === callSid) + 1
                }`,
            );
        }

        const monitorInterval = setInterval(async () => {
            try {
                // Fetch current call state from Supabase
                const { data: currentCall, error: currentCallError } =
                    await supabase
                        .from("calls")
                        .select("*")
                        .eq("call_sid", callSid)
                        .eq("organization_id", organization_id)
                        .single();

                if (currentCallError || !currentCall) {
                    logInfo(
                        "MONITOR",
                        `Call ${callSid} no longer exists in Supabase - stopping monitor (org: ${organization_id})`,
                    );
                    clearInterval(monitorInterval);
                    return;
                }

                // Check if call is completed
                if (
                    currentCall.status === "completed" ||
                    currentCall.status === "failed" ||
                    currentCall.status === "busy" ||
                    currentCall.status === "no-answer" ||
                    currentCall.status === "canceled" ||
                    currentCall.status === "in-progress"
                ) {
                    logInfo(
                        "MONITOR",
                        `Call ${callSid} has ended with status ${currentCall.status} - stopping monitor`,
                    );
                    clearInterval(monitorInterval);
                    return;
                }

                // Check if we've hit the maximum wait time
                const queuedAt = currentCall.transferInitiatedAt || Date.now();
                const waitTimeMs = Date.now() - queuedAt;

                if (waitTimeMs >= MAX_WAIT_TIME_MS) {
                    logImportant(
                        "MONITOR",
                        `Maximum wait time exceeded for call ${callSid} - ending call`,
                    );

                    try {
                        // End the call with a message
                        const orgClientForTimeout =
                            await getTwilioClientForOrganization(
                                organization_id,
                            );
                        if (!orgClientForTimeout) {
                            logCritical(
                                "MONITOR",
                                `Failed to get Twilio client for org ${organization_id} in _startTransferMonitor (timeout). Cannot end call.`,
                            );
                            // Potentially just log and let the call continue to avoid breaking the monitor entirely
                            // Or, if ending the call is critical, this might be a bigger issue.
                        } else {
                            await orgClientForTimeout.calls(callSid).update({
                                twiml: `
                                    <Response>
                                        <Say>We're sorry, but all agents are currently busy. Please try your call again later.</Say>
                                        <Hangup />
                                    </Response>
                                `,
                            });
                        }

                        // Update call status
                        currentCall.status = "completed";
                        currentCall.transferStatus = "timeout";
                        // Update call in Supabase
                        await supabase
                            .from("calls")
                            .update({
                                status: "completed",
                                transfer_status: "timeout",
                                end_time: new Date().toISOString(),
                            })
                            .eq("call_sid", callSid)
                            .eq("organization_id", organization_id);
                        // Note: activeCalls is deprecated, Supabase is now the source of truth

                        // Clear the interval
                        clearInterval(monitorInterval);

                        // Broadcast updates
                        this._broadcastUpdate();

                        logImportant(
                            "MONITOR",
                            `Call ${callSid} ended due to timeout`,
                        );
                    } catch (error) {
                        logCritical(
                            "MONITOR",
                            `Error ending call ${callSid} after timeout: ${error.message}`,
                        );
                    }
                } else {
                    // Check for transfer status
                    if (
                        currentCall.transferStatus === "queued" ||
                        currentCall.transferStatus === "waiting"
                    ) {
                        // Still waiting in queue
                        const orgQueue =
                            this.transferQueueSystem.pendingTransfersByOrg.get(
                                organization_id,
                            ) || [];
                        const position = orgQueue.findIndex(
                            (t) => t.callSid === callSid,
                        );
                        const waitTimeMinutes = Math.floor(waitTimeMs / 60000);
                        const waitTimeSeconds = Math.floor(
                            (waitTimeMs % 60000) / 1000,
                        );

                        logTrace(
                            "MONITOR",
                            `Call ${callSid} waiting in transfer queue`,
                            {
                                position:
                                    position >= 0 ? position + 1 : "unknown",
                                waitTime: `${waitTimeMinutes}m ${waitTimeSeconds}s`,
                            },
                        );

                        // Process any pending transfers if there are available agents
                        const availableAgents =
                            await this.getAvailableAgents(organization_id);
                        if (
                            availableAgents.length > 0 &&
                            orgQueue.length > 0 &&
                            position >= 0
                        ) {
                            logInfo(
                                "MONITOR",
                                `Found ${availableAgents.length} available agents during monitoring - triggering queue processing`,
                            );
                            this.processNextQueuedTransfer(
                                organization_id,
                            ).catch((error) => {
                                logCritical(
                                    "MONITOR",
                                    `Error processing transfer queue during monitoring: ${error.message}`,
                                );
                            });
                        }
                    } else if (currentCall.transferStatus === "in-progress") {
                        logInfo(
                            "MONITOR",
                            `Transfer for call ${callSid} is in progress - stopping monitor`,
                        );
                        // Transfer is in progress, we can stop monitoring
                        clearInterval(monitorInterval);
                    }
                }
            } catch (error) {
                logCritical(
                    "MONITOR",
                    `Error in transfer monitor for call ${callSid}: ${error.message}`,
                    {
                        error: error.stack,
                    },
                );
            }
        }, 5000); // Check every 5 seconds

        // Store interval ID in call data
        // Note: activeCalls is deprecated, Supabase is now the source of truth
        // The monitorInterval will run independently and query Supabase for call state
    }

    /**
     * Update transfer status, org-scoped.
     * @param {string} callSid
     * @param {string} status
     * @param {string} disposition
     * @param {string} organization_id
     */
    async updateTransferStatus(
        callSid,
        status,
        disposition = null,
        organization_id,
    ) {
        try {
            if (!organization_id) {
                throw new Error(
                    "organization_id is required for updateTransferStatus",
                );
            }

            // Fetch the existing transfer record to get transfer_timestamp
            const { data: existingTransfer, error: fetchError } = await supabase
                .from("call_transfers")
                .select("transfer_timestamp, agent_id") // Select agent_id as well
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .single();

            if (fetchError || !existingTransfer) {
                logError(
                    "Transfers",
                    `Error fetching existing transfer record for call ${callSid} (org: ${organization_id}):`,
                    fetchError,
                );
                throw new Error("Failed to fetch existing transfer record");
            }

            const { data, error } = await supabase
                .from("call_transfers")
                .update({
                    transfer_status: status,
                    disposition: disposition,
                    transfer_duration:
                        status === "completed" &&
                        existingTransfer.transfer_timestamp
                            ? Math.floor(
                                  (Date.now() -
                                      new Date(
                                          existingTransfer.transfer_timestamp,
                                      ).getTime()) /
                                      1000,
                              )
                            : null,
                })
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .select()
                .single();

            if (error) {
                logError("Transfers", "Error updating transfer status:", error);
                throw error;
            }

            let transferData = data;

            // If no data returned, fetch the row explicitly
            if (!transferData) {
                try {
                    const { data: fetchedData, error: fetchError } =
                        await supabase
                            .from("call_transfers")
                            .select("*")
                            .eq("call_sid", callSid)
                            .eq("organization_id", organization_id)
                            .single();
                    if (fetchError) {
                        logError(
                            "Transfers",
                            "Error fetching transfer record after update:",
                            fetchError,
                        );
                    } else {
                        transferData = fetchedData;
                    }
                } catch (fetchEx) {
                    logError(
                        "Transfers",
                        "Exception fetching transfer record after update:",
                        fetchEx,
                    );
                }
            }

            // If transfer completed, update the call_transfers record with completion data
            if (status === "completed" && transferData) {
                try {
                    await supabase
                        .from("call_transfers")
                        .update({
                            end_time: new Date().toISOString(),
                            duration: Math.floor(
                                (Date.now() -
                                    new Date(
                                        transferData.transfer_timestamp,
                                    ).getTime()) /
                                    1000,
                            ),
                            disposition: disposition,
                        })
                        .eq("call_sid", callSid)
                        .eq("organization_id", organization_id);
                    logDebug(
                        "TRANSFER_HISTORY",
                        `Updated call_transfers completion data for call ${callSid}`,
                    );
                } catch (historyError) {
                    logError(
                        "Transfers",
                        "Error updating call_transfers completion data:",
                        historyError,
                    );
                }
            }

            // Modified hasOtherTransfers check in updateTransferStatus
            // Org-scoped check for other active transfers
            let hasOtherTransfers = false;
            if (existingTransfer.agent_id) {
                // Use agent_id from the fetched existingTransfer
                try {
                    const { data: otherCalls, error: otherCallsError } =
                        await supabase
                            .from("call_transfers")
                            .select("call_sid")
                            .eq("agent_id", existingTransfer.agent_id)
                            .eq("organization_id", organization_id)
                            .neq("call_sid", callSid)
                            .in("transfer_status", ["in-progress"])
                            .filter("transfer_status", "not.eq", "completed")
                            .filter("transfer_status", "not.eq", "failed")
                            .filter("transfer_status", "not.eq", "busy")
                            .filter("transfer_status", "not.eq", "no-answer")
                            .filter("status", "not.eq", "canceled");
                    if (
                        !otherCallsError &&
                        otherCalls &&
                        otherCalls.length > 0
                    ) {
                        hasOtherTransfers = true;
                    }
                } catch (err) {
                    logError(
                        "Transfers",
                        `Error checking other active transfers for agent ${existingTransfer.agent_id} (org: ${organization_id}):`,
                        err,
                    );
                }
            }

            if (existingTransfer.agent_id) {
                // Ensure agent_id exists
                if (!hasOtherTransfers) {
                    logDebug(
                        "Transfers",
                        `No other active transfers for agent ${existingTransfer.agent_id} (org: ${organization_id}) - setting to available`,
                    );
                    await this.updateAgentStatus(
                        existingTransfer.agent_id,
                        "available",
                        organization_id,
                    );
                } else {
                    logDebug(
                        "Transfers",
                        `Agent ${existingTransfer.agent_id} (org: ${organization_id}) has other active transfers - maintaining in-transfer status`,
                    );
                }
            }

            this._broadcastTransferUpdate(data);
            return data;
        } catch (error) {
            logError("Transfers", "Failed to update transfer status:", error);
            throw error;
        }
    }

    /**
     * Broadcast transfer update, org-scoped.
     * @param {object} transferData
     * @param {string} organization_id
     */
    _broadcastTransferUpdate(transferData, organization_id) {
        if (!organization_id) {
            logError(
                "Transfers",
                "organization_id is required for _broadcastTransferUpdate",
            );
            return;
        }
        // Determine the correct phone number to use - prioritize lead data
        const leadPhoneNumber =
            transferData.lead_data?.phone_number ||
            transferData.phone_number ||
            transferData.original_number ||
            transferData.original_caller;

        const updateMessage = {
            type: "transfer_update",
            data: {
                ...transferData,
                // Always use the lead's actual phone number for consistency
                callerNumber: leadPhoneNumber,
                phoneNumber: leadPhoneNumber,
                originalNumber: leadPhoneNumber,
                fromNumber: TWILIO_PHONE_NUMBER, // Add Twilio number for reference
                direction: transferData.direction,
                is_outbound: transferData.is_outbound,
                lead_data: transferData.lead_data
                    ? {
                          id: transferData.lead_data.id,
                          full_name: transferData.lead_data.full_name,
                          phone_number: leadPhoneNumber,
                          created_at: transferData.lead_data.created_at,
                          credit_score: transferData.lead_data.credit_score,
                          email_address: transferData.lead_data.email_address,
                          property_address:
                              transferData.lead_data.property_address,
                          annual_income: transferData.lead_data.annual_income,
                      }
                    : null,
            },
        };

        // Org-scoped broadcast: Only send to clients subscribed to this organization
        this.clients.forEach((client) => {
            // Assuming client object has an organization_id property or a way to check subscription
            // and that client.write is the correct method for SSE
            if (client.organization_id === organization_id) {
                // Ensure client.readyState check if this were WebSocket
                client.write(`data: ${JSON.stringify(updateMessage)}\n\n`);
            }
        });
    }

    // Broadcast agent status updates to all connected clients
    /**
     * Broadcast agent status updates, org-scoped.
     * @param {string} organization_id - The organization to broadcast to. If null, broadcasts to all.
     */
    async _broadcastAgentStatus(organization_id = null) {
        try {
            let query = supabase
                .from("softphone_extensions")
                .select(
                    "user_email, extension, status, last_seen, organization_id",
                );

            if (organization_id) {
                query = query.eq("organization_id", organization_id);
            }

            const { data: agentsData, error: fetchError } = await query;

            if (fetchError) {
                logCritical(
                    "BROADCAST",
                    `Error fetching agents for broadcast (org: ${organization_id || "all"}): ${fetchError.message}`,
                );
                return;
            }

            const agents = agentsData.map((agent) => ({
                agentId: agent.user_email,
                extension: agent.extension,
                status: agent.status,
                lastUpdated: agent.last_seen,
                organization_id: agent.organization_id, // Include org_id in broadcast data
            }));

            // Send to relevant connected clients
            this.clients.forEach((client) => {
                // Assuming client object has an organization_id property or a way to check subscription
                // For SSE, client.write is used. For WebSockets, client.send and client.readyState === WebSocket.OPEN
                if (
                    client.organization_id === organization_id ||
                    !organization_id
                ) {
                    // Send to all if no specific org
                    try {
                        // Adapt this part based on whether clients are WebSockets or SSE connections
                        if (
                            typeof client.send === "function" &&
                            client.readyState === WebSocket.OPEN
                        ) {
                            // WebSocket
                            client.send(
                                JSON.stringify({
                                    type: "agent_status_update",
                                    agents, // Send all agents if no specific org, or filtered agents if org_id provided
                                }),
                            );
                        } else if (typeof client.write === "function") {
                            // SSE
                            client.write(
                                `data: ${JSON.stringify({ type: "agent_status_update", agents })}\n\n`,
                            );
                        }
                    } catch (clientError) {
                        logCritical(
                            "BROADCAST",
                            `Error sending to client (org: ${client.organization_id}): ${clientError.message}`,
                        );
                    }
                }
            });

            // Supabase is the source of truth; no need to update it again here as individual updates handle it.
            logDebug(
                "BROADCAST",
                `Agent status broadcast complete for org: ${organization_id || "all"}`,
            );
        } catch (error) {
            logCritical(
                "BROADCAST",
                `Error in _broadcastAgentStatus (org: ${organization_id || "all"}): ${error.message}`,
            );
        }
    }

    // Update agent status with improved synchronization
    /**
     * Update agent status, org-scoped.
     * @param {string} agentId
     * @param {string} newStatus
     * @param {string} organization_id
     */
    async updateAgentStatus(agentId, newStatus, organization_id) {
        // Acquire both agent and queue mutexes to prevent race conditions
        await this.agentMutex.acquire();
        await this.transferQueueSystem.mutex.acquire();

        try {
            if (!organization_id) {
                logCritical(
                    "AGENT",
                    `Organization ID is required to update agent status for ${agentId}`,
                );
                return false;
            }
            logImportant(
                "AGENT",
                `Updating Agent Status: ${agentId} to ${newStatus} (org: ${organization_id})`,
            );

            // Fetch agent from Supabase
            const { data: agent, error: agentFetchError } = await supabase
                .from("softphone_extensions")
                .select("*")
                .eq("user_email", agentId)
                .eq("organization_id", organization_id)
                .single();

            if (agentFetchError || !agent) {
                logCritical(
                    "AGENT",
                    `Agent ${agentId} not found in Supabase (org: ${organization_id}), cannot update status`,
                );
                return false;
            }

            // Track previous status for detecting transitions to available
            const previousStatus = agent.status;
            const wasInTransfer = agent.isInTransfer;

            // Check for ongoing transfers
            // Check for ongoing transfers (org-scoped)
            let hasActiveTransfers = false;
            try {
                const { data: transferCalls, error: transferError } =
                    await supabase
                        .from("call_transfers")
                        .select("call_sid")
                        .eq("agent_id", agentId)
                        .eq("organization_id", organization_id)
                        .in("transfer_status", ["in-progress"])
                        .filter("transfer_status", "not.eq", "completed")
                        .filter("transfer_status", "not.eq", "failed")
                        .filter("transfer_status", "not.eq", "busy")
                        .filter("transfer_status", "not.eq", "no-answer")
                        .filter("transfer_status", "not.eq", "canceled");
                if (
                    !transferError &&
                    transferCalls &&
                    transferCalls.length > 0
                ) {
                    hasActiveTransfers = true;
                }
            } catch (err) {
                logError(
                    "Transfers",
                    `Error checking active transfers for agent ${agentId} (org: ${organization_id}):`,
                    err,
                );
            }

            logImportant("AGENT", `Agent ${agentId} active transfer check:`, {
                hasActiveTransfers,
                previousStatus,
                newStatus,
                wasInTransfer: agent.isInTransfer,
                // pendingTransfersCount should also be org-scoped if used for decision making
                pendingTransfersCount: (
                    this.transferQueueSystem?.pendingTransfersByOrg?.get(
                        organization_id,
                    ) || []
                ).length,
            });

            // If agent is in an active transfer and we're trying to set status to available, log but don't change
            if (hasActiveTransfers && newStatus === "available") {
                logImportant(
                    "AGENT",
                    `Agent ${agentId} has active transfers, cannot set to available`,
                );
                return false;
            }

            // Update local state
            agent.status = newStatus;

            // Reset isInTransfer flag when setting to available
            if (newStatus === "available") {
                logImportant(
                    "AGENT",
                    `Setting agent ${agentId} isInTransfer flag to false (was ${agent.isInTransfer})`,
                );
                agent.isInTransfer = false;
            } else if (newStatus === "busy" || newStatus === "in-transfer") {
                // Don't change isInTransfer flag if already set
                if (!agent.isInTransfer) {
                    logImportant(
                        "AGENT",
                        `Setting agent ${agentId} isInTransfer flag to true (was ${agent.isInTransfer})`,
                    );
                    agent.isInTransfer = true;
                }
            }

            agent.lastUpdated = new Date().toISOString();
            // In-memory update removed, Supabase is source of truth

            // Update in Supabase
            try {
                const { error } = await supabase
                    .from("softphone_extensions")
                    .update({
                        status: newStatus,
                        last_seen: new Date().toISOString(),
                    })
                    .eq("user_email", agentId)
                    .eq("organization_id", organization_id);

                if (error) {
                    logCritical(
                        "AGENT",
                        `Error updating agent status in Supabase: ${error.message}`,
                    );
                } else {
                    logInfo(
                        "AGENT",
                        `Successfully updated agent ${agentId} status to ${newStatus} in Supabase`,
                    );
                }
            } catch (error) {
                logCritical(
                    "AGENT",
                    `Failed to update agent status in Supabase: ${error.message}`,
                );
            }

            // Broadcast updated status
            await this._broadcastAgentStatus(organization_id);

            logInfo("AGENT", `Agent ${agentId} status updated to ${newStatus}`);

            // Very important fix: If agent is becoming available AND we have pending transfers,
            // immediately process the queue without delay
            if (newStatus === "available" && previousStatus !== "available") {
                logImportant(
                    "AGENT",
                    `Agent ${agentId} (org: ${organization_id}) became available - checking transfer queue (was ${previousStatus})`,
                );

                // Track the current mutex locks for debugging
                logImportant(
                    "AGENT",
                    `Mutex lock status during agent availability check: agentMutex=${this.agentMutex.isLocked()}, transferQueueMutex=${this.transferQueueSystem.mutex.isLocked()}`,
                );

                // Check both the pending transfers array and active calls with waiting status
                const pendingOrgTransfers =
                    this.transferQueueSystem?.pendingTransfersByOrg?.get(
                        organization_id,
                    ) || [];
                if (
                    this.transferQueueSystem &&
                    pendingOrgTransfers.length > 0
                ) {
                    logImportant(
                        "AGENT",
                        `Found ${pendingOrgTransfers.length} pending transfers in queue for org ${organization_id} - processing queue immediately`,
                    );

                    // Use setTimeout to escape the current mutex lock context
                    setTimeout(async () => {
                        try {
                            logImportant(
                                "AGENT",
                                `Delayed queue processing starting for agent ${agentId}`,
                            );
                            const processed =
                                await this.processNextQueuedTransfer(
                                    organization_id,
                                );

                            if (!processed) {
                                logImportant(
                                    "AGENT",
                                    `No transfers were processed for newly available agent ${agentId}`,
                                );
                            } else {
                                logImportant(
                                    "AGENT",
                                    `Successfully processed next queued transfer for agent ${agentId}`,
                                );
                            }
                        } catch (error) {
                            logCritical(
                                "AGENT",
                                `Error in delayed queue processing: ${error.message}`,
                                {
                                    stack: error.stack,
                                },
                            );
                        }
                    }, 500); // Wait 500ms to ensure mutex is released
                } else {
                    // Double-check active calls for any in 'waiting' status that might not be in the queue
                    // Fetch waiting/queued calls for this org from Supabase
                    const { data: waitingCallsData, error: waitingCallsError } =
                        await supabase
                            .from("calls")
                            .select(
                                "call_sid, transfer_status, conference_room, organization_id, transfer_notes, original_caller_number",
                            ) // Added transfer_notes and original_caller_number
                            .eq("organization_id", organization_id)
                            .in("transfer_status", ["waiting", "queued"]);

                    const waitingCalls = waitingCallsData || [];

                    if (waitingCalls.length > 0) {
                        logImportant(
                            "AGENT",
                            `Found ${waitingCalls.length} waiting calls that need to be added to queue`,
                        );
                        // Log the waiting calls for debugging
                        logDebug(
                            "AGENT",
                            "Waiting calls details from Supabase",
                            { waitingCalls },
                        );

                        for (const waitingCall of waitingCalls) {
                            const callSid = waitingCall.call_sid;
                            // Check if this call is already in the local queue for this org
                            const orgQueue =
                                this.transferQueueSystem.pendingTransfersByOrg.get(
                                    organization_id,
                                ) || [];
                            const isInQueue = orgQueue.some(
                                (t) =>
                                    t.callSid === callSid ||
                                    t.callId === callSid,
                            );

                            if (!isInQueue) {
                                logImportant(
                                    "AGENT",
                                    `Call ${callSid} (org: ${organization_id}) found waiting in DB but not in local queue - adding it.`,
                                );
                                this.transferQueueSystem.add({
                                    callSid: callSid,
                                    callId: callSid, // Ensure callId is also set
                                    transferTo: null, // No specific agent yet
                                    transferNotes: waitingCall.transfer_notes,
                                    tempConferenceName:
                                        waitingCall.conference_room,
                                    originalCallerNumber:
                                        waitingCall.original_caller_number,
                                    organization_id, // Add organization_id
                                    handler: async (request) => {
                                        await this._processTransferRequest(
                                            request,
                                        );
                                    },
                                });
                            }
                        }
                        // After potentially adding calls to the queue, try processing again if any were added for this org
                        const orgQueue =
                            this.transferQueueSystem.pendingTransfersByOrg.get(
                                organization_id,
                            ) || [];
                        if (
                            orgQueue.some((t) =>
                                waitingCalls.find(
                                    (wc) => wc.call_sid === t.callSid,
                                ),
                            )
                        ) {
                            setTimeout(async () => {
                                try {
                                    logImportant(
                                        "AGENT",
                                        `Delayed queue processing starting for agent ${agentId} after DB check (org: ${organization_id})`,
                                    );
                                    const processed =
                                        await this.processNextQueuedTransfer(
                                            organization_id,
                                        );
                                    if (!processed) {
                                        logImportant(
                                            "AGENT",
                                            `No transfers were processed for newly available agent ${agentId} (org: ${organization_id}) after DB check`,
                                        );
                                    } else {
                                        logImportant(
                                            "AGENT",
                                            `Successfully processed next queued transfer for agent ${agentId} (org: ${organization_id}) after DB check`,
                                        );
                                    }
                                } catch (error) {
                                    logCritical(
                                        "AGENT",
                                        `Error processing transfer queue for agent ${agentId} (org: ${organization_id}) after DB check: ${error.message}`,
                                    );
                                }
                            }, 0);
                        }
                    } else {
                        logImportant(
                            "AGENT",
                            `No pending transfers or waiting calls found for newly available agent ${agentId} (org: ${organization_id})`,
                        );
                    }
                }
            }

            return true;
        } finally {
            // Always release both mutexes
            this.transferQueueSystem.mutex.release();
            this.agentMutex.release();
        }
    }

    /**
     * _checkMassCallMode is deprecated as the mass call feature is no longer used.
     * The system now uses an autodialer. This method is commented out.
     */
    // _checkMassCallMode() {
    //     const activeCallCount = Array.from(this.activeCalls.values()).filter(call =>
    //         call.status === 'in-progress' || call.status === 'ringing'
    //     ).length;
    //     this.isMassCallMode = activeCallCount > 5;
    //     return this.isMassCallMode;
    // }

    // Update method to get transfer state with queue information
    /**
     * Get transfer state for a call, org-scoped.
     * @param {string} callSid
     * @param {string} organization_id
     */
    async getTransferState(callSid, organization_id) {
        if (!organization_id) {
            logError(
                "Transfers",
                "organization_id is required for getTransferState",
            );
            return {
                /* Return default/error state */
            };
        }

        // Fetch call from Supabase, org-scoped
        const { data: call, error: callError } = await supabase
            .from("calls")
            .select("*")
            .eq("call_sid", callSid)
            .eq("organization_id", organization_id)
            .single();

        if (callError || !call) {
            return {
                isInTransfer: false,
                transferStatus: null,
                transferId: null,
                conferenceRoom: null,
                phoneNumber: null,
                queuePosition: null,
                queueStatus: null,
                error: `Call ${callSid} not found for org ${organization_id}`,
            };
        }

        // Determine the correct phone number to use - prioritize lead data
        const leadPhoneNumber =
            call.leadData?.phone_number || call.phoneNumber || call.toNumber;

        // Get queue information if call is in the queue
        let queuePosition = null;
        let queueWaitTime = null;

        if (
            call.transferStatus === "queued" ||
            call.transferStatus === "waiting"
        ) {
            // Check if the call is in the queue
            // Org-scoped queue check
            const orgQueue =
                this.transferQueueSystem.pendingTransfersByOrg.get(
                    organization_id,
                ) || [];
            const queueInfo = orgQueue.findIndex((t) => t.callId === callSid);

            if (queueInfo !== -1) {
                queuePosition = queueInfo + 1; // Position is 1-based

                // Calculate wait time if we have a transfer start time
                if (call.transferStartTime) {
                    queueWaitTime = Math.floor(
                        (Date.now() - call.transferStartTime) / 1000,
                    );
                }
            } else if (call.queuePosition) {
                // Use stored queue position if available
                queuePosition = call.queuePosition;
            }
        }

        // Get overall queue status
        const queueStatus = this.transferQueueSystem.getStatus();

        return {
            isInTransfer:
                call.transferStatus === "in-progress" ||
                call.transferStatus === "pending" ||
                call.transferStatus === "queued" ||
                call.transferStatus === "waiting",
            transferStatus: call.transferStatus,
            transferId: call.transferId,
            conferenceRoom: call.conferenceRoom,
            phoneNumber: leadPhoneNumber,
            leadName: call.leadData?.full_name,
            leadId: call.leadData?.id,
            queuePosition: queuePosition,
            queueWaitTime: queueWaitTime,
            queueSize: queueStatus.queueSize,
            transferredTo: call.transferredTo,
        };
    }

    // Modify _monitorCalls to reduce logging frequency
    /**
     * Monitor calls, org-scoped.
     * This method fetches all non-completed calls from Supabase and updates their status if completed.
     *
     * IMPORTANT: Applies 10-minute max duration ONLY to outbound campaign calls.
     * Receptionists and warm transfer conferences are excluded from force-ending.
     */
    async _monitorCalls() {
        try {
            // Fetch all non-completed calls from Supabase.
            // Include campaign_id, ultravox_call_id, transfer_status to identify call types
            const { data: calls, error: fetchCallsError } = await supabase
                .from("calls")
                .select(
                    "call_sid, status, organization_id, created_at, campaign_id, ultravox_call_id, transfer_status",
                )
                .not(
                    "status",
                    "in",
                    '("completed","failed","busy","no-answer","canceled","voicemail")',
                )
                .limit(50) // Add limit to prevent overload
                .order("created_at", { ascending: true }); // Process oldest calls first

            if (fetchCallsError) {
                logCritical(
                    "MONITOR_CALLS",
                    `Error fetching active calls from Supabase: ${fetchCallsError.message}`,
                );
                return;
            }

            if (calls && calls.length > 0) {
                logInfo(
                    "MONITOR_CALLS",
                    `Monitoring ${calls.length} active calls from Supabase.`,
                );
            }

            for (const call of calls) {
                const {
                    call_sid: callSid,
                    organization_id,
                    status: currentStatus,
                    created_at,
                    campaign_id,
                    ultravox_call_id,
                    transfer_status,
                } = call;
                if (!organization_id) {
                    logImportant(
                        "MONITOR_CALLS",
                        `Skipping call ${callSid} in _monitorCalls due to missing organization_id.`,
                    );
                    continue;
                }

                // Skip orphaned calls (null SID) - these will be handled by cleanupStaleCalls
                if (!callSid) {
                    logTrace(
                        "MONITOR_CALLS",
                        `Skipping orphaned call (null SID) for org ${organization_id}. Will be cleaned up by stale call cleanup.`,
                    );
                    continue;
                }

                // Check if call has been in-progress for too long
                if (currentStatus === "in-progress") {
                    const callAge = Date.now() - new Date(created_at).getTime();

                    // Determine if this is an outbound campaign call (vs receptionist or manual call)

                    // Campaign calls have a campaign_id, while receptionist calls do not

                    const isOutboundCampaignCall = !!campaign_id;

                    // Check if call is in an active warm transfer OR has been successfully transferred
                    // Don't force-end calls that have been transferred - they should continue until the rep hangs up
                    const isInWarmTransfer =
                        transfer_status &&
                        [
                            "pending",
                            "in-progress",
                            "rep-connected",
                            "conference-active",
                            "completed", // Transfer completed successfully - rep is talking to lead
                            "connected", // Rep is connected and talking
                        ].includes(transfer_status);
                    
                    // Also check if the call's database status indicates it was transferred
                    const wasTransferred = currentStatus === "transferred" || transfer_status === "completed";

                    // Apply 10-minute limit ONLY to outbound campaign calls that are NOT in warm transfer and NOT transferred
                    const maxCampaignCallDuration = 10 * 60 * 1000; // 10 minutes for campaign calls (pre-transfer)
                    const maxTransferredCallDuration = 60 * 60 * 1000; // 60 minutes for transferred calls (rep talking to lead)
                    const maxGeneralCallDuration = 30 * 60 * 1000; // 30 minutes safety net for other calls

                    // Skip force-ending for transferred calls - let them run up to 60 minutes
                    if (wasTransferred || isInWarmTransfer) {
                        if (callAge > maxTransferredCallDuration) {
                            logWarn(
                                "MONITOR_CALLS",
                                `🛑 FORCE-ENDING TRANSFERRED CALL: ${callSid} has exceeded 60-minute limit.`,
                                {
                                    callSid,
                                    organization_id,
                                    campaign_id,
                                    transfer_status,
                                    call_age_minutes: Math.round(callAge / 60000),
                                    reason: "Exceeded 60-minute max duration for transferred calls",
                                },
                            );
                            // Force end after 60 minutes even for transferred calls
                            try {
                                const orgClient =
                                    await getTwilioClientForOrganization(
                                        organization_id,
                                    );
                                if (orgClient) {
                                    await orgClient
                                        .calls(callSid)
                                        .update({ status: "completed" });
                                }
                            } catch (twilioError) {
                                logWarn(
                                    "MONITOR_CALLS",
                                    `Failed to end transferred Twilio call ${callSid}: ${twilioError.message}`,
                                );
                            }
                            await this.updateCallStatus(
                                callSid,
                                "completed",
                                {
                                    duration: Math.floor(callAge / 1000),
                                    notes: "Force-ended: exceeded 60-minute max duration for transferred calls",
                                },
                                organization_id,
                            );
                        } else {
                            logTrace(
                                "MONITOR_CALLS",
                                `Skipping transferred call ${callSid} - ${Math.round(callAge / 60000)} min elapsed (max: 60 min for transfers)`,
                            );
                        }
                        continue;
                    }

                    if (
                        isOutboundCampaignCall &&
                        callAge > maxCampaignCallDuration
                    ) {
                        logWarn(
                            "MONITOR_CALLS",
                            `🛑 FORCE-ENDING CAMPAIGN CALL: ${callSid} has been in-progress for ${Math.round(callAge / 60000)} minutes (max: 10 min for campaigns).`,
                            {
                                callSid,
                                organization_id,
                                campaign_id,
                                ultravox_call_id,
                                call_age_minutes: Math.round(callAge / 60000),
                                reason: "Exceeded 10-minute max duration for outbound campaign calls (not transferred)",
                            },
                        );

                        // Actually END the Twilio call (not just update database)
                        try {
                            const orgClient =
                                await getTwilioClientForOrganization(
                                    organization_id,
                                );
                            if (orgClient) {
                                await orgClient
                                    .calls(callSid)
                                    .update({ status: "completed" });
                                logInfo(
                                    "MONITOR_CALLS",
                                    `✅ Twilio call ${callSid} force-ended via API`,
                                );
                            }
                        } catch (twilioError) {
                            logWarn(
                                "MONITOR_CALLS",
                                `Failed to end Twilio call ${callSid}: ${twilioError.message}`,
                            );
                        }

                        // Also END the Ultravox call if it exists
                        if (ultravox_call_id) {
                            try {
                                const { endUltravoxCall } = await import(
                                    "./ultravox.js"
                                );
                                await endUltravoxCall(ultravox_call_id);
                                logInfo(
                                    "MONITOR_CALLS",
                                    `✅ Ultravox call ${ultravox_call_id} force-ended via API`,
                                );
                            } catch (ultravoxError) {
                                logWarn(
                                    "MONITOR_CALLS",
                                    `Failed to end Ultravox call ${ultravox_call_id}: ${ultravoxError.message}`,
                                );
                            }
                        }

                        // Update database status
                        await this.updateCallStatus(
                            callSid,
                            "completed",
                            {
                                duration: Math.floor(callAge / 1000),
                                answeredBy: "unknown",
                                notes: "Force-ended: exceeded 10-minute max duration for outbound campaign calls",
                            },
                            organization_id,
                        );
                        continue;
                    }

                    // For non-campaign calls (receptionists, manual), use 30-minute safety net
                    // BUT only update database (don't force-end Twilio since these could be legitimate long calls)
                    if (
                        !isOutboundCampaignCall &&
                        callAge > maxGeneralCallDuration
                    ) {
                        logWarn(
                            "MONITOR_CALLS",
                            `Call ${callSid} (non-campaign) has been in-progress for ${Math.round(callAge / 60000)} minutes. Marking as completed in DB only.`,
                        );
                        await this.updateCallStatus(
                            callSid,
                            "completed",
                            {
                                duration: Math.floor(callAge / 1000),
                                answeredBy: "unknown",
                            },
                            organization_id,
                        );
                        continue;
                    }
                }

                try {
                    const orgClient =
                        await getTwilioClientForOrganization(organization_id);
                    if (!orgClient) {
                        logError(
                            "MONITOR_CALLS",
                            `Failed to get Twilio client for org ${organization_id}. Cannot monitor call ${callSid}.`,
                        );
                        continue;
                    }
                    const twilioCall = await orgClient.calls(callSid).fetch();

                    if (
                        [
                            "completed",
                            "failed",
                            "busy",
                            "no-answer",
                            "canceled",
                        ].includes(twilioCall.status)
                    ) {
                        // Pass organization_id to updateCallStatus - REMOVED 'in-progress' as it's not terminal for inbound calls
                        await this.updateCallStatus(
                            callSid,
                            twilioCall.status,
                            {
                                duration: twilioCall.duration,
                                answeredBy: twilioCall.answeredBy,
                            },
                            organization_id,
                        ); // Pass organization_id here
                        // No need to delete from an in-memory map as we're fetching from Supabase.
                        // The status update in Supabase handles marking it as completed.
                    } else if (twilioCall.status === "in-progress") {
                        // For in-progress calls, just update status but don't end the call - keep it active for transfers
                        await this.updateCallStatus(
                            callSid,
                            twilioCall.status,
                            {
                                duration: twilioCall.duration,
                                answeredBy: twilioCall.answeredBy,
                            },
                            organization_id,
                        );
                        // Remove from organization's call check queue but don't end call
                        const orgCallQueue =
                            this.callCheckQueuesByOrg.get(organization_id);
                        if (orgCallQueue) {
                            orgCallQueue.delete(callSid);
                        }
                    }
                } catch (error) {
                    if (error.status === 404) {
                        // Call not found on Twilio, likely already ended. Update status in Supabase.
                        logImportant(
                            "MONITOR_CALLS",
                            `Call ${callSid} (org: ${organization_id}) not found on Twilio, marking as completed/failed.`,
                        );
                        // Pass organization_id to updateCallStatus
                        await this.updateCallStatus(
                            callSid,
                            "completed",
                            { duration: call.duration || 0 },
                            organization_id,
                        );
                    } else {
                        logError(
                            "MONITOR_CALLS",
                            `Error fetching/updating call ${callSid} (org: ${organization_id}): ${error.message}`,
                        );
                    }
                }
            }
        } catch (error) {
            logCritical(
                "MONITOR_CALLS",
                `Unexpected error in _monitorCalls: ${error.message}`,
            );
        }
    }

    // Modify getCall to reduce logging
    /**
     * Get a call by callSid, org-scoped.
     * @param {string} callSid
     * @param {string} organization_id
     */
    async getCall(callSid, organization_id) {
        if (!callSid || !organization_id) return null;
        try {
            const { data: call, error } = await supabase
                .from("calls")
                .select("*")
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .single();
            if (error) {
                logError(
                    "GET_CALL",
                    `Error fetching call ${callSid} for org ${organization_id}: ${error.message}`,
                );
                return null;
            }
            return call;
        } catch (err) {
            logCritical(
                "GET_CALL",
                `Unexpected error in getCall for ${callSid} (org: ${organization_id}): ${err.message}`,
            );
            return null;
        }
    }

    // Modify updateStreamStatus to reduce logging duplication
    /**
     * Update stream status for a call, org-scoped.
     * @param {string} callSid
     * @param {string} status
     * @param {string} organization_id
     */
    async updateStreamStatus(callSid, status, organization_id) {
        if (!organization_id) {
            logError(
                "Transfers",
                "organization_id is required for updateStreamStatus",
            );
            return;
        }

        try {
            // Fetch the call first to ensure it belongs to the organization and to get its current state
            const { data: call, error: fetchCallError } = await supabase
                .from("calls")
                .select("status") // Only select what's necessary
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .single();

            if (fetchCallError || !call) {
                logWarn(
                    "UPDATE_STREAM_STATUS",
                    `Call ${callSid} (org: ${organization_id}) not found for stream status update.`,
                );
                return;
            }

            const updatePayload = {
                stream_status: status,
                updated_at: new Date().toISOString(),
            };

            // If stream is connected, also update call status to 'in-progress'
            if (status === "connected" && call.status !== "in-progress") {
                updatePayload.status = "in-progress";
            }

            const { data: updatedCall, error: updateError } = await supabase
                .from("calls")
                .update(updatePayload)
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id)
                .select() // To get the updated record for broadcasting, if needed
                .single();

            if (updateError) {
                logError(
                    "UPDATE_STREAM_STATUS",
                    `Error updating stream status for call ${callSid} (org: ${organization_id}): ${updateError.message}`,
                );
                return;
            }
            if (!updatedCall) {
                // This case should ideally not be reached if the initial fetch succeeded.
                logWarn(
                    "UPDATE_STREAM_STATUS",
                    `Call ${callSid} (org: ${organization_id}) disappeared during stream status update.`,
                );
                return;
            }

            logInfo(
                "UPDATE_STREAM_STATUS",
                `Stream status for call ${callSid} (org: ${organization_id}) updated to ${status}`,
            );

            // Broadcast update for this specific organization
            // Ensure _broadcastUpdate is org-scoped or handles org_id correctly
            this._broadcastUpdate(organization_id);
        } catch (err) {
            logCritical(
                "UPDATE_STREAM_STATUS",
                `Unexpected error in updateStreamStatus for ${callSid} (org: ${organization_id}): ${err.message}`,
            );
        }
    }

    // Add new method to monitor transfer status
    /**
     * Monitor transfer status for a call, org-scoped.
     * @param {string} callSid
     * @param {string} organization_id
     */
    async _monitorTransferStatus(callSid, organization_id) {
        if (!organization_id) {
            logCritical(
                "MONITOR",
                `Organization ID missing for transfer monitor for call ${callSid}`,
            );
            return;
        }
        logImportant(
            "MONITOR",
            `Starting transfer status monitoring for call ${callSid} (org: ${organization_id})`,
        );

        const monitorInterval = setInterval(async () => {
            try {
                // Fetch current call state from Supabase, org-scoped
                const { data: call, error: callError } = await supabase
                    .from("calls")
                    .select("*")
                    .eq("call_sid", callSid)
                    .eq("organization_id", organization_id)
                    .single();

                if (callError || !call) {
                    clearInterval(monitorInterval);
                    logImportant(
                        "MONITOR",
                        `Call ${callSid} (org: ${organization_id}) no longer exists or error fetching, stopping monitor: ${callError?.message}`,
                    );
                    return;
                }

                if (
                    [
                        "completed",
                        "failed",
                        "busy",
                        "no-answer",
                        "canceled",
                        "in-progress",
                    ].includes(call.status)
                ) {
                    clearInterval(monitorInterval);
                    logImportant(
                        "MONITOR",
                        `Call ${callSid} (org: ${organization_id}) ended with status ${call.status} - stopping monitor`,
                    );

                    if (call.transferred_to) {
                        let hasOtherActiveTransfers = false;
                        try {
                            const { data: otherCalls, error: otherCallsError } =
                                await supabase
                                    .from("call_transfers")
                                    .select("call_sid")
                                    .eq("agent_id", call.transferred_to)
                                    .eq("organization_id", organization_id) // Org-scope this check
                                    .neq("call_sid", callSid)
                                    .in("transfer_status", ["in-progress"])
                                    .filter(
                                        "transfer_status",
                                        "not.eq",
                                        "completed",
                                    )
                                    .filter(
                                        "transfer_status",
                                        "not.eq",
                                        "failed",
                                    )
                                    .filter("transfer_status", "not.eq", "busy")
                                    .filter(
                                        "transfer_status",
                                        "not.eq",
                                        "no-answer",
                                    )
                                    .filter("status", "not.eq", "canceled");
                            if (
                                !otherCallsError &&
                                otherCalls &&
                                otherCalls.length > 0
                            ) {
                                hasOtherActiveTransfers = true;
                            }
                        } catch (err) {
                            logError(
                                "Transfers",
                                `Error checking other active transfers for agent ${call.transferred_to} (org: ${organization_id}):`,
                                err,
                            );
                        }

                        logImportant(
                            "MONITOR",
                            `Agent transfer check for ${call.transferred_to} (org: ${organization_id}): hasOtherActiveTransfers=${hasOtherActiveTransfers}`,
                        );
                        if (!hasOtherActiveTransfers) {
                            // Pass organization_id to updateAgentStatus
                            await this.updateAgentStatus(
                                call.transferred_to,
                                "available",
                                organization_id,
                            );
                        } else {
                            logImportant(
                                "MONITOR",
                                `Agent ${call.transferred_to} (org: ${organization_id}) still has other active transfers - not changing status`,
                            );
                        }
                    }
                    return;
                }

                const waitTime =
                    Date.now() -
                    new Date(
                        call.transfer_start_time || call.created_at,
                    ).getTime();
                const maxWaitTime = 7200 * 1000;
                if (waitTime > maxWaitTime) {
                    clearInterval(monitorInterval);
                    logCritical(
                        "MONITOR",
                        `Transfer timeout for call ${callSid} (org: ${organization_id}) after ${Math.floor(waitTime / 1000)}s`,
                    );
                    // Pass organization_id to updateCallStatus and _broadcastTransferUpdate
                    await this.updateCallStatus(
                        callSid,
                        "failed",
                        { transferStatus: "timeout" },
                        organization_id,
                    );
                    this._broadcastTransferUpdate(
                        {
                            callSid: callSid,
                            status: "timeout",
                            reason: "Transfer timeout after 2 hours",
                        },
                        organization_id,
                    );
                    return;
                }

                if (
                    call.transfer_status === "waiting" ||
                    call.transfer_status === "queued"
                ) {
                    const queueSize = (
                        this.transferQueueSystem?.pendingTransfersByOrg?.get(
                            organization_id,
                        ) || []
                    ).length;
                    logImportant(
                        "MONITOR",
                        `Call ${callSid} (org: ${organization_id}) is ${call.transfer_status} - queue size: ${queueSize}`,
                    );
                    const availableAgents =
                        await this.getAvailableAgents(organization_id);

                    if (availableAgents && availableAgents.length > 0) {
                        logImportant(
                            "MONITOR",
                            `Found ${availableAgents.length} available agents for org ${organization_id} during monitoring - triggering queue processing`,
                        );
                        // clearInterval(monitorInterval); // Consider if monitor should stop once processing is triggered
                        this.processNextQueuedTransfer(organization_id).catch(
                            (err) => {
                                // Pass organization_id
                                logCritical(
                                    "MONITOR",
                                    `Error processing transfer queue during monitoring for org ${organization_id}: ${err.message}`,
                                );
                            },
                        );
                    }
                } else if (call.transfer_status === "in-progress") {
                    logInfo(
                        "MONITOR",
                        `Transfer for call ${callSid} (org: ${organization_id}) is in progress - stopping monitor`,
                    );
                    clearInterval(monitorInterval);
                }
            } catch (error) {
                logCritical(
                    "MONITOR",
                    `Error in transfer status monitor for call ${callSid} (org: ${organization_id})`,
                    {
                        error: error.message,
                        stack: error.stack,
                    },
                );
                clearInterval(monitorInterval);
            }
        }, 5000);

        // Interval management is local to this process. If multiple server instances run,
        // this monitoring needs a distributed approach (e.g., using a distributed task queue or DB-based flags).
        // For now, this.activeCalls is removed, so storing interval on call object is not viable.
        // The interval will run as long as the process is alive.
        return monitorInterval;
    }

    // Helper method to check for pending transfers and process them if possible
    async processNextQueuedTransfer(organization_id = null) {
        logImportant(
            "QUEUE",
            `Processing next queued transfer for org: ${organization_id || "all"}`,
        );

        try {
            // Add debug info about all mutex locks
            logImportant(
                "QUEUE",
                `Mutex lock status: agentMutex=${this.agentMutex.isLocked()}, transferQueueMutex=${this.transferQueueSystem.mutex.isLocked()}`,
            );

            // Check if transfer queue system is initialized
            if (!this.transferQueueSystem) {
                logCritical(
                    "QUEUE",
                    "Transfer queue system not initialized - constructor may have failed",
                );
                return false;
            }

            // Filter pending transfers by organization if specified
            const relevantTransfers = organization_id
                ? this.transferQueueSystem.pendingTransfers.filter(
                      (t) => t.organization_id === organization_id,
                  )
                : this.transferQueueSystem.pendingTransfers;

            if (relevantTransfers.length === 0) {
                logImportant(
                    "QUEUE",
                    `No calls waiting in transfer queue for org: ${organization_id || "all"} - nothing to process`,
                );

                // Check Supabase for any waiting/queued calls that might not be in the local queue
                if (organization_id) {
                    const { data: waitingCallsData, error: waitingCallsError } =
                        await supabase
                            .from("calls")
                            .select(
                                "call_sid, transfer_status, conference_room, original_caller_number, transfer_notes",
                            )
                            .eq("organization_id", organization_id)
                            .in("transfer_status", ["waiting", "queued"]);

                    const waitingCalls = waitingCallsData || [];

                    if (waitingCalls.length > 0) {
                        logImportant(
                            "QUEUE",
                            `Found ${waitingCalls.length} waiting calls in Supabase that need to be added to queue`,
                        );

                        // Add missing calls to the queue
                        for (const waitingCall of waitingCalls) {
                            const callSid = waitingCall.call_sid;
                            const orgQueue =
                                this.transferQueueSystem.pendingTransfersByOrg.get(
                                    organization_id,
                                ) || [];
                            const isInQueue = orgQueue.some(
                                (t) =>
                                    t.callSid === callSid ||
                                    t.callId === callSid,
                            );

                            if (!isInQueue) {
                                logImportant(
                                    "QUEUE",
                                    `Adding call ${callSid} to queue from Supabase`,
                                );
                                this.transferQueueSystem.add({
                                    callSid: callSid,
                                    callId: callSid,
                                    transferTo: null,
                                    transferNotes: waitingCall.transfer_notes,
                                    tempConferenceName:
                                        waitingCall.conference_room,
                                    originalCallerNumber:
                                        waitingCall.original_caller_number,
                                    organization_id,
                                    handler: async (request) => {
                                        await this._processTransferRequest(
                                            request,
                                        );
                                    },
                                });
                            }
                        }

                        // Continue processing if we added calls
                        if (waitingCalls.length > 0) {
                            logImportant(
                                "QUEUE",
                                "Continuing with newly added calls from Supabase",
                            );
                        } else {
                            return false;
                        }
                    } else {
                        return false;
                    }
                } else {
                    return false;
                }
            }

            // Get the next transfer to process (first in queue for the specified org)
            let nextTransfer = null;
            if (organization_id) {
                const orgQueue =
                    this.transferQueueSystem.pendingTransfersByOrg.get(
                        organization_id,
                    ) || [];
                nextTransfer = orgQueue[0];
            } else {
                // Get the first transfer from any organization
                for (const [orgId, queue] of this.transferQueueSystem
                    .pendingTransfersByOrg) {
                    if (queue.length > 0) {
                        nextTransfer = queue[0];
                        break;
                    }
                }
            }

            if (!nextTransfer) {
                logImportant(
                    "QUEUE",
                    `No transfers found for org: ${organization_id || "all"}`,
                );
                return false;
            }

            logImportant(
                "QUEUE",
                `Processing transfer for call ${nextTransfer.callSid} (org: ${nextTransfer.organization_id})`,
            );

            // Check if we have available agents for this organization
            const availableAgents = await this.getAvailableAgents(
                nextTransfer.organization_id,
            );
            if (!availableAgents || availableAgents.length === 0) {
                logImportant(
                    "QUEUE",
                    `No available agents for org ${nextTransfer.organization_id} - keeping call in queue`,
                );
                return false;
            }

            logImportant(
                "QUEUE",
                `Found ${availableAgents.length} available agents for org ${nextTransfer.organization_id} - processing transfer`,
            );

            // Acquire mutex to prevent race conditions
            await this.transferQueueSystem.mutex.acquire();

            try {
                // Double-check the transfer is still in the queue
                const transferIndex =
                    this.transferQueueSystem.pendingTransfers.findIndex(
                        (t) =>
                            t.callSid === nextTransfer.callSid &&
                            t.organization_id === nextTransfer.organization_id,
                    );

                if (transferIndex === -1) {
                    logImportant(
                        "QUEUE",
                        `Transfer for call ${nextTransfer.callSid} no longer in queue - may have been processed by another thread`,
                    );
                    return false;
                }

                // Remove from queue before processing to prevent duplicate processing
                this.transferQueueSystem.pendingTransfers.splice(
                    transferIndex,
                    1,
                );
                logImportant(
                    "QUEUE",
                    `Removed call ${nextTransfer.callSid} from queue for processing`,
                );

                // Process the transfer
                const result = await this._processTransferRequest(nextTransfer);

                if (result && result.success) {
                    logImportant(
                        "QUEUE",
                        `Successfully processed transfer for call ${nextTransfer.callSid}`,
                    );
                    return true;
                } else {
                    logImportant(
                        "QUEUE",
                        `Transfer processing failed for call ${nextTransfer.callSid} - re-adding to queue`,
                    );
                    // Re-add to queue if processing failed
                    const orgQueue =
                        this.transferQueueSystem.pendingTransfersByOrg.get(
                            nextTransfer.organization_id,
                        );
                    if (orgQueue) {
                        orgQueue.unshift(nextTransfer);
                    }
                    return false;
                }
            } finally {
                this.transferQueueSystem.mutex.release();
            }
        } catch (error) {
            logCritical(
                "QUEUE",
                "CRITICAL ERROR in processNextQueuedTransfer",
                {
                    error: error.message,
                    stack: error.stack,
                    organization_id,
                },
            );
            return false;
        }
    }

    // -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-
    // ZOOM INTEGRATION METHODS
    // -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-

    /**
     * Build rich call context for Zoom transfer integration
     * @param {Object} request - Transfer request object
     * @returns {Promise<Object>} Rich call context with formatted message and enriched data
     */
    async buildZoomCallContext(request) {
        try {
            logDebug("TRANSFER", "Building Zoom call context", {
                callSid: request.callSid,
                organizationId: request.organization_id,
            });

            const organization_id = request.organization_id;

            // Get call details from database
            const { data: call, error: callError } = await supabase
                .from("calls")
                .select("*")
                .eq("call_sid", request.callSid)
                .eq("organization_id", organization_id)
                .single();

            if (callError || !call) {
                throw new Error(`Call not found: ${request.callSid}`);
            }

            // Initialize call transcript service
            const callTranscriptService = new CallTranscriptService();

            // Get transcript if available
            let transcript = null;
            let transcriptAnalysis = null;

            try {
                const transcriptData =
                    await callTranscriptService.getCallTranscript(
                        call.ultravox_call_id || call.call_sid,
                        organization_id,
                    );

                if (transcriptData?.transcript) {
                    transcript = transcriptData.transcript;

                    // Use ZoomIntegrationService to analyze the transcript
                    transcriptAnalysis =
                        await ZoomIntegrationService.instance._analyzeCallForZoom(
                            transcript,
                            call,
                        );
                } else {
                    logWarn(
                        "TRANSFER",
                        "No transcript available for Zoom context generation",
                        {
                            callSid: request.callSid,
                            ultravoxCallId: call.ultravox_call_id,
                        },
                    );
                }
            } catch (transcriptError) {
                logWarn(
                    "TRANSFER",
                    "Failed to get transcript for Zoom context",
                    {
                        error: transcriptError.message,
                        callSid: request.callSid,
                    },
                );
            }

            // Build comprehensive call context
            const callerInfo = {
                phone_number:
                    call.to_number ||
                    call.from_number ||
                    request.originalCallerNumber,
                caller_name:
                    call.metadata?.leadData?.full_name || "Unknown Caller",
                caller_id_name: call.caller_id_name || null,
                is_known_contact: !!call.metadata?.leadData,
                contact_history_count: 0,
                last_contact_date: null,
            };

            const conversationAnalysis = transcriptAnalysis || {
                summary: `Incoming call from ${callerInfo.phone_number}`,
                urgency_level: "medium",
                estimated_value: 0,
                confidence_score: 0.5,
                key_topics: ["general inquiry"],
                sentiment: "neutral",
                language: "en",
                call_duration_seconds: call.duration || 0,
            };

            const aiGeneratedNotes = transcriptAnalysis?.notes || {
                caller_intent:
                    "Standard incoming call - transcript not available",
                relevant_details: [
                    `Call duration: ${call.duration || 0} seconds`,
                    `Call status: ${call.status}`,
                    `Transfer initiated at: ${new Date().toLocaleTimeString()}`,
                ],
                recommended_action: "Standard intake processing",
                suggested_department: "general",
                follow_up_required: false,
                next_steps: "Process according to standard procedures",
            };

            const technicalMetadata = {
                call_id: call.id,
                call_sid: call.call_sid,
                ultravox_call_id: call.ultravox_call_id,
                call_start_time: call.created_at,
                call_source: call.direction || "inbound",
                call_classification: call.answered_by || "unknown",
                organization_id: organization_id,
                has_transcript: !!transcript,
                transcript_source: transcript ? "available" : "none",
                transfer_initiated_by: "ai_receptionist",
            };

            // Build enriched context object
            const enrichedContext = {
                caller_info: callerInfo,
                conversation_analysis: conversationAnalysis,
                ai_generated_notes: aiGeneratedNotes,
                technical_metadata: technicalMetadata,
            };

            // Format message for Zoom using ZoomIntegrationService
            const formattedMessage =
                ZoomIntegrationService.instance._formatCallContextMessage(
                    enrichedContext,
                );

            logInfo("TRANSFER", "Zoom call context built successfully", {
                callSid: request.callSid,
                hasTranscript: !!transcript,
                urgency: conversationAnalysis.urgency_level,
                estimatedValue: conversationAnalysis.estimated_value,
                messageLength: formattedMessage.length,
            });

            return {
                enrichedContext,
                formattedMessage,
                transcript,
                hasTranscript: !!transcript,
                contextGenerated: true,
            };
        } catch (error) {
            logError("TRANSFER", "Failed to build Zoom call context", {
                error: error.message,
                callSid: request.callSid,
                organizationId: request.organization_id,
            });

            // Return minimal context on error
            return {
                enrichedContext: {
                    caller_info: {
                        phone_number: request.originalCallerNumber || "Unknown",
                        caller_name: "Unknown Caller",
                        is_known_contact: false,
                    },
                    conversation_analysis: {
                        summary: "Call context generation failed",
                        urgency_level: "medium",
                        estimated_value: 0,
                    },
                    technical_metadata: {
                        call_sid: request.callSid,
                        organization_id: request.organization_id,
                        error: "Context generation failed",
                    },
                },
                formattedMessage: `🔄 **INCOMING CALL TRANSFER**\n\n📞 **Phone**: ${request.originalCallerNumber || "Unknown"}\n👤 **Name**: Unknown Caller\n\n**Note**: Call context could not be generated due to technical issues.\n\n---\n*Generated by lojiq AI Transfer System*`,
                transcript: null,
                hasTranscript: false,
                contextGenerated: false,
                error: error.message,
            };
        }
    }

    /**
     * Log Zoom transfer attempt in the zoom_transfer_logs table
     * @param {Object} request - Transfer request object
     * @param {Object} callContext - Generated call context
     * @returns {Promise<void>}
     */
    async logZoomTransfer(request, callContext) {
        try {
            logDebug("TRANSFER", "Logging Zoom transfer attempt", {
                callSid: request.callSid,
                organizationId: request.organization_id,
                channelName: request.zoomChannelName,
            });

            const organization_id = request.organization_id;

            // Get zoom channel information if available
            let zoomChannelId = null;
            let zoomTargetId = null;
            let zoomTargetType = "team_chat";

            if (request.zoomChannelName) {
                try {
                    const { data: channelData, error: channelError } =
                        await supabase
                            .from("zoom_channels")
                            .select("id, zoom_channel_id, zoom_channel_type")
                            .eq("organization_id", organization_id)
                            .eq("channel_name", request.zoomChannelName)
                            .eq("is_active", true)
                            .single();

                    if (!channelError && channelData) {
                        zoomChannelId = channelData.id;
                        zoomTargetId = channelData.zoom_channel_id;
                        zoomTargetType =
                            channelData.zoom_channel_type || "team_chat";
                    }
                } catch (channelLookupError) {
                    logWarn("TRANSFER", "Failed to lookup Zoom channel data", {
                        channelName: request.zoomChannelName,
                        error: channelLookupError.message,
                    });
                }
            }

            // Prepare transfer log data
            const transferLogData = {
                organization_id: organization_id,
                call_sid: request.callSid,
                twilio_call_sid: request.callSid,
                ultravox_call_id:
                    callContext.enrichedContext?.technical_metadata
                        ?.ultravox_call_id,
                zoom_channel_id: zoomChannelId,
                zoom_target_type: zoomTargetType,
                zoom_target_id: zoomTargetId || request.zoomRecipientEmail,
                call_context: callContext.enrichedContext,
                transfer_status: "initiated",
                initiated_at: new Date().toISOString(),
                follow_up_required:
                    callContext.enrichedContext?.conversation_analysis
                        ?.urgency_level === "critical",
                follow_up_deadline:
                    callContext.enrichedContext?.conversation_analysis
                        ?.urgency_level === "critical"
                        ? new Date(
                              Date.now() + 2 * 60 * 60 * 1000,
                          ).toISOString() // 2 hours for critical
                        : new Date(
                              Date.now() + 24 * 60 * 60 * 1000,
                          ).toISOString(), // 24 hours for others
                created_by: null, // System-initiated transfer
                metadata: {
                    transfer_request: {
                        transferMode: request.transferMode,
                        zoomChannelName: request.zoomChannelName,
                        zoomRecipientEmail: request.zoomRecipientEmail,
                        hasTranscript: callContext.hasTranscript,
                        contextGenerated: callContext.contextGenerated,
                    },
                    call_metadata: {
                        originalCallerNumber: request.originalCallerNumber,
                        tempConferenceName: request.tempConferenceName,
                        transferNotes: request.transferNotes,
                        queuedAt: request.queuedAt,
                    },
                },
            };

            // Insert into zoom_transfer_logs table
            const { data: logResult, error: logError } = await supabase
                .from("zoom_transfer_logs")
                .insert(transferLogData)
                .select()
                .single();

            if (logError) {
                throw new Error(
                    `Failed to insert zoom transfer log: ${logError.message}`,
                );
            }

            // Update calls table with zoom_transfer_id
            await supabase
                .from("calls")
                .update({
                    zoom_transfer_id: logResult.id,
                })
                .eq("call_sid", request.callSid)
                .eq("organization_id", organization_id);

            logInfo("TRANSFER", "Zoom transfer logged successfully", {
                transferLogId: logResult.id,
                callSid: request.callSid,
                channelName: request.zoomChannelName,
                urgency:
                    callContext.enrichedContext?.conversation_analysis
                        ?.urgency_level,
            });
        } catch (error) {
            logError("TRANSFER", "Failed to log Zoom transfer", {
                error: error.message,
                callSid: request.callSid,
                organizationId: request.organization_id,
            });
            // Don't throw error - logging failure shouldn't break the transfer
        }
    }
}

// Create and export singleton instance
const callTracker = new CallTracker();
export default callTracker;

// Create Express router for transfer-related API endpoints
const router = express.Router();

// Add basic endpoints for the transfer functionality
router.get("/calls-stream", (req, res) => {
    const { organization_id } = req.query;
    if (!organization_id) {
        return res.status(400).json({ error: "organization_id is required" });
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    callTracker.addClient(res, organization_id);
    const interval = setInterval(() => {
        const updatedCallsData = callTracker.getActiveCalls(organization_id);
        res.write(`data: ${JSON.stringify(updatedCallsData)}\n\n`);
    }, 5000);
    req.on("close", () => {
        clearInterval(interval);
        callTracker.removeClient(res);
    });
});

router.get("/active-calls", async (req, res) => {
    const { organization_id } = req.query;
    if (!organization_id) {
        return res.status(400).json({ error: "organization_id is required" });
    }
    try {
        const activeCalls = await callTracker.getActiveCalls(organization_id);
        res.json(activeCalls);
    } catch (error) {
        logError("Transfers", "Error getting active calls:", error);
        res.status(500).json({ error: "Failed to get active calls" });
    }
});

router.get("/available-agents", async (req, res) => {
    const { organization_id } = req.query;
    if (!organization_id) {
        return res.status(400).json({ error: "organization_id is required" });
    }
    const agents = await callTracker.getAvailableAgents(organization_id);
    res.json(agents);
});

router.post("/register-agent", async (req, res) => {
    try {
        const { email, extension, initialStatus, organization_id } = req.body;
        if (!email || !extension || !organization_id) {
            return res.status(400).json({
                error: "Missing required parameters (email, extension, organization_id)",
            });
        }
        await callTracker.registerAgent(
            email,
            extension,
            initialStatus || "available",
            organization_id,
        );
        res.json({ success: true });
    } catch (error) {
        logError("Transfers", "Error registering agent:", error);
        res.status(500).json({ error: error.message });
    }
});

router.get(
    "/transfer-history/:agentId",
    authenticateToken,
    async (req, res) => {
        logDebug(
            "TRANSFER_HISTORY_ENDPOINT",
            "Received request for transfer history",
        );
        logDebug("TRANSFER_HISTORY_ENDPOINT", "Request details:", {
            agentId: req.params.agentId,
            organization_id: req.query.organization_id,
            limit: req.query.limit,
        });

        const agentId = req.params.agentId;
        const { organization_id } = req.query;
        const limit = parseInt(req.query.limit) || 20;

        if (!organization_id) {
            logError("TRANSFER_HISTORY_ENDPOINT", "Missing organization_id", {
                query: req.query,
            });
            return res
                .status(400)
                .json({ error: "organization_id is required" });
        }

        // authenticateToken middleware has already validated the token and populated req.user
        // We can now directly use req.user for authentication context.
        if (!req.user) {
            logError(
                "TRANSFER_HISTORY_ENDPOINT",
                "req.user not populated after authenticateToken middleware. This should not happen.",
            );
            return res.status(401).json({
                success: false,
                error: "Authentication failed: User not identified.",
            });
        }
        logDebug("TRANSFER_HISTORY_ENDPOINT", "User authenticated:", {
            userId: req.user.id,
            userEmail: req.user.email,
        });

        try {
            // Use the global supabase client, as authenticateToken handles the JWT validation.
            // RLS policies in Supabase should then use the authenticated session from the JWT.
            logDebug(
                "TRANSFER_HISTORY_ENDPOINT",
                "Making Supabase query for call_transfers with global client",
                { agentId, organization_id, limit },
            );
            const { data, error } = await supabase
                .from("call_transfers")
                .select("*")
                .eq("agent_id", agentId)
                .eq("organization_id", organization_id)
                .order("transfer_timestamp", { ascending: false })
                .limit(limit);

            if (error) {
                logError("TRANSFER_HISTORY_ENDPOINT", "Supabase query error", {
                    error: error.message,
                    details: error.details,
                    hint: error.hint,
                    code: error.code,
                });
                // Return a more specific error if needed, e.g., based on error.code
                return res
                    .status(500)
                    .json({ error: "Failed to fetch transfer history" });
            }
            logDebug("TRANSFER_HISTORY_ENDPOINT", "Supabase query successful", {
                dataCount: data.length,
            });

            res.json(data);
        } catch (err) {
            logCritical(
                "TRANSFER_HISTORY_ENDPOINT",
                "Unexpected error in route handler",
                {
                    error: err.message,
                    stack: err.stack,
                },
            );
            res.status(500).json({ error: "Unexpected error" });
        }
    },
);

// POST endpoint to handle recipient's response to screening
router.post(
    "/transfers/screening-response",
    authenticateToken,
    async (req, res) => {
        try {
            const { transferId, response, organization_id } = req.body;

            if (!transferId || !response || !organization_id) {
                return res.status(400).json({
                    error: "Missing required parameters (transferId, response, organization_id)",
                });
            }

            if (!["accept", "reject"].includes(response)) {
                return res.status(400).json({
                    error: 'Invalid response. Must be either "accept" or "reject"',
                });
            }

            logInfo(
                "SCREENING_RESPONSE",
                `Received screening response for transfer ${transferId}`,
                {
                    transferId,
                    response,
                    organization_id,
                },
            );

            // Get the active screening session from SmartTransferService
            const screeningSession =
                SmartTransferService.activeScreenings.get(transferId);

            if (!screeningSession) {
                return res.status(404).json({
                    error: "Screening session not found or already completed",
                });
            }

            // Update the screening result in the database
            await supabase
                .from("smart_transfer_logs")
                .update({
                    screening_result: {
                        status: response === "accept" ? "accepted" : "rejected",
                        response_time: new Date().toISOString(),
                        response: response,
                    },
                })
                .eq("call_id", transferId);

            // Update the call status based on response
            const callSid = screeningSession.originalCall.callId;
            await supabase
                .from("calls")
                .update({
                    screening_result:
                        response === "accept" ? "accepted" : "rejected",
                    transfer_status:
                        response === "accept"
                            ? "screened_accepted"
                            : "screened_rejected",
                    updated_at: new Date().toISOString(),
                })
                .eq("call_sid", callSid)
                .eq("organization_id", organization_id);

            res.json({
                success: true,
                transferId,
                response,
                message:
                    response === "accept"
                        ? "Transfer accepted"
                        : "Transfer rejected",
            });
        } catch (error) {
            logError(
                "SCREENING_RESPONSE",
                "Error processing screening response",
                error,
            );
            res.status(500).json({
                error: "Failed to process screening response",
            });
        }
    },
);

// GET endpoint to check screening status
router.get(
    "/transfers/:transferId/screening-status",
    authenticateToken,
    async (req, res) => {
        try {
            const { transferId } = req.params;
            const { organization_id } = req.query;

            if (!organization_id) {
                return res
                    .status(400)
                    .json({ error: "organization_id is required" });
            }

            logDebug(
                "SCREENING_STATUS",
                `Checking screening status for transfer ${transferId}`,
                {
                    transferId,
                    organization_id,
                },
            );

            // Check if there's an active screening session
            const activeSession =
                SmartTransferService.activeScreenings.get(transferId);
            if (activeSession) {
                return res.json({
                    transferId,
                    status: activeSession.status,
                    screening_active: true,
                    started_at: activeSession.startTime,
                    target_number: activeSession.targetNumber,
                });
            }

            // If no active session, check the database for historical data
            const { data: transferLog, error } = await supabase
                .from("smart_transfer_logs")
                .select("*")
                .eq("call_id", transferId)
                .single();

            if (error || !transferLog) {
                return res.status(404).json({
                    error: "Transfer not found",
                });
            }

            // Get the associated call data
            const { data: callData } = await supabase
                .from("calls")
                .select("call_sid, screening_result, transfer_status")
                .eq("call_sid", transferLog.call_id)
                .eq("organization_id", organization_id)
                .single();

            res.json({
                transferId,
                status: transferLog.transfer_status,
                screening_active: false,
                screening_result: transferLog.screening_result,
                from_number: transferLog.from_number,
                to_number: transferLog.to_number,
                created_at: transferLog.created_at,
                call_status: callData
                    ? {
                          screening_result: callData.screening_result,
                          transfer_status: callData.transfer_status,
                      }
                    : null,
            });
        } catch (error) {
            logError(
                "SCREENING_STATUS",
                "Error fetching screening status",
                error,
            );
            res.status(500).json({ error: "Failed to fetch screening status" });
        }
    },
);

// Also export the router and other utilities
async function insertTransferHistory(callSid, call, organization_id) {
    try {
        if (!organization_id) {
            throw new Error(
                "organization_id is required for org-scoped transfer history",
            );
        }
        logDebug("Transfers", "Entered insertTransferHistory for call", {
            callSid,
        });
        const transferStartTime = call.transferStartTime || Date.now();
        const transferNotes = call.transferNotes || null;
        logDebug(
            "TRANSFER_HISTORY",
            `Preparing call_transfers insert for call ${callSid}`,
            {
                transferStartTime,
                transferNotes,
            },
        );
        const durationSeconds = Math.floor(
            (Date.now() - transferStartTime) / 1000,
        );
        const payload = {
            call_sid: callSid,
            from_number: call.from_number || call.from || null,
            to_number: call.to_number || call.to || null,
            transfer_number: call.transfer_number || null,
            transfer_type: call.transfer_mode || call.transfer_type || "phone",
            transfer_timestamp: new Date(transferStartTime).toISOString(),
            transfer_duration: durationSeconds,
            disposition: call.disposition || null,
            transfer_notes: transferNotes,
            transfer_status: "completed",
            organization_id,
            lead_id: call.lead_id || null,
            campaign_id: call.campaign_id || null,
            lead_name: call.lead_name || null,
        };
        logDebug(
            "TRANSFER_HISTORY",
            `Inserting into call_transfers for call ${callSid}`,
        );
        const {
            data: insertData,
            error: insertError,
            status,
        } = await supabase.from("call_transfers").insert(payload).select();

        if (insertError) {
            logError(
                "Transfers",
                "Error inserting call_transfers record:",
                insertError,
            );
        } else if (!insertData || insertData.length === 0) {
            logWarn(
                "Transfers",
                "No error but call_transfers insert returned empty data array, possible silent failure.",
                { payload },
            );
        } else {
            logDebug(
                "TRANSFER_HISTORY",
                `Successfully inserted into call_transfers for call ${callSid}`,
            );
        }
        logDebug("Transfers", "Completed insertTransferHistory for call", {
            callSid,
        });
    } catch (error) {
        logError("Transfers", "Error in insertTransferHistory:", error);
    }
}

// --- Reporting Stub ---
async function getTransfersMetrics(
    organization_id,
    startDate = null,
    endDate = null,
) {
    try {
        if (!organization_id) {
            throw new Error(
                "organization_id is required for org-scoped metrics",
            );
        }
        const queue_length = callTracker.transferQueueSystem.getQueueLength();

        // Query call_transfers table for transfer completion stats with date filtering
        logDebug("Transfers", "Querying call_transfers for organization:", {
            organization_id,
            startDate,
            endDate,
        });

        let query = supabase
            .from("call_transfers")
            .select("transfer_status, transfer_duration, transfer_timestamp")
            .eq("organization_id", organization_id);

        // Apply date filtering if provided
        if (startDate) {
            query = query.gte("transfer_timestamp", startDate);
        }
        if (endDate) {
            query = query.lte("transfer_timestamp", endDate);
        }

        const { data: transferData, error: transferError } = await query;

        logDebug("Transfers", "Supabase query result:", {
            error: transferError,
            dataLength: transferData ? transferData.length : 0,
            organizationId: organization_id,
            dateRange: startDate ? `${startDate} to ${endDate}` : "all time",
        });

        if (transferError) {
            logCritical(
                "REPORTING",
                "Error fetching call_transfers for metrics",
                { error: transferError },
            );
            // Return previous stub data or zeros on error
            return {
                total: 0,
                successful: 0,
                failed: 0,
                queue_length: queue_length,
                avg_time_sec: 0,
            };
        }

        let successful = 0;
        let failed = 0;
        let totalDuration = 0;
        const successStates = ["completed"]; // Define success states
        const failureStates = [
            "failed",
            "timeout",
            "canceled",
            "busy",
            "no-answer",
        ]; // Define failure states

        // Debug logging to see what data we're working with
        logDebug("Transfers", "Transfer data for metrics:", {
            organizationId: organization_id,
            recordCount: transferData ? transferData.length : 0,
            dateRange: startDate ? `${startDate} to ${endDate}` : "all time",
            sampleRecords: transferData ? transferData.slice(0, 3) : [],
        });

        transferData.forEach((record) => {
            // Removed excessive debug logging - only log summary at end

            if (successStates.includes(record.transfer_status)) {
                successful++;
                totalDuration += record.transfer_duration || 0;
            } else if (failureStates.includes(record.transfer_status)) {
                failed++;
            }
        });

        logDebug("Transfers", "Transfer metrics calculation:", {
            successful,
            failed,
            totalDuration,
            recordsProcessed: transferData.length,
            dateRange: startDate ? `${startDate} to ${endDate}` : "all time",
        });

        const total = successful + failed;
        const avg_time_sec =
            successful > 0 ? Math.round(totalDuration / successful) : 0;

        return {
            total: total,
            successful: successful,
            failed: failed,
            queue_length: queue_length,
            avg_time_sec: avg_time_sec,
        };
    } catch (error) {
        logCritical("REPORTING", "Error calculating transfer metrics", {
            error: error.message,
        });
        return {
            // Return zeros or stub data on unexpected error
            total: 0,
            successful: 0,
            failed: 0,
            queue_length: 0,
            avg_time_sec: 0,
        };
    }
}

/**
 * Get talk time metrics, org-scoped.
 * @param {string} organization_id
 * @param {string} startDate - ISO string for start date filtering
 * @param {string} endDate - ISO string for end date filtering
 */
async function getTalkTimeMetrics(
    organization_id,
    startDate = null,
    endDate = null,
) {
    try {
        if (!organization_id) {
            throw new Error(
                "organization_id is required for org-scoped talk time metrics",
            );
        }

        // If no date range provided, default to analyzing calls from the last 24 hours for "today" and all time for average
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

        // Optimize: Run count and data queries in parallel with reduced limits
        // Use head: true for count-only query (more efficient)
        let countQuery = supabase
            .from("calls")
            .select("*", { count: "exact", head: true })
            .eq("organization_id", organization_id)
            .gt("duration", 0);

        // Apply same date filtering for count
        if (startDate) {
            countQuery = countQuery.gte("created_at", startDate);
        }
        if (endDate) {
            countQuery = countQuery.lte("created_at", endDate);
        }

        // Query the 'calls' table for duration stats, org-scoped with optional date filtering
        // Reduced limit from 10k to 2k for better performance - still enough for accurate averages
        let dataQuery = supabase
            .from("calls")
            .select("updated_at, duration, created_at")
            .eq("organization_id", organization_id)
            .gt("duration", 0)
            .order("created_at", { ascending: false })
            .limit(2000); // Reduced from 10k to 2k for performance

        // Apply date filtering if provided
        if (startDate) {
            dataQuery = dataQuery.gte("created_at", startDate);
        }
        if (endDate) {
            dataQuery = dataQuery.lte("created_at", endDate);
        }

        // Run both queries in parallel for faster response
        const [countResult, dataResult] = await Promise.all([
            countQuery,
            dataQuery
        ]);
        
        const { count: totalCallCount, error: countError } = countResult;
        const { data: callData, error: callError } = dataResult;

        if (countError) {
            logCritical(
                "REPORTING",
                `Error counting calls for talk time metrics (org: ${organization_id})`,
                { error: countError },
            );
        }

        if (callError) {
            logCritical(
                "REPORTING",
                `Error fetching call history for talk time metrics (org: ${organization_id})`,
                { error: callError },
            );
            return { total_today_sec: 0, avg_call_sec: 0 };
        }

        let total_range_sec = 0; // Total duration within the specified range
        let total_today_sec = 0; // Total duration for today (last 24 hours)
        let total_duration_all = 0;
        let call_count_for_avg = 0; // Count of calls sampled for average calculation

        callData.forEach((record) => {
            const duration = record.duration || 0;
            total_duration_all += duration;
            call_count_for_avg++;

            // Sum duration for the specified range (or all if no range specified)
            total_range_sec += duration;

            // Sum duration for calls ended today (using updated_at as proxy for end_time)
            if (
                record.updated_at &&
                new Date(record.updated_at) >= twentyFourHoursAgo
            ) {
                total_today_sec += duration;
            }
        });

        const avg_call_sec =
            call_count_for_avg > 0
                ? Math.round(total_duration_all / call_count_for_avg)
                : 0;

        // Return total for the range if specified, otherwise return today's total
        const total_sec = startDate ? total_range_sec : total_today_sec;

        // Use the accurate count from the dedicated count query instead of the sample size
        const accurate_total_calls = totalCallCount || call_count_for_avg;

        return {
            total_today_sec: total_sec, // This field name is kept for backwards compatibility but represents range total when range is specified
            avg_call_sec: avg_call_sec,
            total_calls: accurate_total_calls, // Use accurate count from count query
        };
    } catch (error) {
        logCritical("REPORTING", "Error calculating talk time metrics", {
            error: error.message,
        });
        return { total_today_sec: 0, avg_call_sec: 0 };
    }
}

export {
    router as transfersRouter,
    TransferQueue,
    Mutex,
    MAX_WAIT_TIME_MS,
    TWILIO_MASTER_ACCOUNT_SID,
    TWILIO_MASTER_AUTH_TOKEN,
    TWILIO_MASTER_API_KEY,
    TWILIO_MASTER_API_SECRET,
    GLOBAL_TWILIO_TWIML_APP_SID,
    GLOBAL_TWILIO_PHONE_NUMBER,
    getTransfersMetrics,
    getTalkTimeMetrics,
};
// This line intentionally left blank to remove the duplicated functions below.

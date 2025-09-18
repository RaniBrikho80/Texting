/**
 * Clean Campaign Logging Utility
 * Provides concise, color-coded logging for campaign operations
 */

class CampaignLogger {
    constructor() {
        this.colors = {
            green: '\x1b[32m',
            red: '\x1b[31m',
            yellow: '\x1b[33m',
            blue: '\x1b[34m',
            magenta: '\x1b[35m',
            cyan: '\x1b[36m',
            white: '\x1b[37m',
            gray: '\x1b[90m',
            reset: '\x1b[0m',
            bright: '\x1b[1m'
        };
    }

    /**
     * Log a successful call initiation
     */
    logCallSuccess(phoneNumber, campaignName, callSid) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`${this.colors.green}✓${this.colors.reset} ${timestamp} ${this.colors.bright}${phoneNumber}${this.colors.reset} → ${campaignName} ${this.colors.gray}[${callSid.slice(-8)}]${this.colors.reset}`);
    }

    /**
     * Log a call failure with error details
     */
    logCallFailure(phoneNumber, campaignName, reason, details = null) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`${this.colors.red}✗${this.colors.reset} ${timestamp} ${this.colors.bright}${phoneNumber}${this.colors.reset} → ${campaignName} ${this.colors.red}FAILED${this.colors.reset}: ${reason}`);
        
        if (details) {
            if (details.errorCode) {
                console.log(`  ${this.colors.gray}└─ Error ${details.errorCode}: ${details.errorMessage}${this.colors.reset}`);
            }
            if (details.twilioCallSid) {
                console.log(`  ${this.colors.gray}└─ Call SID: ${details.twilioCallSid}${this.colors.reset}`);
            }
        }
    }

    /**
     * Log call status updates (ringing, answered, etc.)
     */
    logCallStatus(phoneNumber, status, callSid, details = null) {
        const timestamp = new Date().toLocaleTimeString();
        let statusColor = this.colors.blue;
        let statusIcon = '○';

        switch (status) {
            case 'ringing':
                statusColor = this.colors.yellow;
                statusIcon = '◐';
                break;
            case 'in-progress':
            case 'answered':
                statusColor = this.colors.green;
                statusIcon = '●';
                break;
            case 'completed':
                statusColor = this.colors.cyan;
                statusIcon = '◉';
                break;
            case 'failed':
            case 'busy':
            case 'no-answer':
                statusColor = this.colors.red;
                statusIcon = '✗';
                break;
        }

        console.log(`${statusColor}${statusIcon}${this.colors.reset} ${timestamp} ${this.colors.bright}${phoneNumber}${this.colors.reset} ${statusColor}${status.toUpperCase()}${this.colors.reset} ${this.colors.gray}[${callSid.slice(-8)}]${this.colors.reset}`);
        
        if (details) {
            if (details.duration) {
                console.log(`  ${this.colors.gray}└─ Duration: ${details.duration}s${this.colors.reset}`);
            }
            if (details.answeredBy) {
                console.log(`  ${this.colors.gray}└─ Answered by: ${details.answeredBy}${this.colors.reset}`);
            }
        }
    }

    /**
     * Log campaign summary information
     */
    logCampaignSummary(campaignName, stats) {
        console.log(`\n${this.colors.cyan}📊 ${campaignName} Summary:${this.colors.reset}`);
        console.log(`  ${this.colors.green}✓ Successful: ${stats.successful || 0}${this.colors.reset}`);
        console.log(`  ${this.colors.red}✗ Failed: ${stats.failed || 0}${this.colors.reset}`);
        console.log(`  ${this.colors.yellow}◐ In Progress: ${stats.inProgress || 0}${this.colors.reset}`);
        console.log(`  ${this.colors.blue}○ Queue: ${stats.queued || 0}${this.colors.reset}\n`);
    }

    /**
     * Log rate limiting or capacity issues
     */
    logRateLimit(organizationId, reason) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`${this.colors.yellow}⏸${this.colors.reset} ${timestamp} ${this.colors.gray}Org ${organizationId}${this.colors.reset} ${this.colors.yellow}PAUSED${this.colors.reset}: ${reason}`);
    }

    /**
     * Log DID selection and local presence with enhanced details
     */
    logDIDSelection(message, phoneNumber = null, selectedDID = null, areaCode = null) {
        // Support both old format (phoneNumber, selectedDID, areaCode) and new format (message)
        if (typeof message === 'string' && !phoneNumber && !selectedDID && !areaCode) {
            // New format: single message string
            console.log(`  ${this.colors.cyan}📞 ${message}${this.colors.reset}`);
        } else {
            // Legacy format: individual parameters
            console.log(`  ${this.colors.gray}└─ Using DID: ${selectedDID} (${areaCode} match)${this.colors.reset}`);
        }
    }

    /**
     * Log errors with full details (verbose mode)
     */
    logError(context, error, details = null) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`${this.colors.red}🚨 ${timestamp} ERROR in ${context}:${this.colors.reset}`);
        console.log(`  ${this.colors.red}${error.message || error}${this.colors.reset}`);
        
        if (details) {
            Object.entries(details).forEach(([key, value]) => {
                console.log(`  ${this.colors.gray}${key}: ${value}${this.colors.reset}`);
            });
        }
        
        if (error.stack) {
            console.log(`  ${this.colors.gray}Stack: ${error.stack.split('\n')[1]?.trim()}${this.colors.reset}`);
        }
    }
}

export default new CampaignLogger();
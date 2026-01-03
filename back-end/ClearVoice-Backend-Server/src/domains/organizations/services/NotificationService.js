import sgMail from '@sendgrid/mail';
import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';
import { decrypt } from '../../../shared/encryption.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

/**
 * NotificationService - Handles all notification sending (email and SMS)
 * - Emails use SendGrid
 * - SMS uses organization-specific Twilio credentials
 * - Includes queuing and retry mechanisms
 */
class NotificationService {
    constructor(supabase = null) {
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }

        // Email feature flag (allows disabling emails without removing API key)
        // Set DISABLE_EMAILS=true to prevent all email sending
        this.emailsDisabled = process.env.DISABLE_EMAILS === 'true';
        
        if (this.emailsDisabled) {
            logWarn('NotificationService', '⚠️  EMAILS DISABLED: DISABLE_EMAILS flag is set to true. No emails will be sent.');
            this.sendGridEnabled = false;
        } else if (process.env.SENDGRID_API_KEY) {
            sgMail.setApiKey(process.env.SENDGRID_API_KEY);
            this.sendGridEnabled = true;
            logInfo('NotificationService', '✅ Email sending enabled via SendGrid');
        } else {
            logWarn('NotificationService', 'SENDGRID_API_KEY not configured. Email functionality will be disabled.');
            this.sendGridEnabled = false;
        }

        // Lazy-loaded billing service to avoid circular dependency
        this._billingService = null;

        // Notification queue for reliability
        this.notificationQueue = [];
        this.processQueueInterval = null;
        this.startQueueProcessor();
    }

    /**
     * Get billing service instance (lazy loaded)
     */
    async getBillingService() {
        if (!this._billingService) {
            // Lazy load to avoid circular dependency
            const { default: BillingService } = await import('./BillingService.js');
            this._billingService = new BillingService(this.supabase);
        }
        return this._billingService;
    }

    /**
     * Start the queue processor to handle queued notifications
     * @private
     */
    startQueueProcessor() {
        this.processQueueInterval = setInterval(async () => {
            await this.processNotificationQueue();
        }, 5000); // Process queue every 5 seconds
    }

    /**
     * Stop the queue processor
     */
    stopQueueProcessor() {
        if (this.processQueueInterval) {
            clearInterval(this.processQueueInterval);
            this.processQueueInterval = null;
        }
    }

    /**
     * Add notification to queue for processing
     * @private
     */
    queueNotification(notification) {
        this.notificationQueue.push({
            ...notification,
            attempts: 0,
            maxAttempts: 3,
            createdAt: new Date().toISOString()
        });
        logInfo('NotificationService', `Queued notification: ${notification.type}`, {
            organizationId: notification.organizationId,
            type: notification.type
        });
    }

    /**
     * Process queued notifications
     * @private
     */
    async processNotificationQueue() {
        if (this.notificationQueue.length === 0) return;

        const processingQueue = [...this.notificationQueue];
        this.notificationQueue = [];

        for (const notification of processingQueue) {
            try {
                notification.attempts++;
                
                switch (notification.type) {
                    case 'email':
                        await this._sendEmail(notification.data);
                        break;
                    case 'sms':
                        await this._sendSMS(notification.data);
                        break;
                    default:
                        logError('NotificationService', `Unknown notification type: ${notification.type}`);
                        continue;
                }

                logInfo('NotificationService', `Successfully processed notification: ${notification.type}`, {
                    organizationId: notification.organizationId,
                    attempts: notification.attempts
                });
            } catch (error) {
                logError('NotificationService', `Failed to process notification: ${notification.type}`, {
                    error: error.message,
                    organizationId: notification.organizationId,
                    attempts: notification.attempts
                });

                // Re-queue if under max attempts
                if (notification.attempts < notification.maxAttempts) {
                    this.notificationQueue.push(notification);
                } else {
                    logError('NotificationService', `Max attempts reached for notification: ${notification.type}`, {
                        organizationId: notification.organizationId
                    });
                    await this.logFailedNotification(notification);
                }
            }
        }
    }

    /**
     * Log failed notification to database for audit
     * @private
     */
    async logFailedNotification(notification) {
        try {
            await this.supabase
                .from('notification_failures')
                .insert({
                    organization_id: notification.organizationId,
                    type: notification.type,
                    data: notification.data,
                    attempts: notification.attempts,
                    created_at: notification.createdAt,
                    failed_at: new Date().toISOString()
                });
        } catch (error) {
            logError('NotificationService', 'Failed to log notification failure', {
                error: error.message,
                notification
            });
        }
    }

    /**
     * Get Twilio client for organization (same pattern as manual dial)
     * @private
     */
    async getTwilioClientForOrganization(organizationId) {
        if (!organizationId) {
            throw new Error('organizationId is required to get Twilio client');
        }

        const { data: orgCredentials, error: credError } = await this.supabase
            .from('organizations')
            .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
            .eq('id', organizationId)
            .single();

        if (credError || !orgCredentials || !orgCredentials.twilio_account_sid) {
            throw new Error(`Twilio credentials not configured for organization ${organizationId}`);
        }

        // Prefer API Key/Secret if present (decrypt if needed)
        if (orgCredentials.twilio_api_key && orgCredentials.twilio_api_secret) {
            let decryptedApiSecret = orgCredentials.twilio_api_secret;
            if (typeof decrypt === 'function') {
                try {
                    decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
                } catch (e) {
                    logError('NotificationService', `Failed to decrypt Twilio API secret for org ${organizationId}:`, e);
                    throw new Error('Failed to decrypt Twilio API secret');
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
                    logError('NotificationService', `Failed to decrypt Twilio Auth Token for org ${organizationId}:`, e);
                    throw new Error('Failed to decrypt Twilio Auth Token');
                }
            }
            return twilio(orgCredentials.twilio_account_sid, decryptedAuthToken);
        }

        throw new Error(`No valid Twilio credentials found for organization ${organizationId}`);
    }

    /**
     * Send email notification (internal method)
     * @private
     */
    async _sendEmail(emailData) {
        if (!this.sendGridEnabled) {
            throw new Error('SendGrid is not configured');
        }

        const msg = {
            to: emailData.to,
            from: emailData.from || process.env.SENDGRID_FROM_EMAIL || 'noreply@lojiq.ai',
            subject: emailData.subject,
            html: emailData.html,
            text: emailData.text
        };

        await sgMail.send(msg);
    }

    /**
     * Send SMS notification (internal method)
     * @private
     */
    async _sendSMS(smsData) {
        const { organizationId, to, from, body } = smsData;
        
        // Get organization-specific Twilio client
        const twilioClient = await this.getTwilioClientForOrganization(organizationId);
        
        // Send the SMS
        const message = await twilioClient.messages.create({
            body,
            from,
            to
        });

        // Log SMS for billing
        const billingService = await this.getBillingService();
        await billingService.logSMSUsage(organizationId, {
            messageId: message.sid,
            from,
            to,
            direction: 'outbound',
            segments: Math.ceil(body.length / 160), // Estimate segments
            price: message.price || 0.0079 // Use actual price or default
        });

        return message;
    }

    /**
     * Send transcript email to specified recipients
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @param {Object} params.transcript - Call transcript data
     * @param {Object} params.callData - Additional call data
     * @returns {Promise<Object>} Send result
     */
    async sendTranscriptEmail({ organizationId, to, transcript, callData }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            // Generate HTML content
            const html = this.generateTranscriptEmailHTML({
                transcript,
                callData,
                organizationName: callData.organizationName || 'Your Organization'
            });

            // Generate plain text fallback
            const text = this.generateTranscriptEmailText({
                transcript,
                callData
            });

            const emailData = {
                to: toEmails,
                subject: `Call Transcript - ${callData.contactName || callData.phoneNumber || 'Unknown Caller'}`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                // Send immediately if SendGrid is available
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Transcript email sent successfully', {
                    organizationId,
                    to: toEmails
                });
            } else {
                // Queue for later if SendGrid is not configured
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send transcript email', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    /**
     * Send daily summary email
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @param {Object} params.summaryData - Daily summary data
     * @returns {Promise<Object>} Send result
     */
    async sendDailySummary({ organizationId, to, summaryData }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            // Generate HTML content
            const html = this.generateDailySummaryHTML({
                summaryData,
                organizationName: summaryData.organizationName || 'Your Organization'
            });

            // Generate plain text fallback
            const text = this.generateDailySummaryText({
                summaryData
            });

            const emailData = {
                to: toEmails,
                subject: `Daily Call Summary - ${new Date().toLocaleDateString()}`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                // Send immediately if SendGrid is available
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Daily summary email sent successfully', {
                    organizationId,
                    to: toEmails
                });
            } else {
                // Queue for later if SendGrid is not configured
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send daily summary email', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    /**
     * Send SMS notification
     * @param {Object} params - SMS parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.to - Recipient phone number
     * @param {string} params.from - Sender phone number (must be owned by org)
     * @param {string} params.body - SMS body text
     * @returns {Promise<Object>} Send result
     */
    async sendSMS({ organizationId, to, from, body }) {
        try {
            // Validate phone numbers
            if (!this.isValidPhoneNumber(to)) {
                throw new Error('Invalid recipient phone number');
            }
            if (!this.isValidPhoneNumber(from)) {
                throw new Error('Invalid sender phone number');
            }

            // Check if organization owns the sender number
            const { data: phoneNumber, error } = await this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('phone_number', from)
                .eq('is_active', true)
                .single();

            if (error || !phoneNumber) {
                throw new Error(`Organization does not own phone number: ${from}`);
            }

            const smsData = {
                organizationId,
                to,
                from,
                body
            };

            // Try to send immediately
            try {
                const result = await this._sendSMS(smsData);
                logInfo('NotificationService', 'SMS sent successfully', {
                    organizationId,
                    to,
                    from,
                    messageSid: result.sid
                });
                return { success: true, messageSid: result.sid };
            } catch (error) {
                // Queue for retry on failure
                this.queueNotification({
                    type: 'sms',
                    organizationId,
                    data: smsData
                });
                throw error;
            }
        } catch (error) {
            logError('NotificationService', 'Failed to send SMS', {
                error: error.message,
                organizationId,
                to,
                from
            });
            throw error;
        }
    }

    /**
     * Validate phone number format
     * @private
     */
    isValidPhoneNumber(phoneNumber) {
        // Basic validation - must start with + and have at least 10 digits
        const cleaned = phoneNumber.replace(/\D/g, '');
        return phoneNumber.startsWith('+') && cleaned.length >= 10;
    }

    /**
     * Generate HTML for transcript email
     * @private
     */
    generateTranscriptEmailHTML({ transcript, callData, organizationName }) {
        const formatDuration = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Call Transcript</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f5f5f5;
        }
        .container {
            background-color: white;
            border-radius: 8px;
            padding: 30px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header {
            border-bottom: 2px solid #007bff;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }
        h1 {
            color: #007bff;
            margin: 0;
            font-size: 24px;
        }
        .call-info {
            background-color: #f8f9fa;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 30px;
        }
        .info-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 10px;
        }
        .info-label {
            font-weight: 600;
            color: #666;
        }
        .transcript-section {
            margin-top: 30px;
        }
        .transcript-header {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 20px;
            color: #333;
        }
        .message {
            margin-bottom: 20px;
            padding: 15px;
            border-radius: 6px;
        }
        .message.agent {
            background-color: #e3f2fd;
            margin-right: 50px;
        }
        .message.user {
            background-color: #f5f5f5;
            margin-left: 50px;
        }
        .speaker {
            font-weight: 600;
            margin-bottom: 5px;
            color: #666;
        }
        .timestamp {
            font-size: 12px;
            color: #999;
            margin-left: 10px;
        }
        .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #e0e0e0;
            text-align: center;
            color: #666;
            font-size: 14px;
        }
        .summary {
            background-color: #fff3cd;
            border: 1px solid #ffeeba;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 30px;
        }
        .summary-header {
            font-weight: 600;
            margin-bottom: 10px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Call Transcript</h1>
            <p style="margin: 5px 0; color: #666;">${organizationName}</p>
        </div>

        <div class="call-info">
            <div class="info-row">
                <span class="info-label">Contact:</span>
                <span>${callData.contactName || callData.phoneNumber || 'Unknown'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Phone Number:</span>
                <span>${callData.phoneNumber || 'N/A'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Date & Time:</span>
                <span>${new Date(callData.startTime).toLocaleString()}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Duration:</span>
                <span>${formatDuration(callData.duration || 0)}</span>
            </div>
            <div class="info-row">
                <span class="info-label">Agent:</span>
                <span>${callData.agentName || 'AI Assistant'}</span>
            </div>
        </div>

        ${transcript.summary ? `
        <div class="summary">
            <div class="summary-header">Call Summary</div>
            <p>${transcript.summary}</p>
        </div>
        ` : ''}

        <div class="transcript-section">
            <div class="transcript-header">Conversation Transcript</div>
            ${transcript.messages.map(msg => `
                <div class="message ${msg.role}">
                    <div class="speaker">
                        ${msg.role === 'agent' ? 'Agent' : 'Caller'}
                        <span class="timestamp">${msg.timestamp || ''}</span>
                    </div>
                    <div>${msg.text}</div>
                </div>
            `).join('')}
        </div>

        <div class="footer">
            <p>This transcript was automatically generated by lojiq AI</p>
            <p style="margin: 5px 0;">© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate plain text for transcript email
     * @private
     */
    generateTranscriptEmailText({ transcript, callData }) {
        const formatDuration = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        let text = `CALL TRANSCRIPT\n`;
        text += `===============\n\n`;
        
        text += `Contact: ${callData.contactName || callData.phoneNumber || 'Unknown'}\n`;
        text += `Phone Number: ${callData.phoneNumber || 'N/A'}\n`;
        text += `Date & Time: ${new Date(callData.startTime).toLocaleString()}\n`;
        text += `Duration: ${formatDuration(callData.duration || 0)}\n`;
        text += `Agent: ${callData.agentName || 'AI Assistant'}\n\n`;

        if (transcript.summary) {
            text += `CALL SUMMARY\n`;
            text += `------------\n`;
            text += `${transcript.summary}\n\n`;
        }

        text += `CONVERSATION TRANSCRIPT\n`;
        text += `----------------------\n`;
        transcript.messages.forEach(msg => {
            const speaker = msg.role === 'agent' ? 'Agent' : 'Caller';
            text += `\n[${speaker}${msg.timestamp ? ' at ' + msg.timestamp : ''}]\n`;
            text += `${msg.text}\n`;
        });

        text += `\n---\n`;
        text += `This transcript was automatically generated by lojiq AI\n`;
        text += `© ${new Date().getFullYear()} lojiq AI. All rights reserved.\n`;

        return text;
    }

    /**
     * Generate HTML for daily summary email
     * @private
     */
    generateDailySummaryHTML({ summaryData, organizationName }) {
        const formatDuration = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}m ${secs}s`;
        };

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Daily Call Summary</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f5f5f5;
        }
        .container {
            background-color: white;
            border-radius: 8px;
            padding: 30px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header {
            border-bottom: 2px solid #007bff;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }
        h1 {
            color: #007bff;
            margin: 0;
            font-size: 24px;
        }
        .stats-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
        }
        .stat-card {
            background-color: #f8f9fa;
            padding: 20px;
            border-radius: 6px;
            text-align: center;
        }
        .stat-value {
            font-size: 32px;
            font-weight: bold;
            color: #007bff;
            margin: 0;
        }
        .stat-label {
            color: #666;
            font-size: 14px;
            margin-top: 5px;
        }
        .section {
            margin-bottom: 30px;
        }
        .section-header {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 15px;
            color: #333;
        }
        .calls-table {
            width: 100%;
            border-collapse: collapse;
        }
        .calls-table th {
            background-color: #f8f9fa;
            padding: 10px;
            text-align: left;
            font-weight: 600;
            border-bottom: 2px solid #dee2e6;
        }
        .calls-table td {
            padding: 10px;
            border-bottom: 1px solid #dee2e6;
        }
        .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #e0e0e0;
            text-align: center;
            color: #666;
            font-size: 14px;
        }
        .highlight {
            background-color: #fff3cd;
            padding: 15px;
            border-radius: 6px;
            border: 1px solid #ffeeba;
            margin-bottom: 20px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Daily Call Summary</h1>
            <p style="margin: 5px 0; color: #666;">${organizationName}</p>
            <p style="margin: 5px 0; color: #666;">${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
        </div>

        <div class="stats-grid">
            <div class="stat-card">
                <p class="stat-value">${summaryData.totalCalls || 0}</p>
                <p class="stat-label">Total Calls</p>
            </div>
            <div class="stat-card">
                <p class="stat-value">${formatDuration(summaryData.totalDuration || 0)}</p>
                <p class="stat-label">Total Talk Time</p>
            </div>
            <div class="stat-card">
                <p class="stat-value">${summaryData.uniqueContacts || 0}</p>
                <p class="stat-label">Unique Contacts</p>
            </div>
            <div class="stat-card">
                <p class="stat-value">${summaryData.transferredCalls || 0}</p>
                <p class="stat-label">Transferred Calls</p>
            </div>
        </div>

        ${summaryData.highlights && summaryData.highlights.length > 0 ? `
        <div class="highlight">
            <div class="section-header">Key Highlights</div>
            <ul style="margin: 0; padding-left: 20px;">
                ${summaryData.highlights.map(highlight => `<li>${highlight}</li>`).join('')}
            </ul>
        </div>
        ` : ''}

        ${summaryData.topCallers && summaryData.topCallers.length > 0 ? `
        <div class="section">
            <div class="section-header">Top Callers</div>
            <table class="calls-table">
                <thead>
                    <tr>
                        <th>Contact</th>
                        <th>Calls</th>
                        <th>Total Duration</th>
                    </tr>
                </thead>
                <tbody>
                    ${summaryData.topCallers.map(caller => `
                    <tr>
                        <td>${caller.name || caller.phoneNumber}</td>
                        <td>${caller.callCount}</td>
                        <td>${formatDuration(caller.totalDuration)}</td>
                    </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
        ` : ''}

        ${summaryData.callsByHour ? `
        <div class="section">
            <div class="section-header">Calls by Hour</div>
            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 6px;">
                <p style="margin: 0;">Peak hours: ${summaryData.peakHours || 'N/A'}</p>
                <p style="margin: 10px 0 0 0;">Quietest hours: ${summaryData.quietHours || 'N/A'}</p>
            </div>
        </div>
        ` : ''}

        <div class="footer">
            <p>This summary was automatically generated by lojiq AI</p>
            <p style="margin: 5px 0;">© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate plain text for daily summary email
     * @private
     */
    generateDailySummaryText({ summaryData }) {
        const formatDuration = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}m ${secs}s`;
        };

        let text = `DAILY CALL SUMMARY\n`;
        text += `==================\n`;
        text += `${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}\n\n`;

        text += `OVERVIEW\n`;
        text += `--------\n`;
        text += `Total Calls: ${summaryData.totalCalls || 0}\n`;
        text += `Total Talk Time: ${formatDuration(summaryData.totalDuration || 0)}\n`;
        text += `Unique Contacts: ${summaryData.uniqueContacts || 0}\n`;
        text += `Transferred Calls: ${summaryData.transferredCalls || 0}\n\n`;

        if (summaryData.highlights && summaryData.highlights.length > 0) {
            text += `KEY HIGHLIGHTS\n`;
            text += `--------------\n`;
            summaryData.highlights.forEach(highlight => {
                text += `• ${highlight}\n`;
            });
            text += `\n`;
        }

        if (summaryData.topCallers && summaryData.topCallers.length > 0) {
            text += `TOP CALLERS\n`;
            text += `-----------\n`;
            summaryData.topCallers.forEach(caller => {
                text += `${caller.name || caller.phoneNumber}: ${caller.callCount} calls, ${formatDuration(caller.totalDuration)}\n`;
            });
            text += `\n`;
        }

        if (summaryData.callsByHour) {
            text += `CALL PATTERNS\n`;
            text += `-------------\n`;
            text += `Peak hours: ${summaryData.peakHours || 'N/A'}\n`;
            text += `Quietest hours: ${summaryData.quietHours || 'N/A'}\n\n`;
        }

        text += `---\n`;
        text += `This summary was automatically generated by lojiq AI\n`;
        text += `© ${new Date().getFullYear()} lojiq AI. All rights reserved.\n`;

        return text;
    }

    /**
     * Send low balance alert email
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @param {Object} params.balanceInfo - Balance information
     * @returns {Promise<Object>} Send result
     */
    async sendLowBalanceAlert({ organizationId, to, balanceInfo }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            // Get organization info
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
            
            const organizationName = org?.name || 'Your Organization';
            
            // Generate HTML content
            const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 20px; }
        .header { background-color: #ff4444; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 30px 20px; }
        .alert-box { background-color: #fff3cd; border: 1px solid #ffeeba; padding: 20px; border-radius: 6px; margin: 20px 0; }
        .balance-info { background-color: #f8f9fa; padding: 20px; border-radius: 6px; margin: 20px 0; }
        .balance-amount { font-size: 32px; font-weight: bold; color: #ff4444; }
        .action-button { background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px; }
        .footer { text-align: center; color: #666; font-size: 14px; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Low Balance Alert</h1>
        </div>
        
        <div class="content">
            <div class="alert-box">
                <h2 style="margin-top: 0;">⚠️ Your account balance is running low!</h2>
                <p>Your lojiq AI account balance has fallen below the minimum threshold. Please add funds to continue uninterrupted service.</p>
            </div>
            
            <div class="balance-info">
                <p style="margin: 0; color: #666;">Current Balance:</p>
                <div class="balance-amount">$${balanceInfo.currentBalance.toFixed(2)}</div>
                <p style="color: #666;">Minimum required balance: $${balanceInfo.minimumBalance.toFixed(2)}</p>
                ${balanceInfo.estimatedCallsRemaining ? `<p style="color: #666;">Estimated calls remaining: ${balanceInfo.estimatedCallsRemaining}</p>` : ''}
            </div>
            
            <p><strong>Organization:</strong> ${organizationName}</p>
            
            <p>To avoid service interruption, please add funds to your account as soon as possible.</p>
            
            <center>
                <a href="${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing" class="action-button">Add Funds Now</a>
            </center>
        </div>
        
        <div class="footer">
            <p>This is an automated message from lojiq AI.<br>
            Please do not reply to this email.</p>
        </div>
    </div>
</body>
</html>`;

            // Generate plain text fallback
            const text = `
Low Balance Alert - lojiq AI

Your account balance is running low!

Organization: ${organizationName}
Current Balance: $${balanceInfo.currentBalance.toFixed(2)}
Minimum Required: $${balanceInfo.minimumBalance.toFixed(2)}
${balanceInfo.estimatedCallsRemaining ? `Estimated calls remaining: ${balanceInfo.estimatedCallsRemaining}` : ''}

To avoid service interruption, please add funds to your account as soon as possible.

Visit ${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing to add funds.

This is an automated message from lojiq AI.
            `.trim();

            const emailData = {
                to: toEmails,
                subject: '⚠️ Low Balance Alert - lojiq AI',
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Low balance alert email sent successfully', {
                    organizationId,
                    to: toEmails,
                    currentBalance: balanceInfo.currentBalance
                });
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send low balance alert email', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    /**
     * Send low balance SMS alert
     * @param {Object} params - SMS parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.to - Recipient phone number
     * @param {string} params.from - Sender phone number (must be owned by org)
     * @param {Object} params.balanceInfo - Balance information
     * @returns {Promise<Object>} Send result
     */
    async sendLowBalanceSMS({ organizationId, to, from, balanceInfo }) {
        try {
            const body = `lojiq AI Alert: Your balance is low! Current: $${balanceInfo.currentBalance.toFixed(2)}. Add funds at ${process.env.FRONTEND_URL || 'clearvoice.ai'}/billing to avoid service interruption.`;
            
            return await this.sendSMS({
                organizationId,
                to,
                from,
                body
            });
        } catch (error) {
            logError('NotificationService', 'Failed to send low balance SMS', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    /**
     * Send balance exhausted alert email
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @returns {Promise<Object>} Send result
     */
    async sendBalanceExhaustedAlert({ organizationId, to }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            // Get organization info
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
            
            const organizationName = org?.name || 'Your Organization';
            
            // Generate HTML content
            const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 20px; }
        .header { background-color: #dc3545; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 30px 20px; }
        .alert-box { background-color: #f8d7da; border: 1px solid #f5c6cb; padding: 20px; border-radius: 6px; margin: 20px 0; }
        .action-button { background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px; }
        .footer { text-align: center; color: #666; font-size: 14px; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Account Balance Exhausted</h1>
        </div>
        
        <div class="content">
            <div class="alert-box">
                <h2 style="margin-top: 0;">❌ Your account balance has been exhausted</h2>
                <p>Your lojiq AI account has a zero balance. All services have been suspended until funds are added.</p>
            </div>
            
            <p><strong>Organization:</strong> ${organizationName}</p>
            
            <p>To resume service, please add funds to your account immediately.</p>
            
            <center>
                <a href="${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing" class="action-button">Add Funds Now</a>
            </center>
        </div>
        
        <div class="footer">
            <p>This is an automated message from lojiq AI.<br>
            Please do not reply to this email.</p>
        </div>
    </div>
</body>
</html>`;

            // Generate plain text fallback
            const text = `
Account Balance Exhausted - lojiq AI

Your account balance has been exhausted!

Organization: ${organizationName}

All services have been suspended until funds are added.

To resume service, please add funds to your account immediately.

Visit ${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing to add funds.

This is an automated message from lojiq AI.
            `.trim();

            const emailData = {
                to: toEmails,
                subject: '❌ Account Balance Exhausted - lojiq AI',
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Balance exhausted alert email sent successfully', {
                    organizationId,
                    to: toEmails
                });
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send balance exhausted alert email', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    /**
     * Send campaign assignment email to prompt engineer
     * @param {Object} params - Email parameters
     * @param {string} params.promptEngineerEmail - PE's email address
     * @param {string} params.promptEngineerName - PE's name
     * @param {string} params.campaignName - Name of the campaign
     * @param {string} params.organizationName - Customer organization name
     * @param {string} params.campaignId - Campaign ID for dashboard link
     * @param {string} params.deadline - Optional deadline
     * @returns {Promise<Object>} Send result
     */
    async sendCampaignAssignmentEmail({ promptEngineerEmail, promptEngineerName, campaignName, organizationName, campaignId, deadline }) {
        try {
            const html = this.generateCampaignAssignmentHTML({
                promptEngineerName,
                campaignName,
                organizationName,
                campaignId,
                deadline
            });

            const text = this.generateCampaignAssignmentText({
                promptEngineerName,
                campaignName,
                organizationName,
                campaignId,
                deadline
            });

            const emailData = {
                to: promptEngineerEmail,
                subject: `New Voice Agent Assignment - ${organizationName}`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Campaign assignment email sent successfully', {
                    to: promptEngineerEmail,
                    campaignId
                });
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId: null,
                    data: emailData
                });
            }

            // Log email to database
            await this.supabase
                .from('email_logs')
                .insert({
                    campaign_id: campaignId,
                    email_type: 'campaign_assignment',
                    recipient_email: promptEngineerEmail,
                    subject: emailData.subject,
                    status: 'sent',
                    metadata: { campaignName, organizationName }
                });

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send campaign assignment email', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    /**
     * Send agent published email to customer organization
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationEmail - Customer's email
     * @param {string} params.organizationName - Customer organization name
     * @param {string} params.agentName - Name of the AI agent/campaign
     * @param {string} params.voiceName - Selected voice name (Kyle, Sophia, etc.)
     * @param {string} params.campaignId - Campaign ID
     * @param {string} params.promptEngineerNotes - Optional notes from PE
     * @returns {Promise<Object>} Send result
     */
    async sendAgentPublishedEmail({ organizationId, organizationEmail, organizationName, agentName, voiceName, campaignId, promptEngineerNotes }) {
        try {
            const html = this.generateAgentPublishedHTML({
                organizationName,
                agentName,
                voiceName,
                campaignId,
                promptEngineerNotes
            });

            const text = this.generateAgentPublishedText({
                organizationName,
                agentName,
                voiceName,
                campaignId,
                promptEngineerNotes
            });

            const emailData = {
                to: organizationEmail,
                subject: `Your AI Voice Agent "${agentName}" is Ready to Test`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Agent published email sent successfully', {
                    organizationId,
                    to: organizationEmail,
                    campaignId
                });
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            // Log email to database
            await this.supabase
                .from('email_logs')
                .insert({
                    organization_id: organizationId,
                    campaign_id: campaignId,
                    email_type: 'agent_published',
                    recipient_email: organizationEmail,
                    subject: emailData.subject,
                    status: 'sent',
                    metadata: { agentName, voiceName }
                });

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send agent published email', {
                error: error.message,
                organizationId,
                campaignId
            });
            throw error;
        }
    }

    /**
     * Send agent reverted email to customer organization
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationEmail - Customer's email
     * @param {string} params.organizationName - Customer organization name
     * @param {string} params.agentName - Name of the AI agent/campaign
     * @param {string} params.campaignId - Campaign ID
     * @param {string} params.reason - Reason for reversion
     * @returns {Promise<Object>} Send result
     */
    async sendAgentRevertedEmail({ organizationId, organizationEmail, organizationName, agentName, campaignId, reason }) {
        try {
            const html = this.generateAgentRevertedHTML({
                organizationName,
                agentName,
                reason
            });

            const text = this.generateAgentRevertedText({
                organizationName,
                agentName,
                reason
            });

            const emailData = {
                to: organizationEmail,
                subject: `Voice Agent Configuration Update - ${agentName}`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Agent reverted email sent successfully', {
                    organizationId,
                    to: organizationEmail,
                    campaignId
                });
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
            }

            // Log email to database
            await this.supabase
                .from('email_logs')
                .insert({
                    organization_id: organizationId,
                    campaign_id: campaignId,
                    email_type: 'agent_reverted',
                    recipient_email: organizationEmail,
                    subject: emailData.subject,
                    status: 'sent',
                    metadata: { agentName, reason }
                });

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send agent reverted email', {
                error: error.message,
                organizationId,
                campaignId
            });
            throw error;
        }
    }

    /**
     * Generate HTML for campaign assignment email
     * @private
     */
    generateCampaignAssignmentHTML({ promptEngineerName, campaignName, organizationName, campaignId, deadline }) {
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/admin/campaigns/${campaignId}`;

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Campaign Assignment</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background-color: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
        .info-box { background-color: #e0f2fe; border-left: 4px solid #0284c7; padding: 15px; margin: 20px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 14px; color: #64748b; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🎯 New Voice Agent Assignment</h1>
    </div>
    <div class="content">
        <h2>Hi ${promptEngineerName}!</h2>
        <p>You've been assigned a new voice agent configuration project:</p>
        
        <div class="info-box">
            <strong>Campaign:</strong> ${campaignName}<br>
            <strong>Customer:</strong> ${organizationName}
            ${deadline ? `<br><strong>Deadline:</strong> ${deadline}` : ''}
        </div>
        
        <p>Your tasks:</p>
        <ul>
            <li>Configure the AI voice agent settings</li>
            <li>Select and test the appropriate voice</li>
            <li>Configure prompts and conversation flows</li>
            <li>Run test calls to ensure quality</li>
            <li>Publish to customer when ready</li>
        </ul>
        
        <div style="text-align: center;">
            <a href="${dashboardUrl}" class="button">Start Configuration</a>
        </div>
        
        <p><strong>Important:</strong> The customer will not be notified until you explicitly publish the agent. Feel free to test and iterate as needed.</p>
        
        <p>Best regards,<br>The lojiq Team</p>
    </div>
    <div class="footer">
        <p>© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate text for campaign assignment email
     * @private
     */
    generateCampaignAssignmentText({ promptEngineerName, campaignName, organizationName, campaignId, deadline }) {
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/admin/campaigns/${campaignId}`;

        return `
New Voice Agent Assignment

Hi ${promptEngineerName}!

You've been assigned a new voice agent configuration project:

Campaign: ${campaignName}
Customer: ${organizationName}
${deadline ? `Deadline: ${deadline}` : ''}

Your tasks:
• Configure the AI voice agent settings
• Select and test the appropriate voice
• Configure prompts and conversation flows
• Run test calls to ensure quality
• Publish to customer when ready

Start Configuration: ${dashboardUrl}

Important: The customer will not be notified until you explicitly publish the agent. Feel free to test and iterate as needed.

Best regards,
The lojiq Team

© ${new Date().getFullYear()} lojiq AI. All rights reserved.
        `.trim();
    }

    /**
     * Generate HTML for agent published email
     * @private
     */
    generateAgentPublishedHTML({ organizationName, agentName, voiceName, campaignId, promptEngineerNotes }) {
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/agentic-calling/outbound`;

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Your AI Voice Agent is Ready</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #10b981; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
        .voice-box { background-color: #f0fdf4; border: 2px solid #10b981; border-radius: 8px; padding: 20px; margin: 20px 0; text-align: center; }
        .notes-box { background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 14px; color: #64748b; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🎉 Your AI Voice Agent is Ready!</h1>
    </div>
    <div class="content">
        <h2>Great news, ${organizationName}!</h2>
        <p>Your AI voice agent <strong>"${agentName}"</strong> has been configured and is ready for testing.</p>
        
        <div class="voice-box">
            <h3 style="margin-top: 0; color: #10b981;">🎤 Voice Configuration</h3>
            <p style="font-size: 18px; margin: 10px 0;"><strong>${voiceName}</strong></p>
            <p style="color: #64748b; margin: 0;">Your selected AI voice</p>
        </div>
        
        ${promptEngineerNotes ? `
        <div class="notes-box">
            <strong>Configuration Notes:</strong><br>
            ${promptEngineerNotes}
        </div>
        ` : ''}
        
        <p><strong>What's Next?</strong></p>
        <ul>
            <li>Test your agent by making a call</li>
            <li>Review the conversation flow</li>
            <li>Provide feedback if adjustments are needed</li>
            <li>Launch your campaign when satisfied</li>
        </ul>
        
        <div style="text-align: center;">
            <a href="${dashboardUrl}" class="button">Test Your Agent Now</a>
        </div>
        
        <p>If you have any questions or need adjustments, please don't hesitate to reach out to our team.</p>
        
        <p>Best regards,<br>The lojiq Team</p>
    </div>
    <div class="footer">
        <p>© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate text for agent published email
     * @private
     */
    generateAgentPublishedText({ organizationName, agentName, voiceName, campaignId, promptEngineerNotes }) {
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/agentic-calling/outbound`;

        return `
Your AI Voice Agent is Ready!

Great news, ${organizationName}!

Your AI voice agent "${agentName}" has been configured and is ready for testing.

Voice Configuration: ${voiceName}
${promptEngineerNotes ? `\nConfiguration Notes:\n${promptEngineerNotes}\n` : ''}

What's Next?
• Test your agent by making a call
• Review the conversation flow
• Provide feedback if adjustments are needed
• Launch your campaign when satisfied

Test Your Agent Now: ${dashboardUrl}

If you have any questions or need adjustments, please don't hesitate to reach out to our team.

Best regards,
The lojiq Team

© ${new Date().getFullYear()} lojiq AI. All rights reserved.
        `.trim();
    }

    /**
     * Generate HTML for agent reverted email
     * @private
     */
    generateAgentRevertedHTML({ organizationName, agentName, reason }) {
        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Voice Agent Configuration Update</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #f59e0b; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
        .info-box { background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 14px; color: #64748b; }
    </style>
</head>
<body>
    <div class="header">
        <h1>⚙️ Configuration Update</h1>
    </div>
    <div class="content">
        <h2>Hi ${organizationName},</h2>
        <p>Your AI voice agent <strong>"${agentName}"</strong> is being updated by our configuration team.</p>
        
        ${reason ? `
        <div class="info-box">
            <strong>Update Reason:</strong><br>
            ${reason}
        </div>
        ` : ''}
        
        <p>The agent is temporarily unavailable for testing while our team makes improvements. We'll notify you as soon as the updates are complete and the agent is ready for testing again.</p>
        
        <p>Thank you for your patience!</p>
        
        <p>Best regards,<br>The lojiq Team</p>
    </div>
    <div class="footer">
        <p>© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate text for agent reverted email
     * @private
     */
    generateAgentRevertedText({ organizationName, agentName, reason }) {
        return `
Configuration Update

Hi ${organizationName},

Your AI voice agent "${agentName}" is being updated by our configuration team.

${reason ? `Update Reason:\n${reason}\n` : ''}

The agent is temporarily unavailable for testing while our team makes improvements. We'll notify you as soon as the updates are complete and the agent is ready for testing again.

Thank you for your patience!

Best regards,
The lojiq Team

© ${new Date().getFullYear()} lojiq AI. All rights reserved.
        `.trim();
    }

    /**
     * Send potential deal notification email
     * @param {Object} params - Deal notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.to - Recipient email address
     * @param {Object} params.deal - The potential deal data
     * @returns {Promise<Object>} Send result
     */
    async sendPotentialDealNotification({ organizationId, to, deal }) {
        try {
            if (!to) {
                logWarn('NotificationService', 'No recipient email for potential deal notification', { organizationId });
                return { success: false, reason: 'no_recipient' };
            }

            const html = this.generatePotentialDealEmailHTML(deal);
            const text = this.generatePotentialDealEmailText(deal);

            const emailData = {
                to,
                subject: `🔥 New Potential Deal Detected - ${deal.lead_name || deal.phone_number || 'Unknown Lead'}`,
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Potential deal notification sent', {
                    organizationId,
                    to,
                    dealId: deal.id
                });
                return { success: true };
            } else {
                this.queueNotification({
                    type: 'email',
                    organizationId,
                    data: emailData
                });
                return { success: true, queued: true };
            }
        } catch (error) {
            logError('NotificationService', 'Failed to send potential deal notification', {
                error: error.message,
                organizationId,
                to
            });
            return { success: false, error: error.message };
        }
    }

    /**
     * Generate HTML for potential deal notification email
     * @private
     */
    generatePotentialDealEmailHTML(deal) {
        const formatDuration = (seconds) => {
            if (!seconds) return 'N/A';
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        const urgencyColors = {
            high: '#dc3545',
            medium: '#ffc107',
            low: '#28a745',
            none: '#6c757d'
        };

        const urgencyColor = urgencyColors[deal.urgency] || urgencyColors.none;

        const confidencePercent = Math.round((deal.ai_confidence || 0) * 100);
        const confidenceColor = confidencePercent >= 70 ? '#28a745' : confidencePercent >= 40 ? '#ffc107' : '#dc3545';

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Potential Deal</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f5f5f5;
        }
        .container {
            background-color: white;
            border-radius: 12px;
            padding: 30px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .header {
            text-align: center;
            border-bottom: 3px solid #f97316;
            padding-bottom: 20px;
            margin-bottom: 25px;
        }
        .header h1 {
            color: #f97316;
            margin: 0;
            font-size: 28px;
        }
        .header p {
            color: #666;
            margin: 8px 0 0;
        }
        .deal-card {
            background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
            border-radius: 10px;
            padding: 25px;
            color: white;
            margin-bottom: 25px;
        }
        .lead-name {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 8px;
        }
        .phone-number {
            font-size: 18px;
            opacity: 0.9;
        }
        .badges {
            display: flex;
            gap: 10px;
            margin-top: 15px;
            flex-wrap: wrap;
        }
        .badge {
            padding: 6px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
        }
        .badge-urgency {
            background-color: ${urgencyColor};
        }
        .badge-confidence {
            background-color: ${confidenceColor};
        }
        .badge-value {
            background-color: #6366f1;
        }
        .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
            margin-bottom: 25px;
        }
        .info-item {
            background-color: #f8f9fa;
            padding: 15px;
            border-radius: 8px;
        }
        .info-label {
            font-size: 12px;
            color: #666;
            text-transform: uppercase;
            margin-bottom: 5px;
        }
        .info-value {
            font-size: 16px;
            font-weight: 600;
            color: #1e293b;
        }
        .section {
            margin-bottom: 25px;
        }
        .section-title {
            font-size: 16px;
            font-weight: 600;
            color: #1e293b;
            margin-bottom: 12px;
            padding-bottom: 8px;
            border-bottom: 2px solid #e5e7eb;
        }
        .pain-points, .next-steps {
            background-color: #fef3c7;
            border-left: 4px solid #f97316;
            padding: 15px;
            border-radius: 0 8px 8px 0;
        }
        .pain-points ul, .next-steps ul {
            margin: 0;
            padding-left: 20px;
        }
        .pain-points li, .next-steps li {
            margin-bottom: 8px;
        }
        .transcript-preview {
            background-color: #f1f5f9;
            border-radius: 8px;
            padding: 15px;
            max-height: 200px;
            overflow-y: auto;
            font-size: 14px;
            white-space: pre-wrap;
        }
        .cta-button {
            display: block;
            width: 100%;
            padding: 15px 30px;
            background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
            color: white;
            text-decoration: none;
            text-align: center;
            border-radius: 8px;
            font-weight: 600;
            font-size: 16px;
            margin-top: 20px;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
            text-align: center;
            color: #666;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🔥 New Potential Deal</h1>
            <p>AI has detected a promising lead from a recent call</p>
        </div>

        <div class="deal-card">
            <div class="lead-name">${deal.lead_name || 'Unknown Lead'}</div>
            <div class="phone-number">${deal.phone_number || 'No phone number'}</div>
            <div class="badges">
                <span class="badge badge-urgency">Urgency: ${deal.urgency || 'None'}</span>
                <span class="badge badge-confidence">${confidencePercent}% Confidence</span>
                <span class="badge badge-value">Value: ${deal.deal_value || 'Medium'}</span>
            </div>
        </div>

        <div class="info-grid">
            <div class="info-item">
                <div class="info-label">Call Date</div>
                <div class="info-value">${deal.call_datetime ? new Date(deal.call_datetime).toLocaleDateString() : 'N/A'}</div>
            </div>
            <div class="info-item">
                <div class="info-label">Call Time</div>
                <div class="info-value">${deal.call_datetime ? new Date(deal.call_datetime).toLocaleTimeString() : 'N/A'}</div>
            </div>
            <div class="info-item">
                <div class="info-label">Duration</div>
                <div class="info-value">${formatDuration(deal.call_length_seconds)}</div>
            </div>
            <div class="info-item">
                <div class="info-label">Campaign</div>
                <div class="info-value">${deal.campaign_name || 'N/A'}</div>
            </div>
        </div>

        ${deal.pain_points && deal.pain_points.length > 0 ? `
        <div class="section">
            <div class="section-title">💡 Pain Points Identified</div>
            <div class="pain-points">
                <ul>
                    ${(Array.isArray(deal.pain_points) ? deal.pain_points : [deal.pain_points]).map(p => `<li>${p}</li>`).join('')}
                </ul>
            </div>
        </div>
        ` : ''}

        ${deal.next_steps && deal.next_steps.length > 0 ? `
        <div class="section">
            <div class="section-title">📋 Recommended Next Steps</div>
            <div class="next-steps">
                <ul>
                    ${(Array.isArray(deal.next_steps) ? deal.next_steps : [deal.next_steps]).map(s => `<li>${s}</li>`).join('')}
                </ul>
            </div>
        </div>
        ` : ''}

        ${deal.notes ? `
        <div class="section">
            <div class="section-title">📝 AI Analysis Notes</div>
            <div class="transcript-preview">${deal.notes}</div>
        </div>
        ` : ''}

        <div class="footer">
            <p>This notification was automatically generated by lojiq AI when a potential deal was detected.</p>
            <p>© ${new Date().getFullYear()} lojiq AI. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate plain text for potential deal notification email
     * @private
     */
    generatePotentialDealEmailText(deal) {
        const formatDuration = (seconds) => {
            if (!seconds) return 'N/A';
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        const confidencePercent = Math.round((deal.ai_confidence || 0) * 100);

        let text = `NEW POTENTIAL DEAL DETECTED\n`;
        text += `============================\n\n`;
        
        text += `Lead: ${deal.lead_name || 'Unknown Lead'}\n`;
        text += `Phone: ${deal.phone_number || 'No phone number'}\n`;
        text += `Urgency: ${deal.urgency || 'None'}\n`;
        text += `Confidence: ${confidencePercent}%\n`;
        text += `Deal Value: ${deal.deal_value || 'Medium'}\n\n`;

        text += `CALL DETAILS\n`;
        text += `------------\n`;
        text += `Date: ${deal.call_datetime ? new Date(deal.call_datetime).toLocaleDateString() : 'N/A'}\n`;
        text += `Time: ${deal.call_datetime ? new Date(deal.call_datetime).toLocaleTimeString() : 'N/A'}\n`;
        text += `Duration: ${formatDuration(deal.call_length_seconds)}\n`;
        text += `Campaign: ${deal.campaign_name || 'N/A'}\n\n`;

        if (deal.pain_points && deal.pain_points.length > 0) {
            text += `PAIN POINTS IDENTIFIED\n`;
            text += `----------------------\n`;
            const painPoints = Array.isArray(deal.pain_points) ? deal.pain_points : [deal.pain_points];
            painPoints.forEach(p => {
                text += `• ${p}\n`;
            });
            text += `\n`;
        }

        if (deal.next_steps && deal.next_steps.length > 0) {
            text += `RECOMMENDED NEXT STEPS\n`;
            text += `----------------------\n`;
            const nextSteps = Array.isArray(deal.next_steps) ? deal.next_steps : [deal.next_steps];
            nextSteps.forEach(s => {
                text += `• ${s}\n`;
            });
            text += `\n`;
        }

        if (deal.notes) {
            text += `AI ANALYSIS NOTES\n`;
            text += `-----------------\n`;
            text += `${deal.notes}\n\n`;
        }

        text += `---\n`;
        text += `This notification was automatically generated by lojiq AI.\n`;
        text += `© ${new Date().getFullYear()} lojiq AI. All rights reserved.\n`;

        return text;
    }

    /**
     * Send payment failed alert email for phone number billing
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @param {Object} params.billingInfo - Billing failure information
     * @returns {Promise<Object>} Send result
     */
    async sendPaymentFailedAlert({ organizationId, to, billingInfo }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            const { data: org } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
            
            const organizationName = org?.name || 'Your Organization';
            const phoneCount = billingInfo.phoneCount || 1;
            const graceDays = billingInfo.gracePeriodDays || 7;
            const graceExpiresAt = billingInfo.graceExpiresAt ? new Date(billingInfo.graceExpiresAt).toLocaleDateString() : 'in 7 days';
            const phoneNumbers = billingInfo.phoneNumbers || [];
            const failureReason = billingInfo.failureReason || 'Insufficient balance';
            const totalAmountDue = billingInfo.totalAmountDue ? `$${billingInfo.totalAmountDue.toFixed(2)}` : `$${(phoneCount * 1.50).toFixed(2)}`;
            
            const phoneListHtml = phoneNumbers.length > 0 
                ? `<p><strong>Affected Numbers:</strong> ${phoneNumbers.slice(0, 5).join(', ')}${phoneNumbers.length > 5 ? ` and ${phoneNumbers.length - 5} more` : ''}</p>`
                : '';
            
            const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 20px; }
        .header { background-color: #dc3545; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 30px 20px; }
        .warning-box { background-color: #fff3cd; border: 1px solid #ffc107; padding: 20px; border-radius: 6px; margin: 20px 0; }
        .action-button { background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px; }
        .footer { text-align: center; color: #666; font-size: 14px; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Payment Failed - Grace Period Started</h1>
        </div>
        
        <div class="content">
            <div class="warning-box">
                <h2 style="margin-top: 0;">⚠️ Phone Number Billing Failed</h2>
                <p>We were unable to charge your account for ${phoneCount} phone number(s).</p>
                <p><strong>Reason:</strong> ${failureReason}</p>
                <p><strong>Amount Due:</strong> ${totalAmountDue}</p>
            </div>
            
            <p><strong>Organization:</strong> ${organizationName}</p>
            <p><strong>Grace Period Expires:</strong> ${graceExpiresAt}</p>
            ${phoneListHtml}
            
            <p>Please add funds to your account within ${graceDays} days to avoid service interruption and potential number release.</p>
            
            <center>
                <a href="${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing" class="action-button">Add Funds Now</a>
            </center>
        </div>
        
        <div class="footer">
            <p>This is an automated message from lojiq AI.<br>
            Please do not reply to this email.</p>
        </div>
    </div>
</body>
</html>`;

            const phoneListText = phoneNumbers.length > 0 
                ? `Affected Numbers: ${phoneNumbers.slice(0, 5).join(', ')}${phoneNumbers.length > 5 ? ` and ${phoneNumbers.length - 5} more` : ''}\n`
                : '';
            
            const text = `
Payment Failed - Grace Period Started - lojiq AI

Phone Number Billing Failed!

Organization: ${organizationName}
Phone Numbers Affected: ${phoneCount}
Amount Due: ${totalAmountDue}
Reason: ${failureReason}
Grace Period Expires: ${graceExpiresAt}
${phoneListText}
Please add funds to your account within ${graceDays} days to avoid service interruption.

Visit ${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing to add funds.

This is an automated message from lojiq AI.
            `.trim();

            const emailData = {
                to: toEmails,
                subject: '⚠️ Payment Failed - Grace Period Started - lojiq AI',
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Payment failed alert email sent', { organizationId, to: toEmails });
            } else {
                this.queueNotification({ type: 'email', organizationId, data: emailData });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send payment failed alert', { error: error.message, organizationId });
            throw error;
        }
    }

    /**
     * Send phone number deprovisioned alert email
     * @param {Object} params - Email parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string|Array} params.to - Recipient email(s)
     * @param {Object} params.phoneInfo - Phone number information
     * @returns {Promise<Object>} Send result
     */
    async sendPhoneDeprovisionedAlert({ organizationId, to, phoneInfo }) {
        try {
            const toEmails = Array.isArray(to) ? to : [to];
            
            const { data: org } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
            
            const organizationName = org?.name || 'Your Organization';
            const phoneNumber = phoneInfo.phoneNumber || 'Unknown';
            
            const html = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 20px; }
        .header { background-color: #dc3545; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { padding: 30px 20px; }
        .alert-box { background-color: #f8d7da; border: 1px solid #f5c6cb; padding: 20px; border-radius: 6px; margin: 20px 0; }
        .action-button { background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block; margin-top: 20px; }
        .footer { text-align: center; color: #666; font-size: 14px; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Phone Number Released</h1>
        </div>
        
        <div class="content">
            <div class="alert-box">
                <h2 style="margin-top: 0;">❌ Phone Number Deprovisioned</h2>
                <p>Phone number <strong>${phoneNumber}</strong> has been released due to non-payment.</p>
            </div>
            
            <p><strong>Organization:</strong> ${organizationName}</p>
            
            <p>This number is no longer available for your account. To prevent future number releases, please ensure your account balance is maintained.</p>
            
            <center>
                <a href="${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing" class="action-button">Manage Billing</a>
            </center>
        </div>
        
        <div class="footer">
            <p>This is an automated message from lojiq AI.<br>
            Please do not reply to this email.</p>
        </div>
    </div>
</body>
</html>`;

            const text = `
Phone Number Released - lojiq AI

Phone Number Deprovisioned!

Organization: ${organizationName}
Phone Number: ${phoneNumber}

This phone number has been released due to non-payment.
This number is no longer available for your account.

To prevent future number releases, please ensure your account balance is maintained.

Visit ${process.env.FRONTEND_URL || 'https://lojiq.ai'}/billing to manage your billing.

This is an automated message from lojiq AI.
            `.trim();

            const emailData = {
                to: toEmails,
                subject: '❌ Phone Number Released Due to Non-Payment - lojiq AI',
                html,
                text
            };

            if (this.sendGridEnabled) {
                await this._sendEmail(emailData);
                logInfo('NotificationService', 'Phone deprovisioned alert email sent', { organizationId, phoneNumber, to: toEmails });
            } else {
                this.queueNotification({ type: 'email', organizationId, data: emailData });
            }

            return { success: true, queued: !this.sendGridEnabled };
        } catch (error) {
            logError('NotificationService', 'Failed to send phone deprovisioned alert', { error: error.message, organizationId });
            throw error;
        }
    }

    /**
     * Send test notification (for testing purposes)
     * @param {string} type - 'email' or 'sms'
     * @param {Object} config - Test configuration
     */
    async sendTestNotification(type, config) {
        switch (type) {
            case 'email':
                return await this.sendTranscriptEmail({
                    organizationId: config.organizationId,
                    to: config.to,
                    transcript: {
                        summary: 'This is a test transcript summary.',
                        messages: [
                            { role: 'agent', text: 'Hello, how can I help you today?', timestamp: '0:00' },
                            { role: 'user', text: 'I need help with my account.', timestamp: '0:05' },
                            { role: 'agent', text: 'I\'d be happy to help you with that.', timestamp: '0:10' }
                        ]
                    },
                    callData: {
                        contactName: 'Test Contact',
                        phoneNumber: '+1234567890',
                        startTime: new Date().toISOString(),
                        duration: 180,
                        agentName: 'Test Agent',
                        organizationName: config.organizationName || 'Test Organization'
                    }
                });
            
            case 'sms':
                return await this.sendSMS({
                    organizationId: config.organizationId,
                    to: config.to,
                    from: config.from,
                    body: 'This is a test SMS from lojiq AI Notification Service.'
                });
            
            default:
                throw new Error(`Unknown notification type: ${type}`);
        }
    }
}

// Export singleton instance
const notificationService = new NotificationService();
export default notificationService;

// Also export the class for testing
export { NotificationService };
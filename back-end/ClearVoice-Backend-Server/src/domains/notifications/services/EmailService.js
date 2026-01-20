import sgMail from '@sendgrid/mail';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

class EmailService {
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

        this.sendGridConfigured = false;
        this.fromEmail = process.env.SENDGRID_FROM_EMAIL || 'noreply@lojiq.ai';
        this.fromName = process.env.SENDGRID_FROM_NAME || 'lojiq.ai';
        this.replyToEmail = process.env.SENDGRID_REPLY_TO_EMAIL || 'support@lojiq.ai';
        this.productionUrl = 'https://app.lojiq.ai';
        this.unsubscribeUrl = `${this.productionUrl}/email-preferences`;

        this._initializeSendGrid();
    }

    _initializeSendGrid() {
        const apiKey = process.env.SENDGRID_API_KEY;
        if (apiKey) {
            sgMail.setApiKey(apiKey);
            this.sendGridConfigured = true;
            logInfo('EmailService', 'SendGrid initialized successfully');
        } else {
            logWarn('EmailService', 'SENDGRID_API_KEY not set - emails will be simulated');
        }
    }

    async sendEmail({ to, subject, html, text, templateData = {} }) {
        try {
            if (process.env.DISABLE_EMAILS === 'true') {
                logDebug('EmailService', 'Emails disabled by environment variable', { to, subject });
                return { success: true, simulated: true, reason: 'disabled' };
            }

            if (!this.sendGridConfigured) {
                logWarn('EmailService', 'SendGrid not configured, simulating email', { to, subject });
                return { success: true, simulated: true, reason: 'not_configured' };
            }

            // Generate unique Message-ID for tracking
            const messageId = `<${Date.now()}.${Math.random().toString(36).substr(2, 9)}@lojiq.ai>`;

            const msg = {
                to,
                from: {
                    email: this.fromEmail,
                    name: this.fromName
                },
                replyTo: {
                    email: this.replyToEmail,
                    name: 'lojiq.ai Support'
                },
                subject,
                text: text || this._stripHtml(html),
                html,
                headers: {
                    'X-Entity-Ref-ID': messageId,
                    'List-Unsubscribe': `<${this.unsubscribeUrl}>`,
                    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
                }
            };

            const [response] = await sgMail.send(msg);

            logInfo('EmailService', 'Email sent successfully', {
                to,
                subject,
                statusCode: response.statusCode,
                messageId: response.headers['x-message-id']
            });

            return {
                success: true,
                messageId: response.headers['x-message-id'],
                statusCode: response.statusCode
            };

        } catch (error) {
            logError('EmailService', 'Failed to send email', {
                to,
                subject,
                error: error.message,
                code: error.code
            });

            return {
                success: false,
                error: error.message,
                code: error.code
            };
        }
    }

    async sendAlertEmail({ to, alertType, title, message, organizationName, data = {} }) {
        const subject = `${title} - ${organizationName || 'lojiq.ai'}`;
        const html = this._generateAlertEmailHtml({ title, message, organizationName, alertType, data });
        const text = this._generateAlertEmailText({ title, message, organizationName, data });

        const result = await this.sendEmail({ to, subject, html, text });

        await this._logEmail({
            recipientEmail: to,
            emailType: `alert_${alertType}`,
            subject,
            status: result.success ? 'sent' : 'failed',
            metadata: { alertType, organizationName, ...data },
            errorMessage: result.error
        });

        return result;
    }

    async sendWelcomeEmail(user) {
        try {
            logInfo('EmailService', 'Sending welcome email', { userId: user.id, email: user.email });

            const subject = 'Welcome to lojiq.ai!';
            const html = this._generateWelcomeEmailHtml(user);
            const text = this._generateWelcomeEmailText(user);

            const result = await this.sendEmail({ to: user.email, subject, html, text });

            await this._logEmail({
                userId: user.id,
                recipientEmail: user.email,
                emailType: 'welcome',
                subject,
                status: result.success ? 'sent' : 'failed',
                metadata: { user_name: `${user.first_name || ''} ${user.last_name || ''}`.trim() },
                errorMessage: result.error
            });

            return {
                success: result.success,
                message: result.success ? 'Welcome email sent successfully' : 'Failed to send welcome email',
                email_log_id: null,
                simulated: result.simulated || false
            };

        } catch (error) {
            logError('EmailService', 'Error sending welcome email', { userId: user.id, error: error.message });
            return { success: false, error: error.message };
        }
    }

    async sendOrganizationInvitationEmail(params) {
        try {
            const { recipientEmail, inviterName, organizationName, invitationToken, invitedBy } = params;
            
            logInfo('EmailService', 'Sending organization invitation email', { recipientEmail, organizationName });

            const subject = `You've been invited to join ${organizationName} on lojiq.ai`;
            const html = this._generateInvitationEmailHtml(params);
            const text = this._generateInvitationEmailText(params);

            const result = await this.sendEmail({ to: recipientEmail, subject, html, text });

            await this._logEmail({
                userId: invitedBy,
                recipientEmail,
                emailType: 'organization_invitation',
                subject,
                status: result.success ? 'sent' : 'failed',
                metadata: { organization_name: organizationName, inviter_name: inviterName, invitation_token: invitationToken },
                errorMessage: result.error
            });

            return {
                success: result.success,
                message: result.success ? 'Organization invitation email sent successfully' : 'Failed to send invitation email',
                simulated: result.simulated || false
            };

        } catch (error) {
            logError('EmailService', 'Error sending organization invitation email', { error: error.message });
            return { success: false, error: error.message };
        }
    }

    async sendTestEmail({ to, notificationType, testData = {} }) {
        try {
            logInfo('EmailService', 'Sending test email', { to, notificationType });

            const testConfigs = this._getTestEmailConfig(notificationType, testData);
            const result = await this.sendEmail({
                to,
                subject: `[TEST] ${testConfigs.subject}`,
                html: testConfigs.html,
                text: testConfigs.text
            });

            await this._logEmail({
                recipientEmail: to,
                emailType: `test_${notificationType}`,
                subject: `[TEST] ${testConfigs.subject}`,
                status: result.success ? 'sent' : 'failed',
                metadata: { notificationType, isTest: true, ...testData },
                errorMessage: result.error
            });

            return {
                success: result.success,
                message: result.success ? 'Test email sent successfully' : 'Failed to send test email',
                simulated: result.simulated || false,
                error: result.error
            };

        } catch (error) {
            logError('EmailService', 'Error sending test email', { notificationType, error: error.message });
            return { success: false, error: error.message };
        }
    }

    _getTestEmailConfig(notificationType, testData) {
        const configs = {
            low_balance: {
                subject: 'Low Balance Warning - Test Organization',
                title: 'Low Balance Warning',
                message: 'Your account balance is $25.00. Please add funds to continue services.',
                data: {
                    balance: 25.00
                }
            },
            potential_deal: {
                subject: 'Potential Deal Detected - Test Organization',
                title: 'Potential Deal Detected',
                message: 'A high-value opportunity has been detected. Lead: John Smith, Campaign: Q1 Outreach',
                data: {
                    leadName: 'John Smith',
                    campaignName: 'Q1 Outreach Campaign',
                    phoneNumber: '+1 (555) 123-4567',
                    confidenceScore: 87,
                    dealValue: 15000,
                    transcriptSummary: 'Customer expressed strong interest in the premium package. They mentioned a budget of $15,000 and want to schedule a follow-up demo next week. Decision maker confirmed.'
                }
            },
            call_transfer: {
                subject: 'Call Transferred - Test Organization',
                title: 'Call Transferred',
                message: 'A call has been transferred. From: +1-555-123-4567, To: Sales Team',
                data: {
                    callerNumber: '+1 (555) 123-4567',
                    receivingNumber: '+1 (555) 800-1234',
                    transferTarget: '+1 (555) 999-0000',
                    agentType: 'receptionist',
                    agentName: 'Main Office Receptionist',
                    contactName: 'Sarah Johnson',
                    contactDepartment: 'Sales Department',
                    contactEmail: 'sarah.johnson@company.com',
                    contactNotes: 'Primary sales contact for enterprise accounts'
                }
            },
            campaign_milestones: {
                subject: 'Campaign Milestone Reached - Test Organization',
                title: 'Campaign Milestone Reached',
                message: 'Campaign "Spring Sale" has reached 75% completion.',
                data: {
                    campaignName: 'Spring Sale Outreach',
                    progress: 75,
                    totalLeads: 1500,
                    leadsRemaining: 375
                }
            },
            campaign_started: {
                subject: 'Campaign Started - Test Organization',
                title: 'Campaign Started',
                message: 'Campaign "Summer Promo" has been launched.',
                data: {
                    campaignName: 'Summer Promo 2026',
                    totalLeads: 2500,
                    callsPerSecond: 3,
                    hoursOfOperation: '9:00 AM - 6:00 PM',
                    timezone: 'America/New_York (EST)',
                    estimatedCompletion: 'January 25, 2026 at 4:30 PM',
                    startedAt: new Date().toISOString()
                }
            },
            card_charge_failed: {
                subject: 'Payment Failed - Test Organization',
                title: 'Payment Failed',
                message: 'Card charge of $50.00 was declined. Reason: Insufficient funds',
                data: {
                    amount: 50.00,
                    reason: 'Insufficient funds',
                    currentBalance: 12.50
                }
            },
            card_data_missing: {
                subject: 'Payment Method Required - Test Organization',
                title: 'Payment Method Required',
                message: 'No valid payment method on file. Please update your billing information.',
                data: {
                    currentBalance: 45.00
                }
            },
            receptionist_live: {
                subject: 'Receptionist Active - Test Organization',
                title: 'Receptionist Active',
                message: 'Your AI Receptionist "Main Office" is now live and accepting calls.',
                data: {
                    receptionistName: 'Main Office Receptionist',
                    agentType: 'receptionist',
                    phoneNumber: '+1 (555) 800-1234'
                }
            },
            voicemail_received: {
                subject: 'New Voicemail - Test Organization',
                title: 'New Voicemail Received',
                message: 'You have a new voicemail from +1-555-987-6543. Duration: 45 seconds.',
                data: {
                    callerNumber: '+1 (555) 987-6543',
                    receivingNumber: '+1 (555) 800-1234',
                    duration: '45 seconds',
                    transcript: 'Hi, this is Mike from Acme Corp. I\'m calling about the proposal you sent over last week. I\'d like to discuss some of the pricing options. Please give me a call back at your earliest convenience. Thank you.'
                }
            }
        };

        const config = configs[notificationType] || {
            subject: `${notificationType} - Test Organization`,
            title: notificationType,
            message: `This is a test notification for ${notificationType}`,
            data: {}
        };

        // Merge test data with default data, allowing overrides
        const mergedData = { ...config.data, ...testData };

        const html = this._generateAlertEmailHtml({
            title: config.title,
            message: config.message,
            organizationName: testData.organizationName || 'Test Organization',
            alertType: notificationType,
            data: mergedData
        });

        const text = this._generateAlertEmailText({
            title: config.title,
            message: config.message,
            organizationName: testData.organizationName || 'Test Organization',
            data: mergedData
        });

        return { subject: config.subject, html, text };
    }

    async _logEmail({ userId = null, recipientEmail, emailType, subject, status, metadata = {}, errorMessage = null }) {
        try {
            const logData = {
                recipient_email: recipientEmail,
                email_type: emailType,
                subject,
                status,
                sent_at: status === 'sent' ? new Date().toISOString() : null,
                metadata
            };

            if (userId) {
                logData.user_id = userId;
            }

            if (errorMessage) {
                logData.error_message = errorMessage;
            }

            const { error } = await this.supabase
                .from('email_logs')
                .insert([logData]);

            if (error) {
                logWarn('EmailService', 'Failed to log email', { error: error.message });
            }
        } catch (error) {
            logWarn('EmailService', 'Error logging email', { error: error.message });
        }
    }

    _stripHtml(html) {
        return html
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Brand colors and assets matching the lojiq dashboard
    _getBrandConfig() {
        return {
            logoUrl: 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/lojiq_logo_web.png',
            colors: {
                // Dark theme background colors
                bgDark: '#0f172a',
                bgCard: '#1e293b',
                bgCardLight: '#334155',
                // Text colors
                textPrimary: '#ffffff',
                textSecondary: 'rgba(255, 255, 255, 0.7)',
                textTertiary: 'rgba(255, 255, 255, 0.5)',
                textMuted: '#94a3b8',
                // Brand accent colors
                purple: '#6C4FFB',
                orange: '#FF7A45',
                blue: '#3b82f6',
                blueDark: '#1d4ed8',
                // Status colors
                success: '#10b981',
                warning: '#f59e0b',
                critical: '#ef4444',
                info: '#3b82f6',
                // Border and divider
                border: 'rgba(71, 85, 105, 0.5)',
                divider: 'rgba(255, 255, 255, 0.1)'
            }
        };
    }

    _getBaseEmailStyles() {
        const brand = this._getBrandConfig();
        return `
            body { 
                font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; 
                line-height: 1.6; 
                color: ${brand.colors.textPrimary}; 
                margin: 0; 
                padding: 24px; 
                background-color: ${brand.colors.bgDark}; 
            }
            .email-wrapper {
                max-width: 600px;
                margin: 0 auto;
            }
            .container { 
                background-color: ${brand.colors.bgCard}; 
                border-radius: 12px; 
                overflow: hidden; 
                border: 1px solid ${brand.colors.border};
            }
            .logo-section {
                padding: 24px 24px 16px 24px;
                text-align: center;
                border-bottom: 1px solid ${brand.colors.divider};
            }
            .logo-section img {
                height: 120px;
                width: auto;
            }
            .header { 
                padding: 24px; 
                text-align: center;
                border-bottom: 1px solid ${brand.colors.divider};
            }
            .header h1 { 
                margin: 0 0 8px 0; 
                font-size: 24px; 
                font-weight: 600;
                color: ${brand.colors.textPrimary};
            }
            .header .subtitle {
                font-size: 14px;
                color: ${brand.colors.textSecondary};
                margin: 0;
            }
            .content { 
                padding: 28px; 
            }
            .content p {
                margin: 0 0 14px 0;
                line-height: 1.7;
            }
            .message-box { 
                background-color: ${brand.colors.bgCardLight};
                padding: 24px; 
                border-radius: 12px; 
                margin: 20px 0;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.05);
            }
            .message-box p {
                margin: 0;
                color: ${brand.colors.textSecondary};
                font-size: 15px;
                line-height: 1.7;
            }
            .cta-button { 
                display: inline-block; 
                background-color: ${brand.colors.purple};
                background: linear-gradient(135deg, ${brand.colors.purple} 0%, ${brand.colors.blue} 100%);
                color: white !important; 
                padding: 14px 28px; 
                text-decoration: none; 
                border-radius: 8px; 
                font-weight: 600;
                font-size: 14px;
            }
            .cta-button-success {
                background-color: ${brand.colors.success};
                background: linear-gradient(135deg, ${brand.colors.success} 0%, #059669 100%);
            }
            .footer { 
                padding: 24px; 
                text-align: center; 
                border-top: 1px solid ${brand.colors.divider};
                background-color: rgba(0, 0, 0, 0.2);
            }
            .footer p {
                margin: 0 0 8px 0;
                font-size: 12px;
                color: ${brand.colors.textMuted};
            }
            .footer a {
                color: ${brand.colors.textSecondary};
                text-decoration: underline;
            }
            .footer a:hover {
                color: ${brand.colors.textPrimary};
            }
            .preheader { 
                display: none !important; 
                visibility: hidden; 
                opacity: 0; 
                color: transparent; 
                height: 0; 
                width: 0; 
                max-height: 0; 
                max-width: 0; 
                overflow: hidden; 
                mso-hide: all; 
            }
            table { border-collapse: collapse; }
        `;
    }

    _generateAlertEmailHtml({ title, message, organizationName, alertType, data }) {
        const brand = this._getBrandConfig();
        const severityColors = {
            critical: brand.colors.critical,
            warning: brand.colors.warning,
            success: brand.colors.success,
            info: brand.colors.info
        };

        const severity = data.severity || 'info';
        const accentColor = severityColors[severity] || severityColors.info;
        const dashboardUrl = `${this.productionUrl}/dashboard`;

        // Route to type-specific generators for custom layouts
        switch (alertType) {
            case 'potential_deal':
                return this._generatePotentialDealEmailHtml({ title, organizationName, data });
            case 'low_balance':
                return this._generateLowBalanceEmailHtml({ title, organizationName, data });
            case 'call_transfer':
                return this._generateCallTransferEmailHtml({ title, organizationName, data });
            case 'campaign_started':
                return this._generateCampaignStartedEmailHtml({ title, organizationName, data });
            case 'campaign_milestones':
                return this._generateCampaignMilestoneEmailHtml({ title, organizationName, data });
            case 'card_charge_failed':
                return this._generateCardChargeFailedEmailHtml({ title, organizationName, data });
            case 'card_data_missing':
                return this._generateCardDataMissingEmailHtml({ title, organizationName, data });
            case 'voicemail_received':
                return this._generateVoicemailReceivedEmailHtml({ title, organizationName, data });
            case 'receptionist_live':
                return this._generateReceptionistLiveEmailHtml({ title, organizationName, data });
            case 'end_of_day_deals':
                if (data.summaryHtml) {
                    return this._generateEndOfDayDealsEmailHtml({ title, organizationName, data, dashboardUrl });
                }
                break;
        }

        // Fallback to generic template for unknown types
        const preheaderText = `${title} - ${message.substring(0, 100)}...`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${accentColor};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <div class="message-box">
                            <p>${message}</p>
                        </div>
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Dashboard</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for this type of alert.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateEndOfDayDealsEmailHtml({ title, organizationName, data, dashboardUrl }) {
        const brand = this._getBrandConfig();
        const preheaderText = `${data.totalDeals || 0} potential deals detected today. Top campaign: ${data.topCampaign || 'N/A'}`;
        const dealsUrl = `${dashboardUrl}/deals`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>
                ${this._getBaseEmailStyles()}
                .email-wrapper { max-width: 800px; }
                .stats-grid {
                    display: table;
                    width: 100%;
                    margin: 16px 0;
                }
                .stats-grid td {
                    background-color: ${brand.colors.bgCardLight};
                    padding: 16px;
                    border-radius: 8px;
                    text-align: center;
                }
                .stat-value {
                    font-size: 28px;
                    font-weight: 700;
                    color: ${brand.colors.purple};
                }
                .stat-label {
                    font-size: 12px;
                    color: ${brand.colors.textSecondary};
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                }
            </style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1>${title}</h1>
                        <p class="subtitle">${data.date || new Date().toLocaleDateString()} | ${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        ${data.summaryHtml}
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dealsUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View All Deals</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is your daily end-of-day deals summary from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for End of Day Deals Summary.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateAlertEmailText({ title, message, organizationName, data }) {
        const dashboardUrl = `${this.productionUrl}/dashboard`;

        return `
${title}
${organizationName || 'lojiq.ai'}

${message}

View your dashboard: ${dashboardUrl}

---
This is an automated notification from lojiq.ai

You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for this type of alert.

To manage your email preferences, visit: ${this.unsubscribeUrl}
To contact support, visit: ${this.productionUrl}/support

© ${new Date().getFullYear()} lojiq.ai. All rights reserved.
        `.trim();
    }

    // ==========================================
    // REUSABLE EMAIL COMPONENTS
    // ==========================================

    /**
     * Generates a warning banner component for critical alerts
     * @param {string} message - The warning message
     * @param {string} type - 'critical' or 'warning'
     */
    _getWarningBannerHtml(message, type = 'critical') {
        const brand = this._getBrandConfig();
        const bgColor = type === 'critical' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)';
        const borderColor = type === 'critical' ? brand.colors.critical : brand.colors.warning;
        const iconColor = type === 'critical' ? brand.colors.critical : brand.colors.warning;
        
        return `
            <div style="background-color: ${bgColor}; border: 1px solid ${borderColor}; border-radius: 8px; padding: 16px; margin: 20px 0; display: flex; align-items: center;">
                <table cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tr>
                        <td width="40" valign="top">
                            <div style="width: 32px; height: 32px; background-color: ${borderColor}; border-radius: 50%; display: inline-block; text-align: center; line-height: 32px;">
                                <span style="color: white; font-size: 18px; font-weight: bold;">!</span>
                            </div>
                        </td>
                        <td valign="middle">
                            <p style="margin: 0; color: ${iconColor}; font-weight: 600; font-size: 15px;">${message}</p>
                        </td>
                    </tr>
                </table>
            </div>
        `;
    }

    /**
     * Generates a balance display component mirroring the in-app balance widget
     * @param {number} balance - Current account balance
     * @param {string} label - Label for the balance (e.g., "Current Balance")
     */
    _getBalanceDisplayHtml(balance, label = 'Current Balance') {
        const brand = this._getBrandConfig();
        const formattedBalance = typeof balance === 'number' ? balance.toFixed(2) : '0.00';
        const isLow = balance < 50;
        const balanceColor = isLow ? brand.colors.critical : brand.colors.success;
        
        return `
            <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 24px; margin: 20px 0; text-align: center;">
                <p style="margin: 0 0 8px 0; color: ${brand.colors.textSecondary}; font-size: 13px; text-transform: uppercase; letter-spacing: 1px;">${label}</p>
                <p style="margin: 0; font-size: 42px; font-weight: 700; color: ${balanceColor};">
                    $${formattedBalance}
                </p>
            </div>
        `;
    }

    /**
     * Generates a progress bar component
     * @param {number} progress - Progress percentage (0-100)
     * @param {string} label - Label for the progress bar
     * @param {string} sublabel - Additional text below the bar
     */
    _getProgressBarHtml(progress, label = 'Progress', sublabel = '') {
        const brand = this._getBrandConfig();
        const progressPercent = Math.min(100, Math.max(0, progress || 0));
        
        return `
            <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 20px; margin: 20px 0;">
                <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom: 12px;">
                    <tr>
                        <td style="text-align: left;">
                            <span style="color: ${brand.colors.textSecondary}; font-size: 14px;">${label}:</span>
                        </td>
                        <td style="text-align: right;">
                            <span style="color: ${brand.colors.textPrimary}; font-weight: 600; font-size: 14px;">${progressPercent}%</span>
                        </td>
                    </tr>
                </table>
                <div style="background-color: ${brand.colors.bgDark}; border-radius: 8px; height: 12px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, ${brand.colors.purple} 0%, ${brand.colors.blue} 100%); width: ${progressPercent}%; height: 100%; border-radius: 8px; transition: width 0.3s;"></div>
                </div>
                ${sublabel ? `<p style="margin: 12px 0 0 0; color: ${brand.colors.textMuted}; font-size: 13px; text-align: center;">${sublabel}</p>` : ''}
            </div>
        `;
    }

    /**
     * Generates a confidence score badge
     * @param {number} score - Confidence score (0-100)
     */
    _getConfidenceScoreHtml(score) {
        const brand = this._getBrandConfig();
        const scorePercent = Math.min(100, Math.max(0, score || 0));
        let scoreColor = brand.colors.success;
        let scoreLabel = 'High';
        
        if (scorePercent < 50) {
            scoreColor = brand.colors.critical;
            scoreLabel = 'Low';
        } else if (scorePercent < 75) {
            scoreColor = brand.colors.warning;
            scoreLabel = 'Medium';
        }
        
        return `
            <div style="display: inline-block; background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 12px 20px; text-align: center;">
                <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">AI Confidence</p>
                <p style="margin: 0; font-size: 24px; font-weight: 700; color: ${scoreColor};">${scorePercent}%</p>
                <p style="margin: 4px 0 0 0; color: ${scoreColor}; font-size: 12px; font-weight: 600;">${scoreLabel}</p>
            </div>
        `;
    }

    /**
     * Generates a detail row for data display
     * @param {string} label - The label
     * @param {string} value - The value
     */
    _getDetailRowHtml(label, value) {
        const brand = this._getBrandConfig();
        return `
            <tr>
                <td style="padding: 10px 0; border-bottom: 1px solid ${brand.colors.divider};">
                    <span style="color: ${brand.colors.textMuted}; font-size: 14px;">${label}</span>
                </td>
                <td style="padding: 10px 0; border-bottom: 1px solid ${brand.colors.divider}; text-align: right;">
                    <span style="color: ${brand.colors.textPrimary}; font-weight: 500; font-size: 14px;">${value || 'N/A'}</span>
                </td>
            </tr>
        `;
    }

    /**
     * Generates a phone number display with icon
     * @param {string} phoneNumber - The phone number
     * @param {string} label - Label for the number
     */
    _getPhoneNumberDisplayHtml(phoneNumber, label) {
        const brand = this._getBrandConfig();
        return `
            <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 16px; margin: 8px 0;">
                <p style="margin: 0 0 6px 0; color: ${brand.colors.textMuted}; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">${label}</p>
                <p style="margin: 0; color: ${brand.colors.textPrimary}; font-size: 18px; font-weight: 600; font-family: 'SF Mono', Consolas, monospace;">${phoneNumber || 'Not Available'}</p>
            </div>
        `;
    }

    /**
     * Generates a transcript/summary box
     * @param {string} transcript - The transcript text
     * @param {string} title - Box title
     */
    _getTranscriptBoxHtml(transcript, title = 'Transcript') {
        const brand = this._getBrandConfig();
        const displayText = transcript || 'No transcript available.';
        
        return `
            <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 20px; margin: 20px 0;">
                <p style="margin: 0 0 12px 0; color: ${brand.colors.textSecondary}; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">${title}</p>
                <p style="margin: 0; color: ${brand.colors.textSecondary}; font-size: 14px; line-height: 1.7; font-style: italic;">"${displayText}"</p>
            </div>
        `;
    }

    /**
     * Generates an agent type badge
     * @param {string} agentType - Type of agent (receptionist, custom_agent, drip_campaign, etc.)
     */
    _getAgentTypeBadgeHtml(agentType) {
        const brand = this._getBrandConfig();
        const typeConfig = {
            receptionist: { label: 'AI Receptionist', color: brand.colors.purple },
            custom_agent: { label: 'Custom Agent', color: brand.colors.blue },
            drip_campaign: { label: 'Drip Campaign', color: brand.colors.orange },
            outbound_campaign: { label: 'Outbound Campaign', color: brand.colors.success },
            default: { label: agentType || 'Unknown', color: brand.colors.textMuted }
        };
        
        const config = typeConfig[agentType] || typeConfig.default;
        
        return `
            <span style="display: inline-block; background-color: ${config.color}20; color: ${config.color}; font-size: 12px; font-weight: 600; padding: 6px 12px; border-radius: 16px; text-transform: uppercase; letter-spacing: 0.5px;">${config.label}</span>
        `;
    }

    // ==========================================
    // TYPE-SPECIFIC EMAIL GENERATORS
    // ==========================================

    _generatePotentialDealEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/deals`;
        const preheaderText = `Potential deal detected: ${data.leadName || 'Unknown Lead'} - ${data.campaignName || 'Campaign'}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.success};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <table cellpadding="0" cellspacing="0" border="0" width="100%">
                            <tr>
                                <td width="65%" valign="top">
                                    <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 16px;">
                                        <table cellpadding="0" cellspacing="0" border="0" width="100%">
                                            ${this._getDetailRowHtml('Lead Name', data.leadName || 'Unknown')}
                                            ${this._getDetailRowHtml('Campaign', data.campaignName || 'N/A')}
                                            ${this._getDetailRowHtml('Phone Number', data.phoneNumber || 'N/A')}
                                            ${data.dealValue ? this._getDetailRowHtml('Estimated Value', `$${data.dealValue.toLocaleString()}`) : ''}
                                        </table>
                                    </div>
                                </td>
                                <td width="5%"></td>
                                <td width="30%" valign="top" align="center">
                                    ${this._getConfidenceScoreHtml(data.confidenceScore || data.confidence || 85)}
                                </td>
                            </tr>
                        </table>
                        
                        ${data.transcriptSummary || data.summary ? this._getTranscriptBoxHtml(data.transcriptSummary || data.summary, 'Call Summary') : ''}
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.success}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Deal Details</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for potential deals.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateLowBalanceEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/billing`;
        const balance = data.balance || 0;
        const preheaderText = `Low balance alert: Your account is at $${balance.toFixed(2)}. Add funds to continue services.`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.warning};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        ${this._getWarningBannerHtml('Your account balance is running low. Please add funds to avoid service interruption.', 'warning')}
                        
                        ${this._getBalanceDisplayHtml(balance, 'Current Balance')}
                        
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary}; text-align: center;">To ensure uninterrupted service for your voice campaigns, AI receptionist, and SMS messaging, please add funds to your account.</p>
                        </div>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Add Funds Now</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for low balance alerts.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateCallTransferEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/calls`;
        const preheaderText = `Call transferred from ${data.callerNumber || 'Unknown'} to ${data.transferTarget || 'Unknown'}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.blue};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        ${data.agentType ? `<div style="text-align: center; margin-bottom: 20px;">${this._getAgentTypeBadgeHtml(data.agentType)}</div>` : ''}
                        
                        <div style="display: grid; gap: 12px;">
                            ${this._getPhoneNumberDisplayHtml(data.callerNumber || data.fromNumber, 'Original Caller')}
                            ${this._getPhoneNumberDisplayHtml(data.receivingNumber || data.didNumber, 'Number Called (DID)')}
                            ${this._getPhoneNumberDisplayHtml(data.transferTarget || data.toNumber, 'Transferred To')}
                        </div>
                        
                        ${data.contactName || data.contactDetails ? `
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 20px; margin: 20px 0;">
                            <p style="margin: 0 0 12px 0; color: ${brand.colors.textSecondary}; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Transfer Recipient Details</p>
                            <table cellpadding="0" cellspacing="0" border="0" width="100%">
                                ${data.contactName ? this._getDetailRowHtml('Contact Name', data.contactName) : ''}
                                ${data.contactDepartment ? this._getDetailRowHtml('Department', data.contactDepartment) : ''}
                                ${data.contactEmail ? this._getDetailRowHtml('Email', data.contactEmail) : ''}
                                ${data.contactNotes ? this._getDetailRowHtml('Notes', data.contactNotes) : ''}
                            </table>
                        </div>
                        ` : ''}
                        
                        ${data.agentName ? `
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary};">Handled by: <strong style="color: ${brand.colors.textPrimary};">${data.agentName}</strong></p>
                        </div>
                        ` : ''}
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Call History</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for call transfers.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateCampaignStartedEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/campaigns`;
        const preheaderText = `Campaign "${data.campaignName || 'Campaign'}" has launched with ${data.totalLeads || 0} leads.`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.success};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 24px; margin: 20px 0; text-align: center;">
                            <p style="margin: 0 0 8px 0; color: ${brand.colors.textMuted}; font-size: 13px; text-transform: uppercase;">Campaign Name</p>
                            <p style="margin: 0; font-size: 24px; font-weight: 700; color: ${brand.colors.textPrimary};">${data.campaignName || 'Untitled Campaign'}</p>
                        </div>
                        
                        <table cellpadding="0" cellspacing="0" border="0" width="100%">
                            <tr>
                                <td width="48%" style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 16px; text-align: center;">
                                    <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 12px; text-transform: uppercase;">Total Leads</p>
                                    <p style="margin: 0; font-size: 28px; font-weight: 700; color: ${brand.colors.purple};">${(data.totalLeads || 0).toLocaleString()}</p>
                                </td>
                                <td width="4%"></td>
                                <td width="48%" style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 16px; text-align: center;">
                                    <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 12px; text-transform: uppercase;">Calls Per Second</p>
                                    <p style="margin: 0; font-size: 28px; font-weight: 700; color: ${brand.colors.blue};">${data.callsPerSecond || data.cps || 1}</p>
                                </td>
                            </tr>
                        </table>
                        
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 20px; margin: 20px 0;">
                            <table cellpadding="0" cellspacing="0" border="0" width="100%">
                                ${data.hoursOfOperation ? this._getDetailRowHtml('Hours of Operation', data.hoursOfOperation) : ''}
                                ${data.timezone ? this._getDetailRowHtml('Timezone', data.timezone) : ''}
                                ${data.estimatedCompletion ? this._getDetailRowHtml('Est. Completion', data.estimatedCompletion) : ''}
                                ${data.startedAt ? this._getDetailRowHtml('Started At', new Date(data.startedAt).toLocaleString()) : ''}
                            </table>
                        </div>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Campaign</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for campaign events.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateCampaignMilestoneEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/campaigns`;
        const progress = data.progress || data.milestone || 0;
        const remaining = data.leadsRemaining || data.remainingLeads || 0;
        const total = data.totalLeads || 0;
        const preheaderText = `Campaign "${data.campaignName || 'Campaign'}" has reached ${progress}% completion.`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.info};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 24px; margin: 20px 0; text-align: center;">
                            <p style="margin: 0 0 8px 0; color: ${brand.colors.textMuted}; font-size: 13px; text-transform: uppercase;">Campaign</p>
                            <p style="margin: 0; font-size: 24px; font-weight: 700; color: ${brand.colors.textPrimary};">${data.campaignName || 'Untitled Campaign'}</p>
                        </div>
                        
                        ${this._getProgressBarHtml(progress, 'Campaign Progress', remaining > 0 ? `${remaining.toLocaleString()} leads remaining` : 'All leads contacted')}
                        
                        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 20px 0;">
                            <tr>
                                <td width="32%" style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 14px; text-align: center;">
                                    <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 11px; text-transform: uppercase;">Completed</p>
                                    <p style="margin: 0; font-size: 22px; font-weight: 700; color: ${brand.colors.success};">${((total - remaining) || 0).toLocaleString()}</p>
                                </td>
                                <td width="2%"></td>
                                <td width="32%" style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 14px; text-align: center;">
                                    <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 11px; text-transform: uppercase;">Remaining</p>
                                    <p style="margin: 0; font-size: 22px; font-weight: 700; color: ${brand.colors.warning};">${remaining.toLocaleString()}</p>
                                </td>
                                <td width="2%"></td>
                                <td width="32%" style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 14px; text-align: center;">
                                    <p style="margin: 0 0 4px 0; color: ${brand.colors.textMuted}; font-size: 11px; text-transform: uppercase;">Total</p>
                                    <p style="margin: 0; font-size: 22px; font-weight: 700; color: ${brand.colors.purple};">${total.toLocaleString()}</p>
                                </td>
                            </tr>
                        </table>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Campaign</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for campaign milestones.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateCardChargeFailedEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/billing`;
        const balance = data.currentBalance || data.balance || 0;
        const amount = data.amount || 0;
        const preheaderText = `Payment failed: Card charge of $${amount.toFixed(2)} was declined. Current balance: $${balance.toFixed(2)}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.critical};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        ${this._getWarningBannerHtml(`Card charge of $${amount.toFixed(2)} was declined. ${data.reason || 'Please update your payment method.'}`, 'critical')}
                        
                        ${this._getBalanceDisplayHtml(balance, 'Current Account Balance')}
                        
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary}; text-align: center;">Please update your payment method to ensure uninterrupted service for your account.</p>
                        </div>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.critical}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Update Payment Method</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for payment alerts.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateCardDataMissingEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/billing`;
        const balance = data.currentBalance || data.balance || 0;
        const preheaderText = `Payment method required. Current balance: $${balance.toFixed(2)}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.critical};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        ${this._getWarningBannerHtml('No valid payment method on file. Please add a payment method to continue using services.', 'critical')}
                        
                        ${this._getBalanceDisplayHtml(balance, 'Current Account Balance')}
                        
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary}; text-align: center;">A valid payment method is required to use voice campaigns, AI receptionist, and SMS messaging services.</p>
                        </div>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Add Payment Method</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for payment alerts.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateVoicemailReceivedEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/voicemails`;
        const preheaderText = `New voicemail from ${data.callerNumber || 'Unknown'} on ${data.receivingNumber || 'your line'}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.purple};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <div style="display: grid; gap: 12px; margin-bottom: 20px;">
                            ${this._getPhoneNumberDisplayHtml(data.callerNumber, 'From')}
                            ${this._getPhoneNumberDisplayHtml(data.receivingNumber || data.didNumber, 'Received On')}
                        </div>
                        
                        ${data.duration ? `
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
                            <span style="color: ${brand.colors.textMuted}; font-size: 13px;">Duration: </span>
                            <span style="color: ${brand.colors.textPrimary}; font-weight: 600;">${data.duration}</span>
                        </div>
                        ` : ''}
                        
                        ${data.transcript || data.transcriptSummary || data.summary ? this._getTranscriptBoxHtml(data.transcript || data.transcriptSummary || data.summary, 'Voicemail Transcript') : ''}
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Listen to Voicemail</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for voicemail alerts.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateReceptionistLiveEmailHtml({ title, organizationName, data }) {
        const brand = this._getBrandConfig();
        const dashboardUrl = `${this.productionUrl}/dashboard/inbound`;
        const agentType = data.agentType || 'receptionist';
        const agentLabel = agentType === 'custom_agent' ? 'Custom Agent' : 'AI Receptionist';
        const preheaderText = `${data.receptionistName || agentLabel} is now live on ${data.phoneNumber || data.operatingNumber || 'your line'}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title}</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.success};">${title}</h1>
                        <p class="subtitle">${organizationName || 'lojiq.ai'}</p>
                    </div>
                    <div class="content">
                        <div style="text-align: center; margin-bottom: 20px;">
                            ${this._getAgentTypeBadgeHtml(agentType)}
                        </div>
                        
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 12px; padding: 24px; margin: 20px 0; text-align: center;">
                            <p style="margin: 0 0 8px 0; color: ${brand.colors.textMuted}; font-size: 13px; text-transform: uppercase;">Agent Name</p>
                            <p style="margin: 0; font-size: 24px; font-weight: 700; color: ${brand.colors.textPrimary};">${data.receptionistName || data.agentName || 'Unnamed Agent'}</p>
                        </div>
                        
                        ${this._getPhoneNumberDisplayHtml(data.phoneNumber || data.operatingNumber, 'Now Operating From')}
                        
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary}; text-align: center;">Your ${agentLabel.toLowerCase()} is now active and ready to handle incoming calls on the number above.</p>
                        </div>
                        
                        <div style="text-align: center; margin-top: 24px;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">View Agent Settings</a>
                        </div>
                        <p style="color: ${brand.colors.textMuted}; font-size: 13px; text-align: center; margin-top: 20px;">This is an automated notification from lojiq.ai</p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you are a member of ${organizationName || 'an organization'} on lojiq.ai and have notification preferences enabled for receptionist alerts.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateWelcomeEmailHtml(user) {
        const brand = this._getBrandConfig();
        const userName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'there';
        const dashboardUrl = `${this.productionUrl}/dashboard`;
        const preheaderText = `Welcome to lojiq.ai! Your account is ready. Get started with AI-powered voice communication.`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Welcome to lojiq.ai</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="background: linear-gradient(135deg, ${brand.colors.purple}, ${brand.colors.blue}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">Welcome to lojiq.ai!</h1>
                    </div>
                    <div class="content">
                        <h2 style="color: ${brand.colors.textPrimary}; margin: 0 0 16px 0;">Hi ${userName}!</h2>
                        <p style="color: ${brand.colors.textSecondary};">Welcome to lojiq.ai! We're excited to have you join our platform for intelligent voice communication solutions.</p>
                        
                        <p style="color: ${brand.colors.textSecondary};">Your account has been successfully created and is ready to use. Here's what you can do next:</p>
                        
                        <div style="background-color: ${brand.colors.bgCardLight}; border-radius: 8px; padding: 20px; margin: 20px 0;">
                            <ul style="margin: 0; padding-left: 20px; color: ${brand.colors.textSecondary};">
                                <li style="margin-bottom: 12px;"><strong style="color: ${brand.colors.textPrimary};">Complete your profile</strong> - Add more details to personalize your experience</li>
                                <li style="margin-bottom: 12px;"><strong style="color: ${brand.colors.textPrimary};">Join or create an organization</strong> - Connect with your team or start fresh</li>
                                <li><strong style="color: ${brand.colors.textPrimary};">Explore our features</strong> - Discover AI-powered voice capabilities</li>
                            </ul>
                        </div>
                        
                        <div style="text-align: center; margin: 24px 0;">
                            <a href="${dashboardUrl}" class="cta-button" style="background-color: ${brand.colors.purple}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Get Started</a>
                        </div>
                        
                        <p style="color: ${brand.colors.textSecondary};">If you need any help getting started, our support team is here to assist you.</p>
                        
                        <p style="color: ${brand.colors.textSecondary};">Best regards,<br><strong style="color: ${brand.colors.textPrimary};">The lojiq.ai Team</strong></p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because you created an account on lojiq.ai.</p>
                        <p><a href="${this.unsubscribeUrl}">Manage email preferences</a> | <a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p>If you didn't create this account, please ignore this email or <a href="${this.productionUrl}/support">contact our support team</a>.</p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateWelcomeEmailText(user) {
        const userName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'there';
        const dashboardUrl = `${this.productionUrl}/dashboard`;

        return `
Welcome to lojiq.ai!

Hi ${userName}!

Welcome to lojiq.ai! We're excited to have you join our platform for intelligent voice communication solutions.

Your account has been successfully created and is ready to use. Here's what you can do next:

- Complete your profile - Add more details to personalize your experience
- Join or create an organization - Connect with your team or start fresh  
- Explore our features - Discover AI-powered voice capabilities

Get started here: ${dashboardUrl}

If you need any help getting started, our support team is here to assist you.

Best regards,
The lojiq.ai Team

---
You are receiving this email because you created an account on lojiq.ai.

To manage your email preferences, visit: ${this.unsubscribeUrl}
To contact support, visit: ${this.productionUrl}/support

If you didn't create this account, please ignore this email or contact our support team.
© ${new Date().getFullYear()} lojiq.ai. All rights reserved.
        `.trim();
    }

    _generateInvitationEmailHtml(params) {
        const brand = this._getBrandConfig();
        const { recipientEmail, inviterName, organizationName, invitationToken } = params;
        const acceptUrl = `${this.productionUrl}/accept-invitation?token=${invitationToken}`;
        const preheaderText = `${inviterName} has invited you to join ${organizationName} on lojiq.ai. Accept to get started!`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Organization Invitation - lojiq.ai</title>
            <style>${this._getBaseEmailStyles()}</style>
        </head>
        <body>
            <div class="preheader">${preheaderText}</div>
            <div class="email-wrapper">
                <div class="container">
                    <div class="logo-section">
                        <img src="${brand.logoUrl}" alt="lojiq.ai" style="height: 120px; width: auto;" />
                    </div>
                    <div class="header">
                        <h1 style="color: ${brand.colors.success};">You're Invited!</h1>
                    </div>
                    <div class="content">
                        <h2 style="color: ${brand.colors.textPrimary}; margin: 0 0 16px 0;">Join ${organizationName} on lojiq.ai</h2>
                        <p style="color: ${brand.colors.textSecondary};"><strong style="color: ${brand.colors.textPrimary};">${inviterName}</strong> has invited you to join <strong style="color: ${brand.colors.textPrimary};">${organizationName}</strong> on lojiq.ai.</p>
                        
                        <div class="message-box">
                            <p style="color: ${brand.colors.textSecondary};">lojiq.ai is an intelligent voice communication platform that helps teams manage calls, leads, and customer interactions more effectively.</p>
                        </div>
                        
                        <div style="text-align: center; margin: 24px 0;">
                            <a href="${acceptUrl}" class="cta-button cta-button-success" style="background-color: ${brand.colors.success}; color: #ffffff !important; text-decoration: none; display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600;">Accept Invitation</a>
                        </div>
                        
                        <p style="color: ${brand.colors.textSecondary};">This invitation is specifically for <strong style="color: ${brand.colors.textPrimary};">${recipientEmail}</strong>. If you don't have a lojiq.ai account yet, one will be created for you when you accept this invitation.</p>
                        
                        <p style="color: ${brand.colors.textSecondary};">If you have any questions, feel free to reach out to ${inviterName} or our support team.</p>
                        
                        <p style="color: ${brand.colors.textSecondary};">Best regards,<br><strong style="color: ${brand.colors.textPrimary};">The lojiq.ai Team</strong></p>
                    </div>
                    <div class="footer">
                        <p>You are receiving this email because ${inviterName} invited you to join ${organizationName} on lojiq.ai.</p>
                        <p><a href="${this.productionUrl}/support">Contact Support</a></p>
                        <p>If you didn't expect this invitation, you can safely ignore this email.</p>
                        <p style="margin-top: 12px; color: ${brand.colors.textTertiary};">&copy; ${new Date().getFullYear()} lojiq.ai. All rights reserved.</p>
                    </div>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    _generateInvitationEmailText(params) {
        const { recipientEmail, inviterName, organizationName, invitationToken } = params;
        const acceptUrl = `${this.productionUrl}/accept-invitation?token=${invitationToken}`;

        return `
You're Invited to Join ${organizationName} on lojiq.ai!

${inviterName} has invited you to join ${organizationName} on lojiq.ai.

lojiq.ai is an intelligent voice communication platform that helps teams manage calls, leads, and customer interactions more effectively.

Accept your invitation here: ${acceptUrl}

This invitation is specifically for ${recipientEmail}. If you don't have a lojiq.ai account yet, one will be created for you when you accept this invitation.

If you have any questions, feel free to reach out to ${inviterName} or our support team.

Best regards,
The lojiq.ai Team

---
You are receiving this email because ${inviterName} invited you to join ${organizationName} on lojiq.ai.

To contact support, visit: ${this.productionUrl}/support

If you didn't expect this invitation, you can safely ignore this email.
© ${new Date().getFullYear()} lojiq.ai. All rights reserved.
        `.trim();
    }
}

const emailService = new EmailService();
export default emailService;
export { EmailService };

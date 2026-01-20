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
                message: 'Your account balance is $25.00. Please add funds to continue services.'
            },
            potential_deal: {
                subject: 'Potential Deal Detected - Test Organization',
                title: 'Potential Deal Detected',
                message: 'A high-value opportunity has been detected. Lead: John Smith, Campaign: Q1 Outreach'
            },
            call_transfer: {
                subject: 'Call Transferred - Test Organization',
                title: 'Call Transferred',
                message: 'A call has been transferred. From: +1-555-123-4567, To: Sales Team'
            },
            campaign_milestones: {
                subject: 'Campaign Milestone Reached - Test Organization',
                title: 'Campaign Milestone Reached',
                message: 'Campaign "Spring Sale" has reached 75% completion.'
            },
            campaign_started: {
                subject: 'Campaign Started - Test Organization',
                title: 'Campaign Started',
                message: 'Campaign "Summer Promo" has been launched.'
            },
            card_charge_failed: {
                subject: 'Payment Failed - Test Organization',
                title: 'Payment Failed',
                message: 'Card charge of $50.00 was declined. Reason: Insufficient funds'
            },
            card_data_missing: {
                subject: 'Payment Method Required - Test Organization',
                title: 'Payment Method Required',
                message: 'No valid payment method on file. Please update your billing information.'
            },
            receptionist_live: {
                subject: 'Receptionist Active - Test Organization',
                title: 'Receptionist Active',
                message: 'Your AI Receptionist "Main Office" is now live and accepting calls.'
            },
            voicemail_received: {
                subject: 'New Voicemail - Test Organization',
                title: 'New Voicemail Received',
                message: 'You have a new voicemail from +1-555-987-6543. Duration: 45 seconds.'
            }
        };

        const config = configs[notificationType] || {
            subject: `${notificationType} - Test Organization`,
            title: notificationType,
            message: `This is a test notification for ${notificationType}`
        };

        const html = this._generateAlertEmailHtml({
            title: config.title,
            message: config.message,
            organizationName: testData.organizationName || 'Test Organization',
            alertType: notificationType,
            data: testData
        });

        const text = this._generateAlertEmailText({
            title: config.title,
            message: config.message,
            organizationName: testData.organizationName || 'Test Organization',
            data: testData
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
                background: linear-gradient(180deg, ${brand.colors.bgCardLight} 0%, ${brand.colors.bgCard} 100%);
                padding: 24px; 
                border-radius: 12px; 
                margin: 20px 0;
                border-left: 4px solid ${brand.colors.blue};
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

        // Handle end_of_day_deals with custom summary content
        if (alertType === 'end_of_day_deals' && data.summaryHtml) {
            return this._generateEndOfDayDealsEmailHtml({ title, organizationName, data, dashboardUrl });
        }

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
                        <div class="message-box" style="border-left-color: ${accentColor};">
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
                        
                        <div class="message-box" style="border-left-color: ${brand.colors.success};">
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

import sgMail from '@sendgrid/mail';
import { createClient } from '@supabase/supabase-js';
import OrganizationAdminService from '../../organizations/services/OrganizationAdminService.js';

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

if (process.env.SENDGRID_API_KEY) {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

const organizationAdminService = new OrganizationAdminService();

class OrgAdminEmailService {
    constructor() {
        this.fromEmail = 'notifications@lojiq.ai';
        this.fromName = 'Lojiq AI';
    }

    async getOrgAdminEmails(organizationId) {
        try {
            const admins = await organizationAdminService.getOrganizationAdmins(organizationId);
            return admins
                .filter(admin => admin.is_active && admin.email)
                .map(admin => admin.email);
        } catch (error) {
            console.error(`[OrgAdminEmailService] Error fetching org admins for ${organizationId}:`, error.message);
            return [];
        }
    }

    async getOrganizationDetails(organizationId) {
        const { data: org } = await supabaseServiceRole
            .from('organizations')
            .select('name')
            .eq('id', organizationId)
            .single();
        return org;
    }

    async sendTransferNotification(organizationId, transferDetails) {
        try {
            if (!process.env.SENDGRID_API_KEY) {
                console.log('[OrgAdminEmailService] SendGrid not configured, skipping transfer email');
                return { success: false, reason: 'SendGrid not configured' };
            }

            const adminEmails = await this.getOrgAdminEmails(organizationId);
            if (adminEmails.length === 0) {
                console.log(`[OrgAdminEmailService] No admin emails found for org ${organizationId}`);
                return { success: false, reason: 'No admin emails found' };
            }

            const org = await this.getOrganizationDetails(organizationId);
            const orgName = org?.name || 'Your Organization';

            const {
                callerNumber = 'Unknown',
                callerName = 'Unknown Caller',
                transferredTo = 'Unknown',
                transferType = 'warm',
                callDuration = 0,
                timestamp = new Date().toISOString(),
                callSid = null,
                summary = null
            } = transferDetails;

            const formattedTime = new Date(timestamp).toLocaleString('en-US', {
                timeZone: 'America/New_York',
                dateStyle: 'medium',
                timeStyle: 'short'
            });

            const durationMinutes = Math.floor(callDuration / 60);
            const durationSeconds = callDuration % 60;
            const formattedDuration = `${durationMinutes}m ${durationSeconds}s`;

            const emailContent = {
                to: adminEmails,
                from: {
                    email: this.fromEmail,
                    name: this.fromName
                },
                subject: `📞 New Call Transfer - ${callerName || callerNumber}`,
                html: this.generateTransferEmailHtml({
                    orgName,
                    callerNumber,
                    callerName,
                    transferredTo,
                    transferType,
                    formattedDuration,
                    formattedTime,
                    summary
                }),
                text: this.generateTransferEmailText({
                    orgName,
                    callerNumber,
                    callerName,
                    transferredTo,
                    transferType,
                    formattedDuration,
                    formattedTime,
                    summary
                })
            };

            await sgMail.sendMultiple(emailContent);
            
            console.log(`[OrgAdminEmailService] Transfer notification sent to ${adminEmails.length} admins for org ${organizationId}`);

            await this.logEmail(organizationId, 'transfer_notification', adminEmails, emailContent.subject, {
                callerNumber,
                transferredTo,
                callSid
            });

            return { success: true, recipients: adminEmails.length };

        } catch (error) {
            console.error(`[OrgAdminEmailService] Error sending transfer notification:`, error.message);
            return { success: false, error: error.message };
        }
    }

    async sendLowBalanceNotification(organizationId, balanceDetails) {
        try {
            if (!process.env.SENDGRID_API_KEY) {
                console.log('[OrgAdminEmailService] SendGrid not configured, skipping balance email');
                return { success: false, reason: 'SendGrid not configured' };
            }

            const adminEmails = await this.getOrgAdminEmails(organizationId);
            if (adminEmails.length === 0) {
                console.log(`[OrgAdminEmailService] No admin emails found for org ${organizationId}`);
                return { success: false, reason: 'No admin emails found' };
            }

            const org = await this.getOrganizationDetails(organizationId);
            const orgName = org?.name || 'Your Organization';

            const {
                currentBalance = 0,
                threshold = 10,
                severity = 'low'
            } = balanceDetails;

            const formattedBalance = `$${currentBalance.toFixed(2)}`;
            const formattedThreshold = `$${threshold.toFixed(2)}`;

            const severityEmoji = severity === 'critical' ? '🚨' : severity === 'exhausted' ? '⛔' : '⚠️';
            const severityText = severity === 'critical' ? 'Critical' : severity === 'exhausted' ? 'Exhausted' : 'Low';

            const emailContent = {
                to: adminEmails,
                from: {
                    email: this.fromEmail,
                    name: this.fromName
                },
                subject: `${severityEmoji} ${severityText} Balance Alert - ${orgName}`,
                html: this.generateBalanceEmailHtml({
                    orgName,
                    formattedBalance,
                    formattedThreshold,
                    severity,
                    severityText,
                    severityEmoji
                }),
                text: this.generateBalanceEmailText({
                    orgName,
                    formattedBalance,
                    formattedThreshold,
                    severityText
                })
            };

            await sgMail.sendMultiple(emailContent);

            console.log(`[OrgAdminEmailService] Balance notification (${severity}) sent to ${adminEmails.length} admins for org ${organizationId}`);

            await this.logEmail(organizationId, 'balance_notification', adminEmails, emailContent.subject, {
                currentBalance,
                severity
            });

            return { success: true, recipients: adminEmails.length };

        } catch (error) {
            console.error(`[OrgAdminEmailService] Error sending balance notification:`, error.message);
            return { success: false, error: error.message };
        }
    }

    async logEmail(organizationId, emailType, recipients, subject, metadata = {}) {
        try {
            await supabaseServiceRole
                .from('email_logs')
                .insert({
                    organization_id: organizationId,
                    email_type: emailType,
                    recipient_email: recipients.join(', '),
                    subject: subject,
                    status: 'sent',
                    sent_at: new Date().toISOString(),
                    metadata: metadata
                });
        } catch (error) {
            console.error(`[OrgAdminEmailService] Error logging email:`, error.message);
        }
    }

    generateTransferEmailHtml({ orgName, callerNumber, callerName, transferredTo, transferType, formattedDuration, formattedTime, summary }) {
        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
        .header h2 { margin: 0; font-size: 24px; }
        .header p { margin: 10px 0 0; opacity: 0.9; }
        .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
        .info-card { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .info-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
        .info-row:last-child { border-bottom: none; }
        .info-label { font-weight: 600; color: #6b7280; }
        .info-value { color: #111827; }
        .transfer-type { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: uppercase; }
        .transfer-warm { background: #fef3c7; color: #92400e; }
        .transfer-cold { background: #dbeafe; color: #1e40af; }
        .summary-box { background: #f0fdf4; border-left: 4px solid #22c55e; padding: 15px; margin-top: 15px; border-radius: 4px; }
        .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
        .button { display: inline-block; padding: 12px 24px; background: #f97316; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; font-weight: 600; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>📞 Call Transfer Notification</h2>
            <p>${orgName}</p>
        </div>
        <div class="content">
            <p>A call has been successfully transferred to your team.</p>
            
            <div class="info-card">
                <div class="info-row">
                    <span class="info-label">Caller</span>
                    <span class="info-value">${callerName !== 'Unknown Caller' ? callerName : callerNumber}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Phone Number</span>
                    <span class="info-value">${callerNumber}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Transferred To</span>
                    <span class="info-value">${transferredTo}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Transfer Type</span>
                    <span class="info-value"><span class="transfer-type transfer-${transferType}">${transferType}</span></span>
                </div>
                <div class="info-row">
                    <span class="info-label">Call Duration</span>
                    <span class="info-value">${formattedDuration}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Time</span>
                    <span class="info-value">${formattedTime} ET</span>
                </div>
            </div>

            ${summary ? `
            <div class="summary-box">
                <strong>Call Summary:</strong><br>
                ${summary}
            </div>
            ` : ''}

            <center>
                <a href="https://app.lojiq.ai/calls" class="button">View Call Details</a>
            </center>
        </div>
        <div class="footer">
            <p>You're receiving this because you're an administrator of ${orgName} on Lojiq AI.</p>
        </div>
    </div>
</body>
</html>`;
    }

    generateTransferEmailText({ orgName, callerNumber, callerName, transferredTo, transferType, formattedDuration, formattedTime, summary }) {
        let text = `Call Transfer Notification - ${orgName}

A call has been successfully transferred to your team.

Caller: ${callerName !== 'Unknown Caller' ? callerName : callerNumber}
Phone Number: ${callerNumber}
Transferred To: ${transferredTo}
Transfer Type: ${transferType}
Call Duration: ${formattedDuration}
Time: ${formattedTime} ET`;

        if (summary) {
            text += `

Call Summary:
${summary}`;
        }

        text += `

View call details at: https://app.lojiq.ai/calls

---
You're receiving this because you're an administrator of ${orgName} on Lojiq AI.`;

        return text;
    }

    generateBalanceEmailHtml({ orgName, formattedBalance, formattedThreshold, severity, severityText, severityEmoji }) {
        const headerColor = severity === 'exhausted' ? '#dc2626' : severity === 'critical' ? '#ea580c' : '#f59e0b';
        const actionText = severity === 'exhausted' 
            ? 'Your balance has been exhausted. Please add funds immediately to continue using our services.'
            : severity === 'critical'
            ? 'Your balance is critically low. Please add funds soon to avoid service interruption.'
            : 'Your balance is running low. Consider adding funds to ensure uninterrupted service.';

        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: ${headerColor}; color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
        .header h2 { margin: 0; font-size: 24px; }
        .header p { margin: 10px 0 0; opacity: 0.9; }
        .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
        .balance-card { background: white; padding: 30px; border-radius: 8px; margin: 20px 0; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .balance-amount { font-size: 48px; font-weight: 700; color: ${headerColor}; margin: 10px 0; }
        .balance-label { color: #6b7280; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; }
        .threshold-note { color: #6b7280; font-size: 14px; margin-top: 10px; }
        .action-text { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; border-radius: 4px; }
        .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
        .button { display: inline-block; padding: 14px 28px; background: #22c55e; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; font-weight: 600; font-size: 16px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>${severityEmoji} ${severityText} Balance Alert</h2>
            <p>${orgName}</p>
        </div>
        <div class="content">
            <div class="balance-card">
                <div class="balance-label">Current Balance</div>
                <div class="balance-amount">${formattedBalance}</div>
                <div class="threshold-note">Alert threshold: ${formattedThreshold}</div>
            </div>

            <div class="action-text">
                ${actionText}
            </div>

            <center>
                <a href="https://app.lojiq.ai/billing" class="button">Add Funds Now</a>
            </center>
        </div>
        <div class="footer">
            <p>You're receiving this because you're an administrator of ${orgName} on Lojiq AI.</p>
        </div>
    </div>
</body>
</html>`;
    }

    generateBalanceEmailText({ orgName, formattedBalance, formattedThreshold, severityText }) {
        return `${severityText} Balance Alert - ${orgName}

Your current balance is ${formattedBalance}.
Alert threshold: ${formattedThreshold}

Please add funds to ensure uninterrupted service.

Add funds at: https://app.lojiq.ai/billing

---
You're receiving this because you're an administrator of ${orgName} on Lojiq AI.`;
    }

    async getOnShiftPromptEngineerEmails() {
        try {
            const { data: shifts, error: shiftError } = await supabaseServiceRole
                .from('prompt_engineer_shifts')
                .select('user_id')
                .eq('is_on_shift', true);
            
            if (shiftError) {
                if (shiftError.message.includes('does not exist')) {
                    console.log('[OrgAdminEmailService] Shifts table not yet created, using fallback');
                    return await this.getAllPromptEngineerEmails();
                }
                console.error(`[OrgAdminEmailService] Error fetching on-shift engineers:`, shiftError.message);
                return [];
            }
            
            if (!shifts || shifts.length === 0) {
                console.log('[OrgAdminEmailService] No engineers on shift, using default (zoomvoice@clearvoice.ai)');
                return ['zoomvoice@clearvoice.ai'];
            }
            
            const userIds = shifts.map(s => s.user_id);
            const { data: users, error: userError } = await supabaseServiceRole
                .from('users')
                .select('email')
                .in('id', userIds);
            
            if (userError || !users) {
                console.error(`[OrgAdminEmailService] Error fetching user emails:`, userError?.message);
                return [];
            }
            
            return users.filter(u => u.email).map(u => u.email);
        } catch (error) {
            console.error(`[OrgAdminEmailService] Error in getOnShiftPromptEngineerEmails:`, error.message);
            return [];
        }
    }

    async getAllPromptEngineerEmails() {
        try {
            const { data: promptEngineers, error } = await supabaseServiceRole
                .from('users')
                .select('email')
                .in('system_role', ['prompt_engineer', 'master_admin']);
            
            if (error) {
                console.error(`[OrgAdminEmailService] Error fetching all prompt engineers:`, error.message);
                return [];
            }
            
            return promptEngineers
                .filter(pe => pe.email)
                .map(pe => pe.email);
        } catch (error) {
            console.error(`[OrgAdminEmailService] Error in getAllPromptEngineerEmails:`, error.message);
            return [];
        }
    }

    async sendReceptionistReviewNotification(organizationId, receptionistDetails, assignedEngineerId = null) {
        try {
            if (!process.env.SENDGRID_API_KEY) {
                console.log('[OrgAdminEmailService] SendGrid not configured, skipping review notification email');
                return { success: false, reason: 'SendGrid not configured' };
            }

            let recipientEmails = [];
            
            if (assignedEngineerId) {
                const { data: assignedUser } = await supabaseServiceRole
                    .from('users')
                    .select('email')
                    .eq('id', assignedEngineerId)
                    .single();
                
                if (assignedUser?.email) {
                    recipientEmails = [assignedUser.email];
                }
            }
            
            if (recipientEmails.length === 0) {
                recipientEmails = await this.getOnShiftPromptEngineerEmails();
            }
            
            if (recipientEmails.length === 0) {
                recipientEmails = ['zoomvoice@clearvoice.ai'];
                console.log('[OrgAdminEmailService] Using fallback email: zoomvoice@clearvoice.ai');
            }
            
            if (recipientEmails.length === 0) {
                console.log(`[OrgAdminEmailService] No prompt engineer emails found`);
                return { success: false, reason: 'No prompt engineer emails found' };
            }

            const org = await this.getOrganizationDetails(organizationId);
            const orgName = org?.name || 'Unknown Organization';

            const {
                receptionistName = 'New Receptionist',
                receptionistId = null,
                createdBy = 'Unknown User',
                timestamp = new Date().toISOString()
            } = receptionistDetails;

            const formattedTime = new Date(timestamp).toLocaleString('en-US', {
                timeZone: 'America/New_York',
                dateStyle: 'medium',
                timeStyle: 'short'
            });

            const reviewUrl = `https://app.lojiq.ai/admin/prompt-engineer?receptionist=${receptionistId}`;

            const emailContent = {
                to: recipientEmails,
                from: {
                    email: this.fromEmail,
                    name: this.fromName
                },
                subject: `🤖 New Receptionist Awaiting Review - ${receptionistName}`,
                html: this.generateReceptionistReviewEmailHtml({
                    orgName,
                    receptionistName,
                    createdBy,
                    formattedTime,
                    reviewUrl
                }),
                text: this.generateReceptionistReviewEmailText({
                    orgName,
                    receptionistName,
                    createdBy,
                    formattedTime,
                    reviewUrl
                })
            };

            await sgMail.sendMultiple(emailContent);
            
            console.log(`[OrgAdminEmailService] Receptionist review notification sent to ${recipientEmails.length} prompt engineers`);

            await this.logEmail(organizationId, 'receptionist_review_notification', recipientEmails, emailContent.subject, {
                receptionistId,
                receptionistName,
                assignedEngineerId
            });

            return { success: true, recipients: recipientEmails.length };

        } catch (error) {
            console.error(`[OrgAdminEmailService] Error sending receptionist review notification:`, error.message);
            return { success: false, error: error.message };
        }
    }

    generateReceptionistReviewEmailHtml({ orgName, receptionistName, createdBy, formattedTime, reviewUrl }) {
        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
        .header h2 { margin: 0; font-size: 24px; }
        .header p { margin: 10px 0 0; opacity: 0.9; }
        .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
        .info-card { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .info-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
        .info-row:last-child { border-bottom: none; }
        .info-label { font-weight: 600; color: #6b7280; }
        .info-value { color: #111827; }
        .action-box { background: #ede9fe; border-left: 4px solid #8b5cf6; padding: 15px; margin: 20px 0; border-radius: 4px; }
        .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 12px; }
        .button { display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; font-weight: 600; font-size: 16px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>🤖 Receptionist Awaiting Review</h2>
            <p>A new AI receptionist needs your attention</p>
        </div>
        <div class="content">
            <p>A new AI receptionist has been submitted for prompt review and configuration.</p>
            
            <div class="info-card">
                <div class="info-row">
                    <span class="info-label">Receptionist Name</span>
                    <span class="info-value">${receptionistName}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Organization</span>
                    <span class="info-value">${orgName}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Created By</span>
                    <span class="info-value">${createdBy}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">Submitted At</span>
                    <span class="info-value">${formattedTime} ET</span>
                </div>
            </div>

            <div class="action-box">
                <strong>Action Required:</strong><br>
                Please review and configure the prompt for this receptionist. Once approved, it will be activated for the organization.
            </div>

            <center>
                <a href="${reviewUrl}" class="button">Review Receptionist</a>
            </center>
        </div>
        <div class="footer">
            <p>You're receiving this because you're a Prompt Engineer on Lojiq AI.</p>
        </div>
    </div>
</body>
</html>`;
    }

    generateReceptionistReviewEmailText({ orgName, receptionistName, createdBy, formattedTime, reviewUrl }) {
        return `Receptionist Awaiting Review

A new AI receptionist has been submitted for prompt review and configuration.

Receptionist Name: ${receptionistName}
Organization: ${orgName}
Created By: ${createdBy}
Submitted At: ${formattedTime} ET

Action Required:
Please review and configure the prompt for this receptionist. Once approved, it will be activated for the organization.

Review at: ${reviewUrl}

---
You're receiving this because you're a Prompt Engineer on Lojiq AI.`;
    }
}

const orgAdminEmailService = new OrgAdminEmailService();
export default orgAdminEmailService;
export { OrgAdminEmailService };

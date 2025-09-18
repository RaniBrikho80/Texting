import { createClient } from '@supabase/supabase-js';

/**
 * Email Service - Handles email notifications and templates
 * Currently focused on welcome emails and onboarding flows
 */
class EmailService {
    constructor() {
        // Initialize Supabase client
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
    }

    /**
     * Send welcome email to a new user
     * @param {Object} user - User object containing id, email, and metadata
     * @param {string} user.id - User ID
     * @param {string} user.email - User email
     * @param {string} user.first_name - User's first name
     * @param {string} user.last_name - User's last name
     * @returns {Promise<Object>} Result of the email sending operation
     */
    async sendWelcomeEmail(user) {
        try {
            console.log(`[EmailService] Sending welcome email to user ${user.id} (${user.email})`);

            // For now, we'll use a simple approach that leverages Supabase's built-in email templates
            // In production, you might want to use a service like SendGrid, Mailgun, or AWS SES

            const emailData = {
                to: user.email,
                subject: 'Welcome to LoJiQ.ai!',
                html: this.generateWelcomeEmailHtml(user),
                text: this.generateWelcomeEmailText(user)
            };

            // Log the email for now (in production, integrate with actual email service)
            console.log(`[EmailService] Welcome email prepared for ${user.email}:`, {
                subject: emailData.subject,
                to: emailData.to
            });

            // Store email log in database for tracking
            const { data: emailLog, error: logError } = await this.supabase
                .from('email_logs')
                .insert([
                    {
                        user_id: user.id,
                        email_type: 'welcome',
                        recipient_email: user.email,
                        subject: emailData.subject,
                        status: 'sent',
                        sent_at: new Date().toISOString(),
                        metadata: {
                            user_name: `${user.first_name} ${user.last_name}`.trim()
                        }
                    }
                ])
                .select()
                .single();

            if (logError) {
                console.error(`[EmailService] Error logging welcome email for user ${user.id}:`, logError);
                // Don't fail the entire operation if logging fails
            }

            // TODO: Replace with actual email service integration
            // For now, we'll simulate successful sending
            return {
                success: true,
                message: 'Welcome email sent successfully',
                email_log_id: emailLog?.id,
                simulated: true // Remove this when actual email service is integrated
            };

        } catch (error) {
            console.error(`[EmailService] Error sending welcome email to user ${user.id}:`, error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Send organization invitation email
     * @param {Object} params - Parameters for the invitation
     * @param {string} params.recipientEmail - Email of the person being invited
     * @param {string} params.inviterName - Name of the person sending the invitation
     * @param {string} params.organizationName - Name of the organization
     * @param {string} params.invitationToken - Token for accepting the invitation
     * @param {string} params.invitedBy - User ID of the inviter
     * @returns {Promise<Object>} Result of the email sending operation
     */
    async sendOrganizationInvitationEmail(params) {
        try {
            const { recipientEmail, inviterName, organizationName, invitationToken, invitedBy } = params;
            
            console.log(`[EmailService] Sending organization invitation email to ${recipientEmail} for organization ${organizationName}`);

            const emailData = {
                to: recipientEmail,
                subject: `You've been invited to join ${organizationName} on LoJiQ.ai`,
                html: this.generateInvitationEmailHtml(params),
                text: this.generateInvitationEmailText(params)
            };

            // Log the email
            console.log(`[EmailService] Organization invitation email prepared for ${recipientEmail}:`, {
                subject: emailData.subject,
                to: emailData.to,
                organization: organizationName
            });

            // Store email log in database
            const { data: emailLog, error: logError } = await this.supabase
                .from('email_logs')
                .insert([
                    {
                        user_id: invitedBy,
                        email_type: 'organization_invitation',
                        recipient_email: recipientEmail,
                        subject: emailData.subject,
                        status: 'sent',
                        sent_at: new Date().toISOString(),
                        metadata: {
                            organization_name: organizationName,
                            inviter_name: inviterName,
                            invitation_token: invitationToken
                        }
                    }
                ])
                .select()
                .single();

            if (logError) {
                console.error(`[EmailService] Error logging invitation email:`, logError);
            }

            return {
                success: true,
                message: 'Organization invitation email sent successfully',
                email_log_id: emailLog?.id,
                simulated: true
            };

        } catch (error) {
            console.error(`[EmailService] Error sending organization invitation email:`, error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Generate HTML content for welcome email
     * @param {Object} user - User object
     * @returns {string} HTML content
     */
    generateWelcomeEmailHtml(user) {
        const userName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'there';
        const loginUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/login`;
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/dashboard`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Welcome to LoJiQ.ai</title>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
                .button { display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
                .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 14px; color: #64748b; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>Welcome to LoJiQ.ai!</h1>
            </div>
            <div class="content">
                <h2>Hi ${userName}!</h2>
                <p>Welcome to LoJiQ.ai! We're excited to have you join our platform for intelligent voice communication solutions.</p>
                
                <p>Your account has been successfully created and is ready to use. Here's what you can do next:</p>
                
                <ul>
                    <li><strong>Complete your profile</strong> - Add more details to personalize your experience</li>
                    <li><strong>Join or create an organization</strong> - Connect with your team or start fresh</li>
                    <li><strong>Explore our features</strong> - Discover AI-powered voice capabilities</li>
                </ul>
                
                <div style="text-align: center;">
                    <a href="${dashboardUrl}" class="button">Get Started</a>
                </div>
                
                <p>If you need any help getting started, our support team is here to assist you. Simply reply to this email or contact us through the platform.</p>
                
                <p>Best regards,<br>The LoJiQ.ai Team</p>
            </div>
            <div class="footer">
                <p>If you didn't create this account, please ignore this email or contact our support team.</p>
                <p>© 2025 LoJiQ.ai. All rights reserved.</p>
            </div>
        </body>
        </html>
        `;
    }

    /**
     * Generate plain text content for welcome email
     * @param {Object} user - User object
     * @returns {string} Plain text content
     */
    generateWelcomeEmailText(user) {
        const userName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'there';
        const dashboardUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/dashboard`;

        return `
Welcome to LoJiQ.ai!

Hi ${userName}!

Welcome to LoJiQ.ai! We're excited to have you join our platform for intelligent voice communication solutions.

Your account has been successfully created and is ready to use. Here's what you can do next:

• Complete your profile - Add more details to personalize your experience
• Join or create an organization - Connect with your team or start fresh  
• Explore our features - Discover AI-powered voice capabilities

Get started here: ${dashboardUrl}

If you need any help getting started, our support team is here to assist you. Simply reply to this email or contact us through the platform.

Best regards,
The LoJiQ.ai Team

---
If you didn't create this account, please ignore this email or contact our support team.
© 2025 LoJiQ.ai. All rights reserved.
        `.trim();
    }

    /**
     * Generate HTML content for organization invitation email
     * @param {Object} params - Invitation parameters
     * @returns {string} HTML content
     */
    generateInvitationEmailHtml(params) {
        const { recipientEmail, inviterName, organizationName, invitationToken } = params;
        const acceptUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/accept-invitation?token=${invitationToken}`;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Organization Invitation - LoJiQ.ai</title>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                .content { background-color: #f8fafc; padding: 30px; border-radius: 0 0 8px 8px; }
                .button { display: inline-block; background-color: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
                .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 14px; color: #64748b; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>You're Invited!</h1>
            </div>
            <div class="content">
                <h2>Join ${organizationName} on LoJiQ.ai</h2>
                <p><strong>${inviterName}</strong> has invited you to join <strong>${organizationName}</strong> on LoJiQ.ai.</p>
                
                <p>LoJiQ.ai is an intelligent voice communication platform that helps teams manage calls, leads, and customer interactions more effectively.</p>
                
                <div style="text-align: center;">
                    <a href="${acceptUrl}" class="button">Accept Invitation</a>
                </div>
                
                <p>This invitation is specifically for <strong>${recipientEmail}</strong>. If you don't have a LoJiQ.ai account yet, one will be created for you when you accept this invitation.</p>
                
                <p>If you have any questions, feel free to reach out to ${inviterName} or our support team.</p>
                
                <p>Best regards,<br>The LoJiQ.ai Team</p>
            </div>
            <div class="footer">
                <p>If you didn't expect this invitation, you can safely ignore this email.</p>
                <p>© 2025 LoJiQ.ai. All rights reserved.</p>
            </div>
        </body>
        </html>
        `;
    }

    /**
     * Generate plain text content for organization invitation email
     * @param {Object} params - Invitation parameters
     * @returns {string} Plain text content
     */
    generateInvitationEmailText(params) {
        const { recipientEmail, inviterName, organizationName, invitationToken } = params;
        const acceptUrl = `${process.env.FRONTEND_URL || 'https://app.lojiq.ai'}/accept-invitation?token=${invitationToken}`;

        return `
You're Invited to Join ${organizationName} on LoJiQ.ai!

${inviterName} has invited you to join ${organizationName} on LoJiQ.ai.

LoJiQ.ai is an intelligent voice communication platform that helps teams manage calls, leads, and customer interactions more effectively.

Accept your invitation here: ${acceptUrl}

This invitation is specifically for ${recipientEmail}. If you don't have a LoJiQ.ai account yet, one will be created for you when you accept this invitation.

If you have any questions, feel free to reach out to ${inviterName} or our support team.

Best regards,
The LoJiQ.ai Team

---
If you didn't expect this invitation, you can safely ignore this email.
© 2025 LoJiQ.ai. All rights reserved.
        `.trim();
    }
}

export default EmailService;
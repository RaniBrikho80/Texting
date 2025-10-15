import sgMail from '@sendgrid/mail';
import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Initialize SendGrid
if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

// Initialize Twilio
let twilioClient = null;
if (process.env.TWILIO_MASTER_ACCOUNT_SID && process.env.TWILIO_MASTER_AUTH_TOKEN) {
  twilioClient = twilio(
    process.env.TWILIO_MASTER_ACCOUNT_SID,
    process.env.TWILIO_MASTER_AUTH_TOKEN
  );
}

/**
 * Send email notification for new support ticket
 */
export async function sendNewTicketEmailNotification(ticket, organizationId) {
  try {
    // Get support settings to check if notifications are enabled
    const { data: settings } = await supabaseServiceRole
      .from('support_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    // Get organization details
    const { data: org } = await supabaseServiceRole
      .from('organizations')
      .select('name')
      .eq('id', organizationId)
      .single();

    if (!settings?.email_notifications_enabled) {
      console.log('[SupportNotifications] Email notifications disabled for org:', organizationId);
      return;
    }

    const notificationEmails = settings.notification_emails || [];
    if (notificationEmails.length === 0) {
      console.log('[SupportNotifications] No notification emails configured for org:', organizationId);
      return;
    }

    const emailContent = {
      to: notificationEmails,
      from: {
        email: 'support@clearvoice.ai',
        name: 'ClearVoice Support System'
      },
      subject: `New Support Ticket: ${ticket.subject}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; }
            .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
            .ticket-info { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }
            .label { font-weight: 600; color: #667eea; margin-bottom: 5px; }
            .value { color: #333; margin-bottom: 15px; }
            .priority { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; }
            .priority-urgent { background: #fee2e2; color: #991b1b; }
            .priority-high { background: #fed7aa; color: #9a3412; }
            .priority-medium { background: #fef3c7; color: #92400e; }
            .priority-low { background: #d1fae5; color: #065f46; }
            .button { display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h2 style="margin: 0;">🎫 New Support Ticket</h2>
              <p style="margin: 10px 0 0;">You have a new customer support request</p>
            </div>
            <div class="content">
              <div class="ticket-info">
                <div class="label">Organization</div>
                <div class="value">${org?.name || 'Unknown'}</div>
                
                <div class="label">Customer</div>
                <div class="value">${ticket.user_name} (${ticket.user_email})</div>
                
                <div class="label">Subject</div>
                <div class="value">${ticket.subject}</div>
                
                <div class="label">Priority</div>
                <div class="value">
                  <span class="priority priority-${ticket.priority}">${ticket.priority.toUpperCase()}</span>
                </div>
                
                <div class="label">Category</div>
                <div class="value">${ticket.category}</div>
                
                <div class="label">Time</div>
                <div class="value">${new Date(ticket.created_at).toLocaleString()}</div>
              </div>
              
              <p>Click the button below to respond to this ticket:</p>
              <a href="${process.env.APP_BASE_URL}/staff-support" class="button">View & Respond</a>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
        New Support Ticket
        
        Organization: ${org?.name || 'Unknown'}
        Customer: ${ticket.user_name} (${ticket.user_email})
        Subject: ${ticket.subject}
        Priority: ${ticket.priority}
        Category: ${ticket.category}
        Time: ${new Date(ticket.created_at).toLocaleString()}
        
        View and respond at: ${process.env.APP_BASE_URL}/staff-support
      `
    };

    if (process.env.SENDGRID_API_KEY) {
      await sgMail.send(emailContent);
      console.log('[SupportNotifications] Email sent to:', notificationEmails);
    } else {
      console.log('[SupportNotifications] SendGrid not configured, skipping email');
    }

  } catch (error) {
    console.error('[SupportNotifications] Error sending email:', error);
  }
}

/**
 * Send SMS notification for new support ticket
 */
export async function sendNewTicketSMSNotification(ticket, organizationId) {
  try {
    // Get support settings
    const { data: settings } = await supabaseServiceRole
      .from('support_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    if (!settings?.sms_notifications_enabled) {
      console.log('[SupportNotifications] SMS notifications disabled for org:', organizationId);
      return;
    }

    const notificationPhones = settings.notification_phones || [];
    if (notificationPhones.length === 0) {
      console.log('[SupportNotifications] No notification phones configured for org:', organizationId);
      return;
    }

    // Get organization's Twilio phone number
    const { data: twilioConfig } = await supabaseServiceRole
      .from('twilio_configs')
      .select('twilio_phone_number')
      .eq('organization_id', organizationId)
      .single();

    const fromNumber = twilioConfig?.twilio_phone_number;
    const smsText = `🎫 New support ticket from ${ticket.user_name}: "${ticket.subject}". Priority: ${ticket.priority}. View at ${process.env.APP_BASE_URL}/staff-support`;

    if (twilioClient && fromNumber) {
      for (const phone of notificationPhones) {
        await twilioClient.messages.create({
          body: smsText,
          from: fromNumber,
          to: phone
        });
        console.log('[SupportNotifications] SMS sent to:', phone);
      }
    } else {
      console.log('[SupportNotifications] Twilio not configured or no from number, skipping SMS');
    }

  } catch (error) {
    console.error('[SupportNotifications] Error sending SMS:', error);
  }
}

/**
 * Send notification for new message in ticket
 */
export async function sendNewMessageNotification(message, ticket, organizationId) {
  try {
    // Get support settings
    const { data: settings } = await supabaseServiceRole
      .from('support_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    // Only notify if message is from customer (not staff or AI)
    if (message.sender_type !== 'user') {
      return;
    }

    // Send email notification
    if (settings?.email_notifications_enabled && settings.notification_emails?.length > 0) {
      const emailContent = {
        to: settings.notification_emails,
        from: {
          email: 'support@clearvoice.ai',
          name: 'ClearVoice Support System'
        },
        subject: `New Message: ${ticket.subject}`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; }
              .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
              .message-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #667eea; }
              .button { display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h2 style="margin: 0;">💬 New Message from ${message.sender_name}</h2>
                <p style="margin: 10px 0 0;">Ticket: ${ticket.subject}</p>
              </div>
              <div class="content">
                <div class="message-box">
                  <p><strong>From:</strong> ${message.sender_name} (${message.sender_email})</p>
                  <p><strong>Message:</strong></p>
                  <p>${message.message_text}</p>
                  <p style="color: #666; font-size: 12px; margin-top: 15px;">
                    ${new Date(message.created_at).toLocaleString()}
                  </p>
                </div>
                <a href="${process.env.APP_BASE_URL}/staff-support" class="button">Respond Now</a>
              </div>
            </div>
          </body>
          </html>
        `
      };

      if (process.env.SENDGRID_API_KEY) {
        await sgMail.send(emailContent);
        console.log('[SupportNotifications] New message email sent');
      }
    }

  } catch (error) {
    console.error('[SupportNotifications] Error sending message notification:', error);
  }
}

export default {
  sendNewTicketEmailNotification,
  sendNewTicketSMSNotification,
  sendNewMessageNotification
};

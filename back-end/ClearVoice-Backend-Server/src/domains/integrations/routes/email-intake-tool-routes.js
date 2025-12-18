/**
 * Email Intake Tool Routes
 * 
 * Webhook endpoint for Ultravox submitIntakeViaEmail tool.
 * Handles intake data submission and email sending.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import EmailIntakeService from '../services/EmailIntakeService.js';
import notificationService from '../../organizations/services/NotificationService.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Format intake data as Q&A email body
 */
function formatIntakeEmail(questions, answers, callerName, callerPhone, businessName) {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { 
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    });

    let emailBody = `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; color: white; border-radius: 8px 8px 0 0; }
        .content { padding: 20px; background: #f9f9f9; }
        .qa-item { background: white; padding: 15px; margin: 10px 0; border-radius: 6px; border-left: 4px solid #667eea; }
        .question { font-weight: bold; color: #555; margin-bottom: 5px; }
        .answer { color: #333; }
        .footer { padding: 15px; background: #eee; font-size: 12px; color: #666; border-radius: 0 0 8px 8px; }
        .caller-info { background: #e8f4fd; padding: 15px; border-radius: 6px; margin-bottom: 15px; }
    </style>
</head>
<body>
    <div class="header">
        <h2 style="margin: 0;">New Intake Submission</h2>
        <p style="margin: 5px 0 0 0; opacity: 0.9;">${businessName || 'AI Receptionist'}</p>
    </div>
    <div class="content">
        <div class="caller-info">
            <strong>Caller Information:</strong><br>
            Name: ${callerName || 'Not provided'}<br>
            Phone: ${callerPhone || 'Not provided'}<br>
            Date: ${dateStr}
        </div>
        
        <h3 style="color: #555; border-bottom: 2px solid #667eea; padding-bottom: 5px;">Collected Information</h3>
`;

    // Add Q&A items
    if (questions && questions.length > 0) {
        for (const q of questions) {
            const answer = answers[q.field_key] ?? 'Not provided';
            emailBody += `
        <div class="qa-item">
            <div class="question">${q.question_text}</div>
            <div class="answer">${answer}</div>
        </div>`;
        }
    } else {
        // If no questions defined, just list all answers
        for (const [key, value] of Object.entries(answers || {})) {
            emailBody += `
        <div class="qa-item">
            <div class="question">${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</div>
            <div class="answer">${value || 'Not provided'}</div>
        </div>`;
        }
    }

    emailBody += `
    </div>
    <div class="footer">
        This intake was collected by an AI Receptionist powered by lojiq AI.<br>
        Submitted at: ${dateStr}
    </div>
</body>
</html>`;

    return emailBody;
}

/**
 * Format subject line with variable substitution
 */
function formatSubject(template, callerName, businessName) {
    let subject = template || 'New Intake from {{caller_name}}';
    subject = subject.replace(/\{\{caller_name\}\}/g, callerName || 'Unknown Caller');
    subject = subject.replace(/\{\{business_name\}\}/g, businessName || 'AI Receptionist');
    subject = subject.replace(/\{\{date\}\}/g, new Date().toLocaleDateString());
    return subject;
}

/**
 * Process email sending asynchronously (non-blocking)
 */
async function sendEmailAsync(submissionId, recipientEmail, ccEmails, subject, htmlBody) {
    try {
        logInfo('EmailIntakeTool', `Sending email to: ${recipientEmail}`);

        const result = await notificationService.sendEmail(
            recipientEmail,
            subject,
            htmlBody.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), // Plain text version
            htmlBody, // HTML version
            ccEmails || []
        );

        if (result && result.success !== false) {
            await EmailIntakeService.updateSubmissionStatus(submissionId, 'sent');
            logInfo('EmailIntakeTool', `Email sent successfully for submission: ${submissionId}`);
        } else {
            throw new Error(result?.error || 'Email sending returned unsuccessful result');
        }
    } catch (error) {
        logError('EmailIntakeTool', `Failed to send email for submission ${submissionId}:`, error);
        await EmailIntakeService.updateSubmissionStatus(submissionId, 'failed', error.message);
    }
}

/**
 * POST /api/v1/email-intake/tools/submit
 * Ultravox tool endpoint - receives intake data and sends via email
 */
router.post('/submit', async (req, res) => {
    const startTime = Date.now();
    
    try {
        const { ultravoxCallId, intakeData } = req.body;

        logInfo('EmailIntakeTool', 'submit called:', {
            ultravoxCallId,
            intakeDataKeys: Object.keys(intakeData || {})
        });

        if (!ultravoxCallId || !intakeData) {
            return res.status(400).json({
                error: 'Missing required parameters',
                message: 'ultravoxCallId and intakeData are required'
            });
        }

        // Look up the call to find the receptionist
        const { data: callRecord, error: callError } = await supabaseServiceRole
            .from('calls')
            .select('id, call_sid, organization_id, from_number, metadata')
            .eq('ultravox_call_id', ultravoxCallId)
            .maybeSingle();

        if (callError || !callRecord) {
            logError('EmailIntakeTool', 'Call not found:', { ultravoxCallId, error: callError });
            return res.status(404).json({
                error: 'Call not found',
                message: 'Unable to find call record for this Ultravox call ID'
            });
        }

        const organizationId = callRecord.organization_id;
        const receptionistConfigId = callRecord.metadata?.receptionist_config_id;
        const callerPhone = callRecord.from_number;

        if (!receptionistConfigId) {
            logError('EmailIntakeTool', 'Receptionist config not found in call metadata');
            return res.status(400).json({
                error: 'Receptionist not identified',
                message: 'This call is not associated with a receptionist configuration'
            });
        }

        // Get the active email intake config
        const config = await EmailIntakeService.getActiveConfigForCall(receptionistConfigId);

        if (!config) {
            logWarn('EmailIntakeTool', 'No active email intake config for receptionist:', receptionistConfigId);
            return res.status(404).json({
                error: 'Email intake not configured',
                message: 'This receptionist does not have email intake configured or it has not been approved yet'
            });
        }

        // Get business name from receptionist config
        const { data: receptionistConfig } = await supabaseServiceRole
            .from('receptionist_configs')
            .select('business_name')
            .eq('id', receptionistConfigId)
            .single();

        const businessName = receptionistConfig?.business_name || 'Company';

        // Extract caller info from intakeData
        const callerName = intakeData.caller_name || intakeData.full_name || intakeData.name || null;

        // Check for duplicate submission
        const { data: existingSubmission } = await supabaseServiceRole
            .from('email_intake_submissions')
            .select('id')
            .eq('ultravox_call_id', ultravoxCallId)
            .eq('email_status', 'sent')
            .maybeSingle();

        if (existingSubmission) {
            logInfo('EmailIntakeTool', 'Duplicate submission detected:', ultravoxCallId);
            return res.json({
                success: true,
                message: 'Information already submitted. Thank you.',
                duplicate: true
            });
        }

        // Log the submission
        const submission = await EmailIntakeService.logSubmission(
            config.id,
            config.current_version?.id,
            callRecord.id,
            ultravoxCallId,
            organizationId,
            intakeData,
            callerPhone,
            callerName,
            config.recipient_email
        );

        // Format and send email asynchronously (non-blocking)
        const questions = config.current_version?.questions_json || [];
        const subject = formatSubject(config.email_subject_template, callerName, businessName);
        const htmlBody = formatIntakeEmail(questions, intakeData, callerName, callerPhone, businessName);

        // Use setImmediate to not block the response
        setImmediate(() => {
            sendEmailAsync(
                submission.id,
                config.recipient_email,
                config.cc_emails,
                subject,
                htmlBody
            );
        });

        const responseTime = Date.now() - startTime;
        logInfo('EmailIntakeTool', `Submission recorded in ${responseTime}ms, email sending queued`);

        // Return success immediately (non-blocking)
        res.json({
            success: true,
            message: `Information has been submitted and will be sent to ${businessName}. Thank you for providing this information.`,
            submissionId: submission.id
        });

    } catch (error) {
        logError('EmailIntakeTool', 'Error processing submission:', error);
        res.status(500).json({
            error: 'Submission failed',
            message: 'There was an issue submitting your information. Please try again.'
        });
    }
});

export default router;

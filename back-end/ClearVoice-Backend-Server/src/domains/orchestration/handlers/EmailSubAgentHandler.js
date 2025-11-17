import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import MasterAgentOrchestrator from '../services/MasterAgentOrchestrator.js';
import SubAgentFactory from '../services/SubAgentFactory.js';
import MemoryWriteBackService from '../services/MemoryWriteBackService.js';
import ContextIsolationEngine from '../services/ContextIsolationEngine.js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

// Email transporter configuration (using environment variables)
let emailTransporter = null;

function getEmailTransporter() {
  if (!emailTransporter) {
    emailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      }
    });
  }
  return emailTransporter;
}

/**
 * Email Channel Handler for Orchestrated AI Agents
 * Manages email conversations with dynamic prompt generation and memory streaming
 */
export default class EmailSubAgentHandler {
  
  /**
   * Handle incoming email for orchestrated agent
   */
  static async handleIncomingEmail({
    masterAgentId,
    fromEmail,
    toEmail,
    subject,
    emailBody,
    leadId = null,
    organizationId,
    metadata = {}
  }) {
    
    try {
      console.log('[EmailSubAgentHandler] Incoming email:', {
        masterAgentId,
        fromEmail,
        toEmail,
        subject,
        leadId,
        organizationId
      });
      
      // Resolve or create lead from email
      if (!leadId) {
        leadId = await MasterAgentOrchestrator.resolveLeadFromContact(
          organizationId,
          null,
          fromEmail
        );
      }
      
      if (!leadId) {
        throw new Error('Failed to resolve lead for conversation');
      }
      
      // Check if there's an existing active email conversation (email threads)
      let conversation = await this.getActiveConversation(masterAgentId, leadId, subject);
      
      // If no active conversation, spawn a new one
      if (!conversation) {
        conversation = await MasterAgentOrchestrator.spawnSubAgent({
          masterAgentId,
          leadId,
          channel: 'email',
          contactInfo: { email: fromEmail },
          metadata: {
            ...metadata,
            email_from: fromEmail,
            email_to: toEmail,
            email_subject: subject
          }
        });
        
        if (!conversation) {
          throw new Error('Failed to spawn conversation - rate limit or concurrency exceeded');
        }
      }
      
      // Get lead-scoped context
      const context = await ContextIsolationEngine.getLeadContext(
        masterAgentId,
        leadId
      );
      
      // Generate dynamic prompt with conversation history
      const prompt = await SubAgentFactory.generateSubAgentPrompt({
        masterAgentId,
        leadId,
        channel: 'email',
        conversationHistory: context.conversationHistory,
        memoryEvents: context.memoryEvents,
        leadProfile: context.leadProfile,
        currentMessage: emailBody,
        metadata: {
          subject,
          ...metadata
        }
      });
      
      // Generate AI response using OpenAI
      const response = await this.generateEmailResponse({
        prompt,
        emailBody,
        subject,
        context
      });
      
      // Stream key facts if any were detected
      await this.extractAndStreamKeyFacts({
        masterAgentId,
        conversationId: conversation.conversation_id,
        leadId,
        organizationId,
        emailExchange: {
          user: emailBody,
          assistant: response.body
        }
      });
      
      // Send email response
      await this.sendEmail({
        to: fromEmail,
        from: toEmail,
        subject: response.subject,
        body: response.body,
        conversationId: conversation.conversation_id
      });
      
      // Update conversation metadata
      await supabase
        .from('agent_conversations')
        .update({
          metadata: {
            ...conversation.metadata,
            last_email_at: new Date().toISOString(),
            email_count: (conversation.metadata?.email_count || 0) + 2 // user + assistant
          }
        })
        .eq('id', conversation.id);
      
      return {
        success: true,
        conversation,
        response,
        context
      };
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] handleIncomingEmail failed:', error);
      throw error;
    }
  }
  
  /**
   * Get active email conversation for lead (based on subject thread)
   */
  static async getActiveConversation(masterAgentId, leadId, subject) {
    // Normalize subject (remove "Re:", "Fwd:", etc.)
    const normalizedSubject = subject.replace(/^(Re|Fwd|RE|FW):\s*/i, '').trim();
    
    const { data, error } = await supabase
      .from('agent_conversations')
      .select('*')
      .eq('master_agent_id', masterAgentId)
      .eq('lead_id', leadId)
      .eq('channel', 'email')
      .eq('status', 'active')
      .order('started_at', { ascending: false })
      .limit(10); // Check last 10 conversations
    
    if (error) {
      throw error;
    }
    
    // Find conversation with matching subject
    if (data && data.length > 0) {
      const match = data.find(conv => {
        const convSubject = conv.metadata?.email_subject || '';
        const normalizedConvSubject = convSubject.replace(/^(Re|Fwd|RE|FW):\s*/i, '').trim();
        return normalizedConvSubject === normalizedSubject;
      });
      
      if (match) {
        return match;
      }
    }
    
    return null;
  }
  
  /**
   * Generate AI email response using OpenAI
   */
  static async generateEmailResponse({ prompt, emailBody, subject, context }) {
    try {
      // Check if OpenAI integration is set up
      const openaiKey = process.env.OPENAI_API_KEY;
      
      if (!openaiKey) {
        throw new Error('OpenAI API key not configured');
      }
      
      const { default: OpenAI } = await import('openai');
      const openai = new OpenAI({ apiKey: openaiKey });
      
      // Build system prompt for email generation
      const systemPrompt = `${prompt}\n\nWhen responding to emails:
- Use professional email formatting
- Include a greeting and signature
- Be clear, concise, and helpful
- Match the tone of the incoming email
- Keep responses focused and actionable`;
      
      const messages = [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: `Subject: ${subject}\n\n${emailBody}`
        }
      ];
      
      const completion = await openai.chat.completions.create({
        model: 'gpt-4',
        messages,
        temperature: 0.7,
        max_tokens: 800
      });
      
      const responseText = completion.choices[0].message.content;
      
      // Generate reply subject
      const replySubject = subject.startsWith('Re:') ? subject : `Re: ${subject}`;
      
      return {
        subject: replySubject,
        body: responseText
      };
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] generateEmailResponse failed:', error);
      throw error;
    }
  }
  
  /**
   * Extract and stream key facts from email exchange
   */
  static async extractAndStreamKeyFacts({
    masterAgentId,
    conversationId,
    leadId,
    organizationId,
    emailExchange
  }) {
    try {
      const userEmail = emailExchange.user.toLowerCase();
      
      // Detect preferences
      if (userEmail.includes('prefer') || userEmail.includes('would like') || userEmail.includes('interested in')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'email',
          eventType: 'preference',
          content: emailExchange.user.substring(0, 500),
          importanceScore: 0.7
        });
      }
      
      // Detect questions
      if (userEmail.includes('?')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'email',
          eventType: 'question',
          content: emailExchange.user.substring(0, 500),
          importanceScore: 0.6
        });
      }
      
      // Detect commitments
      if (userEmail.includes('will') || userEmail.includes('schedule') || userEmail.includes('meeting')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'email',
          eventType: 'commitment',
          content: emailExchange.user.substring(0, 500),
          importanceScore: 0.9
        });
      }
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] extractAndStreamKeyFacts failed:', error);
      // Don't throw - this is non-critical
    }
  }
  
  /**
   * Send email via configured SMTP
   */
  static async sendEmail({ to, from, subject, body, conversationId }) {
    try {
      const transporter = getEmailTransporter();
      
      const mailOptions = {
        from: from || process.env.SMTP_FROM_EMAIL,
        to,
        subject,
        text: body,
        html: body.replace(/\n/g, '<br>'),
        headers: {
          'X-Conversation-ID': conversationId
        }
      };
      
      const info = await transporter.sendMail(mailOptions);
      
      console.log('[EmailSubAgentHandler] Email sent:', info.messageId);
      
      return info;
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] sendEmail failed:', error);
      throw error;
    }
  }
  
  /**
   * End email conversation
   */
  static async endConversation({
    conversationId,
    masterAgentId,
    leadId,
    organizationId,
    reason = 'completed'
  }) {
    try {
      console.log('[EmailSubAgentHandler] Ending conversation:', conversationId);
      
      // Get conversation
      const { data: conversation, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('conversation_id', conversationId)
        .single();
      
      if (error || !conversation) {
        throw new Error('Conversation not found');
      }
      
      // Calculate duration
      const startedAt = new Date(conversation.started_at);
      const endedAt = new Date();
      const durationSeconds = Math.floor((endedAt - startedAt) / 1000);
      
      // End conversation atomically
      await MasterAgentOrchestrator.endConversation({
        conversationId,
        outcome: reason === 'completed' ? 'completed' : 'timeout',
        durationSeconds,
        metadata: {
          end_reason: reason,
          email_count: conversation.metadata?.email_count || 0
        }
      });
      
      // Write conversation summary
      await MemoryWriteBackService.writeConversationSummary({
        masterAgentId,
        conversationId,
        organizationId,
        leadId,
        channel: 'email',
        conversationTranscript: `Email conversation: ${conversation.metadata?.email_subject || 'No subject'}`,
        metadata: {
          duration: durationSeconds,
          endReason: reason
        }
      });
      
      console.log('[EmailSubAgentHandler] Conversation ended:', conversationId);
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] endConversation failed:', error);
      throw error;
    }
  }
  
  /**
   * Auto-close inactive email conversations
   */
  static async closeInactiveConversations(inactiveDays = 7) {
    try {
      const cutoffTime = new Date();
      cutoffTime.setDate(cutoffTime.getDate() - inactiveDays);
      
      const { data: staleConversations, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('channel', 'email')
        .eq('status', 'active')
        .lt('metadata->last_email_at', cutoffTime.toISOString());
      
      if (error) throw error;
      
      console.log('[EmailSubAgentHandler] Found', staleConversations?.length || 0, 'stale email conversations');
      
      if (staleConversations && staleConversations.length > 0) {
        for (const conversation of staleConversations) {
          await this.endConversation({
            conversationId: conversation.conversation_id,
            masterAgentId: conversation.master_agent_id,
            leadId: conversation.lead_id,
            organizationId: conversation.organization_id,
            reason: 'inactive'
          });
        }
      }
      
    } catch (error) {
      console.error('[EmailSubAgentHandler] closeInactiveConversations failed:', error);
    }
  }
}

/**
 * SMS Inactivity Monitor
 * Monitors SMS conversations and triggers summary generation after 5 minutes of inactivity
 */

import { createClient } from '@supabase/supabase-js';
import ConversationSummaryService from './ConversationSummaryService.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const INACTIVITY_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const CHECK_INTERVAL_MS = 60 * 1000; // Check every minute

export default class SMSInactivityMonitor {
  
  static monitorInterval = null;
  static activeConversations = new Map(); // conversationId -> lastActivityTimestamp
  static schemaReady = false;
  
  /**
   * Verify orchestration schema exists
   */
  static async verifySchema() {
    try {
      const { error } = await supabase
        .from('agent_conversations')
        .select('id')
        .limit(1);
      
      if (error) {
        if (error.code === '42P01') {
          console.log('[SMSInactivityMonitor] ⚠️  Schema not ready: agent_conversations table does not exist');
          console.log('[SMSInactivityMonitor] Please run database migrations in database_migrations/ folder');
          return false;
        }
        throw error;
      }
      
      return true;
    } catch (error) {
      console.error('[SMSInactivityMonitor] Schema verification failed:', error.message);
      return false;
    }
  }
  
  /**
   * Start monitoring SMS conversations
   */
  static async start() {
    if (this.monitorInterval) {
      console.log('[SMSInactivityMonitor] Already running');
      return;
    }
    
    console.log('[SMSInactivityMonitor] Starting monitor');
    
    // Verify schema exists before starting
    this.schemaReady = await this.verifySchema();
    
    if (!this.schemaReady) {
      console.log('[SMSInactivityMonitor] ⚠️  Monitor disabled - orchestration database schema not found');
      console.log('[SMSInactivityMonitor] The monitor will not run until migrations are applied');
      return;
    }
    
    console.log('[SMSInactivityMonitor] ✅ Schema verified - monitor enabled');
    
    // Initial check
    this.checkInactiveConversations();
    
    // Set up interval
    this.monitorInterval = setInterval(() => {
      this.checkInactiveConversations();
    }, CHECK_INTERVAL_MS);
  }
  
  /**
   * Stop monitoring
   */
  static stop() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
      console.log('[SMSInactivityMonitor] Stopped');
    }
  }
  
  /**
   * Register activity for a conversation
   */
  static registerActivity(conversationId) {
    this.activeConversations.set(conversationId, Date.now());
  }
  
  /**
   * Check for inactive SMS conversations and generate summaries
   */
  static async checkInactiveConversations() {
    // Skip if schema isn't ready
    if (!this.schemaReady) {
      return;
    }
    
    try {
      // Get all active SMS conversations
      const { data: activeConversations, error } = await supabase
        .from('agent_conversations')
        .select('conversation_id, started_at, metadata, lead_id')
        .eq('channel', 'sms')
        .eq('status', 'active')
        .order('started_at', { ascending: true });
      
      if (error) {
        // If table doesn't exist, disable monitor
        if (error.code === '42P01') {
          console.log('[SMSInactivityMonitor] Table no longer exists, disabling monitor');
          this.schemaReady = false;
          this.stop();
          return;
        }
        throw error;
      }
      
      const now = Date.now();
      const summariesToGenerate = [];
      
      for (const conversation of activeConversations) {
        const conversationId = conversation.conversation_id;
        
        // Check if we have recent activity tracked
        const lastActivity = this.activeConversations.get(conversationId);
        
        if (!lastActivity) {
          // First time seeing this conversation, check last message time
          const lastMessageTime = await this.getLastMessageTime(conversation.lead_id);
          
          if (!lastMessageTime) continue;
          
          const inactiveDuration = now - new Date(lastMessageTime).getTime();
          
          if (inactiveDuration >= INACTIVITY_THRESHOLD_MS) {
            // Check if we already generated a summary recently
            const alreadySummarized = conversation.metadata?.summary_generated_at;
            const lastSummaryTime = alreadySummarized 
              ? new Date(alreadySummarized).getTime()
              : 0;
            
            // Only generate if we haven't summarized since the last message
            if (lastMessageTime > alreadySummarized) {
              summariesToGenerate.push(conversationId);
            }
          } else {
            // Track this conversation
            this.activeConversations.set(conversationId, now);
          }
        } else {
          // Check tracked activity
          const inactiveDuration = now - lastActivity;
          
          if (inactiveDuration >= INACTIVITY_THRESHOLD_MS) {
            summariesToGenerate.push(conversationId);
            // Remove from tracking after generating summary
            this.activeConversations.delete(conversationId);
          }
        }
      }
      
      // Generate summaries
      if (summariesToGenerate.length > 0) {
        console.log('[SMSInactivityMonitor] Generating summaries for inactive conversations:', {
          count: summariesToGenerate.length,
          conversationIds: summariesToGenerate
        });
        
        for (const conversationId of summariesToGenerate) {
          try {
            await ConversationSummaryService.generateSummary(conversationId, 'sms', {
              trigger: 'inactivity'
            });
          } catch (error) {
            console.error('[SMSInactivityMonitor] Failed to generate summary:', {
              conversationId,
              error: error.message
            });
          }
        }
      }
      
      // Cleanup old tracked conversations (over 1 hour)
      const oneHourAgo = now - (60 * 60 * 1000);
      for (const [conversationId, lastActivity] of this.activeConversations.entries()) {
        if (lastActivity < oneHourAgo) {
          this.activeConversations.delete(conversationId);
        }
      }
      
    } catch (error) {
      console.error('[SMSInactivityMonitor] Check failed:', error);
    }
  }
  
  /**
   * Get last message timestamp for a lead
   */
  static async getLastMessageTime(leadId) {
    try {
      const { data: lastMessage, error } = await supabase
        .from('texting_messages')
        .select('created_at')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      
      if (error || !lastMessage) return null;
      
      return lastMessage.created_at;
      
    } catch (error) {
      return null;
    }
  }
}

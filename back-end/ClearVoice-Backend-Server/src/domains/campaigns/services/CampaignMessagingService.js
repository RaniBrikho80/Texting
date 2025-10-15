import { createClient } from '@supabase/supabase-js';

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

class CampaignMessagingService {
  /**
   * Get messages for a campaign
   * @param {string} campaignId - Campaign ID
   * @param {string} userId - User ID (for authorization check)
   * @param {string} since - Optional ISO timestamp to get messages since
   * @returns {Promise<Array>} Messages
   */
  async getMessages(campaignId, userId, since = null) {
    try {
      // First verify user has access to this campaign
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .select('organization_id, assigned_prompt_engineer_id, created_by')
        .eq('id', campaignId)
        .single();

      if (campaignError || !campaign) {
        throw new Error('Campaign not found');
      }

      // Check if user is authorized using three-tier pattern:
      // 1. Check if assigned prompt engineer
      // 2. Check system_role (master_admin/prompt_engineer)
      // 3. Check organization membership via user_roles table
      
      // Get user's system role
      const { data: user } = await supabase
        .from('users')
        .select('system_role')
        .eq('id', userId)
        .single();

      // Check 1: Assigned prompt engineer
      const isAssignedEngineer = userId === campaign.assigned_prompt_engineer_id;
      
      // Check 2: System role (master_admin or prompt_engineer)
      const hasSystemRole = user?.system_role === 'master_admin' || user?.system_role === 'prompt_engineer';
      
      // Check 3: Organization membership via user_roles table
      const { data: userRole } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', userId)
        .eq('organization_id', campaign.organization_id)
        .single();
      
      const hasOrgMembership = !!userRole;

      const isAuthorized = isAssignedEngineer || hasSystemRole || hasOrgMembership;

      if (!isAuthorized) {
        throw new Error('Unauthorized access to campaign messages');
      }

      // Build query
      let query = supabase
        .from('prompt_engineering_messages')
        .select(`
          *,
          sender:users!prompt_engineering_messages_sender_id_fkey(id, email, full_name),
          recipient:users!prompt_engineering_messages_recipient_id_fkey(id, email, full_name)
        `)
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: true });

      if (since) {
        query = query.gt('created_at', since);
      }

      const { data: messages, error } = await query;

      if (error) throw error;

      return messages || [];
    } catch (error) {
      console.error('Error fetching campaign messages:', error);
      throw error;
    }
  }

  /**
   * Send a message in a campaign
   * @param {string} campaignId - Campaign ID
   * @param {string} senderId - Sender user ID
   * @param {string} recipientId - Recipient user ID
   * @param {string} senderRole - Role of sender (customer, prompt_engineer, master_admin)
   * @param {string} body - Message body
   * @param {string} senderInterface - Interface that sent message (organization, prompt_engineer)
   * @returns {Promise<Object>} Created message
   */
  async sendMessage(campaignId, senderId, recipientId, senderRole, body, senderInterface) {
    try {
      // Verify campaign exists and get organization
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .select('organization_id, assigned_prompt_engineer_id, created_by')
        .eq('id', campaignId)
        .single();

      if (campaignError || !campaign) {
        throw new Error('Campaign not found');
      }

      // Validate sender has access
      // Check if sender is assigned prompt engineer first
      const isAssignedEngineer = senderId === campaign.assigned_prompt_engineer_id;
      
      // Get sender's system role
      const { data: sender } = await supabase
        .from('users')
        .select('system_role')
        .eq('id', senderId)
        .single();

      const isMasterAdmin = sender?.system_role === 'master_admin' || sender?.system_role === 'prompt_engineer';

      // Check if sender is organization member (only if not already authorized)
      let isOrgMember = false;
      if (!isAssignedEngineer && !isMasterAdmin) {
        const { data: userRole } = await supabase
          .from('user_roles')
          .select('organization_id')
          .eq('user_id', senderId)
          .eq('organization_id', campaign.organization_id)
          .single();
        
        isOrgMember = !!userRole;
      }

      const isAuthorized = isAssignedEngineer || isMasterAdmin || isOrgMember;

      if (!isAuthorized) {
        throw new Error('Unauthorized to send messages in this campaign');
      }

      // Validate body
      if (!body || body.trim().length === 0) {
        throw new Error('Message body cannot be empty');
      }

      if (body.length > 5000) {
        throw new Error('Message body too long (max 5000 characters)');
      }

      // Validate sender_interface
      if (!senderInterface || !['organization', 'prompt_engineer'].includes(senderInterface)) {
        throw new Error('Invalid sender_interface. Must be "organization" or "prompt_engineer"');
      }

      // Insert message
      const { data: message, error } = await supabase
        .from('prompt_engineering_messages')
        .insert({
          campaign_id: campaignId,
          entity_id: campaignId,
          entity_type: 'campaign',
          organization_id: campaign.organization_id,
          sender_id: senderId,
          sender_role: senderRole,
          sender_interface: senderInterface,
          recipient_id: recipientId,
          body: body.trim()
        })
        .select(`
          *,
          sender:users!prompt_engineering_messages_sender_id_fkey(id, email, full_name),
          recipient:users!prompt_engineering_messages_recipient_id_fkey(id, email, full_name)
        `)
        .single();

      if (error) throw error;

      return message;
    } catch (error) {
      console.error('Error sending campaign message:', error);
      throw error;
    }
  }

  /**
   * Mark messages as read
   * @param {string} campaignId - Campaign ID
   * @param {string} userId - User ID marking messages as read
   * @returns {Promise<Object>} Update result
   */
  async markAsRead(campaignId, userId) {
    try {
      // Update all unread messages where user is recipient
      const { data, error } = await supabase
        .from('prompt_engineering_messages')
        .update({ read_at: new Date().toISOString() })
        .eq('campaign_id', campaignId)
        .eq('recipient_id', userId)
        .is('read_at', null)
        .select();

      if (error) throw error;

      return {
        success: true,
        markedCount: data?.length || 0
      };
    } catch (error) {
      console.error('Error marking messages as read:', error);
      throw error;
    }
  }

  /**
   * Get unread message count for a user across all campaigns
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Unread counts by campaign
   */
  async getUnreadCounts(userId) {
    try {
      const { data, error } = await supabase
        .from('prompt_engineering_messages')
        .select('campaign_id')
        .eq('recipient_id', userId)
        .is('read_at', null);

      if (error) throw error;

      // Count by campaign
      const counts = {};
      (data || []).forEach(msg => {
        counts[msg.campaign_id] = (counts[msg.campaign_id] || 0) + 1;
      });

      return counts;
    } catch (error) {
      console.error('Error fetching unread counts:', error);
      throw error;
    }
  }

  /**
   * Get conversation participants for a campaign
   * @param {string} campaignId - Campaign ID
   * @returns {Promise<Object>} Customer and engineer info
   */
  async getConversationParticipants(campaignId) {
    try {
      const { data: campaign, error } = await supabase
        .from('campaigns')
        .select(`
          created_by,
          assigned_prompt_engineer_id,
          creator:users!campaigns_created_by_fkey(id, email, first_name, last_name),
          engineer:users!campaigns_assigned_prompt_engineer_id_fkey(id, email, first_name, last_name)
        `)
        .eq('id', campaignId)
        .single();

      if (error) throw error;

      return {
        customer: campaign.creator,
        engineer: campaign.engineer
      };
    } catch (error) {
      console.error('Error fetching conversation participants:', error);
      throw error;
    }
  }
}

export default new CampaignMessagingService();

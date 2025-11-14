import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class RecentActivityService {
    constructor() {
        try {
            this.supabase = createClient(
                process.env.SUPABASE_URL || 'https://dummy.supabase.co',
                process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-key',
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } catch (error) {
            console.warn('RecentActivityService: Failed to create Supabase client:', error.message);
            this.supabase = null;
        }
    }

    /**
     * Get recent activity feed for the analytics dashboard
     * @param {string} organizationId - Organization UUID
     * @param {Object} options - Query options
     * @param {number} options.limit - Maximum number of activities to return (default: 10)
     * @param {string} options.agentId - Optional agent ID filter
     * @param {number} options.hours - Lookback period in hours (default: 48)
     * @param {Array} options.activityTypes - Optional filter for activity types
     * @returns {Promise<Object>} Recent activity feed
     */
    async getRecentActivity(organizationId, options = {}) {
        try {
            const {
                limit = 10,
                agentId = null,
                hours = 48,
                activityTypes = null
            } = options;

            logDebug('RecentActivityService', `Getting recent activity for org ${organizationId}`, {
                limit,
                agentId,
                hours,
                activityTypes
            });

            if (!this.supabase) {
                logWarn('RecentActivityService', 'Supabase client not available - returning mock data');
                return this.getMockRecentActivity(limit);
            }

            // Calculate date range for lookback
            const lookbackDate = new Date(Date.now() - hours * 60 * 60 * 1000);

            // Aggregate activities from multiple sources
            const activities = [];

            // Get call activities
            const callActivities = await this.getCallActivities(organizationId, lookbackDate, agentId);
            activities.push(...callActivities);

            // Get voicemail activities
            const voicemailActivities = await this.getVoicemailActivities(organizationId, lookbackDate, agentId);
            activities.push(...voicemailActivities);

            // Get transfer activities (already included in call activities but we'll enhance them)
            const transferActivities = await this.getTransferActivities(organizationId, lookbackDate, agentId);
            activities.push(...transferActivities);

            // Sort by timestamp (newest first)
            const sortedActivities = activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            // Filter by activity types if specified
            let filteredActivities = sortedActivities;
            if (activityTypes && activityTypes.length > 0) {
                filteredActivities = sortedActivities.filter(activity => 
                    activityTypes.includes(activity.activity_type)
                );
            }

            // Apply limit
            const limitedActivities = filteredActivities.slice(0, limit);

            // Enhance activities with additional context
            const enhancedActivities = await this.enhanceActivities(limitedActivities, organizationId);

            return {
                success: true,
                activities: enhancedActivities,
                metadata: {
                    total_found: filteredActivities.length,
                    returned: enhancedActivities.length,
                    lookback_hours: hours,
                    agent_filter: agentId,
                    activity_type_filter: activityTypes,
                    generated_at: new Date().toISOString()
                }
            };

        } catch (error) {
            logError('RecentActivityService', 'Error getting recent activity:', error);
            throw error;
        }
    }

    /**
     * Get call-related activities
     * @private
     */
    async getCallActivities(organizationId, sinceDate, agentId = null) {
        try {
            let query = this.supabase
                .from('calls')
                .select(`
                    id, call_sid, ultravox_call_id, to_number, duration,
                    created_at, ended_at, status, answered_by, disposition,
                    transfer_status, transferred_at, transfer_number, transfer_notes,
                    campaign_id, campaign_success, campaign_confidence, campaign_reasoning,
                    phone_book_entry_used, phone_book_search_query, transcript
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', sinceDate.toISOString())
                .order('created_at', { ascending: false });

            // Filter by agent if specified
            if (agentId) {
                const { data: agent } = await this.supabase
                    .from('legacy_ai_agents')
                    .select('phone_number')
                    .eq('agent_id', agentId)
                    .eq('organization_id', organizationId)
                    .single();

                if (agent?.phone_number) {
                    query = query.eq('to_number', agent.phone_number);
                }
            }

            const { data: calls, error } = await query;

            if (error) throw error;

            const activities = [];

            for (const call of calls || []) {
                // Create call answered activity
                if (call.answered_by && call.answered_by !== 'machine' && call.status === 'completed') {
                    const callActivity = await this.createCallAnsweredActivity(call);
                    activities.push(callActivity);
                }

                // Create transfer activity if call was transferred
                if (call.transfer_status === 'completed' && call.transferred_at) {
                    const transferActivity = await this.createCallTransferredActivity(call);
                    activities.push(transferActivity);
                }

                // Create message taken activity for incomplete calls with notes
                if (call.status !== 'completed' && call.transfer_notes) {
                    const messageActivity = await this.createMessageTakenActivity(call);
                    activities.push(messageActivity);
                }

                // Create inquiry activity for completed campaign calls
                if (call.campaign_id && call.campaign_success !== null) {
                    const inquiryActivity = await this.createInquiryActivity(call);
                    activities.push(inquiryActivity);
                }
            }

            return activities;
        } catch (error) {
            logError('RecentActivityService', 'Error getting call activities:', error);
            return [];
        }
    }

    /**
     * Get voicemail-related activities
     * @private
     */
    async getVoicemailActivities(organizationId, sinceDate, agentId = null) {
        try {
            let query = this.supabase
                .from('voicemails')
                .select(`
                    id, caller_phone_number, caller_name, voicemail_number,
                    receptionist_agent_id, recording_duration, transcription,
                    transcription_confidence, status, priority, created_at,
                    listened_at, listened_by, metadata
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', sinceDate.toISOString())
                .order('created_at', { ascending: false });

            // Filter by agent if specified
            if (agentId) {
                query = query.eq('receptionist_agent_id', agentId);
            }

            const { data: voicemails, error } = await query;

            if (error) throw error;

            const activities = [];

            for (const voicemail of voicemails || []) {
                // Create voicemail received activity
                const voicemailActivity = await this.createVoicemailReceivedActivity(voicemail);
                activities.push(voicemailActivity);

                // Create voicemail processed activity if transcribed
                if (voicemail.transcription && voicemail.status === 'processed') {
                    const processedActivity = await this.createVoicemailProcessedActivity(voicemail);
                    activities.push(processedActivity);
                }
            }

            return activities;
        } catch (error) {
            logError('RecentActivityService', 'Error getting voicemail activities:', error);
            return [];
        }
    }

    /**
     * Get transfer-specific activities (separate from call transfers)
     * @private
     */
    async getTransferActivities(organizationId, sinceDate, agentId = null) {
        try {
            // Check if call_transfers table exists and get explicit transfer records
            const { data: transfers, error } = await this.supabase
                .from('call_transfers')
                .select(`
                    id, call_sid, from_number, to_number, transfer_type,
                    status, created_at, completed_at, notes, metadata
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', sinceDate.toISOString())
                .order('created_at', { ascending: false });

            if (error) {
                // call_transfers table might not exist, return empty array
                logWarn('RecentActivityService', 'call_transfers table not accessible:', error);
                return [];
            }

            const activities = [];

            for (const transfer of transfers || []) {
                const transferActivity = await this.createExplicitTransferActivity(transfer);
                activities.push(transferActivity);
            }

            return activities;
        } catch (error) {
            logWarn('RecentActivityService', 'Error getting transfer activities:', error);
            return [];
        }
    }

    /**
     * Create call answered activity
     * @private
     */
    async createCallAnsweredActivity(call) {
        const contactName = await this.extractContactName(call);
        const purpose = await this.extractCallPurpose(call);
        
        return {
            id: `call-answered-${call.id}`,
            activity_type: 'call_answered',
            timestamp: call.created_at,
            description: this.formatCallAnsweredDescription(contactName, purpose),
            details: {
                call_id: call.id,
                call_sid: call.call_sid,
                duration: call.duration,
                to_number: call.to_number,
                answered_by: call.answered_by,
                disposition: call.disposition,
                purpose: purpose,
                contact_name: contactName
            },
            duration: call.duration,
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(call.to_number)
            },
            icon: 'phone',
            status: call.status,
            priority: this.determinePriority(call, 'call_answered')
        };
    }

    /**
     * Create call transferred activity
     * @private
     */
    async createCallTransferredActivity(call) {
        const contactName = await this.extractContactName(call);
        const destination = await this.getTransferDestination(call);
        
        return {
            id: `call-transferred-${call.id}`,
            activity_type: 'call_transferred',
            timestamp: call.transferred_at || call.created_at,
            description: this.formatCallTransferredDescription(contactName, destination),
            details: {
                call_id: call.id,
                transfer_status: call.transfer_status,
                transfer_mode: call.transfer_mode,
                transfer_number: call.transfer_number,
                transfer_notes: call.transfer_notes,
                duration_before_transfer: this.calculateTransferDuration(call),
                contact_name: contactName,
                destination: destination
            },
            duration: this.calculateTransferDuration(call),
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(call.to_number)
            },
            icon: 'arrow-right',
            status: call.transfer_status,
            priority: this.determinePriority(call, 'call_transferred')
        };
    }

    /**
     * Create message taken activity
     * @private
     */
    async createMessageTakenActivity(call) {
        const contactName = await this.extractContactName(call);
        const hasCallbackRequest = this.detectCallbackRequest(call);
        
        return {
            id: `message-taken-${call.id}`,
            activity_type: 'message_taken',
            timestamp: call.created_at,
            description: this.formatMessageTakenDescription(contactName, hasCallbackRequest),
            details: {
                call_id: call.id,
                contact_name: contactName,
                message_notes: call.transfer_notes,
                callback_requested: hasCallbackRequest,
                call_duration: call.duration,
                disposition: call.disposition
            },
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(call.to_number)
            },
            icon: 'message-circle',
            status: 'message_taken',
            priority: hasCallbackRequest ? 'high' : 'medium'
        };
    }

    /**
     * Create inquiry activity
     * @private
     */
    async createInquiryActivity(call) {
        const contactName = await this.extractContactName(call);
        const inquiryTopic = await this.extractInquiryTopic(call);
        
        return {
            id: `inquiry-${call.id}`,
            activity_type: 'inquiry_answered',
            timestamp: call.created_at,
            description: this.formatInquiryDescription(contactName, inquiryTopic),
            details: {
                call_id: call.id,
                contact_name: contactName,
                inquiry_topic: inquiryTopic,
                campaign_success: call.campaign_success,
                campaign_confidence: call.campaign_confidence,
                campaign_reasoning: call.campaign_reasoning,
                duration: call.duration
            },
            duration: call.duration,
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(call.to_number)
            },
            icon: 'help-circle',
            status: call.campaign_success ? 'successful' : 'completed',
            priority: this.determinePriority(call, 'inquiry_answered')
        };
    }

    /**
     * Create voicemail received activity
     * @private
     */
    async createVoicemailReceivedActivity(voicemail) {
        const contactName = voicemail.caller_name || 'Unknown Caller';
        
        return {
            id: `voicemail-received-${voicemail.id}`,
            activity_type: 'voicemail_received',
            timestamp: voicemail.created_at,
            description: this.formatVoicemailReceivedDescription(contactName),
            details: {
                voicemail_id: voicemail.id,
                contact_name: contactName,
                caller_phone_number: voicemail.caller_phone_number,
                voicemail_number: voicemail.voicemail_number,
                recording_duration: voicemail.recording_duration,
                priority: voicemail.priority,
                status: voicemail.status
            },
            duration: voicemail.recording_duration,
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(voicemail.caller_phone_number)
            },
            icon: 'voicemail',
            status: voicemail.status,
            priority: voicemail.priority || 'medium'
        };
    }

    /**
     * Create voicemail processed activity
     * @private
     */
    async createVoicemailProcessedActivity(voicemail) {
        const contactName = voicemail.caller_name || 'Unknown Caller';
        
        return {
            id: `voicemail-processed-${voicemail.id}`,
            activity_type: 'voicemail_processed',
            timestamp: voicemail.updated_at || voicemail.created_at,
            description: this.formatVoicemailProcessedDescription(contactName),
            details: {
                voicemail_id: voicemail.id,
                contact_name: contactName,
                transcription_confidence: voicemail.transcription_confidence,
                processing_time: this.calculateProcessingTime(voicemail),
                transcription_length: voicemail.transcription?.length || 0
            },
            contact_info: {
                name: contactName,
                phone_number: this.formatPhoneNumber(voicemail.caller_phone_number)
            },
            icon: 'file-text',
            status: 'processed',
            priority: 'low'
        };
    }

    /**
     * Create explicit transfer activity
     * @private
     */
    async createExplicitTransferActivity(transfer) {
        return {
            id: `transfer-${transfer.id}`,
            activity_type: 'call_transferred',
            timestamp: transfer.created_at,
            description: this.formatExplicitTransferDescription(transfer),
            details: {
                transfer_id: transfer.id,
                call_sid: transfer.call_sid,
                from_number: transfer.from_number,
                to_number: transfer.to_number,
                transfer_type: transfer.transfer_type,
                status: transfer.status,
                notes: transfer.notes,
                completion_time: transfer.completed_at
            },
            contact_info: {
                phone_number: this.formatPhoneNumber(transfer.from_number)
            },
            icon: 'arrow-right',
            status: transfer.status,
            priority: 'medium'
        };
    }

    /**
     * Enhance activities with additional context and formatting
     * @private
     */
    async enhanceActivities(activities, organizationId) {
        return Promise.all(activities.map(async (activity) => {
            try {
                // Add agent information if available
                if (activity.details.to_number) {
                    const agentInfo = await this.getAgentInfoByPhoneNumber(
                        organizationId, 
                        activity.details.to_number
                    );
                    if (agentInfo) {
                        activity.agent_info = agentInfo;
                    }
                }

                // Add formatted timestamp
                activity.formatted_timestamp = this.formatTimestamp(activity.timestamp);
                activity.relative_time = this.getRelativeTime(activity.timestamp);

                // Add formatted duration if available
                if (activity.duration) {
                    activity.formatted_duration = this.formatDuration(activity.duration);
                }

                // Add activity-specific enhancements
                activity = await this.addActivitySpecificEnhancements(activity, organizationId);

                return activity;
            } catch (enhanceError) {
                logWarn('RecentActivityService', `Error enhancing activity ${activity.id}:`, enhanceError);
                return activity; // Return original activity if enhancement fails
            }
        }));
    }

    /**
     * Add activity-specific enhancements
     * @private
     */
    async addActivitySpecificEnhancements(activity, organizationId) {
        switch (activity.activity_type) {
            case 'call_answered':
                // Add campaign information if available
                if (activity.details.campaign_id) {
                    const campaignInfo = await this.getCampaignInfo(organizationId, activity.details.campaign_id);
                    activity.campaign_info = campaignInfo;
                }
                break;

            case 'call_transferred':
                // Add phone book entry information if used
                if (activity.details.phone_book_entry_used) {
                    const phoneBookInfo = await this.getPhoneBookEntryInfo(
                        organizationId, 
                        activity.details.phone_book_entry_used
                    );
                    activity.phone_book_info = phoneBookInfo;
                }
                break;

            case 'voicemail_received':
                // Add receptionist information
                if (activity.details.receptionist_agent_id) {
                    const receptionistInfo = await this.getAgentInfo(
                        organizationId, 
                        activity.details.receptionist_agent_id
                    );
                    activity.receptionist_info = receptionistInfo;
                }
                break;
        }

        return activity;
    }

    /**
     * Extract contact name from call data
     * @private
     */
    async extractContactName(call) {
        // Try to get name from lead data if available
        if (call.lead_id) {
            try {
                const { data: lead } = await this.supabase
                    .from('leads')
                    .select('full_name, first_name, last_name')
                    .eq('id', call.lead_id)
                    .single();

                if (lead) {
                    return lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || null;
                }
            } catch (error) {
                logWarn('RecentActivityService', 'Could not fetch lead name:', error);
            }
        }

        // Try to extract from transcript using AI analysis
        if (call.transcript) {
            const extractedName = this.extractNameFromTranscript(call.transcript);
            if (extractedName) {
                return extractedName;
            }
        }

        // Fallback to formatted phone number
        return this.formatPhoneNumberAsName(call.to_number);
    }

    /**
     * Extract call purpose from transcript and campaign data
     * @private
     */
    async extractCallPurpose(call) {
        // Use campaign reasoning if available
        if (call.campaign_reasoning) {
            return this.extractPurposeFromReasoning(call.campaign_reasoning);
        }

        // Extract from transcript
        if (call.transcript) {
            return this.extractPurposeFromTranscript(call.transcript);
        }

        // Use disposition as fallback
        if (call.disposition) {
            return this.formatDispositionAsPurpose(call.disposition);
        }

        return 'general inquiry';
    }

    /**
     * Extract inquiry topic from call data
     * @private
     */
    async extractInquiryTopic(call) {
        if (call.campaign_reasoning) {
            return this.extractTopicFromReasoning(call.campaign_reasoning);
        }

        if (call.transcript) {
            return this.extractTopicFromTranscript(call.transcript);
        }

        return 'general information';
    }

    /**
     * Get transfer destination information
     * @private
     */
    async getTransferDestination(call) {
        if (call.phone_book_entry_used) {
            try {
                const { data: phoneBookEntry } = await this.supabase
                    .from('phone_book_entries')
                    .select('name, department, title')
                    .eq('id', call.phone_book_entry_used)
                    .single();

                if (phoneBookEntry) {
                    return `${phoneBookEntry.name}${phoneBookEntry.title ? ` (${phoneBookEntry.title})` : ''}`;
                }
            } catch (error) {
                logWarn('RecentActivityService', 'Could not fetch phone book entry:', error);
            }
        }

        if (call.transfer_number) {
            return `${this.formatPhoneNumber(call.transfer_number)}`;
        }

        return 'specialist';
    }

    /**
     * Format call answered description
     * @private
     */
    formatCallAnsweredDescription(contactName, purpose) {
        const name = contactName || 'caller';
        const purposeText = purpose ? ` regarding ${purpose}` : '';
        return `Answered call from ${name}${purposeText}`;
    }

    /**
     * Format call transferred description
     * @private
     */
    formatCallTransferredDescription(contactName, destination) {
        const name = contactName || 'caller';
        return `Transferred ${name} to ${destination}`;
    }

    /**
     * Format message taken description
     * @private
     */
    formatMessageTakenDescription(contactName, hasCallbackRequest) {
        const name = contactName || 'caller';
        const callbackText = hasCallbackRequest ? ' - callback requested' : '';
        return `Took message for ${name}${callbackText}`;
    }

    /**
     * Format inquiry description
     * @private
     */
    formatInquiryDescription(contactName, topic) {
        const name = contactName || 'caller';
        return `Answered inquiry about ${topic} from ${name}`;
    }

    /**
     * Format voicemail received description
     * @private
     */
    formatVoicemailReceivedDescription(contactName) {
        return `Voicemail received from ${contactName}`;
    }

    /**
     * Format voicemail processed description
     * @private
     */
    formatVoicemailProcessedDescription(contactName) {
        return `Processed voicemail from ${contactName}`;
    }

    /**
     * Format explicit transfer description
     * @private
     */
    formatExplicitTransferDescription(transfer) {
        return `Call transferred from ${this.formatPhoneNumber(transfer.from_number)} to ${this.formatPhoneNumber(transfer.to_number)}`;
    }

    /**
     * Extract name from transcript using simple pattern matching
     * @private
     */
    extractNameFromTranscript(transcript) {
        if (!transcript) return null;

        // Look for common patterns: "My name is...", "This is...", "I'm..."
        const namePatterns = [
            /(?:my name is|this is|i'm|i am)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
            /(?:speaking with|talking to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i
        ];

        for (const pattern of namePatterns) {
            const match = transcript.match(pattern);
            if (match && match[1]) {
                return match[1].trim();
            }
        }

        return null;
    }

    /**
     * Extract purpose from transcript
     * @private
     */
    extractPurposeFromTranscript(transcript) {
        if (!transcript) return null;

        const purposeKeywords = {
            'loan application': ['loan', 'application', 'apply', 'financing'],
            'mortgage rates': ['mortgage', 'rate', 'interest', 'home loan'],
            'appointment scheduling': ['appointment', 'schedule', 'meeting', 'consultation'],
            'billing inquiry': ['bill', 'payment', 'charge', 'invoice'],
            'support request': ['help', 'support', 'problem', 'issue'],
            'general information': ['information', 'details', 'question', 'wondering']
        };

        const transcriptLower = transcript.toLowerCase();
        
        for (const [purpose, keywords] of Object.entries(purposeKeywords)) {
            if (keywords.some(keyword => transcriptLower.includes(keyword))) {
                return purpose;
            }
        }

        return 'general inquiry';
    }

    /**
     * Extract purpose from campaign reasoning
     * @private
     */
    extractPurposeFromReasoning(reasoning) {
        if (!reasoning) return null;
        
        // Extract key topic from reasoning text
        const topicMatch = reasoning.match(/(?:about|regarding|concerning)\s+([^.]+)/i);
        if (topicMatch) {
            return topicMatch[1].trim();
        }

        return reasoning.split('.')[0]; // First sentence as purpose
    }

    /**
     * Extract topic from transcript
     * @private
     */
    extractTopicFromTranscript(transcript) {
        if (!transcript) return null;

        const topicKeywords = {
            'mortgage rates': ['mortgage', 'rate', 'home loan', 'refinance'],
            'loan application': ['loan', 'application', 'financing', 'credit'],
            'insurance options': ['insurance', 'coverage', 'policy', 'premium'],
            'service availability': ['service', 'available', 'hours', 'location'],
            'pricing information': ['price', 'cost', 'fee', 'pricing'],
            'appointment scheduling': ['appointment', 'schedule', 'availability', 'booking']
        };

        const transcriptLower = transcript.toLowerCase();
        
        for (const [topic, keywords] of Object.entries(topicKeywords)) {
            if (keywords.some(keyword => transcriptLower.includes(keyword))) {
                return topic;
            }
        }

        return 'general information';
    }

    /**
     * Extract topic from campaign reasoning
     * @private
     */
    extractTopicFromReasoning(reasoning) {
        return this.extractPurposeFromReasoning(reasoning) || 'general information';
    }

    /**
     * Detect if callback was requested
     * @private
     */
    detectCallbackRequest(call) {
        if (!call.transfer_notes) return false;
        
        const callbackKeywords = ['callback', 'call back', 'return call', 'call me back'];
        const notesLower = call.transfer_notes.toLowerCase();
        
        return callbackKeywords.some(keyword => notesLower.includes(keyword));
    }

    /**
     * Calculate transfer duration (time before transfer)
     * @private
     */
    calculateTransferDuration(call) {
        if (call.transferred_at && call.created_at) {
            const transferTime = new Date(call.transferred_at);
            const startTime = new Date(call.created_at);
            return Math.round((transferTime - startTime) / 1000); // seconds
        }
        return null;
    }

    /**
     * Calculate voicemail processing time
     * @private
     */
    calculateProcessingTime(voicemail) {
        if (voicemail.updated_at && voicemail.created_at) {
            const processedTime = new Date(voicemail.updated_at);
            const receivedTime = new Date(voicemail.created_at);
            return Math.round((processedTime - receivedTime) / (1000 * 60)); // minutes
        }
        return null;
    }

    /**
     * Determine activity priority
     * @private
     */
    determinePriority(data, activityType) {
        switch (activityType) {
            case 'call_answered':
                if (data.campaign_success) return 'high';
                if (data.duration > 300) return 'medium'; // 5+ minutes
                return 'low';
                
            case 'call_transferred':
                return 'medium';
                
            case 'message_taken':
                return this.detectCallbackRequest(data) ? 'high' : 'medium';
                
            case 'inquiry_answered':
                if (data.campaign_confidence > 80) return 'high';
                return 'medium';
                
            default:
                return 'low';
        }
    }

    /**
     * Format disposition as purpose
     * @private
     */
    formatDispositionAsPurpose(disposition) {
        const dispositionMap = {
            'interested': 'product interest',
            'not_interested': 'general inquiry',
            'callback_requested': 'callback request',
            'information_request': 'information request',
            'appointment_scheduled': 'appointment scheduling',
            'transfer_requested': 'transfer request'
        };

        return dispositionMap[disposition] || disposition.replace(/_/g, ' ');
    }

    /**
     * Format phone number for display
     * @private
     */
    formatPhoneNumber(phoneNumber) {
        if (!phoneNumber) return 'Unknown Number';
        
        // Remove non-digits
        const digits = phoneNumber.replace(/\D/g, '');
        
        // Format US phone numbers
        if (digits.length === 11 && digits.startsWith('1')) {
            return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
        } else if (digits.length === 10) {
            return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
        }
        
        return phoneNumber;
    }

    /**
     * Format phone number as contact name fallback
     * @private
     */
    formatPhoneNumberAsName(phoneNumber) {
        const formatted = this.formatPhoneNumber(phoneNumber);
        return formatted !== 'Unknown Number' ? formatted : 'Unknown Caller';
    }

    /**
     * Format timestamp for display
     * @private
     */
    formatTimestamp(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleString('en-US', {
            month: 'numeric',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
        });
    }

    /**
     * Get relative time string
     * @private
     */
    getRelativeTime(timestamp) {
        const now = new Date();
        const activityTime = new Date(timestamp);
        const diffMs = now - activityTime;
        const diffMinutes = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMinutes / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMinutes < 1) return 'just now';
        if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
        if (diffDays < 7) return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
        
        return activityTime.toLocaleDateString();
    }

    /**
     * Format duration for display
     * @private
     */
    formatDuration(seconds) {
        if (!seconds || seconds < 0) return null;
        
        if (seconds < 60) {
            return `0:${seconds.toString().padStart(2, '0')}`;
        }
        
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }

    /**
     * Get agent information by phone number
     * @private
     */
    async getAgentInfoByPhoneNumber(organizationId, phoneNumber) {
        try {
            const { data: agent, error } = await this.supabase
                .from('legacy_ai_agents')
                .select('agent_id, agent_name, agent_type')
                .eq('organization_id', organizationId)
                .eq('phone_number', phoneNumber)
                .single();

            if (error || !agent) return null;

            return {
                agent_id: agent.agent_id,
                agent_name: agent.agent_name,
                agent_type: agent.agent_type
            };
        } catch (error) {
            return null;
        }
    }

    /**
     * Get agent information by ID
     * @private
     */
    async getAgentInfo(organizationId, agentId) {
        try {
            const { data: agent, error } = await this.supabase
                .from('legacy_ai_agents')
                .select('agent_id, agent_name, agent_type, phone_number')
                .eq('organization_id', organizationId)
                .eq('agent_id', agentId)
                .single();

            if (error || !agent) return null;

            return agent;
        } catch (error) {
            return null;
        }
    }

    /**
     * Get campaign information
     * @private
     */
    async getCampaignInfo(organizationId, campaignId) {
        try {
            const { data: campaign, error } = await this.supabase
                .from('campaigns')
                .select('id, name, description, status')
                .eq('organization_id', organizationId)
                .eq('id', campaignId)
                .single();

            if (error || !campaign) return null;

            return campaign;
        } catch (error) {
            return null;
        }
    }

    /**
     * Get phone book entry information
     * @private
     */
    async getPhoneBookEntryInfo(organizationId, entryId) {
        try {
            const { data: entry, error } = await this.supabase
                .from('phone_book_entries')
                .select('name, phone_number, department, title, email')
                .eq('organization_id', organizationId)
                .eq('id', entryId)
                .single();

            if (error || !entry) return null;

            return entry;
        } catch (error) {
            return null;
        }
    }

    /**
     * Get activity statistics for the organization
     * @param {string} organizationId - Organization UUID
     * @param {number} hours - Lookback period in hours (default: 24)
     * @returns {Promise<Object>} Activity statistics
     */
    async getActivityStats(organizationId, hours = 24) {
        try {
            const lookbackDate = new Date(Date.now() - hours * 60 * 60 * 1000);

            // Get all activities
            const activities = await this.getRecentActivity(organizationId, { 
                limit: 1000, // Large limit to get all activities for stats
                hours 
            });

            if (!activities.success) {
                throw new Error('Failed to get activities for stats');
            }

            // Calculate statistics
            const stats = this.calculateActivityStats(activities.activities);

            return {
                success: true,
                stats: stats,
                period_hours: hours,
                generated_at: new Date().toISOString()
            };

        } catch (error) {
            logError('RecentActivityService', 'Error getting activity stats:', error);
            throw error;
        }
    }

    /**
     * Calculate activity statistics
     * @private
     */
    calculateActivityStats(activities) {
        const stats = {
            total_activities: activities.length,
            by_type: {},
            by_priority: { high: 0, medium: 0, low: 0 },
            by_hour: {},
            most_active_agent: null,
            busiest_hour: null,
            avg_call_duration: 0,
            total_contacts: new Set()
        };

        // Initialize hourly stats
        for (let i = 0; i < 24; i++) {
            stats.by_hour[i] = 0;
        }

        let totalDuration = 0;
        let callCount = 0;
        const agentActivity = {};

        activities.forEach(activity => {
            // Count by type
            stats.by_type[activity.activity_type] = (stats.by_type[activity.activity_type] || 0) + 1;

            // Count by priority
            stats.by_priority[activity.priority] = (stats.by_priority[activity.priority] || 0) + 1;

            // Count by hour
            const hour = new Date(activity.timestamp).getHours();
            stats.by_hour[hour]++;

            // Track agent activity
            if (activity.agent_info?.agent_id) {
                const agentId = activity.agent_info.agent_id;
                agentActivity[agentId] = {
                    agent_name: activity.agent_info.agent_name,
                    count: (agentActivity[agentId]?.count || 0) + 1
                };
            }

            // Track contacts
            if (activity.contact_info?.phone_number) {
                stats.total_contacts.add(activity.contact_info.phone_number);
            }

            // Calculate duration stats
            if (activity.duration && activity.activity_type === 'call_answered') {
                totalDuration += activity.duration;
                callCount++;
            }
        });

        // Find most active agent
        if (Object.keys(agentActivity).length > 0) {
            const mostActiveAgentId = Object.keys(agentActivity).reduce((a, b) => 
                agentActivity[a].count > agentActivity[b].count ? a : b
            );
            stats.most_active_agent = {
                agent_id: mostActiveAgentId,
                agent_name: agentActivity[mostActiveAgentId].agent_name,
                activity_count: agentActivity[mostActiveAgentId].count
            };
        }

        // Find busiest hour
        const busiestHour = Object.keys(stats.by_hour).reduce((a, b) => 
            stats.by_hour[a] > stats.by_hour[b] ? a : b
        );
        stats.busiest_hour = {
            hour: parseInt(busiestHour),
            activity_count: stats.by_hour[busiestHour],
            formatted: this.formatHour(parseInt(busiestHour))
        };

        // Calculate averages
        stats.avg_call_duration = callCount > 0 ? Math.round(totalDuration / callCount) : 0;
        stats.unique_contacts = stats.total_contacts.size;
        delete stats.total_contacts; // Remove Set object

        return stats;
    }

    /**
     * Format hour for display
     * @private
     */
    formatHour(hour) {
        const period = hour < 12 ? 'AM' : 'PM';
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        return `${displayHour}:00 ${period}`;
    }

    /**
     * Get available activity types for filtering
     * @returns {Array} Available activity types with metadata
     */
    getAvailableActivityTypes() {
        return [
            {
                key: 'call_answered',
                label: 'Calls Answered',
                description: 'Calls successfully answered by AI agents',
                icon: 'phone',
                color: '#10B981'
            },
            {
                key: 'call_transferred',
                label: 'Calls Transferred',
                description: 'Calls transferred to specialists or departments',
                icon: 'arrow-right',
                color: '#3B82F6'
            },
            {
                key: 'message_taken',
                label: 'Messages Taken',
                description: 'Messages taken when transfers or callbacks needed',
                icon: 'message-circle',
                color: '#F59E0B'
            },
            {
                key: 'inquiry_answered',
                label: 'Inquiries Answered',
                description: 'General inquiries and questions answered',
                icon: 'help-circle',
                color: '#8B5CF6'
            },
            {
                key: 'voicemail_received',
                label: 'Voicemails Received',
                description: 'New voicemails received from callers',
                icon: 'voicemail',
                color: '#EF4444'
            },
            {
                key: 'voicemail_processed',
                label: 'Voicemails Processed',
                description: 'Voicemails transcribed and processed',
                icon: 'file-text',
                color: '#6B7280'
            }
        ];
    }

    /**
     * Get mock recent activity for testing/fallback
     * @private
     */
    getMockRecentActivity(limit = 10) {
        const mockActivities = [
            {
                id: 'mock-1',
                activity_type: 'call_answered',
                timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
                description: 'Answered call from John Smith regarding loan application',
                duration: 240,
                contact_info: { name: 'John Smith', phone_number: '(555) 123-4567' },
                icon: 'phone',
                status: 'completed',
                priority: 'high'
            },
            {
                id: 'mock-2',
                activity_type: 'call_transferred',
                timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
                description: 'Transferred caller to loan specialist Sarah Johnson',
                duration: 45,
                contact_info: { name: 'Michael Brown', phone_number: '(555) 987-6543' },
                icon: 'arrow-right',
                status: 'completed',
                priority: 'medium'
            },
            {
                id: 'mock-3',
                activity_type: 'message_taken',
                timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
                description: 'Took message for Emily Davis - callback requested',
                contact_info: { name: 'Emily Davis', phone_number: '(555) 456-7890' },
                icon: 'message-circle',
                status: 'message_taken',
                priority: 'high'
            },
            {
                id: 'mock-4',
                activity_type: 'inquiry_answered',
                timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
                description: 'Answered inquiry about mortgage rates from Robert Wilson',
                duration: 156,
                contact_info: { name: 'Robert Wilson', phone_number: '(555) 321-0987' },
                icon: 'help-circle',
                status: 'successful',
                priority: 'medium'
            },
            {
                id: 'mock-5',
                activity_type: 'voicemail_received',
                timestamp: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
                description: 'Voicemail received from Lisa Johnson',
                duration: 45,
                contact_info: { name: 'Lisa Johnson', phone_number: '(555) 654-3210' },
                icon: 'voicemail',
                status: 'new',
                priority: 'medium'
            }
        ];

        const activities = mockActivities.slice(0, limit).map(activity => ({
            ...activity,
            formatted_timestamp: this.formatTimestamp(activity.timestamp),
            relative_time: this.getRelativeTime(activity.timestamp),
            formatted_duration: activity.duration ? this.formatDuration(activity.duration) : null
        }));

        return {
            success: true,
            activities: activities,
            metadata: {
                total_found: activities.length,
                returned: activities.length,
                lookback_hours: 48,
                agent_filter: null,
                activity_type_filter: null,
                generated_at: new Date().toISOString(),
                mock_data: true
            }
        };
    }

    /**
     * Get activity summary for dashboard widgets
     * @param {string} organizationId - Organization UUID
     * @param {number} hours - Lookback period in hours (default: 24)
     * @returns {Promise<Object>} Activity summary
     */
    async getActivitySummary(organizationId, hours = 24) {
        try {
            const activities = await this.getRecentActivity(organizationId, { 
                limit: 1000, 
                hours 
            });

            if (!activities.success) {
                throw new Error('Failed to get activities for summary');
            }

            const summary = {
                total_activities: activities.activities.length,
                calls_answered: activities.activities.filter(a => a.activity_type === 'call_answered').length,
                calls_transferred: activities.activities.filter(a => a.activity_type === 'call_transferred').length,
                messages_taken: activities.activities.filter(a => a.activity_type === 'message_taken').length,
                inquiries_answered: activities.activities.filter(a => a.activity_type === 'inquiry_answered').length,
                voicemails_received: activities.activities.filter(a => a.activity_type === 'voicemail_received').length,
                high_priority_activities: activities.activities.filter(a => a.priority === 'high').length,
                avg_call_duration: this.calculateAverageCallDuration(activities.activities),
                busiest_hour: this.findBusiestHour(activities.activities),
                most_active_contact_type: this.findMostActiveContactType(activities.activities)
            };

            return {
                success: true,
                summary: summary,
                period_hours: hours,
                generated_at: new Date().toISOString()
            };

        } catch (error) {
            logError('RecentActivityService', 'Error getting activity summary:', error);
            throw error;
        }
    }

    /**
     * Calculate average call duration from activities
     * @private
     */
    calculateAverageCallDuration(activities) {
        const callActivities = activities.filter(a => 
            a.activity_type === 'call_answered' && a.duration
        );
        
        if (callActivities.length === 0) return 0;
        
        const totalDuration = callActivities.reduce((sum, a) => sum + a.duration, 0);
        return Math.round(totalDuration / callActivities.length);
    }

    /**
     * Find busiest hour from activities
     * @private
     */
    findBusiestHour(activities) {
        const hourCounts = {};
        
        activities.forEach(activity => {
            const hour = new Date(activity.timestamp).getHours();
            hourCounts[hour] = (hourCounts[hour] || 0) + 1;
        });

        if (Object.keys(hourCounts).length === 0) return null;

        const busiestHour = Object.keys(hourCounts).reduce((a, b) => 
            hourCounts[a] > hourCounts[b] ? a : b
        );

        return {
            hour: parseInt(busiestHour),
            activity_count: hourCounts[busiestHour],
            formatted: this.formatHour(parseInt(busiestHour))
        };
    }

    /**
     * Find most active contact type
     * @private
     */
    findMostActiveContactType(activities) {
        const typeCounts = {};
        
        activities.forEach(activity => {
            typeCounts[activity.activity_type] = (typeCounts[activity.activity_type] || 0) + 1;
        });

        if (Object.keys(typeCounts).length === 0) return null;

        const mostActiveType = Object.keys(typeCounts).reduce((a, b) => 
            typeCounts[a] > typeCounts[b] ? a : b
        );

        const typeInfo = this.getAvailableActivityTypes().find(t => t.key === mostActiveType);

        return {
            activity_type: mostActiveType,
            count: typeCounts[mostActiveType],
            label: typeInfo?.label || mostActiveType,
            percentage: Math.round((typeCounts[mostActiveType] / activities.length) * 100)
        };
    }
}

export default RecentActivityService;
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn, logImportant } from '../../../shared/logger.js';
import { v4 as uuidv4 } from 'uuid';
import twilio from 'twilio';
import { organizationAlertService } from '../../notifications/services/OrganizationAlertService.js';

/**
 * Smart Transfer Service - Adds call screening capability to transfers
 * Allows AI to ask recipients if they want to accept calls before connecting
 */
class SmartTransferService {
    constructor() {
        // Initialize Supabase client
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        // Initialize Supabase client with service role key for backend operations
        this.supabase = createClient(
            supabaseUrl,
            serviceRoleKey,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        // Cache for active screenings
        this.activeScreenings = new Map();
        
        // Default screening timeout (30 seconds)
        this.screeningTimeout = 30000;
        
        // Emergency keywords that bypass screening
        this.defaultEmergencyKeywords = [
            'emergency', 'urgent', '911', 'police', 'fire', 'ambulance',
            'medical', 'hospital', 'accident', 'crisis', 'help'
        ];
    }

    /**
     * Initiate a transfer with screening
     * @param {Object} callData - Original call data
     * @param {string} targetNumber - Number to transfer to
     * @param {Object} config - Transfer configuration
     * @returns {Promise<Object>} Transfer result
     */
    async initiateScreenedTransfer(callData, targetNumber, config = {}) {
        const transferId = uuidv4();
        const startTime = new Date();

        try {
            logInfo('SmartTransferService', `Initiating screened transfer ${transferId}`, {
                originalCallId: callData.callId,
                targetNumber: targetNumber,
                organizationId: callData.organizationId
            });

            // Check if screening should be bypassed
            const shouldBypass = await this.shouldBypassScreening(callData.transferReason, config);
            
            if (shouldBypass) {
                logImportant('SmartTransferService', `Bypassing screening for emergency transfer ${transferId}`);
                
                // Log bypass activity
                await this.logTransferActivity({
                    transfer_id: transferId,
                    call_id: callData.callId,
                    organization_id: callData.organizationId,
                    from_number: callData.fromNumber,
                    to_number: targetNumber,
                    transfer_reason: callData.transferReason,
                    screening_bypassed: true,
                    bypass_reason: 'emergency_keyword_detected'
                }, 'bypassed');

                // Return bypass result to allow direct transfer
                return {
                    success: true,
                    transferId,
                    bypassScreening: true,
                    reason: 'emergency_transfer'
                };
            }

            // Store screening session
            this.activeScreenings.set(transferId, {
                originalCall: callData,
                targetNumber,
                config,
                status: 'initiating',
                startTime
            });

            // Initiate screening call to recipient
            const screeningResult = await this.performCallScreening(
                { targetNumber, transferId },
                {
                    callerName: callData.callerName || 'Unknown Caller',
                    callerNumber: callData.fromNumber,
                    businessName: config.businessName || 'our office'
                },
                callData.transferReason || 'General inquiry'
            );

            if (screeningResult.accepted) {
                // Complete the transfer
                return await this.completeTransfer(callData, screeningResult.recipientCall);
            } else {
                // Handle rejection
                return await this.rejectTransfer(callData, screeningResult.rejectionReason);
            }

        } catch (error) {
            logError('SmartTransferService', `Failed to initiate screened transfer ${transferId}`, error);
            
            // Log failed activity
            await this.logTransferActivity({
                transfer_id: transferId,
                call_id: callData.callId,
                organization_id: callData.organizationId,
                from_number: callData.fromNumber,
                to_number: targetNumber,
                error_message: error.message
            }, 'failed');

            throw error;
        } finally {
            // Clean up screening session
            this.activeScreenings.delete(transferId);
        }
    }

    /**
     * Perform call screening with the recipient
     * @param {Object} recipientCall - Recipient call details
     * @param {Object} callerInfo - Information about the caller
     * @param {string} transferReason - Reason for transfer
     * @returns {Promise<Object>} Screening result
     */
    async performCallScreening(recipientCall, callerInfo, transferReason) {
        const screeningId = uuidv4();
        
        try {
            logDebug('SmartTransferService', `Starting call screening ${screeningId}`, {
                targetNumber: recipientCall.targetNumber,
                transferId: recipientCall.transferId
            });

            // Build screening message
            const screeningMessage = await this.buildScreeningMessage(callerInfo, transferReason, {
                formality: recipientCall.config?.formality || 'professional'
            });

            // Create screening prompt for the AI
            const screeningPrompt = {
                type: 'screening',
                message: screeningMessage,
                expectedResponse: 'yes_no',
                timeout: this.screeningTimeout
            };

            // Log screening attempt
            await this.supabase
                .from('smart_transfer_logs')
                .insert({
                    call_id: recipientCall.transferId,
                    from_number: callerInfo.callerNumber,
                    to_number: recipientCall.targetNumber,
                    screening_result: {
                        status: 'screening_initiated',
                        screening_message: screeningMessage,
                        timestamp: new Date().toISOString()
                    },
                    transfer_status: 'pending'
                });

            // Simulate screening response (in production, this would interact with the AI system)
            // This is where the actual call to the recipient would happen
            const screeningResponse = await this.simulateScreeningCall(
                recipientCall.targetNumber,
                screeningPrompt
            );

            // Update screening result
            await this.supabase
                .from('smart_transfer_logs')
                .update({
                    screening_result: {
                        status: 'screening_completed',
                        accepted: screeningResponse.accepted,
                        response: screeningResponse.response,
                        duration: screeningResponse.duration,
                        timestamp: new Date().toISOString()
                    }
                })
                .eq('call_id', recipientCall.transferId);

            return {
                accepted: screeningResponse.accepted,
                recipientCall: {
                    ...recipientCall,
                    screeningResponse: screeningResponse.response
                },
                rejectionReason: screeningResponse.rejectionReason || 'Recipient declined the call'
            };

        } catch (error) {
            logError('SmartTransferService', `Screening failed for ${screeningId}`, error);
            throw error;
        }
    }

    /**
     * Complete the transfer after successful screening
     * @param {Object} originalCall - Original call data
     * @param {Object} recipientCall - Recipient call data
     * @returns {Promise<Object>} Transfer completion result
     */
    async completeTransfer(originalCall, recipientCall) {
        try {
            logInfo('SmartTransferService', 'Completing screened transfer', {
                originalCallId: originalCall.callId,
                recipientNumber: recipientCall.targetNumber
            });

            // Log successful transfer
            await this.logTransferActivity({
                transfer_id: recipientCall.transferId,
                call_id: originalCall.callId,
                organization_id: originalCall.organizationId,
                from_number: originalCall.fromNumber,
                to_number: recipientCall.targetNumber,
                transfer_type: 'screened',
                screening_accepted: true,
                screening_response: recipientCall.screeningResponse,
                connected_at: new Date().toISOString()
            }, 'completed');

            // Update smart transfer log
            await this.supabase
                .from('smart_transfer_logs')
                .update({
                    transfer_status: 'completed'
                })
                .eq('call_id', recipientCall.transferId);

            // === TRIGGER CALL TRANSFER ALERT ===
            try {
                await organizationAlertService.sendAlert(originalCall.organizationId, 'call_transfer', {
                    callerName: originalCall.callerName || 'Unknown Caller',
                    callerNumber: originalCall.fromNumber,
                    transferTarget: recipientCall.targetNumber,
                    transferReason: originalCall.transferReason || 'General inquiry',
                    transferId: recipientCall.transferId
                });
            } catch (alertError) {
                logWarn('SmartTransferService', `Failed to send call transfer alert: ${alertError.message}`);
            }

            return {
                success: true,
                transferId: recipientCall.transferId,
                message: 'Transfer completed successfully after screening',
                connectedTo: recipientCall.targetNumber
            };

        } catch (error) {
            logError('SmartTransferService', 'Failed to complete transfer', error);
            throw error;
        }
    }

    /**
     * Handle transfer rejection
     * @param {Object} originalCall - Original call data
     * @param {string} rejectionReason - Reason for rejection
     * @returns {Promise<Object>} Rejection result
     */
    async rejectTransfer(originalCall, rejectionReason) {
        try {
            logInfo('SmartTransferService', 'Transfer rejected by recipient', {
                originalCallId: originalCall.callId,
                reason: rejectionReason
            });

            // Log rejected transfer
            await this.logTransferActivity({
                call_id: originalCall.callId,
                organization_id: originalCall.organizationId,
                from_number: originalCall.fromNumber,
                transfer_type: 'screened',
                screening_accepted: false,
                rejection_reason: rejectionReason,
                rejected_at: new Date().toISOString()
            }, 'rejected');

            // Build rejection message for the caller
            const rejectionMessage = this.buildRejectionMessage(rejectionReason, originalCall);

            return {
                success: false,
                transferRejected: true,
                message: rejectionMessage,
                alternativeAction: 'voicemail' // Or other configured action
            };

        } catch (error) {
            logError('SmartTransferService', 'Failed to handle transfer rejection', error);
            throw error;
        }
    }

    /**
     * Log transfer activity to the call_transfers table (single source of truth)
     * @param {Object} transferData - Transfer data to log
     * @param {string} status - Transfer status
     * @returns {Promise<void>}
     */
    async logTransferActivity(transferData, status) {
        try {
            const logEntry = {
                id: uuidv4(),
                ...transferData,
                transfer_status: status,
                created_at: new Date().toISOString(),
                metadata: {
                    service: 'SmartTransferService',
                    version: '1.0',
                    ...transferData.metadata
                }
            };

            await this.supabase
                .from('call_transfers')
                .insert(logEntry);

            logDebug('SmartTransferService', `Logged transfer activity: ${status}`, {
                transferId: transferData.transfer_id,
                callId: transferData.call_id
            });

        } catch (error) {
            logError('SmartTransferService', 'Failed to log transfer activity', error);
            // Don't throw - logging failure shouldn't break the transfer
        }
    }

    /**
     * Build screening message based on caller info and configuration
     * @param {Object} callerInfo - Information about the caller
     * @param {string} transferReason - Reason for transfer
     * @param {Object} config - Configuration options
     * @returns {Promise<string>} Screening message
     */
    async buildScreeningMessage(callerInfo, transferReason, config = {}) {
        const formality = config.formality || 'professional';
        const businessName = callerInfo.businessName || 'our office';
        
        // Get receptionist config if available
        let receptionistConfig = null;
        if (config.agentId) {
            const { data } = await this.supabase
                .from('receptionist_configs')
                .select('*')
                .eq('agent_id', config.agentId)
                .single();
            
            receptionistConfig = data;
        }

        let message;
        
        if (formality === 'formal' || (receptionistConfig?.formality_level >= 8)) {
            message = `Good ${this.getTimeOfDay()}. This is an automated screening service from ${businessName}. ` +
                     `We have ${callerInfo.callerName} on the line calling from ${callerInfo.callerNumber}. ` +
                     `The purpose of their call is: ${transferReason}. ` +
                     `Would you like to accept this call? Please say 'yes' to accept or 'no' to decline.`;
        } else if (formality === 'casual' || (receptionistConfig?.formality_level <= 3)) {
            message = `Hi! ${callerInfo.callerName} is trying to reach you from ${businessName}. ` +
                     `They're calling about: ${transferReason}. ` +
                     `Want to take the call? Just say 'yes' or 'no'.`;
        } else {
            // Default professional tone
            message = `Hello, this is ${businessName}. ` +
                     `I have ${callerInfo.callerName} on the line for you. ` +
                     `They're calling regarding: ${transferReason}. ` +
                     `Would you like to accept this call? Please say 'yes' or 'no'.`;
        }

        return message;
    }

    /**
     * Check if screening should be bypassed (e.g., for emergencies)
     * @param {string} transferReason - Reason for transfer
     * @param {Object} config - Configuration
     * @returns {Promise<boolean>} Whether to bypass screening
     */
    async shouldBypassScreening(transferReason, config = {}) {
        // Check if emergency bypass is disabled
        if (config.disableEmergencyBypass) {
            return false;
        }

        // Get emergency keywords from config or use defaults
        const emergencyKeywords = config.emergencyKeywords || this.defaultEmergencyKeywords;
        
        // Check if transfer reason contains emergency keywords
        if (transferReason) {
            const reasonLower = transferReason.toLowerCase();
            for (const keyword of emergencyKeywords) {
                if (reasonLower.includes(keyword.toLowerCase())) {
                    logWarn('SmartTransferService', `Emergency keyword detected: ${keyword}`);
                    return true;
                }
            }
        }

        // Check for emergency flag in config
        if (config.isEmergency === true) {
            return true;
        }

        return false;
    }

    /**
     * Build rejection message for the caller
     * @param {string} rejectionReason - Reason for rejection
     * @param {Object} originalCall - Original call data
     * @returns {string} Rejection message
     */
    buildRejectionMessage(rejectionReason, originalCall) {
        const baseMessage = "I apologize, but the person you're trying to reach is unable to take your call at this time.";
        
        // Customize based on rejection reason
        if (rejectionReason.includes('busy')) {
            return `${baseMessage} They appear to be busy. Would you like to leave a voicemail?`;
        } else if (rejectionReason.includes('unavailable')) {
            return `${baseMessage} They're currently unavailable. Would you like me to take a message?`;
        } else {
            return `${baseMessage} Would you like to leave a voicemail or try again later?`;
        }
    }

    /**
     * Get time of day for greetings
     * @returns {string} Time of day
     */
    getTimeOfDay() {
        const hour = new Date().getHours();
        if (hour < 12) return 'morning';
        if (hour < 17) return 'afternoon';
        return 'evening';
    }

    /**
     * Simulate screening call (placeholder for actual implementation)
     * @param {string} targetNumber - Number to call
     * @param {Object} screeningPrompt - Screening prompt
     * @returns {Promise<Object>} Simulated response
     */
    async simulateScreeningCall(targetNumber, screeningPrompt) {
        // In production, this would:
        // 1. Place actual call to targetNumber
        // 2. Play screening message
        // 3. Listen for response
        // 4. Process voice response with AI
        
        logDebug('SmartTransferService', 'Simulating screening call', {
            targetNumber,
            prompt: screeningPrompt.message
        });

        // Simulate a delay for the call
        await new Promise(resolve => setTimeout(resolve, 2000));

        // For now, return a simulated response
        // In production, this would be replaced with actual call handling
        return {
            accepted: Math.random() > 0.3, // 70% acceptance rate for simulation
            response: 'yes',
            duration: 8.5,
            rejectionReason: 'Recipient is in a meeting'
        };
    }
}

// Export singleton instance
export default new SmartTransferService();
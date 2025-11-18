import { createClient } from "@supabase/supabase-js";
import { logInfo, logError, logDebug } from "../../../shared/logger.js";
import twilioMessagingService from "../../texting/services/TwilioMessagingService.js";

import { createUltravoxCall } from "../../telephony/services/ultravox.js";

export class PortalCommunicationsService {
  constructor() {
    this.twilioMessaging = twilioMessagingService;
  }

  _getSupabaseClient(userToken) {
    return createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      {
        global: {
          headers: {
            Authorization: `Bearer ${userToken}`,
          },
        },
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  }

  async getClientCommunications(clientId, userToken) {
    try {
      logDebug(
        "PortalCommunicationsService",
        `Getting communications for client ${clientId}`,
      );

      const supabase = this._getSupabaseClient(userToken);

      const { data: client, error: clientError } = await supabase
        .from("lojiq_clients")
        .select("phone, organization_id")
        .eq("id", clientId)
        .single();

      if (clientError || !client) {
        throw new Error("Client not found or access denied");
      }

      if (!client.phone) {
        return [];
      }

      const formattedPhone = this._formatPhoneNumber(client.phone);
      const communications = [];

      const supabaseService = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        },
      );

      const { data: calls, error: callsError } = await supabaseService
        .from("calls")
        .select("*")
        .or(`to_number.eq.${formattedPhone},from_number.eq.${formattedPhone}`)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!callsError && calls) {
        calls.forEach((call) => {
          const isInbound = call.from_number === formattedPhone;
          communications.push({
            id: call.id,
            type: "call",
            direction: isInbound ? "inbound" : "outbound",
            timestamp: call.created_at,
            duration: call.duration || 0,
            status: call.status || "unknown",
            recordingUrl: call.recording_url || null,
          });
        });
      }

      const { data: messages, error: messagesError } = await supabaseService
        .from("text_messages")
        .select("*")
        .or(`to_number.eq.${formattedPhone},from_number.eq.${formattedPhone}`)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!messagesError && messages) {
        messages.forEach((msg) => {
          communications.push({
            id: msg.id,
            type: "sms",
            direction: msg.direction || "outbound",
            timestamp: msg.created_at,
            status: msg.status || "unknown",
            content: msg.body || msg.message_text || "",
            sender: msg.from_number,
          });
        });
      }

      communications.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );

      logInfo(
        "PortalCommunicationsService",
        `Retrieved ${communications.length} communications for client ${clientId}`,
      );
      return communications;
    } catch (error) {
      logError(
        "PortalCommunicationsService",
        `Failed to get communications: ${error.message}`,
      );
      throw error;
    }
  }

  async sendSMS(clientId, message, userToken) {
    try {
      logDebug(
        "PortalCommunicationsService",
        `Sending SMS to client ${clientId}`,
      );

      const supabase = this._getSupabaseClient(userToken);

      const { data: client, error: clientError } = await supabase
        .from("lojiq_clients")
        .select("phone, client_name, organization_id")
        .eq("id", clientId)
        .single();

      if (clientError || !client) {
        throw new Error("Client not found or access denied");
      }

      if (!client.phone) {
        throw new Error("Client does not have a phone number");
      }

      const supabaseService = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        },
      );

      const { data: org } = await supabaseService
        .from("organizations")
        .select("messaging_service_sid")
        .eq("id", client.organization_id)
        .single();

      const messagingServiceSid = org?.messaging_service_sid;

      if (!messagingServiceSid) {
        throw new Error("Organization does not have SMS configured");
      }

      const result = await this.twilioMessaging.sendSMS({
        organizationId: client.organization_id,
        messagingServiceSid: messagingServiceSid,
        toPhone: client.phone,
        body: message,
      });

      if (!result.success) {
        throw new Error(result.error || "Failed to send SMS");
      }

      const { data: messageRecord } = await supabaseService
        .from("text_messages")
        .insert({
          organization_id: client.organization_id,
          to_number: client.phone,
          from_number: null,
          body: message,
          message_text: message,
          direction: "outbound",
          status: result.status,
          message_sid: result.messageSid,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      logInfo(
        "PortalCommunicationsService",
        `SMS sent to client ${client.client_name} (${clientId})`,
      );

      return {
        success: true,
        messageSid: result.messageSid,
        messageId: messageRecord?.id,
      };
    } catch (error) {
      logError(
        "PortalCommunicationsService",
        `Failed to send SMS: ${error.message}`,
      );
      throw error;
    }
  }

  async initiateAICall(clientId, scriptType, userToken) {
    try {
      logDebug(
        "PortalCommunicationsService",
        `Initiating AI call to client ${clientId} with script ${scriptType}`,
      );

      const supabase = this._getSupabaseClient(userToken);

      const { data: client, error: clientError } = await supabase
        .from("lojiq_clients")
        .select("phone, client_name, organization_id")
        .eq("id", clientId)
        .single();

      if (clientError || !client) {
        throw new Error("Client not found or access denied");
      }

      if (!client.phone) {
        throw new Error("Client does not have a phone number");
      }

      const scriptPrompts = {
        onboarding: "onboarding-checkin",
        support: "technical-support",
        demo: "feature-demo",
        renewal: "renewal-discussion",
        followup: "general-followup",
      };

      const promptKey = scriptPrompts[scriptType] || "general-followup";

      const callConfig = {
        organizationId: client.organization_id,
        phoneNumber: client.phone,
        clientName: client.client_name,
        promptKey: promptKey,
        metadata: {
          clientId: clientId,
          scriptType: scriptType,
          initiatedFrom: "crm-portal",
        },
      };

      const callResult = await createUltravoxCall(callConfig);

      if (!callResult || !callResult.callId) {
        throw new Error("Failed to initiate Ultravox call");
      }

      logInfo(
        "PortalCommunicationsService",
        `AI call initiated for client ${client.client_name} (${clientId}), Call ID: ${callResult.callId}`,
      );

      return {
        success: true,
        callId: callResult.callId,
        status: "initiated",
      };
    } catch (error) {
      logError(
        "PortalCommunicationsService",
        `Failed to initiate AI call: ${error.message}`,
      );
      throw error;
    }
  }

  _formatPhoneNumber(phone) {
    if (!phone) return null;

    let cleaned = phone.replace(/\D/g, "");

    if (cleaned.length === 10) {
      cleaned = "1" + cleaned;
    }

    if (!cleaned.startsWith("+")) {
      cleaned = "+" + cleaned;
    }

    return cleaned;
  }
}

export default PortalCommunicationsService;

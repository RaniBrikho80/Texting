/**
 * Tool Registry Service
 * 
 * Centralized repository of all UltraVox tools available in ClearVoice.
 * These tool definitions are extracted from the working production code in ultravox.js
 * and follow UltraVox's official API specification for temporary tools.
 * 
 * Each tool can be selectively enabled/disabled per agent or campaign via the
 * 'tools' JSONB column in the database.
 */

import dotenv from 'dotenv';
dotenv.config();

// Use APP_BASE_URL (which exists in environment) instead of BASE_URL (which doesn't)
// This ensures Ultravox tool webhooks point to the correct backend URL
const BASE_URL = process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL;

if (!BASE_URL) {
  throw new Error('❌ CRITICAL: APP_BASE_URL or DEV_BACKEND_URL must be set for Ultravox tool webhooks to work');
}

/**
 * All available UltraVox tools for ClearVoice AI agents
 * Each tool follows the UltraVox temporaryTool structure with:
 * - modelToolName: Unique identifier for the tool
 * - description: Rich description to help AI decide when to invoke
 * - dynamicParameters: Parameters set by the AI during conversation
 * - automaticParameters: System-injected values (call ID, etc.)
 * - http: Webhook endpoint configuration
 */
export const TOOL_LIBRARY = {
  hangUp: {
    id: 'hangUp',
    name: 'Hang Up',
    category: 'call_control',
    description: 'Simple call termination tool',
    ultravoxDefinition: { "toolName": "hangUp" }
  },
  
  updateInterestLevel: {
    id: 'updateInterestLevel',
    name: 'Update Interest Level',
    category: 'lead_tracking',
    description: 'Track lead interest and notes during campaign calls',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'updateInterestLevel',
        description: 'Update the interest level and notes for the current call',
        dynamicParameters: [
          {
            name: 'interestLevel',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              enum: ['high', 'medium', 'low', 'not_interested'],
              description: 'The level of interest shown by the lead'
            },
            required: true
          },
          {
            name: 'notes',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Additional notes about the lead\'s interest and requirements'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/update-interest`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  voicemailDetectionHangup: {
    id: 'voicemailDetectionHangup',
    name: 'Voicemail Detection Hangup',
    category: 'call_control',
    description: 'End call when voicemail is detected (AMD)',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'voicemailDetectionHangup',
        description: 'End the current call immediately when voicemail is detected',
        automaticParameters: [
          {
            name: "callId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'reason',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The reason for ending the call (e.g., "voicemail detected", "answering machine detected")'
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/voicemail-detection`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  initiateTransfer: {
    id: 'initiateTransfer',
    name: 'Initiate Transfer',
    category: 'call_routing',
    description: 'Transfer genuinely interested leads to human agent or team',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: "initiateTransfer",
        description: "Execute warm transfer immediately to connect caller to the specified person or team. Call this tool INSTANTLY when transfer destination is confirmed - do not announce the transfer verbally, do not say 'connecting you' or 'one moment', just call the tool silently. The transfer mechanism provides feedback to the caller automatically.",
        automaticParameters: [
          {
            name: "callId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'reason',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Reason for the transfer and notes about the lead\'s situation'
            },
            required: true
          },
          {
            name: 'target',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Who the transfer should go to (e.g., "sales team", "manager", "technical support", "intake team")'
            },
            required: false
          },
          {
            name: 'transfer_notes',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Additional notes about the transfer including caller context and conversation details'
            },
            required: false
          },
          {
            name: 'conversationSummary',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'A brief summary of the conversation with the lead including: key topics discussed, lead\'s interest level, specific concerns or questions raised, and any commitments made. This summary is used to brief the sales representative during warm transfers.'
            },
            required: false
          },
          {
            name: 'leadName',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'IMPORTANT: The lead\'s full name (first and last name) as they introduced themselves during the conversation. This name will be used to greet the sales representative during the warm transfer briefing. If the lead mentioned their name at any point in the call, you MUST include it here. Example: "John Smith", "Maria Garcia", "Michael Johnson".'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/initiate-transfer`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  doNotCallListAdd: {
    id: 'doNotCallListAdd',
    name: 'Do Not Call List',
    category: 'compliance',
    description: 'Add caller to do-not-call list upon request',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: "DoNotCallListAdd",
        description: "Adds the current caller to the do not call list upon their request. Only use this after confirming with the caller that they want to be added to the do not call list.",
        automaticParameters: [
          {
            name: "callId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'reason',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The reason for adding the caller to the do not call list (e.g., "customer requested", "not interested in mortgage offers")'
            },
            required: true
          },
          {
            name: 'confirmed',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'boolean',
              description: 'Confirmation that the caller explicitly requested to be added to the do not call list'
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/do-not-call`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  transferToVoicemail: {
    id: 'transferToVoicemail',
    name: 'Transfer to Voicemail',
    category: 'call_routing',
    description: 'Transfer caller to organization voicemail system',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: "transferToVoicemail",
        description: "Transfer caller to the organization voicemail system when they want to leave a message. Use when caller explicitly requests to leave a voicemail, when no agents are available, or after business hours.",
        automaticParameters: [
          {
            name: "callId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'reason',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Brief reason for the voicemail transfer (e.g., "caller requested voicemail", "after hours", "no agents available")'
            },
            required: false
          },
          {
            name: 'caller_context',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Brief context about the caller or their inquiry to include in voicemail metadata'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/voicemail/transfer`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  submitIntakeToSalesforce: {
    id: 'submitIntakeToSalesforce',
    name: 'Submit to Salesforce',
    category: 'integrations',
    description: 'Submit intake information to Salesforce during the call',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: "submitIntakeToSalesforce",
        description: "Submit the intake information to Salesforce. CRITICAL: Only call this tool AFTER you have completed the full intake conversation and gathered all the essential information from the caller, including: contact details (name, phone, email, text permission), case details (type, category, date, summary), injury/treatment information, dog owner details (for dog bite cases), police report info, and how they heard about the firm. Do NOT call this tool in the middle of the intake - wait until you have asked all your questions and have a complete picture of the caller's situation.",
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'intakeData',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'object',
              description: 'The complete intake information collected from the caller during the conversation.',
              properties: {
                full_legal_name: {
                  type: 'string',
                  description: 'Full legal name of the caller (required)'
                },
                phone_number: {
                  type: 'string',
                  description: 'Phone number of the caller (required)'
                },
                email_address: {
                  type: 'string',
                  description: 'Email address of the caller (optional but recommended)'
                },
                text_permissions: {
                  type: 'boolean',
                  description: 'Whether the caller consented to receive text messages (true/false)'
                },
                case_type: {
                  type: 'string',
                  description: 'Type of legal case (e.g., "Dog Bite", "Auto Accident", "Slip and Fall", "Medical Malpractice", "Workers Compensation")'
                },
                intake_category: {
                  type: 'string',
                  description: 'Specific category of this intake for routing and classification (e.g., "Dog Bite - Owner Known", "Auto Accident - Hit and Run", "Slip and Fall - Commercial Property")'
                },
                incident_date: {
                  type: 'string',
                  description: 'Date when the incident occurred (format: YYYY-MM-DD or "approximate date like March 2025")'
                },
                incident_summary: {
                  type: 'string',
                  description: 'Detailed summary of what happened during the incident - be thorough and include all relevant details'
                },
                injured: {
                  type: 'boolean',
                  description: 'Whether the caller was injured (true/false)'
                },
                treatment: {
                  type: 'string',
                  description: 'What medical treatment the caller received or is receiving (e.g., "ER visit with 8 stitches", "X-rays and pain medication", "Ongoing physical therapy", "None yet")'
                },
                dog_owner_name: {
                  type: 'string',
                  description: 'For dog bite cases: Name of the dog owner (e.g., "Paul", "Unknown", "Neighbor but don\'t know name")'
                },
                dog_owner_contact: {
                  type: 'string',
                  description: 'For dog bite cases: Phone number or address of the dog owner if available'
                },
                police_report_number: {
                  type: 'string',
                  description: 'Police report or animal control report number if available (optional)'
                },
                lead_source: {
                  type: 'string',
                  description: 'How the caller heard about the firm - MUST be the caller\'s exact response to "How did you hear about us?" Options include: Billboard, TV, Radio, Referral - Attorney, Referral - Friend/Family, Google, Facebook, Website, or Other. Do NOT use "AI Receptionist" - this field tracks the marketing source.'
                },
                additional_notes: {
                  type: 'string',
                  description: 'Any other important information the caller provided that doesn\'t fit in other fields'
                },
                kluiq_id: {
                  type: 'string',
                  description: 'Internal tracking ID (system generated, usually the call ID)'
                }
              }
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/salesforce/tools/submit_intake`,
          httpMethod: 'POST'
        }
      }
    }
  },
  
  submitIntakeViaEmail: {
    id: 'submitIntakeViaEmail',
    name: 'Submit Intake via Email',
    category: 'integrations',
    description: 'Submit collected intake information via email to configured recipient',
    isDynamic: true, // Indicates this tool has dynamic schema per-config
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: "submitIntakeViaEmail",
        description: "Submit the intake information via email. CRITICAL: Only call this tool AFTER you have completed the intake conversation and gathered all the required information from the caller. The information will be sent to the configured email recipient. Do NOT call this tool until you have asked all necessary questions and confirmed the caller's information.",
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'intakeData',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'object',
              description: 'The intake information collected from the caller. Fields depend on the configured questions for this receptionist.',
              properties: {
                caller_name: {
                  type: 'string',
                  description: 'Full name of the caller'
                },
                caller_phone: {
                  type: 'string',
                  description: 'Phone number of the caller'
                },
                additional_info: {
                  type: 'string',
                  description: 'Additional information or notes from the conversation'
                }
              }
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/email-intake/tools/submit`,
          httpMethod: 'POST'
        }
      }
    }
  },

  checkAppointmentAvailability: {
    id: 'checkAppointmentAvailability',
    name: 'Check Appointment Availability',
    category: 'appointments',
    description: 'Check available appointment slots for scheduling',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'checkAppointmentAvailability',
        description: 'Check available appointment times for a specific date. Use this when the caller wants to schedule an appointment and you need to find available slots. Ask the caller what date works for them, then call this tool to get available times.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'date',
            location: 'PARAMETER_LOCATION_QUERY',
            schema: {
              type: 'string',
              description: 'The date to check availability for in YYYY-MM-DD format (e.g., "2026-01-15")'
            },
            required: true
          },
          {
            name: 'duration_minutes',
            location: 'PARAMETER_LOCATION_QUERY',
            schema: {
              type: 'integer',
              description: 'Duration of the appointment in minutes (default: 30)',
              default: 30
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/appointments/ultravox/availability`,
          httpMethod: 'GET'
        }
      }
    }
  },

  bookAppointment: {
    id: 'bookAppointment',
    name: 'Book Appointment',
    category: 'appointments',
    description: 'Create an appointment booking for the caller',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'bookAppointment',
        description: 'Book an appointment for the caller. Use this AFTER confirming the date, time, and caller details. Make sure you have: (1) the caller\'s name, (2) their contact phone or email, (3) the specific date and time they want. Always confirm these details before booking.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'appointment_datetime',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The appointment date and time in ISO 8601 format (e.g., "2026-01-15T14:30:00-05:00")'
            },
            required: true
          },
          {
            name: 'contact_name',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The full name of the person the appointment is for'
            },
            required: true
          },
          {
            name: 'contact_phone',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Phone number for the appointment contact'
            },
            required: false
          },
          {
            name: 'contact_email',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Email address for appointment confirmation'
            },
            required: false
          },
          {
            name: 'purpose',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The purpose or reason for the appointment (e.g., "initial consultation", "follow-up meeting", "service appointment")'
            },
            required: false
          },
          {
            name: 'notes',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Additional notes or context for the appointment'
            },
            required: false
          },
          {
            name: 'duration_minutes',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'integer',
              description: 'Duration of the appointment in minutes (default: 30)',
              default: 30
            },
            required: false
          },
          {
            name: 'fulfillment_mode',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              enum: ['human_manual', 'ai_auto_call', 'human_live_transfer'],
              description: 'How the appointment should be fulfilled: human_manual (calendar reminder only), ai_auto_call (AI will call at appointment time), human_live_transfer (AI calls and transfers to human)',
              default: 'human_manual'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/appointments/ultravox/book`,
          httpMethod: 'POST'
        }
      }
    }
  },

  scheduleCallback: {
    id: 'scheduleCallback',
    name: 'Schedule Callback',
    category: 'appointments',
    description: 'Schedule a callback when someone requests to be called back at a specific time',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'scheduleCallback',
        description: 'Schedule a callback when the person you are speaking with requests to be called back at a specific time. Use this during outbound calls when the lead says things like "call me back tomorrow at 2pm" or "can you call me next week?". Confirm the callback time and their name before using this tool.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'appointment_datetime',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The callback date and time in ISO 8601 format (e.g., "2026-01-15T14:30:00-05:00")'
            },
            required: true
          },
          {
            name: 'contact_name',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'The name of the person requesting the callback'
            },
            required: true
          },
          {
            name: 'contact_phone',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Phone number to call back (usually the current call number)'
            },
            required: false
          },
          {
            name: 'purpose',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Why they want a callback - summarize the context of the conversation'
            },
            required: false
          },
          {
            name: 'notes',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Notes from the conversation to help the next call'
            },
            required: false
          },
          {
            name: 'fulfillment_mode',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              enum: ['ai_auto_call', 'human_manual', 'human_live_transfer'],
              description: 'How to handle the callback: ai_auto_call (AI calls them back automatically), human_manual (reminder only for human to call), human_live_transfer (AI calls and transfers to human)',
              default: 'ai_auto_call'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/appointments/ultravox/book`,
          httpMethod: 'POST'
        }
      }
    }
  },

  // ============================================
  // PUBLIC SALES AGENT TOOLS (lojiq - Internal)
  // ============================================
  
  captureSalesLead: {
    id: 'captureSalesLead',
    name: 'Capture Sales Lead',
    category: 'sales',
    description: 'Capture lead information from inbound sales/demo calls for lojiq AI platform',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'captureSalesLead',
        description: 'Save lead information from a potential customer interested in lojiq AI services. Use this tool when: (1) you have gathered key qualification info (name, business type, pain points), (2) the caller has shown genuine interest, (3) you want to track the lead for follow-up. Call this tool BEFORE ending the call to ensure the lead is captured.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'leadData',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'object',
              description: 'The lead qualification information collected during the conversation.',
              properties: {
                caller_name: {
                  type: 'string',
                  description: 'Full name of the caller (required)'
                },
                caller_phone: {
                  type: 'string',
                  description: 'Phone number of the caller (usually available from call metadata)'
                },
                caller_email: {
                  type: 'string',
                  description: 'Email address if provided (optional but valuable)'
                },
                company_name: {
                  type: 'string',
                  description: 'Name of their business or organization'
                },
                business_type: {
                  type: 'string',
                  enum: ['mortgage', 'real_estate', 'insurance', 'cannabis', 'legal', 'healthcare', 'home_services', 'automotive', 'other'],
                  description: 'Type of business or industry they operate in'
                },
                estimated_monthly_call_volume: {
                  type: 'integer',
                  description: 'Approximate number of calls they handle per month'
                },
                current_solution: {
                  type: 'string',
                  description: 'What solution they currently use for answering calls (human receptionist, voicemail, another AI service, etc.)'
                },
                pain_points: {
                  type: 'string',
                  description: 'Problems they are trying to solve (missed calls, after-hours coverage, high labor costs, etc.)'
                },
                interest_level: {
                  type: 'string',
                  enum: ['hot', 'warm', 'cold'],
                  description: 'How interested the caller seems: hot (ready to buy/try), warm (interested but needs more info), cold (just exploring)'
                },
                product_interest: {
                  type: 'string',
                  enum: ['ai_receptionist', 'outbound_campaigns', 'sms_texting', 'full_platform'],
                  description: 'Which product/service they are most interested in'
                },
                free_trial_interested: {
                  type: 'boolean',
                  description: 'Whether they expressed interest in the free trial offer'
                },
                conversation_summary: {
                  type: 'string',
                  description: 'Brief summary of the conversation and key points discussed'
                },
                caller_questions: {
                  type: 'string',
                  description: 'Questions the caller asked about lojiq AI'
                },
                objections: {
                  type: 'string',
                  description: 'Any concerns, objections, or hesitations they expressed'
                },
                next_steps: {
                  type: 'string',
                  description: 'Agreed upon next steps (e.g., "will start free trial", "wants demo call", "will think about it")'
                },
                referral_source: {
                  type: 'string',
                  description: 'How they heard about lojiq AI (referral from whom, ad, Google search, etc.)'
                }
              }
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/sales-agent/tools/capture-lead`,
          httpMethod: 'POST'
        }
      }
    }
  },

  createSupportTicketFromCall: {
    id: 'createSupportTicketFromCall',
    name: 'Create Support Ticket',
    category: 'support',
    description: 'Create a support ticket during an inbound call when caller has an issue that needs human follow-up',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'createSupportTicketFromCall',
        description: 'Create a support ticket for issues that require human attention. Use this when: (1) the caller has a technical problem you cannot solve, (2) the caller requests to speak with a human, (3) the issue requires account investigation, (4) billing or payment issues. Gather as much detail as possible before creating the ticket.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'ticketData',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'object',
              description: 'The support ticket information.',
              properties: {
                caller_name: {
                  type: 'string',
                  description: 'Name of the person calling'
                },
                caller_phone: {
                  type: 'string',
                  description: 'Phone number for callback'
                },
                caller_email: {
                  type: 'string',
                  description: 'Email address if provided'
                },
                subject: {
                  type: 'string',
                  description: 'Brief subject line summarizing the issue (e.g., "Billing Question", "Technical Issue with AI Receptionist")'
                },
                category: {
                  type: 'string',
                  enum: ['technical', 'billing', 'account_access', 'feature_request', 'general'],
                  description: 'Category of the support request'
                },
                priority: {
                  type: 'string',
                  enum: ['low', 'medium', 'high', 'urgent'],
                  description: 'Priority level based on impact and urgency'
                },
                issue_description: {
                  type: 'string',
                  description: 'Detailed description of the issue, including what the caller tried, what happened, and what they expected'
                },
                conversation_summary: {
                  type: 'string',
                  description: 'Summary of what was discussed during the call'
                },
                callback_preferred: {
                  type: 'boolean',
                  description: 'Whether the caller prefers a callback vs email response'
                },
                callback_time_preference: {
                  type: 'string',
                  description: 'Best time to call back if callback is preferred (e.g., "mornings", "after 3pm EST")'
                }
              }
            },
            required: true
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/sales-agent/tools/create-support-ticket`,
          httpMethod: 'POST'
        }
      }
    }
  },

  sendSMSFollowUp: {
    id: 'sendSMSFollowUp',
    name: 'Send SMS Follow-Up',
    category: 'sales',
    description: 'Send an SMS follow-up message to the caller with signup link or information',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'sendSMSFollowUp',
        description: 'Send a text message to the caller with helpful follow-up information. Use this when: (1) the caller agrees to receive a text with the signup link, (2) you want to send them documentation or resources, (3) they asked for written information. ALWAYS ask for permission before sending a text message.',
        automaticParameters: [
          {
            name: "ultravoxCallId",
            location: "PARAMETER_LOCATION_BODY",
            knownValue: "KNOWN_PARAM_CALL_ID"
          }
        ],
        dynamicParameters: [
          {
            name: 'messageType',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              enum: ['free_trial_signup', 'demo_info', 'pricing_info', 'contact_info', 'custom'],
              description: 'Type of follow-up message to send. Each type has a pre-configured template.'
            },
            required: true
          },
          {
            name: 'recipientPhone',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Phone number to send the SMS to (usually the caller\'s number)'
            },
            required: true
          },
          {
            name: 'recipientName',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Name of the recipient for personalization'
            },
            required: false
          },
          {
            name: 'customMessage',
            location: 'PARAMETER_LOCATION_BODY',
            schema: {
              type: 'string',
              description: 'Custom message content (only used when messageType is "custom")'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/sales-agent/tools/send-sms-followup`,
          httpMethod: 'POST'
        }
      }
    }
  },

  getCurrentDateTime: {
    id: 'getCurrentDateTime',
    name: 'Get Current Date and Time',
    category: 'utilities',
    description: 'Get the current date and time for scheduling, time-aware conversations, and context',
    ultravoxDefinition: {
      temporaryTool: {
        modelToolName: 'getCurrentDateTime',
        description: 'Get the current date and time. Use this when you need to know what time or day it is - for example, when discussing scheduling, mentioning how long it has been since a previous conversation, or providing time-relevant information. This helps you speak naturally about time.',
        dynamicParameters: [
          {
            name: 'timezone',
            location: 'PARAMETER_LOCATION_QUERY',
            schema: {
              type: 'string',
              description: 'Optional timezone (e.g., "America/New_York"). If not provided, defaults to Eastern time.',
              default: 'America/New_York'
            },
            required: false
          }
        ],
        http: {
          baseUrlPattern: `${BASE_URL}/api/v1/utilities/tools/get-current-datetime`,
          httpMethod: 'GET'
        }
      }
    }
  }
};

/**
 * Build a dynamic submitIntakeViaEmail tool with custom schema from config
 * @param {Object} config - Email intake config with questions
 * @returns {Object} Customized Ultravox tool definition
 */
export function buildEmailIntakeTool(config) {
  if (!config || !config.current_version || !config.current_version.questions_json) {
    return TOOL_LIBRARY.submitIntakeViaEmail.ultravoxDefinition;
  }
  
  const questions = config.current_version.questions_json;
  const toolSchema = config.current_version.tool_schema_json;
  
  // Build description that includes the specific questions to collect
  const questionDescriptions = questions
    .map((q, i) => `${i + 1}. ${q.field_key}: ${q.question_text}`)
    .join('; ');
  
  return {
    temporaryTool: {
      modelToolName: "submitIntakeViaEmail",
      description: `Submit the intake information via email after collecting ALL required information. Fields to collect: ${questionDescriptions}. Call this tool only after gathering all information and confirming with the caller.`,
      automaticParameters: [
        {
          name: "ultravoxCallId",
          location: "PARAMETER_LOCATION_BODY",
          knownValue: "KNOWN_PARAM_CALL_ID"
        }
      ],
      dynamicParameters: [
        {
          name: 'intakeData',
          location: 'PARAMETER_LOCATION_BODY',
          schema: toolSchema || {
            type: 'object',
            description: 'The intake information collected from the caller.',
            properties: {}
          },
          required: true
        }
      ],
      http: {
        baseUrlPattern: `${BASE_URL}/api/v1/email-intake/tools/submit`,
        httpMethod: 'POST'
      }
    }
  };
}

/**
 * Get all available tools
 * @returns {Array} Array of all tool definitions
 */
export function getAllTools() {
  return Object.values(TOOL_LIBRARY);
}

/**
 * Get tool by ID
 * @param {string} toolId - Tool ID to retrieve
 * @returns {Object|null} Tool definition or null if not found
 */
export function getToolById(toolId) {
  return TOOL_LIBRARY[toolId] || null;
}

/**
 * Get tools by category
 * @param {string} category - Category to filter by
 * @returns {Array} Array of tools in the category
 */
export function getToolsByCategory(category) {
  return Object.values(TOOL_LIBRARY).filter(tool => tool.category === category);
}

/**
 * Convert array of tool IDs to UltraVox selectedTools format
 * @param {Array<string>} toolIds - Array of tool IDs to include
 * @returns {Array} Array of UltraVox tool definitions
 */
export function buildSelectedTools(toolIds) {
  if (!toolIds || !Array.isArray(toolIds) || toolIds.length === 0) {
    return null; // Return null to use default tools
  }
  
  return toolIds
    .map(toolId => {
      const tool = TOOL_LIBRARY[toolId];
      return tool ? tool.ultravoxDefinition : null;
    })
    .filter(Boolean); // Remove any null entries
}

/**
 * Get default tool set (all tools enabled)
 * @returns {Array} Array of all UltraVox tool definitions
 */
export function getDefaultTools() {
  return Object.values(TOOL_LIBRARY).map(tool => tool.ultravoxDefinition);
}

/**
 * Validate tool IDs
 * @param {Array<string>} toolIds - Array of tool IDs to validate
 * @returns {Object} { valid: boolean, invalidIds: Array<string> }
 */
export function validateToolIds(toolIds) {
  if (!toolIds || !Array.isArray(toolIds)) {
    return { valid: false, invalidIds: [] };
  }
  
  const invalidIds = toolIds.filter(id => !TOOL_LIBRARY[id]);
  
  return {
    valid: invalidIds.length === 0,
    invalidIds
  };
}

/**
 * Default tool IDs for standard call configurations
 * These are the tools enabled by default when no custom tools are specified
 */
export const DEFAULT_TOOL_IDS = [
  'hangUp',
  'updateInterestLevel',
  'voicemailDetectionHangup',
  'initiateTransfer',
  'doNotCallListAdd',
  'transferToVoicemail',
  'submitIntakeToSalesforce',
  'checkAvailability',
  'bookAppointment'
];

/**
 * Get default tools as UltraVox selectedTools format
 * @returns {Array} Array of default UltraVox tool definitions
 */
export function getDefaultSelectedTools() {
  return buildSelectedTools(DEFAULT_TOOL_IDS);
}

export default {
  TOOL_LIBRARY,
  getAllTools,
  getToolById,
  getToolsByCategory,
  buildSelectedTools,
  getDefaultTools,
  getDefaultSelectedTools,
  validateToolIds,
  buildEmailIntakeTool,
  DEFAULT_TOOL_IDS
};

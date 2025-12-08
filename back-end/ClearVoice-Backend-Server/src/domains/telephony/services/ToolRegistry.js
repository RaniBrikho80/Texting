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
        description: "QUALIFICATION REQUIRED: Only call this tool when the lead has expressed GENUINE INTEREST (explicit commitment to visit, book appointment, or speak with your team). DO NOT transfer leads who are just being polite, saying 'maybe', or want to think about it. Valid transfer scenarios: lead wants to schedule an appointment, wants pricing details from your team, has specific questions requiring human expertise, or explicitly requests to speak with someone. Call this tool INSTANTLY when qualified interest is confirmed - do not announce the transfer verbally, do not say 'connecting you' or 'one moment', just call the tool silently. The transfer mechanism provides feedback to the caller automatically.",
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
        description: "Submit the COMPLETE intake questionnaire to Salesforce. CRITICAL: Only call this tool AFTER you have asked ALL of the following questions and gathered the caller's responses:\n\n1. Contact Information: Full legal name, phone number, email address, text message permission\n2. Case Details: Case type (dog bite, auto accident, etc.), incident date, detailed incident summary\n3. Location Details: Where the incident occurred (address or intersection)\n4. Medical Information: Whether injured, medical facility where treated, what treatment received, follow-up appointments scheduled\n5. Incident Specifics: For dog bites - dog owner name/contact/address, dog vaccination status, police/animal control report filed\n6. Documentation: Whether caller has photos of injury/scene/dog\n7. Impact Assessment: How injury affects work and daily activities (specific activities affected)\n8. Insurance Status: Whether caller has health insurance that covered treatment\n9. Lead Source: How they heard about the firm (their actual answer, not 'AI Receptionist')\n10. Intake Category: The specific type/category of this intake for routing\n\nIMPORTANT: You MUST ask every question listed above. If the caller cannot provide certain details (e.g., doesn't know dog owner's address, doesn't have email, no medical treatment yet), populate that field with a descriptive value like 'Unknown', 'None', 'Not provided', 'Caller doesn't know', or 'No email provided'. Never leave important fields undefined - always record that you ASKED the question even if the answer was unavailable.\n\nThis tool should be called near the END of the intake conversation after completing the full questionnaire, not in the middle.",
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
                incident_location: {
                  type: 'string',
                  description: 'Where the incident occurred - address, intersection, or general location (e.g., "Eleven Mile and Ryan", "123 Main St, Detroit", "Walmart parking lot")'
                },
                incident_summary: {
                  type: 'string',
                  description: 'Detailed summary of what happened during the incident - be thorough and include all relevant details'
                },
                injured: {
                  type: 'boolean',
                  description: 'Whether the caller was injured (true/false)'
                },
                medical_facility: {
                  type: 'string',
                  description: 'Name of hospital, urgent care, or medical facility where caller was treated (e.g., "Beaumont Royal Oak", "DMC Detroit Receiving", "None - no treatment yet")'
                },
                treatment: {
                  type: 'string',
                  description: 'What medical treatment the caller received or is receiving (e.g., "ER visit with 8 stitches", "X-rays and pain medication", "Ongoing physical therapy", "None yet")'
                },
                follow_up_appointments: {
                  type: 'string',
                  description: 'Whether caller has follow-up medical appointments scheduled (e.g., "Stitch removal next week", "Physical therapy starting Monday", "None scheduled", "Needs to schedule with primary doctor")'
                },
                has_photos: {
                  type: 'boolean',
                  description: 'Whether caller has photos of their injury, the scene, or other relevant documentation (true/false)'
                },
                impact_on_work: {
                  type: 'string',
                  description: 'How the injury affects the caller\'s ability to work (e.g., "Cannot work - on feet all day as server", "Missing 2 weeks of construction work", "Working but in pain", "No impact on desk job")'
                },
                impact_on_daily_life: {
                  type: 'string',
                  description: 'How the injury affects daily activities, hobbies, or quality of life (e.g., "Cannot ride mountain bike anymore", "Unable to care for young children", "Difficulty sleeping due to pain", "Can\'t play golf")'
                },
                insurance_status: {
                  type: 'string',
                  description: 'Caller\'s health insurance status and whether it covered treatment (e.g., "Has Blue Cross - covered ER visit", "No insurance at all", "Medicare covered treatment", "Has insurance but high deductible")'
                },
                dog_owner_name: {
                  type: 'string',
                  description: 'For dog bite cases: Name of the dog owner (e.g., "Paul", "Unknown", "Neighbor but don\'t know name")'
                },
                dog_owner_address: {
                  type: 'string',
                  description: 'For dog bite cases: Address or location where dog owner lives (e.g., "123 Oak Street", "House on corner of Main and 5th", "Unknown but lives in neighborhood")'
                },
                dog_vaccination_status: {
                  type: 'string',
                  description: 'For dog bite cases: Whether dog is up to date on vaccinations (e.g., "Owner showed proof of rabies vaccine", "Unknown - owner did not provide", "No proof available")'
                },
                police_report_filed: {
                  type: 'string',
                  description: 'Whether a police report or animal control report was filed (e.g., "Yes - filed with Detroit PD", "No but planning to file", "Not yet", "No report filed")'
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
  }
};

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

export default {
  TOOL_LIBRARY,
  getAllTools,
  getToolById,
  getToolsByCategory,
  buildSelectedTools,
  getDefaultTools,
  validateToolIds
};

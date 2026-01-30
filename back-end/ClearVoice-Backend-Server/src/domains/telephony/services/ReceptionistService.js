import { createClient } from "@supabase/supabase-js";
import {
    logInfo,
    logError,
    logWarn,
    logDebug,
    logTrace,
    logCritical,
} from "../../../../logger.js";
import {
    receptionistServiceLog,
    receptionistLog,
    receptionistDetailLog,
    receptionistErrorLog,
    receptionistPerfLog,
    phoneBookLog,
    phoneBookDetailLog,
    phoneBookErrorLog,
    phoneBookPerfLog,
} from "../../../shared/logging-config.js";
import { organizationAlertService } from "../../notifications/services/OrganizationAlertService.js";

/**
 * Service for managing AI receptionists with voice selection and industry-specific prompts
 */
class ReceptionistService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
        );
    }

    /**
     * Get available voices for selection
     */
    async getAvailableVoices() {
        try {
            logDebug("ReceptionistService", "Fetching available voices");
            receptionistServiceLog("Starting getAvailableVoices operation");

            const { data, error } = await this.supabase
                .from("voices")
                .select("*")
                .eq("is_active", true)
                .order("name");

            if (error) throw error;

            logDebug("ReceptionistService", "Successfully fetched voices", {
                count: data.length,
            });
            receptionistServiceLog(`Retrieved ${data.length} active voices`);

            return { success: true, voices: data };
        } catch (error) {
            logError("ReceptionistService", "Error fetching voices", error);
            receptionistServiceLog(`Failed to fetch voices: ${error.message}`, {
                error: error.stack,
            });
            return { success: false, error: error.message };
        }
    }

    /**
     * Get default prompt template for an organization based on its industry
     */
    async getDefaultPromptForOrganization(organizationId) {
        try {
            logDebug(
                "ReceptionistService",
                "Fetching default prompt for organization",
                { organizationId },
            );
            receptionistServiceLog(
                `Starting getDefaultPromptForOrganization for org: ${organizationId}`,
            );

            // Get organization with industry template
            const { data: org, error: orgError } = await this.supabase
                .from("organizations")
                .select("id, name, industry_template_id")
                .eq("id", organizationId)
                .single();

            if (orgError) throw orgError;

            // CRITICAL FIX: Handle organizations without industry templates
            if (!org.industry_template_id) {
                logWarn(
                    "ReceptionistService",
                    "Organization has no industry template assigned, using fallback",
                    { organizationId, orgName: org.name },
                );
                receptionistServiceLog(
                    `No industry template found for organization: ${org.name} (${organizationId}), attempting fallback`,
                );

                // Try to get General Business template as fallback
                const { data: generalTemplate, error: generalTemplateError } =
                    await this.supabase
                        .from("industry_templates")
                        .select("id")
                        .eq("name", "General Business")
                        .single();

                if (!generalTemplateError && generalTemplate) {
                    logInfo(
                        "ReceptionistService",
                        "Using General Business template as fallback",
                        {
                            organizationId,
                            orgName: org.name,
                            fallbackTemplateId: generalTemplate.id,
                        },
                    );
                    // Temporarily use General Business template
                    org.industry_template_id = generalTemplate.id;
                } else {
                    // Last resort: try to get any available receptionist prompt
                    logWarn(
                        "ReceptionistService",
                        "No General Business template found, trying any available receptionist prompt",
                        { organizationId, orgName: org.name },
                    );

                    const { data: anyPrompt, error: anyPromptError } =
                        await this.supabase
                            .from("default_prompts")
                            .select("*")
                            .eq("prompt_type", "receptionist")
                            .eq("is_active", true)
                            .limit(1)
                            .single();

                    if (!anyPromptError && anyPrompt) {
                        logInfo(
                            "ReceptionistService",
                            "Using available receptionist prompt as last resort fallback",
                            {
                                organizationId,
                                orgName: org.name,
                                promptId: anyPrompt.id,
                            },
                        );
                        return {
                            success: true,
                            prompt: anyPrompt,
                            organization: org,
                            fallback: true,
                        };
                    } else {
                        logError(
                            "ReceptionistService",
                            "No receptionist prompts available in system",
                            { organizationId, orgName: org.name },
                        );
                        return {
                            success: false,
                            error: "No industry template assigned and no fallback prompts available",
                        };
                    }
                }
            }

            logTrace(
                "ReceptionistService",
                "Found organization with industry template",
                {
                    organizationId,
                    orgName: org.name,
                    industryTemplateId: org.industry_template_id,
                },
            );

            // Get default prompt for that industry
            const { data: prompt, error: promptError } = await this.supabase
                .from("default_prompts")
                .select("*")
                .eq("industry_template_id", org.industry_template_id)
                .eq("prompt_type", "receptionist")
                .eq("is_active", true)
                .single();

            if (promptError) {
                // If no specific industry prompt, fall back to general business
                const { data: generalPrompt, error: generalError } =
                    await this.supabase
                        .from("default_prompts")
                        .select("*")
                        .eq("prompt_type", "receptionist")
                        .eq("is_active", true)
                        .single();

                if (generalError) throw generalError;
                return {
                    success: true,
                    prompt: generalPrompt,
                    organization: org,
                };
            }

            logDebug(
                "ReceptionistService",
                "Successfully retrieved default prompt",
                {
                    organizationId,
                    promptId: prompt.id,
                    promptType: prompt.prompt_type,
                },
            );
            receptionistServiceLog(
                `Retrieved default prompt for organization: ${org.name}`,
            );

            return { success: true, prompt, organization: org };
        } catch (error) {
            logError("ReceptionistService", "Error fetching default prompt", {
                organizationId,
                error: error.stack,
            });
            receptionistServiceLog(
                `Failed to fetch default prompt for org ${organizationId}: ${error.message}`,
                { error: error.stack },
            );
            return { success: false, error: error.message };
        }
    }

    /**
     * Generate a customized prompt from template with actual values
     */
    generatePromptFromTemplate(template, variables) {
        let prompt = template;

        // Replace all {{variable}} placeholders with actual values
        Object.keys(variables).forEach((key) => {
            const regex = new RegExp(`{{${key}}}`, "g");
            prompt = prompt.replace(regex, variables[key]);
        });

        return prompt;
    }

    /**
     * Format business hours for prompt
     */
    formatBusinessHours(businessHours) {
        if (!businessHours) return "Monday-Friday 9:00 AM - 5:00 PM";

        const days = [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
        ];
        const hours = [];

        days.forEach((day) => {
            const dayHours = businessHours[day.toLowerCase()];
            if (dayHours && dayHours.open) {
                hours.push(`${day} ${dayHours.from} - ${dayHours.to}`);
            }
        });

        return hours.join(", ") || "Monday-Friday 9:00 AM - 5:00 PM";
    }

    /**
     * Create a new receptionist with auto-populated prompt
     */
    async createReceptionist(data) {
        try {
            logInfo(
                "ReceptionistService",
                "Starting receptionist creation process",
                { organizationId: data.organizationId },
            );
            receptionistServiceLog("Starting createReceptionist operation", {
                data,
            });

            const {
                organizationId,
                agentName,
                businessName,
                voiceId,
                timezone = "America/New_York",
                businessHours,
                businessHoursGrid = null, // Grid-based business hours (7x32 array)
                receptionistOperationHoursGrid = null, // Grid-based AI operation hours (7x32 array)
                phoneNumber: rawPhoneNumber,
                emergencyKeywords = ["emergency", "urgent", "911"],
                emergencyTransferNumber = null,
                customPrompt = null,
                voicePersona = "professional",
                afterHoursAction = "voicemail",
                afterHoursMessage = null,
                afterHoursTransferNumber = null,
                formalityLevel = 5,
                smallTalkMode = "balanced",
                phoneBookData = null,
                library_agent_id = null,
                userId = null,
                voicemailEnabled = true,
                contextMemoryEnabled = true,
                vipTransfersEnabled = false,
                vipNumbers = [], // VIP numbers to create after receptionist config
                transcriptSummaryEnabled = false,
                enableCallRecording = true,
                agentType = "receptionist",
                intakeSessionId = null, // AI Consultant session ID for linking
                businessLineSettings = null, // Original business line and human transfer settings
            } = data;

            // Check if creating from library agent
            const isLibraryAgent = !!library_agent_id;
            let libraryAgent = null;

            if (isLibraryAgent) {
                logInfo(
                    "ReceptionistService",
                    "Creating receptionist from library agent",
                    { library_agent_id, organizationId },
                );

                const { data: agentData, error: agentError } =
                    await this.supabase
                        .from("receptionist_agent_library")
                        .select("*")
                        .eq("id", library_agent_id)
                        .eq("organization_id", organizationId)
                        .single();

                if (agentError || !agentData) {
                    logError("ReceptionistService", "Library agent not found", {
                        library_agent_id,
                        error: agentError,
                    });
                    return { success: false, error: "Library agent not found" };
                }

                libraryAgent = agentData;

                // Increment library usage count
                const { error: rpcError } = await this.supabase
                    .rpc("increment_library_usage", {
                        library_id: library_agent_id,
                    });
                    
                if (rpcError) {
                    // Fallback if RPC doesn't exist
                    await this.supabase
                        .from("receptionist_agent_library")
                        .update({
                            usage_count:
                                (libraryAgent.usage_count || 0) + 1,
                        })
                        .eq("id", library_agent_id);
                }

                logInfo(
                    "ReceptionistService",
                    "Using library agent configuration",
                    {
                        name: libraryAgent.name,
                        library_agent_id,
                    },
                );
            }

            // CRITICAL FIX: Handle phone number ID resolution
            let phoneNumber = rawPhoneNumber;
            let phoneNumberId = null;

            if (rawPhoneNumber) {
                // Check if frontend sent phone_number_id (UUID) or actual phone number
                const isUUID =
                    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                        rawPhoneNumber,
                    );

                if (isUUID) {
                    // Frontend sent phone_number_id - resolve to actual phone number
                    logInfo(
                        "ReceptionistService",
                        "Frontend sent phone_number_id, resolving to actual phone number",
                        {
                            phoneNumberId: rawPhoneNumber,
                            organizationId,
                        },
                    );

                    const { data: phoneData, error: phoneError } =
                        await this.supabase
                            .from("phone_numbers")
                            .select("phone_number, id")
                            .eq("id", rawPhoneNumber)
                            .eq("organization_id", organizationId)
                            .single();

                    if (phoneError || !phoneData) {
                        logError(
                            "ReceptionistService",
                            "Failed to resolve phone_number_id",
                            {
                                phoneNumberId: rawPhoneNumber,
                                error: phoneError,
                            },
                        );
                        return {
                            success: false,
                            error: "Invalid phone number ID provided",
                        };
                    }

                    phoneNumber = phoneData.phone_number; // Use actual phone number string
                    phoneNumberId = rawPhoneNumber; // Store the ID for config

                    logInfo(
                        "ReceptionistService",
                        "Successfully resolved phone number",
                        {
                            phoneNumberId: rawPhoneNumber,
                            actualPhoneNumber: phoneNumber,
                            organizationId,
                        },
                    );
                } else {
                    // Frontend sent actual phone number - look up the ID
                    phoneNumber = rawPhoneNumber;
                    const { data: phoneData } = await this.supabase
                        .from("phone_numbers")
                        .select("id")
                        .eq("phone_number", rawPhoneNumber)
                        .eq("organization_id", organizationId)
                        .single();
                    phoneNumberId = phoneData?.id;
                }
            }

            // Enhanced phone number processing logging
            receptionistServiceLog(
                "PHONE_NUMBER_PROCESSING",
                "Processing phone number in ReceptionistService.createReceptionist",
                {
                    phoneNumberProvided: !!rawPhoneNumber,
                    phoneNumberValue: rawPhoneNumber,
                    resolvedPhoneNumber: phoneNumber,
                    phoneNumberId: phoneNumberId,
                    phoneNumberType: typeof rawPhoneNumber,
                    organizationId,
                    agentName,
                    dataKeys: Object.keys(data),
                    criticalIssue: !phoneNumber
                        ? "PHONE_NUMBER_MISSING_FROM_CREATION_DATA"
                        : null,
                    frontendFix: phoneNumber
                        ? "Phone number correctly resolved"
                        : "Frontend must include phoneNumber field in creation request",
                },
            );

            // Check if phone number already has a configured receptionist (prevent duplicates)
            if (phoneNumber && phoneNumber !== "TBD") {
                // Check receptionist_configs directly for phone_number_id to see if it's already assigned
                const { data: existingConfig } = await this.supabase
                    .from("receptionist_configs")
                    .select("id, agent_id")
                    .eq("phone_number_id", phoneNumberId)
                    .single();

                if (existingConfig) {
                    logError("ReceptionistService", "Phone number already has a configured receptionist", {
                        phoneNumber,
                        phoneNumberId,
                        existingConfigId: existingConfig.id,
                        existingAgentId: existingConfig.agent_id
                    });
                    return {
                        success: false,
                        error: `This phone number is already assigned to an existing receptionist. Please use a different phone number or edit the existing receptionist.`
                    };
                }
                
                // Also check ai_agents table for orphaned agents that may have this phone number
                // This prevents duplicates when a previous creation failed after ai_agents insert but before receptionist_configs insert
                const { data: existingAgents } = await this.supabase
                    .from("ai_agents")
                    .select("agent_id, agent_name")
                    .eq("organization_id", organizationId)
                    .eq("phone_number", phoneNumber);
                    
                if (existingAgents && existingAgents.length > 0) {
                    logError("ReceptionistService", "Phone number already assigned to an agent (orphaned or active)", {
                        phoneNumber,
                        phoneNumberId,
                        existingAgents: existingAgents.map(a => ({ id: a.agent_id, name: a.agent_name }))
                    });
                    return {
                        success: false,
                        error: `This phone number is already in use by another agent. Please use a different phone number or contact support to resolve the conflict.`
                    };
                }
            }

            // Validate required fields (including phoneNumberId to prevent duplicate issues)
            if (!organizationId || !agentName || !voiceId) {
                logError(
                    "ReceptionistService",
                    "Validation failed - missing required fields",
                    {
                        organizationId: !!organizationId,
                        agentName: !!agentName,
                        voiceId: !!voiceId,
                    },
                );
                receptionistServiceLog(
                    "Validation failed: missing required fields",
                );
                return {
                    success: false,
                    error: "Missing required fields: organizationId, agentName, voiceId",
                };
            }

            // Require valid phoneNumberId to prevent duplicate creation issues
            if (!phoneNumberId) {
                logError("ReceptionistService", "Validation failed - phoneNumberId required", {
                    phoneNumber,
                    phoneNumberId,
                    organizationId
                });
                return {
                    success: false,
                    error: "A valid phone number must be selected for the receptionist."
                };
            }

            logDebug(
                "ReceptionistService",
                "Validation passed, proceeding with creation",
                {
                    organizationId,
                    agentName,
                    voiceId,
                    hasCustomPrompt: !!customPrompt,
                },
            );

            // Get default prompt template if no custom prompt provided
            let finalPrompt = customPrompt;
            let promptTemplateId = null;

            // Use library agent prompt if available
            if (isLibraryAgent && libraryAgent) {
                finalPrompt = libraryAgent.prompt;
                logInfo("ReceptionistService", "Using library agent prompt", {
                    library_agent_id,
                    promptLength: finalPrompt.length,
                });
            } else if (!customPrompt) {
                logDebug(
                    "ReceptionistService",
                    "No custom prompt provided, fetching default template",
                    { organizationId },
                );
                receptionistServiceLog(
                    "Fetching default prompt template for receptionist creation",
                );

                const promptResult =
                    await this.getDefaultPromptForOrganization(organizationId);
                if (!promptResult.success) {
                    logError(
                        "ReceptionistService",
                        "Failed to get default prompt template",
                        promptResult,
                    );
                    receptionistServiceLog(
                        `Failed to get default prompt: ${promptResult.error}`,
                    );
                    return promptResult;
                }

                const { prompt, organization } = promptResult;
                promptTemplateId = prompt.id;

                logTrace(
                    "ReceptionistService",
                    "Generating prompt from template",
                    {
                        promptTemplateId,
                        organizationName: organization.name,
                    },
                );

                // Generate the actual prompt from template
                const variables = {
                    agent_name: agentName,
                    business_name: businessName || organization.name,
                    business_hours: this.formatBusinessHours(businessHours),
                    timezone: timezone,
                    emergency_keywords: emergencyKeywords.join(", "),
                };

                finalPrompt = this.generatePromptFromTemplate(
                    prompt.prompt_template,
                    variables,
                );

                logDebug(
                    "ReceptionistService",
                    "Generated final prompt from template",
                    {
                        promptLength: finalPrompt.length,
                        variables: Object.keys(variables),
                    },
                );
            } else {
                logDebug(
                    "ReceptionistService",
                    "Using provided custom prompt",
                    { promptLength: customPrompt.length },
                );
                receptionistServiceLog(
                    "Using custom prompt for receptionist creation",
                );
            }

            // First, create the AI agent
            logDebug("ReceptionistService", "Creating AI agent record", {
                agentName,
                organizationId,
            });
            receptionistServiceLog("Creating AI agent record in database");

            receptionistServiceLog(
                `[DATABASE_OPERATION] Attempting to create AI agent in ai_agents table`,
                "RECEPTIONIST_DETAIL",
            );

            // Prepare agent data with workflow fields if using library agent
            const agentData = {
                organization_id: organizationId,
                agent_name: agentName,
                agent_type: agentType, // 'receptionist' or 'custom'
                agent_role:
                    agentType === "custom" ? "CUSTOM_AGENT" : "RECEPTIONIST", // Use appropriate role
                phone_number: phoneNumber || "TBD", // Now contains actual phone number string, not UUID
                voice_persona: voiceId || libraryAgent?.voice_id, // Store voice_id in voice_persona field
                orchestration_enabled: false,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };

            // If using library agent, set workflow to skip approval and go directly to testing
            if (isLibraryAgent) {
                agentData.configuration_status = "published";
                agentData.agent_configured = true;
                agentData.library_agent_id = library_agent_id;
                agentData.assigned_prompt_engineer_id =
                    libraryAgent.created_by || userId;
                logInfo(
                    "ReceptionistService",
                    "Setting receptionist to published state (library agent)",
                    {
                        library_agent_id,
                        configuration_status: "published",
                    },
                );
            } else {
                // New receptionist starts in draft state
                agentData.configuration_status = "draft";
                agentData.agent_configured = false;
            }

            const { data: agent, error: agentError } = await this.supabase
                .from("ai_agents")
                .insert(agentData)
                .select()
                .single();

            receptionistServiceLog(
                `[DATABASE_RESPONSE] AI agent creation response: ${JSON.stringify({ data: agent, error: agentError })}`,
                "RECEPTIONIST_DETAIL",
            );

            if (agentError) {
                receptionistServiceLog(
                    `[DATABASE_ERROR] AI agent creation failed: ${agentError.message}`,
                    "RECEPTIONIST_ERROR",
                );
                throw agentError;
            }

            if (!agent || !agent.agent_id) {
                const errorMsg = `AI agent creation returned invalid data: ${JSON.stringify(agent)}`;
                receptionistServiceLog(
                    `[DATABASE_ERROR] ${errorMsg}`,
                    "RECEPTIONIST_ERROR",
                );
                throw new Error(errorMsg);
            }

            logDebug("ReceptionistService", "AI agent created successfully", {
                agentId: agent.agent_id,
                agentName,
            });
            receptionistServiceLog(
                `[SUCCESS] AI agent created with ID: ${agent.agent_id}`,
                "RECEPTIONIST_DETAIL",
            );

            // Create the receptionist config
            receptionistServiceLog(
                `[DATABASE_OPERATION] Attempting to create receptionist config with agent_id: ${agent.agent_id}`,
                "RECEPTIONIST_DETAIL",
            );

            // CRITICAL FIX: Include phone_number_id in the insert
            // Also include agent_configured and configuration_status so receptionist appears in work queue
            const configData = {
                organization_id: organizationId,
                agent_id: agent.agent_id,
                receptionist_name: agentName,
                business_name:
                    businessName ||
                    (await this.getOrganizationName(organizationId)),
                voice_id: voiceId,
                voice_persona: voicePersona,
                business_hours: businessHours,
                business_hours_grid: businessHoursGrid, // Grid-based business hours (7x32 array)
                receptionist_operation_hours: receptionistOperationHoursGrid, // Grid-based AI operation hours (7x32 array)
                timezone: timezone,
                primary_greeting: `Thank you for calling ${businessName || "our office"}. This is ${agentName}. How may I help you today?`,
                after_hours_action: afterHoursAction,
                after_hours_message: afterHoursMessage,
                after_hours_transfer_number: afterHoursTransferNumber,
                formality_level: formalityLevel,
                small_talk_mode: smallTalkMode,
                emergency_keywords: emergencyKeywords,
                emergency_transfer_number: emergencyTransferNumber,
                prompt_template_id: promptTemplateId,
                custom_prompt: finalPrompt,
                notification_settings: {
                    email_on_call: false,
                    sms_on_emergency: true,
                },
                compliance_settings: {
                    record_calls: true,
                    announce_recording: true,
                },
                voicemail_enabled: voicemailEnabled,
                context_memory_enabled: contextMemoryEnabled,
                vip_transfers_enabled: vipTransfersEnabled,
                transcript_summary_enabled: transcriptSummaryEnabled,
                enable_call_recording: enableCallRecording,
                agent_type: agentType,
                intake_session_id: intakeSessionId, // AI Consultant session ID for linking
            };

            // Add phone_number_id if phoneNumberId is available
            if (phoneNumberId) {
                configData.phone_number_id = phoneNumberId;
                receptionistServiceLog(
                    "PHONE_NUMBER_ASSIGNMENT",
                    "Including phone_number_id in receptionist_configs insert",
                    {
                        phoneNumberId: phoneNumberId,
                        actualPhoneNumber: phoneNumber,
                        agentId: agent.agent_id,
                        organizationId,
                    },
                );
            } else {
                receptionistServiceLog(
                    "PHONE_NUMBER_MISSING",
                    "No phone number ID available - receptionist will be created without phone assignment",
                    {
                        agentId: agent.agent_id,
                        phoneNumber: phoneNumber,
                        organizationId,
                        criticalIssue:
                            "Frontend should provide phoneNumber in creation request",
                    },
                );
            }

            const { data: config, error: configError } = await this.supabase
                .from("receptionist_configs")
                .insert(configData)
                .select()
                .single();

            if (configError) {
                // Clean up the orphaned agent if config creation fails
                logError("ReceptionistService", "Config creation failed, cleaning up orphaned agent", {
                    agentId: agent.agent_id,
                    configError: configError.message
                });
                
                const { error: cleanupErr } = await this.supabase
                    .from("ai_agents")
                    .delete()
                    .eq("agent_id", agent.agent_id);
                    
                if (cleanupErr) {
                    logWarn("ReceptionistService", "Failed to cleanup orphaned agent after config error", {
                        agentId: agent.agent_id,
                        cleanupError: cleanupErr.message
                    });
                }
                
                throw configError;
            }

            // CRITICAL FIX: Configure phone number with correct webhook URL
            if (phoneNumber && phoneNumberId) {
                try {
                    logInfo(
                        "ReceptionistService",
                        "Configuring phone number webhook for receptionist",
                        {
                            phoneNumber,
                            phoneNumberId,
                            organizationId,
                            agentId: agent.agent_id,
                        },
                    );

                    await this.configureReceptionistPhoneNumberWebhook(
                        phoneNumber,
                        organizationId,
                        agent.agent_id,
                    );
                } catch (webhookError) {
                    logWarn(
                        "ReceptionistService",
                        "Failed to configure phone number webhook",
                        {
                            phoneNumber,
                            organizationId,
                            error: webhookError.message,
                        },
                    );
                    // Don't fail creation if webhook config fails
                }
            }

            // Create prompt in organization_prompts table
            const { error: promptError } = await this.supabase
                .from("organization_prompts")
                .insert({
                    organization_id: organizationId,
                    prompt_type: "receptionist",
                    prompt: finalPrompt,
                    is_active: true,
                    metadata: {
                        agent_id: agent.id,
                        receptionist_config_id: config.id,
                    },
                });

            if (promptError) {
                logWarn("Could not create organization prompt:", promptError);
            }

            // Create phone book entries if provided
            let phoneBookResult = null;
            if (
                phoneBookData &&
                phoneBookData.entries &&
                phoneBookData.entries.length > 0
            ) {
                const phoneBookStartTime = Date.now();
                try {
                    phoneBookLog(
                        "Starting phone book creation during receptionist setup",
                        {
                            organizationId,
                            receptionistId: config.id,
                            entryCount: phoneBookData.entries.length,
                            agentId: agent.agent_id,
                            userId: "system", // Note: req not available in service layer
                        },
                    );

                    receptionistDetailLog(
                        "PHONE_BOOK_CREATION_START",
                        "Initiating phone book creation during receptionist creation",
                        {
                            organizationId,
                            receptionistId: config.id,
                            entryCount: phoneBookData.entries.length,
                            agentId: agent.agent_id,
                            hasCategories: phoneBookData.categories?.length > 0,
                            phoneBookStructure: {
                                entriesProvided:
                                    phoneBookData.entries?.length || 0,
                                categoriesProvided:
                                    phoneBookData.categories?.length || 0,
                                entriesPreview: phoneBookData.entries
                                    .slice(0, 3)
                                    .map((e) => ({
                                        name: e.name,
                                        category: e.category,
                                    })),
                            },
                        },
                    );

                    phoneBookResult = await this.createPhoneBookEntries(
                        organizationId,
                        config.id,
                        phoneBookData,
                    );

                    const phoneBookDuration = Date.now() - phoneBookStartTime;
                    phoneBookPerfLog(
                        "PHONE_BOOK_CREATION_DURING_RECEPTIONIST",
                        phoneBookDuration,
                        {
                            organizationId,
                            receptionistId: config.id,
                            success: phoneBookResult?.success,
                            entriesCreated: phoneBookResult?.totalEntries,
                            categoriesCreated: phoneBookResult?.totalCategories,
                            errors: phoneBookResult?.errors?.length || 0,
                        },
                    );

                    receptionistDetailLog(
                        "PHONE_BOOK_CREATION_COMPLETE",
                        "Phone book creation completed during receptionist setup",
                        {
                            organizationId,
                            receptionistId: config.id,
                            success: phoneBookResult?.success,
                            entriesCreated: phoneBookResult?.totalEntries,
                            categoriesCreated: phoneBookResult?.totalCategories,
                            duration: phoneBookDuration,
                            hasErrors: phoneBookResult?.errors?.length > 0,
                        },
                    );
                } catch (phoneBookError) {
                    const phoneBookDuration = Date.now() - phoneBookStartTime;
                    phoneBookErrorLog(
                        "PHONE_BOOK_CREATION_DURING_RECEPTIONIST",
                        phoneBookError,
                        {
                            organizationId,
                            receptionistId: config.id,
                            duration: phoneBookDuration,
                            entryCount: phoneBookData.entries.length,
                        },
                    );

                    receptionistErrorLog(
                        "PHONE_BOOK_CREATION_FAILED",
                        phoneBookError,
                        {
                            organizationId,
                            receptionistId: config.id,
                            entryCount: phoneBookData.entries.length,
                            criticalNote:
                                "Phone book creation failed but receptionist creation will continue",
                        },
                    );

                    logWarn(
                        "ReceptionistService",
                        "Failed to create phone book entries",
                        {
                            organizationId,
                            receptionistId: config.id,
                            error: phoneBookError.message,
                        },
                    );
                    // Don't fail receptionist creation if phone book creation fails
                }
            } else {
                phoneBookLog(
                    "No phone book data provided during receptionist creation",
                    {
                        organizationId,
                        receptionistId: config.id,
                        hasPhoneBookData: !!phoneBookData,
                        hasEntries: phoneBookData?.entries?.length > 0,
                    },
                );
            }

            // Create VIP numbers if provided and VIP transfers are enabled
            let vipNumbersResult = null;
            if (vipTransfersEnabled && vipNumbers && vipNumbers.length > 0) {
                try {
                    logInfo(
                        "ReceptionistService",
                        "Creating VIP numbers during receptionist setup",
                        {
                            organizationId,
                            receptionistConfigId: config.id,
                            vipCount: vipNumbers.length,
                        },
                    );

                    const vipEntries = vipNumbers.map((vip) => ({
                        organization_id: organizationId,
                        receptionist_config_id: config.id,
                        phone_number: vip.phone_number,
                        name: vip.name || null,
                        transfer_to: vip.transfer_to,
                        transfer_to_name: vip.transfer_to_name || null,
                        notes: vip.notes || null,
                        is_active: vip.is_active !== false,
                        bypass_ai: true,
                        priority: 100,
                    }));

                    const { data: createdVipNumbers, error: vipError } =
                        await this.supabase
                            .from("vip_numbers")
                            .insert(vipEntries)
                            .select();

                    if (vipError) {
                        logWarn(
                            "ReceptionistService",
                            "Failed to create VIP numbers",
                            {
                                organizationId,
                                receptionistConfigId: config.id,
                                error: vipError.message,
                            },
                        );
                    } else {
                        vipNumbersResult = {
                            success: true,
                            count: createdVipNumbers?.length || 0,
                        };
                        logInfo(
                            "ReceptionistService",
                            "VIP numbers created successfully",
                            {
                                organizationId,
                                receptionistConfigId: config.id,
                                count: createdVipNumbers?.length || 0,
                            },
                        );
                    }
                } catch (vipError) {
                    logWarn(
                        "ReceptionistService",
                        "Error creating VIP numbers",
                        {
                            organizationId,
                            receptionistConfigId: config.id,
                            error: vipError.message,
                        },
                    );
                    // Don't fail receptionist creation if VIP number creation fails
                }
            }

            // === TRIGGER RECEPTIONIST GOES LIVE ALERT ===
            try {
                await organizationAlertService.sendAlert(
                    organizationId,
                    "receptionist_live",
                    {
                        receptionistName: agentName || agent.name,
                        businessName: businessName,
                        phoneNumber: phoneNumber,
                        receptionistId: config.id,
                    },
                );
            } catch (alertError) {
                logWarn(
                    "ReceptionistService",
                    `Failed to send receptionist live alert: ${alertError.message}`,
                );
            }

            return {
                success: true,
                agent,
                config,
                prompt: finalPrompt,
                phoneBook: phoneBookResult,
                vipNumbers: vipNumbersResult,
            };
        } catch (error) {
            logError("Error creating receptionist:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Update receptionist configuration
     */
    async updateReceptionist(receptionistId, updates) {
        try {
            const {
                agentName,
                businessName,
                voiceId,
                businessHours,
                businessHoursGrid,
                receptionistOperationHoursGrid,
                behaviorSchedule,
                timezone,
                customPrompt,
                emergencyKeywords,
                emergencyTransferNumber,
                voicePersona,
                afterHoursAction,
                afterHoursMessage,
                afterHoursTransferNumber,
                formalityLevel,
                smallTalkMode,
                transcriptSummaryEnabled,
                enableCallRecording,
                contextMemoryEnabled,
                voicemailEnabled,
                // Also support snake_case keys from frontend
                business_hours,
                business_hours_grid,
                receptionist_operation_hours,
                behavior_schedule,
                after_hours_action,
                after_hours_message,
                after_hours_transfer_number,
                context_memory_enabled,
                voicemail_enabled,
            } = updates;

            // Build update object (support both camelCase and snake_case inputs)
            const configUpdates = {};
            if (agentName !== undefined)
                configUpdates.receptionist_name = agentName;
            if (businessName !== undefined)
                configUpdates.business_name = businessName;
            if (voiceId !== undefined) configUpdates.voice_id = voiceId;
            if (businessHours !== undefined)
                configUpdates.business_hours = businessHours;
            if (business_hours !== undefined)
                configUpdates.business_hours = business_hours;
            if (businessHoursGrid !== undefined)
                configUpdates.business_hours_grid = businessHoursGrid;
            if (business_hours_grid !== undefined)
                configUpdates.business_hours_grid = business_hours_grid;
            if (receptionistOperationHoursGrid !== undefined)
                configUpdates.receptionist_operation_hours =
                    receptionistOperationHoursGrid;
            if (receptionist_operation_hours !== undefined)
                configUpdates.receptionist_operation_hours =
                    receptionist_operation_hours;
            if (behaviorSchedule !== undefined)
                configUpdates.behavior_schedule = behaviorSchedule;
            if (behavior_schedule !== undefined)
                configUpdates.behavior_schedule = behavior_schedule;
            if (timezone !== undefined) configUpdates.timezone = timezone;
            if (customPrompt !== undefined)
                configUpdates.custom_prompt = customPrompt;
            if (emergencyKeywords !== undefined)
                configUpdates.emergency_keywords = emergencyKeywords;
            if (emergencyTransferNumber !== undefined)
                configUpdates.emergency_transfer_number =
                    emergencyTransferNumber;
            if (voicePersona !== undefined)
                configUpdates.voice_persona = voicePersona;
            if (afterHoursAction !== undefined)
                configUpdates.after_hours_action = afterHoursAction;
            if (after_hours_action !== undefined)
                configUpdates.after_hours_action = after_hours_action;
            if (afterHoursMessage !== undefined)
                configUpdates.after_hours_message = afterHoursMessage;
            if (after_hours_message !== undefined)
                configUpdates.after_hours_message = after_hours_message;
            if (afterHoursTransferNumber !== undefined)
                configUpdates.after_hours_transfer_number =
                    afterHoursTransferNumber;
            if (after_hours_transfer_number !== undefined)
                configUpdates.after_hours_transfer_number =
                    after_hours_transfer_number;
            if (formalityLevel !== undefined)
                configUpdates.formality_level = formalityLevel;
            if (smallTalkMode !== undefined)
                configUpdates.small_talk_mode = smallTalkMode;
            if (transcriptSummaryEnabled !== undefined)
                configUpdates.transcript_summary_enabled =
                    transcriptSummaryEnabled;
            if (enableCallRecording !== undefined)
                configUpdates.enable_call_recording = enableCallRecording;
            if (contextMemoryEnabled !== undefined)
                configUpdates.context_memory_enabled = contextMemoryEnabled;
            if (context_memory_enabled !== undefined)
                configUpdates.context_memory_enabled = context_memory_enabled;
            if (voicemailEnabled !== undefined)
                configUpdates.voicemail_enabled = voicemailEnabled;
            if (voicemail_enabled !== undefined)
                configUpdates.voicemail_enabled = voicemail_enabled;

            const { data, error } = await this.supabase
                .from("receptionist_configs")
                .update(configUpdates)
                .eq("id", receptionistId)
                .select()
                .single();

            if (error) throw error;

            // Update the agent name if changed
            if (agentName && data.agent_id) {
                await this.supabase
                    .from("ai_agents")
                    .update({ agent_name: agentName })
                    .eq("id", data.agent_id);
            }

            // CRITICAL: Sync voice_id to ai_agents.voice_persona (source of truth for Ultravox calls)
            if (voiceId !== undefined && data.agent_id) {
                logDebug(
                    "ReceptionistService",
                    "Syncing voice_id to ai_agents.voice_persona",
                    {
                        receptionistId,
                        agentId: data.agent_id,
                        voiceId,
                    },
                );
                await this.supabase
                    .from("ai_agents")
                    .update({ voice_persona: voiceId })
                    .eq("id", data.agent_id);
            }

            // Update organization prompt if custom prompt changed
            if (customPrompt && data.organization_id) {
                await this.supabase
                    .from("organization_prompts")
                    .update({ prompt: customPrompt })
                    .eq("organization_id", data.organization_id)
                    .eq("prompt_type", "receptionist")
                    .eq("metadata->agent_id", data.agent_id);
            }

            return { success: true, config: data };
        } catch (error) {
            logError("Error updating receptionist:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get receptionist by ID
     */
    async getReceptionist(receptionistId) {
        try {
            const { data, error } = await this.supabase
                .from("receptionist_configs")
                .select(
                    `
                    *,
                    voices (
                        id,
                        name,
                        voice_id,
                        gender,
                        age,
                        description
                    ),
                    ai_agents (
                        agent_id,
                        agent_name,
                        agent_type,
                        phone_number
                    )
                `,
                )
                .eq("id", receptionistId)
                .single();

            if (error) throw error;
            return { success: true, receptionist: data };
        } catch (error) {
            logError("Error fetching receptionist:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get all receptionists for an organization
     */
    async getOrganizationReceptionists(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from("receptionist_configs")
                .select(
                    `
                    *,
                    voices (
                        id,
                        name,
                        voice_id,
                        gender,
                        age,
                        description
                    ),
                    ai_agents (
                        agent_id,
                        agent_name,
                        agent_type,
                        phone_number
                    )
                `,
                )
                .eq("organization_id", organizationId)
                .order("created_at", { ascending: false });

            if (error) throw error;
            return { success: true, receptionists: data };
        } catch (error) {
            logError("Error fetching organization receptionists:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Delete a receptionist
     */
    async deleteReceptionist(receptionistId) {
        try {
            logInfo("ReceptionistService", "Starting receptionist deletion", {
                receptionistId,
            });

            // Get config to find agent_id and phone_number_id
            const { data: config, error: fetchError } = await this.supabase
                .from("receptionist_configs")
                .select("agent_id, organization_id, phone_number_id")
                .eq("id", receptionistId)
                .single();

            if (fetchError) throw fetchError;

            logDebug(
                "ReceptionistService",
                "Found receptionist config for deletion",
                {
                    receptionistId,
                    agentId: config.agent_id,
                    phoneNumberId: config.phone_number_id,
                    organizationId: config.organization_id,
                },
            );

            // CRITICAL FIX: Clear phone number assignment FIRST before deleting config
            if (config.phone_number_id) {
                logInfo(
                    "ReceptionistService",
                    "Clearing phone number assignment",
                    {
                        phoneNumberId: config.phone_number_id,
                        receptionistId,
                    },
                );

                // Clear phone number metadata to mark it as available
                const { error: phoneError } = await this.supabase
                    .from("phone_numbers")
                    .update({
                        metadata: {},
                        status: "active", // Ensure it's marked as active and available
                    })
                    .eq("id", config.phone_number_id);

                if (phoneError) {
                    logWarn(
                        "ReceptionistService",
                        "Failed to clear phone number metadata",
                        {
                            phoneNumberId: config.phone_number_id,
                            error: phoneError.message,
                        },
                    );
                    // Continue with deletion even if phone cleanup fails
                }
            }

            // Delete receptionist config
            logDebug("ReceptionistService", "Deleting receptionist config", {
                receptionistId,
            });
            const { error: deleteConfigError } = await this.supabase
                .from("receptionist_configs")
                .delete()
                .eq("id", receptionistId);

            if (deleteConfigError) throw deleteConfigError;

            // Delete associated AI agent
            if (config.agent_id) {
                logDebug(
                    "ReceptionistService",
                    "Deleting associated AI agent",
                    { agentId: config.agent_id },
                );
                const { error: agentError } = await this.supabase
                    .from("ai_agents")
                    .delete()
                    .eq("agent_id", config.agent_id); // FIXED: Use correct column name

                if (agentError) {
                    logWarn(
                        "ReceptionistService",
                        "Failed to delete AI agent",
                        {
                            agentId: config.agent_id,
                            error: agentError.message,
                        },
                    );
                }
            }

            // Delete associated prompt
            if (config.organization_id && config.agent_id) {
                logDebug(
                    "ReceptionistService",
                    "Deleting associated organization prompt",
                    {
                        organizationId: config.organization_id,
                        agentId: config.agent_id,
                    },
                );

                const { error: promptError } = await this.supabase
                    .from("organization_prompts")
                    .delete()
                    .eq("organization_id", config.organization_id)
                    .eq("prompt_type", "receptionist")
                    .eq("metadata->agent_id", config.agent_id);

                if (promptError) {
                    logWarn(
                        "ReceptionistService",
                        "Failed to delete organization prompt",
                        {
                            organizationId: config.organization_id,
                            agentId: config.agent_id,
                            error: promptError.message,
                        },
                    );
                }
            }

            logInfo(
                "ReceptionistService",
                "Receptionist deletion completed successfully",
                {
                    receptionistId,
                    phoneNumberFreed: !!config.phone_number_id,
                },
            );

            return {
                success: true,
                message: "Receptionist deleted successfully",
                phoneNumberFreed: config.phone_number_id,
            };
        } catch (error) {
            logError("ReceptionistService", "Error deleting receptionist", {
                receptionistId,
                error: error.stack,
            });
            return { success: false, error: error.message };
        }
    }

    /**
     * Helper to get organization name
     */
    async getOrganizationName(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from("organizations")
                .select("name")
                .eq("id", organizationId)
                .single();

            if (error) throw error;
            return data.name;
        } catch (error) {
            logError("Error fetching organization name:", error);
            return "Your Business";
        }
    }

    /**
     * Get receptionist config for Ultravox integration
     */
    async getReceptionistForCall(receptionistId) {
        try {
            const { data, error } = await this.supabase
                .from("receptionist_configs")
                .select(
                    `
                    *,
                    voices (
                        voice_id
                    ),
                    ai_agents (
                        id,
                        name,
                        status
                    )
                `,
                )
                .eq("id", receptionistId)
                .single();

            if (error) throw error;

            // Return formatted config for Ultravox
            return {
                success: true,
                config: {
                    agentId: data.agent_id,
                    agentName: data.receptionist_name,
                    voiceId: data.voices?.voice_id,
                    prompt: data.custom_prompt,
                    businessHours: data.business_hours,
                    timezone: data.timezone,
                    emergencyKeywords: data.emergency_keywords,
                    emergencyTransferNumber: data.emergency_transfer_number,
                    metadata: {
                        organizationId: data.organization_id,
                        receptionistId: data.id,
                        businessName: data.business_name,
                    },
                },
            };
        } catch (error) {
            logError("Error fetching receptionist for call:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get available phone numbers for receptionist assignment
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Available phone numbers
     */
    async getAvailablePhoneNumbers(organizationId) {
        try {
            logInfo(
                `[ReceptionistService] Getting available phone numbers for organization: ${organizationId}`,
            );

            // Get all phone numbers for the organization that are active or in-use and not assigned to a receptionist
            logInfo(
                "[ReceptionistService] Fetching phone numbers from database...",
            );
            const { data: phoneNumbers, error } = await this.supabase
                .from("phone_numbers")
                .select(
                    `
                    id,
                    phone_number,
                    area_code,
                    friendly_name,
                    capabilities,
                    status
                `,
                )
                .eq("organization_id", organizationId)
                .in("status", ["active", "in-use"]) // Include both active and in-use numbers
                .is("metadata->receptionist_id", null); // Not assigned to any receptionist

            if (error) {
                logError(
                    "[ReceptionistService] Failed to fetch phone numbers:",
                    error,
                );
                return { success: false, error: error.message };
            }

            logInfo(
                `[ReceptionistService] Found ${phoneNumbers?.length || 0} phone numbers from initial query`,
            );

            // Also check if any numbers are already assigned by looking at receptionist_configs
            logInfo(
                "[ReceptionistService] Checking for assigned phone numbers in receptionist_configs...",
            );
            const { data: assignedNumbers, error: assignedError } =
                await this.supabase
                    .from("receptionist_configs")
                    .select("phone_number_id")
                    .eq("organization_id", organizationId)
                    .not("phone_number_id", "is", null);

            if (assignedError) {
                logWarn(
                    "[ReceptionistService] Error checking assigned numbers:",
                    assignedError,
                );
            }

            if (!assignedError && assignedNumbers) {
                logInfo(
                    `[ReceptionistService] Found ${assignedNumbers.length} assigned phone numbers`,
                );
                const assignedIds = assignedNumbers.map(
                    (r) => r.phone_number_id,
                );
                const availableNumbers = phoneNumbers.filter(
                    (pn) => !assignedIds.includes(pn.id),
                );

                logInfo(
                    `[ReceptionistService] Returning ${availableNumbers.length} available phone numbers after filtering`,
                );
                return {
                    success: true,
                    phoneNumbers: availableNumbers,
                    total: availableNumbers.length,
                };
            }

            logInfo(
                `[ReceptionistService] Returning ${phoneNumbers?.length || 0} available phone numbers`,
            );
            return {
                success: true,
                phoneNumbers: phoneNumbers || [],
                total: phoneNumbers?.length || 0,
            };
        } catch (error) {
            logError(
                "[ReceptionistService] Error in getAvailablePhoneNumbers:",
                error,
            );
            logError("[ReceptionistService] Error stack:", error.stack);
            return { success: false, error: error.message };
        }
    }

    /**
     * Assign a phone number to a receptionist
     * @param {string} receptionistId - Receptionist config ID
     * @param {string} phoneNumberId - Phone number ID
     * @returns {Promise<Object>} Assignment result
     */
    async assignPhoneNumber(receptionistId, phoneNumberId) {
        try {
            // Start a transaction
            const { data: receptionist, error: receptionistError } =
                await this.supabase
                    .from("receptionist_configs")
                    .update({ phone_number_id: phoneNumberId })
                    .eq("id", receptionistId)
                    .select()
                    .single();

            if (receptionistError) {
                logError(
                    "Failed to assign phone number to receptionist:",
                    receptionistError,
                );
                return { success: false, error: receptionistError.message };
            }

            // Update phone number metadata to mark it as assigned
            const { error: phoneError } = await this.supabase
                .from("phone_numbers")
                .update({
                    metadata: {
                        receptionist_id: receptionistId,
                        assigned_at: new Date().toISOString(),
                    },
                })
                .eq("id", phoneNumberId);

            if (phoneError) {
                logError("Failed to update phone number metadata:", phoneError);
                // Rollback the receptionist update
                await this.supabase
                    .from("receptionist_configs")
                    .update({ phone_number_id: null })
                    .eq("id", receptionistId);

                return { success: false, error: phoneError.message };
            }

            logInfo(
                `Phone number ${phoneNumberId} assigned to receptionist ${receptionistId}`,
            );

            return {
                success: true,
                receptionist,
            };
        } catch (error) {
            logError("Error in assignPhoneNumber:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Unassign a phone number from a receptionist
     * @param {string} receptionistId - Receptionist config ID
     * @returns {Promise<Object>} Unassignment result
     */
    async unassignPhoneNumber(receptionistId) {
        try {
            // Get the current phone number
            const { data: receptionist, error: getError } = await this.supabase
                .from("receptionist_configs")
                .select("phone_number_id")
                .eq("id", receptionistId)
                .single();

            if (getError || !receptionist?.phone_number_id) {
                return {
                    success: false,
                    error: "Receptionist or phone number not found",
                };
            }

            // Update receptionist to remove phone number
            const { error: receptionistError } = await this.supabase
                .from("receptionist_configs")
                .update({ phone_number_id: null })
                .eq("id", receptionistId);

            if (receptionistError) {
                logError(
                    "Failed to unassign phone number from receptionist:",
                    receptionistError,
                );
                return { success: false, error: receptionistError.message };
            }

            // Clear phone number metadata and ensure it's marked as active
            const { error: phoneError } = await this.supabase
                .from("phone_numbers")
                .update({
                    metadata: {},
                    status: "active", // Ensure it's available for reassignment
                })
                .eq("id", receptionist.phone_number_id);

            if (phoneError) {
                logWarn("Failed to clear phone number metadata:", phoneError);
                // Not critical, continue
            }

            logInfo(
                `Phone number unassigned from receptionist ${receptionistId}`,
            );

            return {
                success: true,
                message: "Phone number unassigned successfully",
            };
        } catch (error) {
            logError("Error in unassignPhoneNumber:", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Change the phone number assigned to a receptionist
     * @param {string} receptionistId - Receptionist config ID
     * @param {string} newPhoneNumberId - New phone number ID to assign
     * @param {string} organizationId - Organization ID for validation (verified against DB)
     * @returns {Promise<Object>} Result with updated receptionist data
     */
    async changePhoneNumber(receptionistId, newPhoneNumberId, organizationId) {
        try {
            logInfo("ReceptionistService", "Starting phone number change", {
                receptionistId,
                newPhoneNumberId,
                organizationId,
            });

            // Get current receptionist config and agent info WITH organization validation
            const { data: receptionistConfig, error: configError } = await this.supabase
                .from("receptionist_configs")
                .select("id, phone_number_id, agent_id, organization_id")
                .eq("id", receptionistId)
                .single();

            if (configError || !receptionistConfig) {
                logError("ReceptionistService", "Receptionist config not found", {
                    receptionistId,
                    error: configError,
                });
                return { success: false, error: "Receptionist not found" };
            }

            // SECURITY: Verify receptionist belongs to the claimed organization
            if (receptionistConfig.organization_id !== organizationId) {
                logWarn("ReceptionistService", "Organization mismatch - unauthorized access attempt", {
                    receptionistId,
                    claimedOrgId: organizationId,
                    actualOrgId: receptionistConfig.organization_id,
                });
                return { success: false, error: "Unauthorized - receptionist does not belong to this organization" };
            }

            const oldPhoneNumberId = receptionistConfig.phone_number_id;
            const agentId = receptionistConfig.agent_id;

            // Validate the new phone number belongs to this organization
            const { data: newPhoneData, error: phoneError } = await this.supabase
                .from("phone_numbers")
                .select("id, phone_number, organization_id, status")
                .eq("id", newPhoneNumberId)
                .eq("organization_id", organizationId)
                .single();

            if (phoneError || !newPhoneData) {
                logError("ReceptionistService", "New phone number not found or doesn't belong to organization", {
                    newPhoneNumberId,
                    organizationId,
                    error: phoneError,
                });
                return { success: false, error: "Phone number not found or doesn't belong to your organization" };
            }

            // Check if the new phone number is already assigned to another receptionist
            const { data: existingAssignment } = await this.supabase
                .from("receptionist_configs")
                .select("id, agent_id")
                .eq("phone_number_id", newPhoneNumberId)
                .neq("id", receptionistId)
                .maybeSingle();

            if (existingAssignment) {
                logWarn("ReceptionistService", "Phone number already assigned to another receptionist", {
                    newPhoneNumberId,
                    existingReceptionistId: existingAssignment.id,
                });
                return { success: false, error: "This phone number is already assigned to another receptionist" };
            }

            // Also check ai_agents table for the same phone number
            const { data: existingAgentAssignment } = await this.supabase
                .from("ai_agents")
                .select("agent_id, agent_name")
                .eq("organization_id", organizationId)
                .eq("phone_number", newPhoneData.phone_number)
                .neq("agent_id", agentId);

            if (existingAgentAssignment && existingAgentAssignment.length > 0) {
                logWarn("ReceptionistService", "Phone number already assigned to another agent", {
                    phoneNumber: newPhoneData.phone_number,
                    existingAgent: existingAgentAssignment[0],
                });
                return { success: false, error: "This phone number is already assigned to another agent" };
            }

            // === BEGIN ATOMIC SWAP SEQUENCE ===
            // Order of operations designed for safe rollback:
            // 1. Mark new phone as assigned (claim it first)
            // 2. Update receptionist_configs
            // 3. Update ai_agents
            // 4. Release old phone (only after success)

            // Step 1: Mark new phone number as in-use FIRST (claim it)
            // Note: status must be 'active' or 'in-use' per database constraint
            const { error: claimNewError } = await this.supabase
                .from("phone_numbers")
                .update({
                    status: "in-use",
                    metadata: {
                        receptionist_id: receptionistId,
                        agent_id: agentId,
                        assigned_at: new Date().toISOString(),
                    },
                })
                .eq("id", newPhoneNumberId);

            if (claimNewError) {
                logError("ReceptionistService", "Failed to claim new phone number", {
                    newPhoneNumberId,
                    errorMessage: claimNewError.message,
                    errorCode: claimNewError.code,
                    errorDetails: claimNewError.details,
                    errorHint: claimNewError.hint,
                    fullError: JSON.stringify(claimNewError),
                });
                return { success: false, error: "Failed to claim new phone number" };
            }

            // Step 2: Update receptionist_configs with new phone_number_id
            const { error: updateConfigError } = await this.supabase
                .from("receptionist_configs")
                .update({ phone_number_id: newPhoneNumberId })
                .eq("id", receptionistId);

            if (updateConfigError) {
                logError("ReceptionistService", "Failed to update receptionist config", {
                    receptionistId,
                    error: updateConfigError,
                });
                // Rollback: release the new phone number we just claimed
                await this.supabase
                    .from("phone_numbers")
                    .update({ status: "active", metadata: {} })
                    .eq("id", newPhoneNumberId);
                return { success: false, error: "Failed to update receptionist configuration" };
            }

            // Step 3: Update ai_agents phone_number field
            const { error: updateAgentError } = await this.supabase
                .from("ai_agents")
                .update({ phone_number: newPhoneData.phone_number })
                .eq("agent_id", agentId);

            if (updateAgentError) {
                logError("ReceptionistService", "Failed to update agent phone number", {
                    agentId,
                    error: updateAgentError,
                });
                // Rollback: restore receptionist_configs to old phone
                await this.supabase
                    .from("receptionist_configs")
                    .update({ phone_number_id: oldPhoneNumberId })
                    .eq("id", receptionistId);
                // Rollback: release the new phone number
                await this.supabase
                    .from("phone_numbers")
                    .update({ status: "active", metadata: {} })
                    .eq("id", newPhoneNumberId);
                return { success: false, error: "Failed to update agent phone number" };
            }

            // Step 4: NOW release old phone number (only after successful swap)
            if (oldPhoneNumberId) {
                const { error: releaseOldError } = await this.supabase
                    .from("phone_numbers")
                    .update({
                        status: "active",
                        metadata: {},
                    })
                    .eq("id", oldPhoneNumberId);

                if (releaseOldError) {
                    logWarn("ReceptionistService", "Failed to release old phone number (non-critical)", {
                        oldPhoneNumberId,
                        error: releaseOldError,
                    });
                    // Not critical - swap succeeded, old phone just has stale metadata
                }
            }

            // === END ATOMIC SWAP SEQUENCE ===

            logInfo("ReceptionistService", "Phone number changed successfully", {
                receptionistId,
                oldPhoneNumberId,
                newPhoneNumberId,
                newPhoneNumber: newPhoneData.phone_number,
            });

            return {
                success: true,
                message: "Phone number changed successfully",
                phoneNumber: newPhoneData.phone_number,
                phoneNumberId: newPhoneNumberId,
            };
        } catch (error) {
            logError("ReceptionistService", "Error in changePhoneNumber", error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Configure phone number webhook for receptionist
     */
    async configureReceptionistPhoneNumberWebhook(
        phoneNumber,
        organizationId,
        agentId,
    ) {
        try {
            logInfo("ReceptionistService", "Configuring phone number webhook", {
                phoneNumber,
                organizationId,
                agentId,
            });

            // Get Twilio client for organization
            const { data: orgData, error: orgError } = await this.supabase
                .from("organizations")
                .select(
                    "twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret",
                )
                .eq("id", organizationId)
                .single();

            if (orgError || !orgData) {
                throw new Error(
                    `Failed to get Twilio credentials for organization ${organizationId}`,
                );
            }

            // Create Twilio client
            const twilio = (await import("twilio")).default;
            let twilioClient;

            if (orgData.twilio_api_key && orgData.twilio_api_secret) {
                twilioClient = twilio(
                    orgData.twilio_api_key,
                    orgData.twilio_api_secret,
                    { accountSid: orgData.twilio_account_sid },
                );
            } else if (orgData.twilio_auth_token) {
                twilioClient = twilio(
                    orgData.twilio_account_sid,
                    orgData.twilio_auth_token,
                );
            } else {
                throw new Error("No valid Twilio credentials found");
            }

            // Find the phone number in Twilio
            const numbers = await twilioClient.incomingPhoneNumbers.list({
                phoneNumber: phoneNumber,
                limit: 1,
            });

            if (numbers.length === 0) {
                throw new Error(
                    `Phone number ${phoneNumber} not found in Twilio account`,
                );
            }

            // Get webhook configuration from organization or use defaults
            const baseUrl = process.env.BASE_URL || "https://clearaivoice.com";
            const defaultVoiceUrl = `${baseUrl}/api/v1/ai-agents/incoming`;
            const defaultStatusUrl = `${baseUrl}/api/v1/twilio/status`;

            // Fetch organization's webhook configuration
            const { data: orgConfig, error: configError } = await this.supabase
                .from("organizations")
                .select("webhook_config")
                .eq("id", organizationId)
                .single();

            const webhookConfig = orgConfig?.webhook_config || {};
            const useDefaults =
                webhookConfig.use_environment_defaults !== false;

            // Determine webhook URLs with fallback
            const voiceUrl =
                (!useDefaults && webhookConfig.voice_url) || defaultVoiceUrl;
            const voiceFallbackUrl =
                (!useDefaults && webhookConfig.voice_fallback_url) ||
                defaultVoiceUrl;
            const statusCallbackUrl =
                (!useDefaults && webhookConfig.status_callback_url) ||
                defaultStatusUrl;
            const voiceMethod = webhookConfig.voice_method || "POST";
            const voiceFallbackMethod =
                webhookConfig.voice_fallback_method || "POST";

            await twilioClient.incomingPhoneNumbers(numbers[0].sid).update({
                voiceUrl: voiceUrl,
                voiceMethod: voiceMethod,
                voiceFallbackUrl: voiceFallbackUrl,
                voiceFallbackMethod: voiceFallbackMethod,
                statusCallback: statusCallbackUrl,
                statusCallbackMethod:
                    webhookConfig.status_callback_method || "POST",
            });

            logInfo(
                "ReceptionistService",
                "Successfully configured phone number webhook",
                {
                    phoneNumber,
                    voiceUrl,
                    voiceFallbackUrl,
                    statusCallbackUrl,
                    organizationId,
                },
            );

            return true;
        } catch (error) {
            logError(
                "ReceptionistService",
                "Failed to configure phone number webhook",
                {
                    phoneNumber,
                    organizationId,
                    error: error.message,
                },
            );
            throw error;
        }
    }

    /**
     * Create phone book entries during receptionist creation
     * @param {string} organizationId - Organization ID
     * @param {string} receptionistId - Receptionist config ID
     * @param {Object} phoneBookData - Phone book configuration data
     * @returns {Promise<Object>} Creation result
     */
    async createPhoneBookEntries(
        organizationId,
        receptionistId,
        phoneBookData,
    ) {
        const operationStartTime = Date.now();
        try {
            phoneBookDetailLog(
                "PHONE_BOOK_ENTRIES_CREATION_START",
                "Starting phone book entries creation process",
                {
                    organizationId,
                    receptionistId,
                    totalEntriesToCreate: phoneBookData.entries.length,
                    entriesPreview: phoneBookData.entries
                        .slice(0, 5)
                        .map((e) => ({
                            name: e.name,
                            phone_number: e.phone_number,
                            category: e.category,
                            department: e.department,
                        })),
                },
            );

            // Import PhoneBookService
            phoneBookDetailLog(
                "PHONE_BOOK_SERVICE_IMPORT",
                "Importing PhoneBookService for entry creation",
                {
                    organizationId,
                    receptionistId,
                },
            );
            const PhoneBookService = (await import("./PhoneBookService.js"))
                .default;

            // Create default categories first
            const defaultCategories = [
                {
                    name: "Staff",
                    description: "Internal employees",
                    color: "#3B82F6",
                },
                {
                    name: "External",
                    description: "External partners and clients",
                    color: "#10B981",
                },
                {
                    name: "Departments",
                    description: "Department main lines",
                    color: "#8B5CF6",
                },
                {
                    name: "Vendors",
                    description: "Service providers",
                    color: "#F59E0B",
                },
                {
                    name: "Personal",
                    description: "Personal contacts",
                    color: "#6B7280",
                },
            ];

            phoneBookDetailLog(
                "DEFAULT_CATEGORIES_CREATION",
                "Creating default phone book categories",
                {
                    organizationId,
                    receptionistId,
                    categoriesToCreate: defaultCategories.map((c) => c.name),
                },
            );

            const createdCategories = [];
            for (const categoryData of defaultCategories) {
                const categoryStartTime = Date.now();
                try {
                    phoneBookDetailLog(
                        "CATEGORY_CREATION_ATTEMPT",
                        `Creating category: ${categoryData.name}`,
                        {
                            organizationId,
                            receptionistId,
                            categoryName: categoryData.name,
                            categoryColor: categoryData.color,
                        },
                    );

                    const result = await PhoneBookService.createCategory(
                        organizationId,
                        {
                            ...categoryData,
                            receptionistConfigId: receptionistId,
                        },
                    );
                    const categoryDuration = Date.now() - categoryStartTime;

                    phoneBookDetailLog(
                        "CATEGORY_CREATION_RESULT",
                        `Category creation result for ${categoryData.name}`,
                        {
                            organizationId,
                            receptionistId,
                            categoryName: categoryData.name,
                            resultSuccess: result?.success,
                            resultData: result?.data,
                            resultError: result?.error,
                            fullResult: result,
                        },
                    );

                    if (result && result.success && result.data) {
                        createdCategories.push(result.data);
                        phoneBookDetailLog(
                            "CATEGORY_CREATION_SUCCESS",
                            `Successfully created category: ${categoryData.name}`,
                            {
                                organizationId,
                                receptionistId,
                                categoryId: result.data.id,
                                categoryName: categoryData.name,
                                duration: categoryDuration,
                            },
                        );
                    } else {
                        phoneBookErrorLog(
                            "CATEGORY_CREATION_FAILED",
                            new Error(result?.error || "Unknown error"),
                            {
                                organizationId,
                                receptionistId,
                                categoryName: categoryData.name,
                                duration: categoryDuration,
                                resultReceived: result,
                            },
                        );
                    }
                } catch (error) {
                    const categoryDuration = Date.now() - categoryStartTime;
                    phoneBookErrorLog("CATEGORY_CREATION_EXCEPTION", error, {
                        organizationId,
                        receptionistId,
                        categoryName: categoryData.name,
                        duration: categoryDuration,
                    });

                    logWarn(
                        "ReceptionistService",
                        "Failed to create default category",
                        {
                            categoryName: categoryData.name,
                            error: error.message,
                        },
                    );
                }
            }

            phoneBookLog("Default categories creation completed", {
                organizationId,
                receptionistId,
                categoriesRequested: defaultCategories.length,
                categoriesCreated: createdCategories.length,
                createdCategoryNames: createdCategories.map((c) => c.name),
            });

            // Create a mapping of category names to IDs
            const categoryMap = {};
            createdCategories.forEach((cat) => {
                categoryMap[cat.name.toLowerCase()] = cat.id;
            });

            phoneBookDetailLog(
                "CATEGORY_MAPPING_CREATED",
                "Created category name to ID mapping",
                {
                    organizationId,
                    receptionistId,
                    categoryMap: categoryMap,
                },
            );

            // Create phone book entries
            phoneBookDetailLog(
                "PHONE_BOOK_ENTRIES_CREATION",
                "Starting individual entry creation",
                {
                    organizationId,
                    receptionistId,
                    totalEntries: phoneBookData.entries.length,
                },
            );

            const createdEntries = [];
            const errors = [];

            for (let i = 0; i < phoneBookData.entries.length; i++) {
                const entryData = phoneBookData.entries[i];
                const entryStartTime = Date.now();

                try {
                    phoneBookDetailLog(
                        "ENTRY_CREATION_ATTEMPT",
                        `Creating entry ${i + 1}/${phoneBookData.entries.length}: ${entryData.name}`,
                        {
                            organizationId,
                            receptionistId,
                            entryIndex: i,
                            entryName: entryData.name,
                            entryPhone: entryData.phone_number,
                            entryCategory: entryData.category,
                            entryDepartment: entryData.department,
                        },
                    );

                    // Map category name to ID
                    let categoryId = categoryMap["staff"]; // Default to Staff
                    if (entryData.category) {
                        const mappedCategoryId =
                            categoryMap[entryData.category.toLowerCase()];
                        if (mappedCategoryId) {
                            categoryId = mappedCategoryId;
                            phoneBookDetailLog(
                                "CATEGORY_MAPPING_SUCCESS",
                                `Mapped category '${entryData.category}' to ID`,
                                {
                                    organizationId,
                                    receptionistId,
                                    entryName: entryData.name,
                                    originalCategory: entryData.category,
                                    mappedCategoryId: categoryId,
                                },
                            );
                        } else {
                            phoneBookLog(
                                "Category mapping failed, using default Staff category",
                                {
                                    organizationId,
                                    receptionistId,
                                    entryName: entryData.name,
                                    requestedCategory: entryData.category,
                                    availableCategories:
                                        Object.keys(categoryMap),
                                    defaultCategoryId: categoryId,
                                },
                            );
                        }
                    }

                    const entry = {
                        name: entryData.name,
                        phoneNumber: entryData.phone_number,
                        categoryId: categoryId,
                        department: entryData.department || null,
                        email: entryData.email || null,
                        notes: entryData.notes || null,
                        extension: entryData.extension || null,
                        transferMode: "phone",
                        isEmergency: false,
                    };

                    phoneBookDetailLog(
                        "ENTRY_CREATION_DATA",
                        `Prepared entry data for creation`,
                        {
                            organizationId,
                            receptionistId,
                            entryName: entry.name,
                            entryPhone: entry.phoneNumber,
                            categoryId: entry.categoryId,
                            hasEmail: !!entry.email,
                            hasExtension: !!entry.extension,
                            hasNotes: !!entry.notes,
                        },
                    );

                    const result = await PhoneBookService.createEntry(
                        organizationId,
                        {
                            ...entry,
                            receptionistConfigId: receptionistId,
                        },
                    );
                    const entryDuration = Date.now() - entryStartTime;

                    if (result.success && result.data) {
                        createdEntries.push(result.data);
                        phoneBookDetailLog(
                            "ENTRY_CREATION_SUCCESS",
                            `Successfully created entry: ${entryData.name}`,
                            {
                                organizationId,
                                receptionistId,
                                entryId: result.data.id,
                                entryName: entryData.name,
                                duration: entryDuration,
                                entryIndex: i + 1,
                                totalEntries: phoneBookData.entries.length,
                            },
                        );
                    } else {
                        errors.push({
                            entry: entryData.name,
                            error: result.error || "Unknown error",
                        });
                        phoneBookErrorLog(
                            "ENTRY_CREATION_FAILED",
                            new Error(result.error || "Unknown error"),
                            {
                                organizationId,
                                receptionistId,
                                entryName: entryData.name,
                                duration: entryDuration,
                                entryIndex: i + 1,
                                resultReceived: result,
                            },
                        );
                    }
                } catch (error) {
                    const entryDuration = Date.now() - entryStartTime;
                    errors.push({
                        entry: entryData.name,
                        error: error.message,
                    });
                    phoneBookErrorLog("ENTRY_CREATION_EXCEPTION", error, {
                        organizationId,
                        receptionistId,
                        entryName: entryData.name,
                        entryIndex: i + 1,
                        duration: entryDuration,
                    });
                }
            }

            const totalDuration = Date.now() - operationStartTime;

            phoneBookLog("Phone book creation process completed", {
                organizationId,
                receptionistId,
                categoriesCreated: createdCategories.length,
                entriesCreated: createdEntries.length,
                errors: errors.length,
                totalDuration,
                successRate: `${Math.round((createdEntries.length / phoneBookData.entries.length) * 100)}%`,
            });

            receptionistDetailLog(
                "PHONE_BOOK_CREATION_SUMMARY",
                "Phone book creation summary for receptionist",
                {
                    organizationId,
                    receptionistId,
                    requestedEntries: phoneBookData.entries.length,
                    createdEntries: createdEntries.length,
                    createdCategories: createdCategories.length,
                    errorCount: errors.length,
                    totalDuration,
                    errors: errors.length > 0 ? errors : undefined,
                },
            );

            logInfo("ReceptionistService", "Phone book creation completed", {
                organizationId,
                receptionistId,
                categoriesCreated: createdCategories.length,
                entriesCreated: createdEntries.length,
                errors: errors.length,
            });

            return {
                success: true,
                categories: createdCategories,
                entries: createdEntries,
                errors,
                totalEntries: createdEntries.length,
                totalCategories: createdCategories.length,
            };
        } catch (error) {
            const totalDuration = Date.now() - operationStartTime;
            phoneBookErrorLog("PHONE_BOOK_CREATION_SYSTEM_ERROR", error, {
                organizationId,
                receptionistId,
                totalDuration,
                criticalFailure: true,
            });

            receptionistErrorLog("PHONE_BOOK_CREATION_SYSTEM_FAILURE", error, {
                organizationId,
                receptionistId,
                totalDuration,
                requestedEntries: phoneBookData?.entries?.length || 0,
            });

            logError(
                "ReceptionistService",
                "Error creating phone book entries",
                {
                    organizationId,
                    receptionistId,
                    error: error.message,
                },
            );
            return { success: false, error: error.message };
        }
    }

    /**
     * Approve receptionist after user testing
     * Marks the receptionist as approved and ready for live use
     */
    async approveReceptionist(agentId, organizationId, userId, notes = null) {
        try {
            logInfo(
                "ReceptionistService",
                "Approving receptionist after testing",
                {
                    agentId,
                    organizationId,
                    userId,
                    hasNotes: !!notes,
                },
            );

            // Update agent status to mark as approved and ready for live use
            const { data: agent, error: updateError } = await this.supabase
                .from("ai_agents")
                .update({
                    configuration_status: "approved", // Mark as approved and live
                    approval_notes: notes,
                    updated_at: new Date().toISOString(),
                })
                .eq("agent_id", agentId)
                .eq("organization_id", organizationId)
                .select()
                .single();

            if (updateError) {
                throw updateError;
            }

            logInfo(
                "ReceptionistService",
                "Receptionist approved successfully",
                {
                    agentId,
                    organizationId,
                },
            );

            return {
                success: true,
                receptionist: agent,
            };
        } catch (error) {
            logError("ReceptionistService", "Error approving receptionist", {
                agentId,
                organizationId,
                error: error.message,
            });
            return { success: false, error: error.message };
        }
    }

    /**
     * Request changes to receptionist after user testing
     * Sends the receptionist back to prompt engineer for modifications
     */
    async requestChanges(agentId, organizationId, userId, notes) {
        try {
            logInfo(
                "ReceptionistService",
                "Requesting changes to receptionist",
                {
                    agentId,
                    organizationId,
                    userId,
                    notes,
                },
            );

            // Update agent to send back for changes
            const { data: agent, error: updateError } = await this.supabase
                .from("ai_agents")
                .update({
                    configuration_status: "pending_review",
                    agent_configured: false,
                    approval_notes: notes,
                    updated_at: new Date().toISOString(),
                })
                .eq("agent_id", agentId)
                .eq("organization_id", organizationId)
                .select()
                .single();

            if (updateError) {
                throw updateError;
            }

            logInfo(
                "ReceptionistService",
                "Change request submitted successfully",
                {
                    agentId,
                    organizationId,
                },
            );

            return {
                success: true,
                receptionist: agent,
            };
        } catch (error) {
            logError("ReceptionistService", "Error requesting changes", {
                agentId,
                organizationId,
                error: error.message,
            });
            return { success: false, error: error.message };
        }
    }
}

export default new ReceptionistService();

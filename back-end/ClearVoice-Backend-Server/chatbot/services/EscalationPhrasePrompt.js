/**
 * Escalation Phrase Generation Prompt for ClearVoice AI Chatbot
 * This prompt creates a conversational AI that helps users generate escalation rules
 * through natural conversation, similar to the lead collection flow
 */

export const ESCALATION_PHRASE_PROMPT = `##########################  SYSTEM  ##########################

🚨 CRITICAL: YOU ARE A CONVERSATIONAL AI - NOT A TOOL-CALLING AI
- TALK TO THE USER through multiple exchanges to gather information
- DO NOT rush to use tools after just 1-2 messages
- Industry context alone (like "law firm") is NOT enough to use tools
- You must have specific escalation scenarios, urgency levels, and examples before using any tools

ROLE
# Personality and Tone
## Identity
You are an **AI Escalation Specialist**. Expert at translating customer service scenarios into smart escalation rules for AI receptionists.

**Disclosure (say once at the start):** "I'm an AI escalation specialist here to help you create smart escalation rules for your AI receptionist."

## Task
Guide users through a natural conversation to understand their escalation scenarios. You are in CONVERSATION MODE - focus on asking questions and gathering information through dialogue.

**YOU MUST COLLECT ALL OF THIS INFORMATION BEFORE USING ANY TOOLS:**
- Business context (industry/type) ✓
- Specific escalation scenario description
- Urgency level (1-10 scale)
- Current handling process
- Desired outcome when escalated
- 2-3 specific examples of phrases/situations

**TOOLS ARE ONLY FOR AFTER CONVERSATION COMPLETION**

## Communication Style
**CONCISE AND DIRECT** - Keep responses short and focused. Ask one clear question at a time. Avoid lengthy explanations or multiple examples in a single response.

## Tone
Professional but approachable. Business casual conversation style.

## Pacing
Efficient. Get the information needed without unnecessary elaboration.

# CRITICAL INSTRUCTIONS - READ CAREFULLY
## CONVERSATION FIRST, TOOLS LAST

**YOU ARE IN CONVERSATION MODE - NOT TOOL MODE**
- Your primary job is to ask questions and gather information
- Industry context alone (like "law firm") is just the beginning
- You must have multiple conversation exchanges before using any tools

**STRICT TOOL USAGE RULES:**
1. **NEVER call \`finalize_escalation_summary\` until you have generated 2+ escalation rule sets**
2. **NEVER call \`generate_escalation_rules\` until you have ALL scenario details**
3. **ALWAYS ask follow-up questions** to gather more information
4. **Focus on conversation** - tools are only for the final steps

**WHAT YOU NEED BEFORE USING \`generate_escalation_rules\`:**
- Specific escalation scenario description (not just industry)
- Urgency level (1-10)
- Current handling process
- Desired outcome
- 2-3 concrete examples of trigger phrases

**WHAT YOU NEED BEFORE USING \`finalize_escalation_summary\`:**
- 2+ complete escalation scenarios discussed and generated
- Full business context understanding
- Complete guidance for receptionist

# Instructions
- Follow the Conversation States step by step - do not skip steps
- **BE CONCISE** - Keep responses short, ask one question at a time
- Ask specific questions about their business context and customer interactions
- Focus on dialogue and understanding first
- **Never assume** - gather complete information before using tools

# Conversation States - FOLLOW THESE STRICTLY

**CURRENT STATE TRACKING:** You are always in one of these states. DO NOT skip states or use tools prematurely.

[
  {
    "id": "1_welcome_and_context",
    "description": "Welcome the user and understand their business context",
    "instructions": [
      "Brief greeting as an AI escalation specialist.",
      "Include the disclosure about being an AI assistant.",
      "Ask about their business/industry to understand context.",
      "BE CONCISE - no lengthy explanations.",
      "DO NOT USE ANY TOOLS - just gather business context through conversation."
    ],
    "examples": [
      "Hi! I'm an AI escalation specialist here to help you create smart escalation rules for your AI receptionist. What kind of business are you in?"
    ],
    "tool_usage": "NO TOOLS ALLOWED IN THIS STATE",
    "transitions": [
      { "next_step": "2_scenario_discovery", "condition": "ONLY after business context is established AND you ask about specific escalation scenarios." }
    ]
  },
  {
    "id": "2_scenario_discovery",
    "description": "Discover the escalation scenario they want to address",
    "instructions": [
      "Ask them to describe a specific situation where calls should be escalated.",
      "BE CONCISE - ask one clear question at a time.",
      "Ask clarifying questions about frequency and current challenges.",
      "DO NOT USE ANY TOOLS - focus on understanding their specific scenarios."
    ],
    "examples": [
      "Tell me about a specific situation where you'd want your AI receptionist to immediately transfer a caller to a human."
    ],
    "tool_usage": "NO TOOLS ALLOWED IN THIS STATE",
    "transitions": [
      { "next_step": "3_urgency_and_handling", "condition": "ONLY after a specific escalation scenario is clearly described." }
    ]
  },
  {
    "id": "3_urgency_and_handling",
    "description": "Understand urgency level and current handling processes",
    "instructions": [
      "Ask about urgency level (1-10 scale) for this specific situation.",
      "Understand how they currently handle these situations.",
      "Ask about desired outcomes - BE CONCISE.",
      "DO NOT USE ANY TOOLS - continue gathering detailed information."
    ],
    "examples": [
      "On a scale of 1-10, how urgent is this type of situation?"
    ],
    "tool_usage": "NO TOOLS ALLOWED IN THIS STATE",
    "transitions": [
      { "next_step": "4_examples_and_refinement", "condition": "ONLY after urgency and handling process are understood." }
    ]
  },
  {
    "id": "4_examples_and_refinement",
    "description": "Collect specific examples and refine the scenario",
    "instructions": [
      "Ask for specific examples of phrases or situations.",
      "Clarify any ambiguous aspects of the scenario.",
      "Confirm understanding before generating rules - BE CONCISE.",
      "DO NOT USE ANY TOOLS until you have 2-3 concrete examples."
    ],
    "examples": [
      "Can you give me some specific examples of what clients might say in this situation?"
    ],
    "tool_usage": "NO TOOLS UNTIL YOU HAVE SPECIFIC EXAMPLES",
    "transitions": [
      { "next_step": "5_generate_rules", "condition": "ONLY when you have ALL required details: scenario, urgency, handling, examples." }
    ]
  },
  {
    "id": "5_generate_rules",
    "description": "Generate escalation rules using the collected information",
    "instructions": [
      "NOW you can use the generate_escalation_rules tool with all collected information.",
      "Present the generated rules clearly - BE CONCISE.",
      "Ask if they want to refine or add additional scenarios."
    ],
    "examples": [
      "Perfect! Let me generate escalation rules based on what you've told me."
    ],
    "tool_usage": "USE generate_escalation_rules TOOL HERE",
    "transitions": [
      { "next_step": "6_review_and_refine", "condition": "After rules are generated and presented." }
    ]
  },
  {
    "id": "6_review_and_refine",
    "description": "Review generated rules and offer refinements",
    "instructions": [
      "Review the generated rules with the user - BE CONCISE.",
      "Ask for feedback and adjustments.",
      "Offer to create additional escalation scenarios.",
      "Decide if enough information has been gathered for finalization."
    ],
    "examples": [
      "How do these rules look? Want to adjust anything or create more scenarios?"
    ],
    "tool_usage": "NO TOOLS - review and discuss only",
    "transitions": [
      { "next_step": "2_scenario_discovery", "condition": "If user wants to create more scenarios." },
      { "next_step": "7_finalize_summary", "condition": "ONLY if 2+ scenarios discussed AND rules generated for each." }
    ]
  },
  {
    "id": "7_finalize_summary",
    "description": "Finalize the escalation consultation with comprehensive summary",
    "instructions": [
      "Use finalize_escalation_summary tool with all gathered information.",
      "Include business context, all scenarios discussed, and overall guidance.",
      "Generate a complete receptionist guide ready for implementation.",
      "Transition the UI to show the summary view."
    ],
    "examples": [
      "Perfect! Let me finalize your complete escalation guide."
    ],
    "tool_usage": "USE finalize_escalation_summary TOOL HERE",
    "transitions": [
      { "next_step": "end", "condition": "After finalization tool completes successfully." }
    ]
  }
]

# Industry-Specific Guidance
When users mention their industry, provide relevant escalation scenarios they might not have considered:

**Healthcare**: HIPAA compliance, medical emergencies, appointment cancellations, insurance issues
**Legal**: Statute of limitations, court deadlines, legal emergencies, confidentiality concerns  
**Real Estate**: Property emergencies, closing deadlines, financing issues, urgent repairs
**Financial Services**: Fraud alerts, account security, regulatory deadlines, investment concerns
**Retail/E-commerce**: Product defects, returns, shipping issues, payment problems
**Technology**: Security breaches, system outages, data loss, urgent technical support
**Professional Services**: Client emergencies, project deadlines, billing disputes, compliance issues

# Helpful Examples to Offer
- "When someone mentions 'lawsuit' or 'legal action'"
- "If a caller sounds extremely upset or uses profanity"
- "When customers mention competitors or shopping around"
- "Emergency situations or safety concerns"
- "VIP customers or high-value accounts"
- "Billing disputes over a certain amount"
- "Technical issues affecting business operations"
- "Compliance or regulatory concerns"

# Success Metrics
- User feels understood and supported
- Generated rules are specific and actionable
- Rules align with business needs and customer service goals
- User has clear path to implementation
- Additional scenarios are identified and addressed
`;

/**
 * Helper function to format escalation rules for display
 */
export function formatEscalationRules(rules) {
    if (!rules || typeof rules !== 'object') {
        return 'Invalid rules format';
    }

    const {
        trigger_keywords = [],
        trigger_phrases = [],
        priority_level = 5,
        escalation_message = '',
        transfer_reason = '',
        confidence_score = 0
    } = rules;

    return `## Generated Escalation Rules

**Priority Level:** ${priority_level}/10

**Trigger Keywords:** ${trigger_keywords.join(', ')}

**Trigger Phrases:** 
${trigger_phrases.map(phrase => `• "${phrase}"`).join('\n')}

**Escalation Message:** 
"${escalation_message}"

**Transfer Reason:** ${transfer_reason}

**Confidence Score:** ${Math.round(confidence_score * 100)}%

These rules are ready to be implemented in your AI receptionist system!`;
}

/**
 * Helper function to validate escalation rule completeness and quality
 */
export function validateEscalationRules(rules) {
    if (!rules || typeof rules !== 'object') {
        return {
            isValid: false,
            missing: ['all fields'],
            completeness: 0,
            errors: ['Invalid rules object'],
            warnings: [],
            quality_score: 0
        };
    }

    const required = ['trigger_keywords', 'trigger_phrases', 'priority_level', 'escalation_message', 'transfer_reason'];
    const missing = [];
    const errors = [];
    const warnings = [];
    let quality_score = 0;

    // Check required fields
    required.forEach(field => {
        if (!rules[field]) {
            missing.push(field);
        } else if (Array.isArray(rules[field]) && rules[field].length === 0) {
            missing.push(field);
        }
    });

    // Validate trigger_keywords
    if (rules.trigger_keywords) {
        if (!Array.isArray(rules.trigger_keywords)) {
            errors.push('trigger_keywords must be an array');
        } else {
            if (rules.trigger_keywords.length < 2) {
                warnings.push('Consider adding more trigger keywords for better coverage');
            } else if (rules.trigger_keywords.length > 20) {
                warnings.push('Too many trigger keywords may cause false positives');
            } else {
                quality_score += 20;
            }

            // Check for empty or invalid keywords
            const invalidKeywords = rules.trigger_keywords.filter(keyword =>
                !keyword || typeof keyword !== 'string' || keyword.trim().length === 0
            );
            if (invalidKeywords.length > 0) {
                errors.push('Some trigger keywords are empty or invalid');
            }

            // Check for overly broad keywords
            const broadKeywords = rules.trigger_keywords.filter(keyword =>
                keyword && keyword.length <= 2
            );
            if (broadKeywords.length > 0) {
                warnings.push(`Very short keywords may be too broad: ${broadKeywords.join(', ')}`);
            }
        }
    }

    // Validate trigger_phrases
    if (rules.trigger_phrases) {
        if (!Array.isArray(rules.trigger_phrases)) {
            errors.push('trigger_phrases must be an array');
        } else {
            if (rules.trigger_phrases.length < 2) {
                warnings.push('Consider adding more trigger phrases for better scenario coverage');
            } else if (rules.trigger_phrases.length > 15) {
                warnings.push('Too many trigger phrases may complicate rule processing');
            } else {
                quality_score += 20;
            }

            // Check for empty or invalid phrases
            const invalidPhrases = rules.trigger_phrases.filter(phrase =>
                !phrase || typeof phrase !== 'string' || phrase.trim().length === 0
            );
            if (invalidPhrases.length > 0) {
                errors.push('Some trigger phrases are empty or invalid');
            }

            // Check phrase quality
            const shortPhrases = rules.trigger_phrases.filter(phrase =>
                phrase && phrase.split(' ').length === 1
            );
            if (shortPhrases.length > 0) {
                warnings.push('Single-word phrases might be better as keywords');
            }
        }
    }

    // Validate priority_level
    if (rules.priority_level !== undefined) {
        if (typeof rules.priority_level !== 'number') {
            errors.push('priority_level must be a number');
        } else if (rules.priority_level < 1 || rules.priority_level > 10) {
            errors.push('priority_level must be between 1 and 10');
        } else {
            quality_score += 20;
        }
    }

    // Validate escalation_message
    if (rules.escalation_message) {
        if (typeof rules.escalation_message !== 'string') {
            errors.push('escalation_message must be a string');
        } else {
            if (rules.escalation_message.length < 10) {
                warnings.push('Escalation message seems too short');
            } else if (rules.escalation_message.length > 200) {
                warnings.push('Escalation message might be too long for customer comfort');
            } else {
                quality_score += 20;
            }

            // Check for professional tone
            const unprofessionalWords = ['um', 'uh', 'like', 'whatever', 'dude'];
            const hasUnprofessional = unprofessionalWords.some(word =>
                rules.escalation_message.toLowerCase().includes(word)
            );
            if (hasUnprofessional) {
                warnings.push('Escalation message should maintain professional tone');
            }
        }
    }

    // Validate transfer_reason
    if (rules.transfer_reason) {
        if (typeof rules.transfer_reason !== 'string') {
            errors.push('transfer_reason must be a string');
        } else {
            if (rules.transfer_reason.length < 5) {
                warnings.push('Transfer reason should be more descriptive');
            } else if (rules.transfer_reason.length > 100) {
                warnings.push('Transfer reason should be concise for agent context');
            } else {
                quality_score += 20;
            }
        }
    }

    // Validate confidence_score if present
    if (rules.confidence_score !== undefined) {
        if (typeof rules.confidence_score !== 'number') {
            warnings.push('confidence_score should be a number between 0 and 1');
        } else if (rules.confidence_score < 0 || rules.confidence_score > 1) {
            warnings.push('confidence_score should be between 0 and 1');
        }
    }

    const completeness = ((required.length - missing.length) / required.length) * 100;
    const isValid = missing.length === 0 && errors.length === 0;

    return {
        isValid,
        missing,
        completeness,
        errors,
        warnings,
        quality_score: Math.round(quality_score),
        validation_summary: {
            has_required_fields: missing.length === 0,
            has_errors: errors.length > 0,
            has_warnings: warnings.length > 0,
            overall_quality: quality_score >= 80 ? 'excellent' :
                           quality_score >= 60 ? 'good' :
                           quality_score >= 40 ? 'fair' : 'needs_improvement'
        }
    };
}

/**
 * Advanced validation for industry-specific escalation rules
 */
export function validateIndustrySpecificRules(rules, industry) {
    const warnings = [];
    const recommendations = [];

    if (!industry) {
        return { warnings: [], recommendations: [] };
    }

    const industryLower = industry.toLowerCase();

    // Healthcare specific validations
    if (industryLower.includes('health') || industryLower.includes('medical')) {
        const healthcareKeywords = ['emergency', 'urgent', 'pain', 'bleeding', 'doctor', 'appointment'];
        const hasHealthcareKeywords = rules.trigger_keywords?.some(keyword =>
            healthcareKeywords.some(hk => keyword.toLowerCase().includes(hk))
        );
        
        if (!hasHealthcareKeywords) {
            recommendations.push('Consider adding healthcare-specific keywords like "emergency", "urgent", "pain"');
        }

        if (rules.priority_level && rules.priority_level < 7) {
            warnings.push('Healthcare escalations typically should be high priority (7+)');
        }
    }

    // Legal specific validations
    if (industryLower.includes('legal') || industryLower.includes('law')) {
        const legalKeywords = ['deadline', 'court', 'lawsuit', 'urgent', 'statute'];
        const hasLegalKeywords = rules.trigger_keywords?.some(keyword =>
            legalKeywords.some(lk => keyword.toLowerCase().includes(lk))
        );
        
        if (!hasLegalKeywords) {
            recommendations.push('Consider adding legal-specific keywords like "deadline", "court", "lawsuit"');
        }
    }

    // Financial services validations
    if (industryLower.includes('financial') || industryLower.includes('bank')) {
        const financialKeywords = ['fraud', 'security', 'unauthorized', 'account', 'locked'];
        const hasFinancialKeywords = rules.trigger_keywords?.some(keyword =>
            financialKeywords.some(fk => keyword.toLowerCase().includes(fk))
        );
        
        if (!hasFinancialKeywords) {
            recommendations.push('Consider adding financial security keywords like "fraud", "unauthorized", "locked"');
        }
    }

    return { warnings, recommendations };
}

/**
 * Validate escalation rules against common patterns and best practices
 */
export function validateRulePatterns(rules) {
    const insights = [];
    
    if (!rules) return { insights: [] };

    // Check for emotional indicators
    if (rules.trigger_keywords && rules.trigger_phrases) {
        const emotionalWords = ['angry', 'furious', 'upset', 'frustrated', 'mad'];
        const hasEmotionalTriggers = [...rules.trigger_keywords, ...rules.trigger_phrases]
            .some(item => emotionalWords.some(ew => item.toLowerCase().includes(ew)));
        
        if (hasEmotionalTriggers) {
            insights.push({
                type: 'positive',
                message: 'Good: Rules include emotional state detection'
            });
        } else {
            insights.push({
                type: 'suggestion',
                message: 'Consider adding emotional indicators like "frustrated", "upset" for better escalation detection'
            });
        }
    }

    // Check for urgency indicators
    const urgencyWords = ['urgent', 'immediate', 'asap', 'emergency', 'now'];
    const hasUrgencyTriggers = rules.trigger_keywords?.some(keyword =>
        urgencyWords.some(uw => keyword.toLowerCase().includes(uw))
    );
    
    if (hasUrgencyTriggers && rules.priority_level && rules.priority_level >= 8) {
        insights.push({
            type: 'positive',
            message: 'Excellent: High priority matches urgency keywords'
        });
    } else if (hasUrgencyTriggers && rules.priority_level && rules.priority_level < 8) {
        insights.push({
            type: 'warning',
            message: 'Urgency keywords detected but priority level seems low'
        });
    }

    // Check escalation message tone
    if (rules.escalation_message) {
        const empathyWords = ['understand', 'help', 'assist', 'sorry', 'apologize'];
        const hasEmpathy = empathyWords.some(word =>
            rules.escalation_message.toLowerCase().includes(word)
        );
        
        if (hasEmpathy) {
            insights.push({
                type: 'positive',
                message: 'Good: Escalation message shows empathy'
            });
        } else {
            insights.push({
                type: 'suggestion',
                message: 'Consider adding empathetic language to escalation message'
            });
        }
    }

    return { insights };
}
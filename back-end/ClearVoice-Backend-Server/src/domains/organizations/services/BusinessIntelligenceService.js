import { createClient } from '@supabase/supabase-js';
import {
    businessIntelligenceLog,
    businessIntelligenceStepLog,
    businessIntelligenceErrorLog,
    businessIntelligencePerfLog
} from '../../../shared/logging-config.js';

// Helper logging functions to match expected interface
const logInfo = (category, message, data = null) => {
    businessIntelligenceLog(`[${category}] ${message}`, data);
};

const logError = (category, message, data = null) => {
    const error = new Error(message);
    businessIntelligenceErrorLog(category, data?.organizationId || 'unknown', error, data);
};

const logWarn = (category, message, data = null) => {
    businessIntelligenceLog(`[${category}] WARNING: ${message}`, data);
};

/**
 * BusinessIntelligenceService - Automatically extracts business intelligence using Perplexity Sonar Reasoning
 * Focuses on business hours, services, and customer Q&A for AI agent enhancement
 */
class BusinessIntelligenceService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        this.perplexityApiKey = process.env.PERPLEXITY_API_KEY;
        
        if (!this.perplexityApiKey) {
            console.warn('[BusinessIntelligenceService] PERPLEXITY_API_KEY not configured. Business intelligence features will be limited in development mode.');
        }
    }

    /**
     * Main method: Analyze business for AI agent enhancement
     * @param {string} organizationId - Organization UUID
     * @param {string} websiteUrl - Business website URL
     * @param {string} businessName - Business name
     * @param {Object} context - Additional context (industry, type, etc.)
     * @returns {Promise<Object>} Structured business intelligence
     */
    async analyzeBusinessForAI(organizationId, websiteUrl, businessName, context = {}) {
        try {
            businessIntelligenceStepLog('START', organizationId, 'Starting Perplexity Sonar Reasoning analysis', {
                websiteUrl,
                businessName,
                industry: context.industry
            });

            // Check if we already have recent intelligence data
            const existingData = await this.getExistingIntelligence(organizationId);
            if (existingData && this.isDataFresh(existingData.updated_at)) {
                businessIntelligenceStepLog('CACHE_HIT', organizationId, 'Using existing fresh intelligence data', {
                    lastUpdate: existingData.updated_at,
                    confidenceScore: existingData.confidence_score
                });
                return existingData;
            }

            // Core optimized queries for AI agents
            const businessQueries = [
                {
                    key: 'business_hours',
                    query: `What are the exact business hours for ${businessName}? Include specific days of the week and times. Check their website ${websiteUrl} and any Google Business listing. Format as structured hours.`,
                    priority: 'critical'
                },
                {
                    key: 'services_summary', 
                    query: `What services does ${businessName} offer? Provide a clear, concise summary of their main services and specialties. Check ${websiteUrl} for current offerings.`,
                    priority: 'high'
                },
                {
                    key: 'contact_info',
                    query: `What is the contact information for ${businessName}? Include phone number, address, and email if available. Check ${websiteUrl} and business directories.`,
                    priority: 'high'
                },
                {
                    key: 'customer_faqs',
                    query: `What are the most common questions customers ask about ${businessName}? What should customers know about their policies, procedures, or important information? Check ${websiteUrl}.`,
                    priority: 'medium'
                },
                {
                    key: 'business_overview',
                    query: `What does ${businessName} do? Who do they serve? What makes them unique or different from competitors? Check ${websiteUrl} for company information and mission.`,
                    priority: 'medium'
                }
            ];

            const businessData = {};
            const allCitations = [];
            
            // Execute queries with proper rate limiting
            for (const queryObj of businessQueries) {
                try {
                    businessIntelligenceStepLog('QUERY', organizationId, `Executing ${queryObj.key} query`, {
                        priority: queryObj.priority,
                        queryKey: queryObj.key
                    });

                    const result = await this.queryPerplexitySonarReasoning(queryObj.query, websiteUrl);
                    businessData[queryObj.key] = result.content;
                    
                    // Collect citations for verification
                    if (result.citations) {
                        allCitations.push(...result.citations);
                    }
                    
                    // Rate limiting - respect Perplexity API limits
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                } catch (queryError) {
                    businessIntelligenceErrorLog('QUERY_FAILED', organizationId, queryError, {
                        queryKey: queryObj.key,
                        websiteUrl,
                        priority: queryObj.priority
                    });
                    businessData[queryObj.key] = null;
                }
            }

            // Process and structure the raw data
            const structuredData = await this.processBusinessData(businessData, businessName, websiteUrl);
            
            // Store in database with organization scope
            await this.storeBusinessIntelligence(organizationId, websiteUrl, structuredData, allCitations);
            
            // Update organization table with business hours for quick access
            await this.updateOrganizationBusinessData(organizationId, structuredData);
            
            businessIntelligenceStepLog('COMPLETE', organizationId, 'Business intelligence analysis completed', {
                confidenceScore: structuredData.confidence_score,
                businessHoursFound: !!structuredData.business_hours,
                servicesFound: !!structuredData.services_summary,
                contactInfoFound: !!structuredData.contact_info,
                faqsFound: !!(structuredData.common_questions && structuredData.common_questions.length > 0)
            });

            return structuredData;

        } catch (error) {
            businessIntelligenceErrorLog('ANALYSIS_FAILED', organizationId, error, {
                websiteUrl,
                businessName,
                context
            });
            throw error;
        }
    }

    /**
     * Query Perplexity Sonar Reasoning with optimized parameters
     * @param {string} query - The business intelligence query
     * @param {string} websiteUrl - Website URL for context
     * @returns {Promise<Object>} Perplexity response with content and citations
     */
    async queryPerplexitySonarReasoning(query, websiteUrl) {
        const domain = new URL(websiteUrl).hostname;
        
        const response = await fetch('https://api.perplexity.ai/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.perplexityApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.1-sonar-reasoning-128k-online',
                messages: [{
                    role: 'system',
                    content: `You are extracting business intelligence for AI voice agents. Focus on accuracy and provide specific, actionable information. If information is not found, clearly state that.`
                }, {
                    role: 'user', 
                    content: `${query}

Primary source: ${websiteUrl}
Domain: ${domain}

Provide accurate, specific information that an AI receptionist would need to help customers. Structure your response clearly and cite your sources.`
                }],
                temperature: 0.05, // Very low temperature for maximum factual accuracy
                max_tokens: 1200,
                return_citations: true,
                search_domain_filter: [domain], // Focus on the business's own website
                search_recency_filter: "month" // Recent information preferred
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Perplexity API error (${response.status}): ${errorText}`);
        }

        const result = await response.json();
        
        return {
            content: result.choices[0].message.content,
            citations: result.citations || [],
            reasoning: result.choices[0].message.reasoning || null
        };
    }

    /**
     * Process raw Perplexity data into structured format using OpenAI
     * @param {Object} rawData - Raw Perplexity responses
     * @param {string} businessName - Business name
     * @param {string} websiteUrl - Website URL
     * @returns {Promise<Object>} Structured business intelligence
     */
    async processBusinessData(rawData, businessName, websiteUrl) {
        const structuringPrompt = `
Process this business intelligence data into a clean, structured JSON format optimized for AI voice agents:

BUSINESS: ${businessName}
WEBSITE: ${websiteUrl}

RAW INTELLIGENCE DATA:
Business Hours Query: ${rawData.business_hours || 'Not found'}
Services Query: ${rawData.services_summary || 'Not found'}
Contact Info Query: ${rawData.contact_info || 'Not found'}
Customer FAQs Query: ${rawData.customer_faqs || 'Not found'}
Business Overview Query: ${rawData.business_overview || 'Not found'}

Return a JSON object with these exact keys and format:
{
    "business_hours": {
        "monday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "tuesday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "wednesday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "thursday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "friday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "saturday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "sunday": "9:00 AM - 5:00 PM" | "Closed" | "24/7" | "By appointment",
        "special_notes": "Holiday hours, lunch breaks, or other scheduling notes"
    },
    "services_summary": "Clear 1-2 sentence summary of main services offered",
    "business_description": "2-3 sentence description of what the business does and who they serve",
    "contact_info": {
        "phone": "Primary phone number if found",
        "address": "Full address if found", 
        "email": "Primary email if found",
        "website": "${websiteUrl}"
    },
    "common_questions": [
        {
            "question": "Specific customer question",
            "answer": "Clear, helpful answer an AI agent should give"
        }
    ],
    "key_customer_info": "Important policies, procedures, or facts customers should know (pricing policies, appointment requirements, etc.)",
    "ai_agent_notes": "Specific guidance for AI agents on how to handle calls for this business",
    "confidence_score": 0.0-1.0,
    "data_completeness": {
        "has_hours": boolean,
        "has_services": boolean,
        "has_contact": boolean,
        "has_faqs": boolean
    }
}

If specific information is not available, use null for that field. Be accurate and don't make up information.
`;

        try {
            const response = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: 'gpt-4',
                    messages: [{ role: 'user', content: structuringPrompt }],
                    response_format: { type: 'json_object' },
                    temperature: 0.1
                })
            });

            if (!response.ok) {
                throw new Error(`OpenAI API error: ${response.status}`);
            }

            const result = await response.json();
            const structuredData = JSON.parse(result.choices[0].message.content);
            
            // Calculate overall confidence score
            structuredData.confidence_score = this.calculateConfidenceScore(structuredData, rawData);
            
            return structuredData;

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to process business data with OpenAI', {
                error: error.message,
                businessName
            });
            
            // Fallback: return basic structure
            return this.createFallbackBusinessData(businessName, websiteUrl);
        }
    }

    /**
     * Store business intelligence in database with organization scope
     * @param {string} organizationId - Organization UUID
     * @param {string} websiteUrl - Website URL
     * @param {Object} structuredData - Processed business intelligence
     * @param {Array} citations - Perplexity citations
     */
    async storeBusinessIntelligence(organizationId, websiteUrl, structuredData, citations) {
        try {
            // Store detailed intelligence data
            const { error: intelError } = await this.supabase
                .from('organization_business_intelligence')
                .upsert({
                    organization_id: organizationId,
                    website_url: websiteUrl,
                    raw_intelligence_data: structuredData,
                    perplexity_citations: citations,
                    business_hours: structuredData.business_hours,
                    services_summary: structuredData.services_summary,
                    business_description: structuredData.business_description,
                    contact_info: structuredData.contact_info,
                    common_questions: structuredData.common_questions,
                    key_customer_info: structuredData.key_customer_info,
                    confidence_score: structuredData.confidence_score,
                    data_quality_score: this.calculateDataQuality(structuredData),
                    updated_at: new Date().toISOString(),
                    last_verified: new Date().toISOString()
                }, {
                    onConflict: 'organization_id'
                });

            if (intelError) {
                throw new Error(`Failed to store business intelligence: ${intelError.message}`);
            }

            logInfo('BusinessIntelligence', 'Stored business intelligence data', {
                organizationId,
                confidenceScore: structuredData.confidence_score
            });

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to store business intelligence', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Update organization table with quick-access business data
     * @param {string} organizationId - Organization UUID
     * @param {Object} structuredData - Processed business intelligence
     */
    async updateOrganizationBusinessData(organizationId, structuredData) {
        try {
            const { error } = await this.supabase
                .from('organizations')
                .update({
                    business_hours: structuredData.business_hours,
                    business_intelligence: {
                        services_summary: structuredData.services_summary,
                        business_description: structuredData.business_description,
                        key_customer_info: structuredData.key_customer_info,
                        last_updated: new Date().toISOString()
                    },
                    last_intelligence_update: new Date().toISOString(),
                    intelligence_confidence_score: structuredData.confidence_score
                })
                .eq('id', organizationId);

            if (error) {
                throw new Error(`Failed to update organization business data: ${error.message}`);
            }

            logInfo('BusinessIntelligence', 'Updated organization with business hours and intelligence', {
                organizationId,
                hasBusinessHours: !!structuredData.business_hours
            });

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to update organization business data', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get organization business hours for AI agents
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<Object|null>} Business hours object or null
     */
    async getOrganizationBusinessHours(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organizations')
                .select('business_hours, name')
                .eq('id', organizationId)
                .single();

            if (error || !data) {
                logWarn('BusinessIntelligence', 'No business hours found for organization', {
                    organizationId
                });
                return null;
            }

            return {
                business_hours: data.business_hours,
                business_name: data.name
            };

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to get organization business hours', {
                organizationId,
                error: error.message
            });
            return null;
        }
    }

    /**
     * Get complete business intelligence for organization
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<Object|null>} Complete business intelligence or null
     */
    async getBusinessIntelligence(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_business_intelligence')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error || !data) {
                return null;
            }

            return data;

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to get business intelligence', {
                organizationId,
                error: error.message
            });
            return null;
        }
    }

    /**
     * Trigger business intelligence refresh for organization
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<Object>} Updated business intelligence
     */
    async refreshBusinessIntelligence(organizationId) {
        try {
            // Get organization details
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('name, website_url, industry')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                throw new Error('Organization not found');
            }

            if (!org.website_url) {
                throw new Error('No website URL available for organization');
            }

            // Re-analyze the business
            return await this.analyzeBusinessForAI(
                organizationId,
                org.website_url,
                org.name,
                { industry: org.industry }
            );

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to refresh business intelligence', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Format business hours for AI agent consumption
     * @param {Object} businessHours - Business hours object
     * @returns {string} Formatted hours text for AI agents
     */
    formatBusinessHoursForAI(businessHours) {
        if (!businessHours) return "Business hours not available";

        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        const formattedHours = days
            .map(day => {
                const hours = businessHours[day];
                if (!hours || hours === 'Closed') {
                    return `${day.charAt(0).toUpperCase() + day.slice(1)}: Closed`;
                }
                return `${day.charAt(0).toUpperCase() + day.slice(1)}: ${hours}`;
            })
            .join(', ');

        if (businessHours.special_notes) {
            return `${formattedHours}. ${businessHours.special_notes}`;
        }

        return formattedHours;
    }

    /**
     * Check if existing intelligence data is still fresh
     * @param {string} lastUpdate - Last update timestamp
     * @returns {boolean} True if data is fresh (less than 30 days old)
     */
    isDataFresh(lastUpdate) {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        return new Date(lastUpdate) > thirtyDaysAgo;
    }

    /**
     * Get existing intelligence data if available
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<Object|null>} Existing intelligence data
     */
    async getExistingIntelligence(organizationId) {
        const { data, error } = await this.supabase
            .from('organization_business_intelligence')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        return error ? null : data;
    }

    /**
     * Calculate confidence score based on data completeness and quality
     * @param {Object} structuredData - Processed business data
     * @param {Object} rawData - Raw Perplexity responses
     * @returns {number} Confidence score between 0.0 and 1.0
     */
    calculateConfidenceScore(structuredData, rawData) {
        let score = 0.0;
        
        // Business hours found and structured
        if (structuredData.business_hours && Object.keys(structuredData.business_hours).length >= 7) {
            score += 0.3;
        }
        
        // Services summary quality
        if (structuredData.services_summary && structuredData.services_summary.length > 20) {
            score += 0.25;
        }
        
        // Contact information completeness
        if (structuredData.contact_info?.phone) score += 0.15;
        if (structuredData.contact_info?.address) score += 0.1;
        
        // FAQ and customer info availability
        if (structuredData.common_questions && structuredData.common_questions.length > 0) {
            score += 0.1;
        }
        
        if (structuredData.key_customer_info && structuredData.key_customer_info.length > 0) {
            score += 0.1;
        }
        
        return Math.min(score, 1.0);
    }

    /**
     * Calculate data quality score
     * @param {Object} structuredData - Processed business data
     * @returns {number} Data quality score between 0.0 and 1.0
     */
    calculateDataQuality(structuredData) {
        const completeness = structuredData.data_completeness || {};
        
        let qualityScore = 0.0;
        if (completeness.has_hours) qualityScore += 0.4;
        if (completeness.has_services) qualityScore += 0.3;
        if (completeness.has_contact) qualityScore += 0.2;
        if (completeness.has_faqs) qualityScore += 0.1;
        
        return qualityScore;
    }

    /**
     * Create fallback business data structure
     * @param {string} businessName - Business name
     * @param {string} websiteUrl - Website URL
     * @returns {Object} Basic business data structure
     */
    createFallbackBusinessData(businessName, websiteUrl) {
        return {
            business_hours: null,
            services_summary: `${businessName} - Services information not available`,
            business_description: `${businessName} - Business description not available`,
            contact_info: {
                website: websiteUrl
            },
            common_questions: [],
            key_customer_info: "Business information currently being updated",
            ai_agent_notes: "Direct customers to website for current information",
            confidence_score: 0.1,
            data_completeness: {
                has_hours: false,
                has_services: false,
                has_contact: false,
                has_faqs: false
            }
        };
    }

    /**
     * Get business intelligence for AI agent prompt enhancement
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<string>} Formatted business context for AI agents
     */
    async getBusinessContextForAI(organizationId) {
        try {
            const { data: org, error } = await this.supabase
                .from('organizations')
                .select('name, business_hours, business_intelligence')
                .eq('id', organizationId)
                .single();

            if (error || !org) {
                return null;
            }

            const businessHours = org.business_hours;
            const businessIntel = org.business_intelligence;

            if (!businessHours && !businessIntel) {
                return null;
            }

            let context = `\nBUSINESS INFORMATION FOR ${org.name.toUpperCase()}:\n`;

            // Add business hours
            if (businessHours) {
                context += `\nBUSINESS HOURS:\n${this.formatBusinessHoursForAI(businessHours)}\n`;
            }

            // Add services and description
            if (businessIntel?.services_summary) {
                context += `\nSERVICES: ${businessIntel.services_summary}\n`;
            }

            if (businessIntel?.business_description) {
                context += `\nABOUT US: ${businessIntel.business_description}\n`;
            }

            // Add key customer information
            if (businessIntel?.key_customer_info) {
                context += `\nIMPORTANT CUSTOMER INFO: ${businessIntel.key_customer_info}\n`;
            }

            context += `\nWhen customers ask about hours, services, or general business questions, use this information to provide accurate, helpful responses.\n`;

            return context;

        } catch (error) {
            logError('BusinessIntelligence', 'Failed to get business context for AI', {
                organizationId,
                error: error.message
            });
            return null;
        }
    }
}

export default BusinessIntelligenceService;
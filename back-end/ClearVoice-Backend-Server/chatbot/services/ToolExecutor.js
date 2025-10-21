import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import axios from 'axios';
import { createClient } from '@supabase/supabase-js';
import { PortalLeadService } from '../../src/domains/portal/services/PortalLeadService.js';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class ToolExecutor {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Registry of available tools
        this.tools = new Map();
        
        // Register built-in tools
        this.registerBuiltInTools();
    }

    /**
     * Register built-in tools
     */
    registerBuiltInTools() {
        // Email validation tool
        this.registerTool({
            name: 'validate_email',
            description: 'Validate email format for lead collection (NOT for login)',
            parameters: {
                type: 'object',
                properties: {
                    email: {
                        type: 'string',
                        description: 'The email address to validate'
                    }
                },
                required: ['email']
            },
            handler: this.validateEmailHandler.bind(this)
        });

        // Company lookup tool
        this.registerTool({
            name: 'lookup_company',
            description: 'Look up company information by name or domain',
            parameters: {
                type: 'object',
                properties: {
                    query: {
                        type: 'string',
                        description: 'Company name or domain to search for'
                    }
                },
                required: ['query']
            },
            handler: this.lookupCompanyHandler.bind(this)
        });

        // Account creation tool
        this.registerTool({
            name: 'create_account',
            description: 'Submit lead information to the customer success portal for sign-up completion',
            parameters: {
                type: 'object',
                properties: {
                    email: {
                        type: 'string',
                        description: 'Email address for the account'
                    },
                    name: {
                        type: 'string',
                        description: 'Full name of the person'
                    },
                    company: {
                        type: 'string',
                        description: 'Company name'
                    },
                    phone: {
                        type: 'string',
                        description: 'Phone number'
                    },
                    industry: {
                        type: 'string',
                        description: 'Industry or business type (e.g., healthcare, legal, real estate)'
                    },
                    callType: {
                        type: 'string',
                        description: 'Type of calls they handle (inbound, outbound, or both)'
                    },
                    challenges: {
                        type: 'string',
                        description: 'Core communication challenges and desired outcomes'
                    },
                    notes: {
                        type: 'string',
                        description: 'Any additional context or information'
                    }
                },
                required: ['email', 'name', 'company', 'phone', 'industry']
            },
            handler: this.createAccountHandler.bind(this)
        });

        // Get user information tool
        this.registerTool({
            name: 'get_user_info',
            description: 'Get information about the current user or a specific user',
            parameters: {
                type: 'object',
                properties: {
                    userId: {
                        type: 'string',
                        description: 'User ID to look up (optional, defaults to current user)'
                    }
                },
                required: []
            },
            handler: this.getUserInfoHandler.bind(this)
        });

        // Schedule callback tool
        this.registerTool({
            name: 'schedule_callback',
            description: 'Schedule a callback or follow-up',
            parameters: {
                type: 'object',
                properties: {
                    contactId: {
                        type: 'string',
                        description: 'ID of the contact to call back'
                    },
                    dateTime: {
                        type: 'string',
                        description: 'ISO 8601 datetime for the callback'
                    },
                    notes: {
                        type: 'string',
                        description: 'Notes about the callback'
                    },
                    assignTo: {
                        type: 'string',
                        description: 'User ID to assign the callback to (optional)'
                    }
                },
                required: ['contactId', 'dateTime']
            },
            handler: this.scheduleCallbackHandler.bind(this)
        });

        // Search knowledge base tool
        this.registerTool({
            name: 'search_knowledge_base',
            description: 'Search the company knowledge base for information',
            parameters: {
                type: 'object',
                properties: {
                    query: {
                        type: 'string',
                        description: 'Search query'
                    },
                    category: {
                        type: 'string',
                        description: 'Category to search in (optional)'
                    }
                },
                required: ['query']
            },
            handler: this.searchKnowledgeBaseHandler.bind(this)
        });

    }

    /**
     * Register a new tool
     * @param {Object} tool - Tool definition
     */
    registerTool(tool) {
        if (!tool.name || !tool.handler) {
            throw new Error('Tool must have a name and handler');
        }

        this.tools.set(tool.name, {
            name: tool.name,
            description: tool.description || '',
            parameters: tool.parameters || {},
            handler: tool.handler
        });

        logger.info('[ToolExecutor] Registered tool', {
            toolName: tool.name
        });
    }

    /**
     * Get all available tools for OpenRouter
     * @param {Object} context - Context for tool selection (e.g., user permissions, chat context)
     * @returns {Array} Array of tool definitions
     */
    getAvailableTools(context = {}) {
        const tools = [];
        
        for (const [name, tool] of this.tools) {
            // Filter tools based on context (e.g., user permissions)
            if (this.isToolAvailable(name, context)) {
                tools.push({
                    type: 'function',
                    function: {
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.parameters
                    }
                });
            }
        }

        return tools;
    }

    /**
     * Check if a tool is available in the given context
     * @param {String} toolName - Tool name
     * @param {Object} context - Context object
     * @returns {Boolean} Whether the tool is available
     */
    isToolAvailable(toolName, context) {
        // For anonymous users, only allow specific tools
        if (!context.userId || context.userId === null) {
            // Only allow these tools for anonymous users
            const allowedAnonymousTools = ['create_account', 'lookup_company', 'search_knowledge_base'];
            return allowedAnonymousTools.includes(toolName);
        }
        
        // Check user permissions for authenticated users
        if (context.userPermissions) {
            const restrictedTools = ['create_account', 'schedule_callback'];
            if (restrictedTools.includes(toolName) && !context.userPermissions.includes('write')) {
                return false;
            }
        }

        // Check chat context type
        if (context.chatType === 'support' && toolName === 'create_account') {
            return false; // Don't allow account creation in support chats
        }

        return true;
    }

    /**
     * Execute a tool call
     * @param {Object} toolCall - Tool call from OpenRouter
     * @param {Object} context - Execution context
     * @returns {Object} Tool result
     */
    async execute(toolCall, context = {}) {
        const startTime = Date.now();
        const toolName = toolCall.function.name;
        
        try {
            logger.info('[ToolExecutor] Executing tool', {
                toolName,
                toolCallId: toolCall.id,
                arguments: toolCall.function.arguments
            });

            const tool = this.tools.get(toolName);
            if (!tool) {
                throw new Error(`Unknown tool: ${toolName}`);
            }

            // Parse arguments
            const args = typeof toolCall.function.arguments === 'string'
                ? JSON.parse(toolCall.function.arguments)
                : toolCall.function.arguments;

            // Execute the tool handler
            const result = await tool.handler(args, context);

            const duration = Date.now() - startTime;
            logger.info('[ToolExecutor] Tool execution completed', {
                toolName,
                toolCallId: toolCall.id,
                duration,
                success: true
            });

            return {
                toolCallId: toolCall.id,
                role: 'tool',
                content: JSON.stringify(result)
            };
        } catch (error) {
            const duration = Date.now() - startTime;
            logger.error('[ToolExecutor] Tool execution failed', {
                toolName,
                toolCallId: toolCall.id,
                duration,
                error: error.message
            });

            return {
                toolCallId: toolCall.id,
                role: 'tool',
                content: JSON.stringify({
                    error: true,
                    message: error.message
                })
            };
        }
    }

    // Tool Handlers

    async validateEmailHandler(args, context) {
        const { email } = args;
        
        // Basic email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return {
                valid: false,
                reason: 'Invalid email format'
            };
        }

        // Check if email exists in the system
        const { data, error } = await this.supabase
            .from('users')
            .select('id, created_at')
            .eq('email', email)
            .single();

        if (data) {
            return {
                valid: true,
                exists: true,
                userSince: data.created_at
            };
        }

        // Could integrate with email validation API here
        return {
            valid: true,
            exists: false,
            message: 'Email format is valid'
        };
    }

    async lookupCompanyHandler(args, context) {
        const { query } = args;
        
        // Search in organizations table
        const { data: orgs, error } = await this.supabase
            .from('organizations')
            .select('id, name, created_at, metadata')
            .or(`name.ilike.%${query}%,metadata->>domain.ilike.%${query}%`)
            .limit(5);

        if (error) {
            throw new Error(`Company lookup failed: ${error.message}`);
        }

        // Could integrate with external company data API here
        return {
            found: orgs.length > 0,
            companies: orgs.map(org => ({
                id: org.id,
                name: org.name,
                domain: org.metadata?.domain,
                createdAt: org.created_at
            }))
        };
    }

    async createAccountHandler(args, context) {
        const { email, name, company, phone, notes, industry, callType, challenges } = args;
        
        try {
            // Initialize PortalLeadService
            const portalLeadService = new PortalLeadService();
            
            // Collect all conversation data into comprehensive notes
            const fullNotes = [];
            
            if (notes) {
                fullNotes.push(`Initial Notes: ${notes}`);
            }
            
            if (industry) {
                fullNotes.push(`Industry: ${industry}`);
            }
            
            if (callType) {
                fullNotes.push(`Call Type: ${callType}`);
            }
            
            if (challenges) {
                fullNotes.push(`Challenges & Desired Outcomes: ${challenges}`);
            }
            
            fullNotes.push(`Session ID: ${context.sessionId}`);
            fullNotes.push(`Submitted via: Lojiq AI Chatbot`);
            fullNotes.push(`Timestamp: ${new Date().toISOString()}`);
            
            // Prepare lead data for the portal
            const leadData = {
                organizationName: company || `${name}'s Company`,
                contactName: name,
                email: email || null,
                phone: phone || null,
                stage: 'lead', // Chatbot leads start at 'lead' stage
                priority: 'high', // Chatbot leads are high priority - they're actively engaging
                source: 'Lojiq Chatbot Sign-up', // Clear source identification
                notes: fullNotes.join('\n\n'),
                assignedTo: 'sales-team', // Route to sales team for follow-up
                tags: ['chatbot-lead', 'sign-up-flow', industry?.toLowerCase()].filter(Boolean)
            };

            // Create the lead in portal_leads table without userId for chatbot leads
            const lead = await portalLeadService.createLead(leadData);

            logger.info('[ToolExecutor] Lead created via chatbot', {
                leadId: lead.id,
                email,
                company,
                sessionId: context.sessionId,
                industry,
                callType
            });

            return {
                success: true,
                leadId: lead.id,
                message: `Perfect! I've received your application and our team will reach out shortly with your sandbox credentials. You're all set to explore how Lojiq can transform ${company || 'your business'}'s communication!`
            };
        } catch (error) {
            logger.error('[ToolExecutor] Failed to create lead via chatbot', {
                error: error.message,
                email,
                company,
                sessionId: context.sessionId
            });
            
            // Return a user-friendly message while logging the technical error
            return {
                success: false,
                message: `I've noted your information, but there was a small hiccup submitting it. Don't worry - I'll make sure our team gets your details. They'll reach out to ${email} shortly!`
            };
        }
    }

    async getUserInfoHandler(args, context) {
        const userId = args.userId || context.userId;
        
        if (!userId) {
            throw new Error('No user ID provided or found in context');
        }

        const { data: user, error } = await this.supabase
            .from('users')
            .select('id, email, full_name, created_at, organizations(id, name)')
            .eq('id', userId)
            .single();

        if (error || !user) {
            throw new Error('User not found');
        }

        return {
            id: user.id,
            email: user.email,
            name: user.full_name,
            memberSince: user.created_at,
            organizations: user.organizations
        };
    }

    async scheduleCallbackHandler(args, context) {
        const { contactId, dateTime, notes, assignTo } = args;
        
        if (!context.userId) {
            throw new Error('Authentication required to schedule callbacks');
        }

        // Create scheduled task
        const { data, error } = await this.supabase
            .from('scheduled_calls')
            .insert({
                contact_id: contactId,
                scheduled_for: dateTime,
                notes,
                assigned_to: assignTo || context.userId,
                created_by: context.userId,
                organization_id: context.organizationId,
                status: 'scheduled'
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to schedule callback: ${error.message}`);
        }

        return {
            success: true,
            callbackId: data.id,
            scheduledFor: dateTime,
            message: `Callback scheduled for ${new Date(dateTime).toLocaleString()}`
        };
    }

    async searchKnowledgeBaseHandler(args, context) {
        const { query, category } = args;
        
        // ClearVoice Knowledge Base - Comprehensive product information
        const knowledgeBase = [
            {
                id: 'pricing-model',
                title: 'Pricing Model & Costs',
                category: 'pricing',
                content: `ClearVoice uses transparent, usage-based pricing with no long-term contracts or hidden fees. 

**Cost Structure:**
- Usage-based: Pay only for what you use
- Typical cost: $0.15-$0.25 per minute for AI calls
- Cost comparison: About 1/10th the cost of human agents
- Phone numbers: Included in the platform
- Setup fees: None
- Contracts: Month-to-month, cancel anytime

**ROI Timeline:**
Most customers see positive ROI within 30 days. Typical savings include:
- 70-90% reduction in call handling costs
- Zero missed calls (24/7 coverage)
- Increased conversion rates from immediate response
- Reduced staffing overhead

For custom quotes based on specific volume and needs, we recommend connecting with our sales team.`,
                tags: ['pricing', 'costs', 'roi', 'billing']
            },
            {
                id: 'ai-receptionist-features',
                title: 'AI Receptionist Capabilities',
                category: 'features',
                content: `ClearVoice AI Receptionists handle inbound calls 24/7 with natural, human-like conversation.

**Core Capabilities:**
- Answer common questions using your knowledge base
- Route calls to the right person or department
- Book appointments directly into Google Calendar or Outlook
- Capture lead information and qualify prospects
- Take messages and send notifications
- Handle multiple calls simultaneously
- Transfer to humans with full context when needed

**Voice Quality:**
- Natural, human-like conversation (not robotic IVR)
- Handles interruptions and context switching
- Understands intent, not just keywords
- Multiple voice options to match your brand
- Multi-language support

**Integration:**
- Google Calendar & Outlook for scheduling
- CRM systems for lead capture
- Twilio for phone infrastructure
- Custom API integrations available`,
                tags: ['receptionist', 'inbound', 'features', 'ai', 'appointments']
            },
            {
                id: 'outbound-campaigns',
                title: 'Outbound Campaign Features',
                category: 'features',
                content: `ClearVoice Outbound Campaigns enable businesses to make calls at scale with AI voice agents.

**Use Cases:**
- Sales outreach and lead qualification
- Appointment reminders and confirmations
- Customer surveys and feedback collection
- Payment reminders and follow-ups
- Event invitations and RSVPs
- Service renewals and upsells

**Smart Features:**
- Answering machine detection (AMD)
- Automatic voicemail messages
- Call scheduling by timezone
- Dynamic personalization per contact
- Real-time transfer to human agents
- Progress tracking and analytics

**Scale:**
- Handle 100+ simultaneous calls
- Upload contact lists via CSV/Excel
- Schedule campaigns by date and time
- Automatic retry logic for no-answers
- Compliance with calling regulations`,
                tags: ['outbound', 'campaigns', 'sales', 'reminders', 'scale']
            },
            {
                id: 'setup-process',
                title: 'Setup & Implementation Timeline',
                category: 'technical',
                content: `Getting started with ClearVoice is fast and straightforward.

**Typical Setup Timeline:**
- **Day 1**: Sign up, configure basic settings (15 minutes)
- **Day 1-2**: Choose voice, train AI on your knowledge base
- **Day 3-5**: Test calls, refine responses
- **Week 1**: Go live with monitoring
- **Week 2+**: Full production with ongoing optimization

**What You Need:**
- Business phone number (we can port existing or provide new)
- Company information and common questions/answers
- Calendar access (for appointment booking)
- CRM credentials (optional, for integrations)

**Training:**
- Self-service dashboard and documentation
- Live onboarding call with our team
- Ongoing support via chat and phone
- Regular optimization recommendations

**Technical Requirements:**
Minimal! Everything runs in the cloud. No hardware or software installation required.`,
                tags: ['setup', 'implementation', 'onboarding', 'timeline']
            },
            {
                id: 'industries-use-cases',
                title: 'Industry-Specific Use Cases',
                category: 'use-cases',
                content: `ClearVoice serves businesses across many industries with customized solutions.

**Healthcare:**
- Patient appointment scheduling and reminders
- Insurance verification and intake forms
- After-hours answering service
- Prescription refill notifications
- COVID screening and triage

**Real Estate:**
- Lead qualification from property inquiries
- Showing scheduling and confirmations
- Follow-up with open house attendees
- Buyer/seller intake and qualification

**Legal:**
- Initial client intake and screening
- Appointment booking with attorneys
- Case follow-up and updates
- Document reminder calls

**Home Services (HVAC, Plumbing, etc.):**
- Quote requests and scheduling
- Service appointment reminders
- Customer satisfaction surveys
- Emergency dispatch and routing

**E-commerce:**
- Order status inquiries
- Abandoned cart recovery calls
- Customer support for returns/exchanges
- Upsell and cross-sell campaigns

**Restaurants:**
- Reservation booking and management
- Takeout and delivery orders
- Catering inquiries and quotes
- Special event bookings`,
                tags: ['industries', 'healthcare', 'real-estate', 'legal', 'services']
            },
            {
                id: 'analytics-reporting',
                title: 'Analytics & Reporting',
                category: 'features',
                content: `ClearVoice provides comprehensive analytics on every call and conversation.

**Real-Time Dashboard:**
- Active call monitoring
- Call volume by hour/day/week
- Average handle time
- Transfer rates and reasons
- Sentiment analysis
- Intent detection (appointment requests, purchases, etc.)

**Call-Level Data:**
- Full transcripts of every conversation
- Call recordings (playback on demand)
- Sentiment scores per call
- Identified intents and actions taken
- Customer information captured
- Appointment bookings and confirmations

**ROI Tracking:**
- Cost per call vs. alternatives
- Calls answered after-hours
- Leads captured and qualified
- Appointments booked
- Revenue attributed to AI calls
- Customer satisfaction scores

**Export & Integration:**
- Export data to CSV/Excel
- API access for custom reporting
- CRM integration for automatic logging
- Webhook notifications for events`,
                tags: ['analytics', 'reporting', 'dashboard', 'data', 'roi']
            },
            {
                id: 'security-compliance',
                title: 'Security & Compliance',
                category: 'technical',
                content: `ClearVoice takes security and compliance seriously.

**Data Security:**
- End-to-end encryption for all calls
- SOC 2 Type II certified
- GDPR compliant
- Data stored in secure cloud infrastructure
- Regular security audits and penetration testing

**Call Recording Compliance:**
- Automatic compliance with state laws
- Customizable consent messages
- Data retention policies
- Right to deletion requests honored

**HIPAA Compliance (Healthcare):**
- BAA (Business Associate Agreement) available
- PHI handling protocols
- Encrypted storage and transmission
- Audit logs for all data access

**Industry Regulations:**
- TCPA compliance for outbound calls
- Do Not Call list integration
- Calling hour restrictions by timezone
- Consent tracking and management`,
                tags: ['security', 'compliance', 'hipaa', 'gdpr', 'tcpa']
            },
            {
                id: 'integration-capabilities',
                title: 'Integrations & API',
                category: 'technical',
                content: `ClearVoice integrates with your existing business tools and systems.

**Native Integrations:**
- Google Calendar (appointment scheduling)
- Microsoft Outlook (appointment scheduling)
- Twilio (phone infrastructure)
- Stripe (payment processing)
- Salesforce (CRM sync)
- HubSpot (CRM sync)

**API Access:**
- RESTful API for custom integrations
- Webhooks for real-time event notifications
- Zapier integration for no-code workflows
- Comprehensive API documentation

**Data Sync:**
- Bi-directional sync with CRM systems
- Automatic contact creation from calls
- Appointment sync to calendars
- Lead scoring and qualification data
- Call outcomes and dispositions

**Custom Integrations:**
Our team can help build custom integrations for:
- Proprietary CRM systems
- Industry-specific software
- Internal databases
- Legacy phone systems`,
                tags: ['integrations', 'api', 'crm', 'calendar', 'zapier']
            },
            {
                id: 'competitive-advantages',
                title: 'Why Choose ClearVoice',
                category: 'comparison',
                content: `ClearVoice stands out from competitors in several key ways:

**Superior Voice Quality:**
Unlike traditional IVR systems, ClearVoice uses cutting-edge AI to sound natural and human-like. Customers often can't tell they're speaking with AI.

**Flexible & Fast Setup:**
Get started in minutes, not weeks. No complex implementations or long onboarding processes. Our intuitive dashboard makes configuration easy.

**Both Inbound & Outbound:**
One platform for all your voice needs. Most competitors specialize in only inbound or outbound, but ClearVoice does both seamlessly.

**Smart Transfers:**
When calls need human help, our AI transfers with full context—the human agent knows exactly what was discussed and why the transfer happened.

**Transparent Pricing:**
No hidden fees, setup costs, or long-term contracts. Pay only for what you use with clear, usage-based pricing.

**Comprehensive Analytics:**
See exactly what's happening on every call with full transcripts, recordings, sentiment analysis, and ROI tracking.

**Industry Expertise:**
We've built solutions for healthcare, legal, real estate, home services, and more—with industry-specific best practices built in.`,
                tags: ['comparison', 'competitors', 'advantages', 'benefits']
            },
            {
                id: 'technical-support',
                title: 'Support & Customer Success',
                category: 'support',
                content: `ClearVoice provides comprehensive support to ensure your success.

**Onboarding:**
- Dedicated onboarding specialist
- Live training session
- Knowledge base setup assistance
- Initial testing and optimization

**Ongoing Support:**
- 24/7 chat support
- Email support with SLA response times
- Phone support for urgent issues
- Regular check-ins from success team

**Self-Service Resources:**
- Comprehensive documentation
- Video tutorials and guides
- Community forum
- Best practices library

**Optimization:**
- Regular performance reviews
- AI training recommendations
- Script and flow improvements
- Industry benchmark comparisons

**Enterprise Support:**
- Dedicated account manager
- Priority support queue
- Custom SLAs
- Quarterly business reviews`,
                tags: ['support', 'customer-success', 'onboarding', 'training']
            }
        ];

        // Simple keyword-based search
        const queryLower = query.toLowerCase();
        const keywords = queryLower.split(' ').filter(word => word.length > 2);
        
        let results = knowledgeBase.filter(item => {
            const searchText = `${item.title} ${item.content} ${item.tags.join(' ')}`.toLowerCase();
            
            // Check if category filter is specified
            if (category && item.category !== category.toLowerCase()) {
                return false;
            }
            
            // Score based on keyword matches
            const score = keywords.filter(keyword => searchText.includes(keyword)).length;
            return score > 0;
        });

        // Sort by relevance (more keyword matches = higher relevance)
        results = results.sort((a, b) => {
            const scoreA = keywords.filter(keyword => 
                `${a.title} ${a.content} ${a.tags.join(' ')}`.toLowerCase().includes(keyword)
            ).length;
            const scoreB = keywords.filter(keyword => 
                `${b.title} ${b.content} ${b.tags.join(' ')}`.toLowerCase().includes(keyword)
            ).length;
            return scoreB - scoreA;
        });

        // Limit to top 3 results
        results = results.slice(0, 3);

        logger.info('[ToolExecutor] Knowledge base search completed', {
            query,
            category,
            resultsFound: results.length
        });

        if (results.length === 0) {
            return {
                found: false,
                message: 'No specific information found. I can help answer your question directly, or connect you with our team for more detailed information.'
            };
        }

        return {
            found: true,
            results: results.map(item => ({
                title: item.title,
                content: item.content,
                category: item.category,
                relevance: 'high'
            }))
        };
    }
}

// Export singleton instance
export default new ToolExecutor();

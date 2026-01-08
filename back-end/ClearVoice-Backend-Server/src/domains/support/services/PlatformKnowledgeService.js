import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import OpenAI from 'openai';

const PLATFORM_KNOWLEDGE_BASE = [
  {
    topic: 'getting_started',
    title: 'Getting Started with Lojiq',
    content: `Lojiq is an AI-powered voice and SMS communication platform designed for sales automation and customer service. To get started:
    1. Create an organization account
    2. Add your team members and assign roles
    3. Purchase phone numbers for your campaigns
    4. Create your first AI agent or receptionist
    5. Set up campaigns or receptionist services
    
    Key features include AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics.`
  },
  {
    topic: 'campaigns',
    title: 'Creating and Managing Campaigns',
    content: `Campaigns in Lojiq are AI-powered outbound calling systems. To create a campaign:
    1. Go to Campaigns section and click "Create Campaign"
    2. Choose or create an AI agent with your custom prompts
    3. Upload your lead list (CSV format with phone numbers)
    4. Configure scheduling (days/times to call)
    5. Set dial rate and concurrency limits
    6. Start the campaign
    
    You can pause, resume, or stop campaigns at any time. The dashboard shows real-time progress including calls made, connected, voicemails left, and potential deals detected.`
  },
  {
    topic: 'ai_agents',
    title: 'AI Agents and Prompts',
    content: `AI Agents are the voice of your campaigns. Each agent has:
    - A system prompt defining personality and goals
    - Voice selection (multiple voices available)
    - Transfer rules for when to hand off to humans
    - Escalation phrases and behaviors
    
    To create an effective AI agent:
    1. Define clear objectives for the call
    2. Provide context about your business
    3. Include handling for common objections
    4. Set up warm transfer for interested leads
    5. Test thoroughly before going live`
  },
  {
    topic: 'receptionist',
    title: 'AI Receptionist Setup',
    content: `AI Receptionist handles inbound calls 24/7. Setup includes:
    1. Purchase a dedicated phone number
    2. Configure business hours
    3. Set up after-hours routing (voicemail, message, transfer, or 24/7 AI)
    4. Create your receptionist persona and knowledge base
    5. Add VIP transfers and phone book entries
    6. Enable voicemail transcription
    
    The receptionist can transfer calls, take messages, answer FAQs, and schedule appointments.`
  },
  {
    topic: 'billing',
    title: 'Billing and Payments',
    content: `Lojiq uses a balance-based billing system:
    - Top up your account balance with your credit card
    - Usage is deducted in real-time (calls, SMS, phone numbers)
    - View detailed transaction history in Settings > Billing
    - Auto-recharge available to prevent service interruption
    
    Phone numbers have monthly fees. Calls are billed per minute. SMS is billed per message segment.`
  },
  {
    topic: 'phone_numbers',
    title: 'Phone Numbers and DIDs',
    content: `Managing phone numbers in Lojiq:
    - Purchase numbers from the Phone Numbers section
    - Choose area codes that match your target market
    - Numbers can be used for campaigns or receptionist
    - Each number has a monthly fee
    - Numbers can be released if no longer needed
    
    For high-volume campaigns, consider purchasing multiple numbers to improve connection rates.`
  },
  {
    topic: 'transfers',
    title: 'Call Transfers and Warm Handoffs',
    content: `Lojiq supports warm transfers to human agents:
    - Configure transfer numbers in your agent settings
    - AI briefs the human with call context
    - Seamless handoff during live calls
    - Transfer rules can be based on lead intent
    
    VIP transfers in receptionist automatically route specific callers to designated numbers.`
  },
  {
    topic: 'sms',
    title: 'SMS and Text Campaigns',
    content: `SMS features in Lojiq:
    - AI-generated follow-up texts after calls
    - Drip campaigns for nurturing leads
    - Two-way SMS conversations
    - Auto-text on voicemail detection
    - A2P 10DLC compliance built-in
    
    SMS is great for following up with leads who didn't answer or requested a text.`
  },
  {
    topic: 'analytics',
    title: 'Analytics and Reporting',
    content: `Track performance with Lojiq analytics:
    - Real-time campaign dashboard
    - Call outcomes and connection rates
    - AI-detected potential deals with confidence scores
    - Transcript analysis
    - Export reports for your team
    
    The Potential Deals section highlights leads the AI identified as interested.`
  },
  {
    topic: 'troubleshooting',
    title: 'Common Issues and Solutions',
    content: `Common issues and fixes:
    
    Campaign not starting: Check balance, verify leads are uploaded, ensure scheduling is set
    
    Low connection rates: Try different calling hours, check DNC compliance, verify phone numbers
    
    AI not transferring: Review transfer rules, check transfer number is valid
    
    Balance issues: Verify payment method, check for auto-recharge settings
    
    For technical issues with AI behavior, contact our prompt engineering team.`
  },
  {
    topic: 'compliance',
    title: 'TCPA and Compliance',
    content: `Lojiq helps you stay compliant:
    - TCPA calling hour restrictions built-in
    - DNC (Do Not Call) list management
    - A2P 10DLC for SMS compliance
    - Consent tracking
    - Recording disclosures
    
    Always ensure you have proper consent before making calls or sending texts.`
  },
  {
    topic: 'team_management',
    title: 'Team and Role Management',
    content: `Manage your team in Lojiq:
    - Invite team members via email
    - Assign roles: Admin, User, Viewer
    - Admins can manage billing and settings
    - Users can create and manage campaigns
    - Viewers have read-only access
    
    Custom roles available for enterprise plans.`
  }
];

class PlatformKnowledgeService {
  constructor() {
    this.knowledgeBase = PLATFORM_KNOWLEDGE_BASE;
    this.openai = null;
  }

  _getOpenAI() {
    if (!this.openai) {
      const apiKey = process.env.OPENAI_API_KEY || process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error('OpenAI API key not configured');
      }
      this.openai = new OpenAI({ apiKey });
    }
    return this.openai;
  }

  async lookupPlatformInfo(query) {
    try {
      logDebug('PLATFORM_KNOWLEDGE', `Looking up: ${query}`);

      const relevantTopics = this.findRelevantTopics(query);
      
      if (relevantTopics.length === 0) {
        return {
          found: false,
          answer: "I don't have specific information about that topic in my knowledge base. Let me help you in another way or connect you with our support team.",
          topics: []
        };
      }

      const context = relevantTopics.map(t => `## ${t.title}\n${t.content}`).join('\n\n');

      const openai = this._getOpenAI();
      
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a helpful Lojiq platform support assistant. Answer the user's question based ONLY on the provided documentation. Be concise but thorough. If the documentation doesn't fully answer the question, say so and suggest they contact support for more details.`
          },
          {
            role: 'user',
            content: `Documentation:\n${context}\n\nUser Question: ${query}`
          }
        ],
        max_tokens: 500,
        temperature: 0.3
      });

      const answer = response.choices[0]?.message?.content || 'Unable to generate answer.';

      logInfo('PLATFORM_KNOWLEDGE', `Query answered successfully`, { query: query.substring(0, 50), topicsUsed: relevantTopics.length });

      return {
        found: true,
        answer,
        topics: relevantTopics.map(t => t.topic)
      };
    } catch (error) {
      logError('PLATFORM_KNOWLEDGE', `Lookup failed: ${error.message}`);
      
      const relevantTopics = this.findRelevantTopics(query);
      if (relevantTopics.length > 0) {
        return {
          found: true,
          answer: relevantTopics[0].content,
          topics: [relevantTopics[0].topic],
          fallback: true
        };
      }
      
      return {
        found: false,
        answer: "I'm having trouble accessing the knowledge base right now. Let me connect you with our support team.",
        error: error.message
      };
    }
  }

  findRelevantTopics(query) {
    const queryLower = query.toLowerCase();
    const keywords = queryLower.split(/\s+/).filter(w => w.length > 2);
    
    const scored = this.knowledgeBase.map(topic => {
      let score = 0;
      const topicText = `${topic.topic} ${topic.title} ${topic.content}`.toLowerCase();
      
      for (const keyword of keywords) {
        if (topicText.includes(keyword)) {
          score += 1;
          if (topic.topic.includes(keyword) || topic.title.toLowerCase().includes(keyword)) {
            score += 2;
          }
        }
      }

      const topicKeywords = {
        'campaign': ['campaign', 'outbound', 'dial', 'leads', 'start', 'stop', 'pause'],
        'billing': ['bill', 'payment', 'charge', 'cost', 'price', 'balance', 'credit'],
        'phone_numbers': ['phone', 'number', 'did', 'area code', 'purchase'],
        'ai_agents': ['agent', 'prompt', 'ai', 'voice', 'script'],
        'receptionist': ['receptionist', 'inbound', 'answer', 'incoming'],
        'transfers': ['transfer', 'handoff', 'warm', 'connect', 'vip'],
        'sms': ['sms', 'text', 'message', 'drip'],
        'troubleshooting': ['problem', 'issue', 'not working', 'error', 'help', 'fix'],
        'compliance': ['tcpa', 'dnc', 'compliance', 'legal', 'consent'],
        'analytics': ['analytics', 'report', 'stats', 'performance', 'dashboard']
      };

      for (const [topicName, topicKws] of Object.entries(topicKeywords)) {
        if (topic.topic === topicName) {
          for (const kw of topicKws) {
            if (queryLower.includes(kw)) {
              score += 3;
            }
          }
        }
      }
      
      return { ...topic, score };
    });

    return scored
      .filter(t => t.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }

  getAllTopics() {
    return this.knowledgeBase.map(t => ({ topic: t.topic, title: t.title }));
  }

  getTopicContent(topic) {
    const found = this.knowledgeBase.find(t => t.topic === topic);
    return found || null;
  }
}

export default new PlatformKnowledgeService();
export { PlatformKnowledgeService };

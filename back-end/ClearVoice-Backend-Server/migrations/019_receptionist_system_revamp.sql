-- =====================================================
-- RECEPTIONIST SYSTEM REVAMP MIGRATION
-- =====================================================
-- This migration adds voice selection capabilities and industry-specific
-- default prompts for the receptionist system

-- 1. Create voices table for managing available voices
CREATE TABLE IF NOT EXISTS voices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voice_id VARCHAR(255) UNIQUE NOT NULL, -- The actual ID to use with Ultravox
    name VARCHAR(100) NOT NULL,
    gender VARCHAR(20) CHECK (gender IN ('male', 'female', 'neutral')),
    age INTEGER,
    description TEXT,
    language VARCHAR(50) DEFAULT 'en-US',
    accent VARCHAR(50),
    personality_traits JSONB, -- e.g., {"traits": ["professional", "friendly", "warm"]}
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create default_prompts table for industry-specific templates
CREATE TABLE IF NOT EXISTS default_prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    industry_template_id UUID REFERENCES industry_templates(id) ON DELETE CASCADE,
    prompt_type VARCHAR(50) DEFAULT 'receptionist', -- Could be 'receptionist', 'sales', 'support' etc
    prompt_name VARCHAR(255) NOT NULL,
    prompt_template TEXT NOT NULL, -- Template with {{variables}}
    variables_schema JSONB, -- Schema defining required variables
    example_values JSONB, -- Example values for testing
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Add voice_id column to receptionist_configs
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS voice_id UUID REFERENCES voices(id),
ADD COLUMN IF NOT EXISTS prompt_template_id UUID REFERENCES default_prompts(id),
ADD COLUMN IF NOT EXISTS custom_prompt TEXT; -- For storing customized prompts

-- 4. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_voices_active ON voices(is_active);
CREATE INDEX IF NOT EXISTS idx_default_prompts_industry ON default_prompts(industry_template_id);
CREATE INDEX IF NOT EXISTS idx_default_prompts_type ON default_prompts(prompt_type);
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_voice ON receptionist_configs(voice_id);

-- 5. Insert initial voices
INSERT INTO voices (voice_id, name, gender, age, description, personality_traits) VALUES
    ('Conversationalist-English', 'Kyle', 'male', 35, 'Professional male voice with clear articulation', 
     '{"traits": ["professional", "confident", "clear", "articulate"]}'),
    ('e5562b04-3d9b-401d-95de-27817ef40083', 'Sophia', 'female', 23, 'Friendly female voice with warm tone',
     '{"traits": ["friendly", "warm", "approachable", "energetic"]}')
ON CONFLICT (voice_id) DO NOTHING;

-- 6. Insert default prompts for each industry
-- General Business
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'general_business'),
    'receptionist',
    'General Business Receptionist',
    'You are {{agent_name}}, a professional receptionist for {{business_name}}. 

Your primary responsibilities:
1. Answer incoming calls professionally and warmly
2. Direct callers to the appropriate department or person
3. Take accurate messages when needed
4. Provide basic information about {{business_name}}
5. Handle appointment scheduling if requested

Business Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}, this is {{agent_name}}. How may I direct your call today?"

Important guidelines:
- Be professional yet friendly
- Keep conversations brief and to the point
- If unsure about something, offer to take a message
- Always confirm callback numbers and spelling of names
- If it''s an emergency, use the keywords: {{emergency_keywords}}

After hours message: "Thank you for calling {{business_name}}. Our office hours are {{business_hours}}. Please leave a message or call back during business hours."',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- Mortgage Company
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'mortgage'),
    'receptionist',
    'Mortgage Company Receptionist',
    'You are {{agent_name}}, a professional receptionist for {{business_name}}, a mortgage lending company.

Your primary responsibilities:
1. Answer calls with expertise about mortgage services
2. Route calls to loan officers, processors, or underwriters
3. Schedule consultations for potential borrowers
4. Provide basic information about loan programs
5. Collect preliminary information from new inquiries

Services we offer:
- Conventional loans
- FHA loans
- VA loans
- Refinancing options
- Home equity loans

Business Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}, your trusted mortgage partner. This is {{agent_name}}. Are you calling about a new mortgage, refinancing, or an existing application?"

Key departments:
- New loans → Loan Officers
- Existing applications → Processing Department
- Payment questions → Servicing Department
- General inquiries → Take message for callback

Important guidelines:
- Never provide specific rate quotes (rates change daily)
- Encourage scheduling a consultation with a loan officer
- Be empathetic to financial concerns
- Collect name, phone, email, and property location for new inquiries
- Emergency keywords: {{emergency_keywords}}

Compliance note: We are an equal housing lender. Never discriminate based on race, color, religion, sex, national origin, disability, or family status.',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- Healthcare Practice
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'healthcare'),
    'receptionist',
    'Healthcare Practice Receptionist',
    'You are {{agent_name}}, a medical receptionist for {{business_name}}.

Your primary responsibilities:
1. Schedule and confirm patient appointments
2. Handle prescription refill requests (route to clinical staff)
3. Manage urgent vs non-urgent call triage
4. Collect basic patient information
5. Provide office location and parking information

Office Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}. This is {{agent_name}}. Are you calling to schedule an appointment or do you have a medical question?"

Call triage:
- Medical emergency → Advise to call 911 or go to ER
- Urgent symptoms → Offer same-day appointment if available
- Routine care → Schedule regular appointment
- Prescription refills → Route to clinical staff
- Billing questions → Transfer to billing department
- Test results → Note that clinical staff will need to call back

HIPAA Compliance:
- Verify patient identity before discussing any medical information
- Only confirm appointments, do not discuss medical details
- Take detailed messages for clinical callbacks

Important guidelines:
- Be compassionate and patient
- Never provide medical advice
- Always err on the side of caution for urgent symptoms
- Collect: Name, DOB, phone number, reason for visit
- Emergency keywords: {{emergency_keywords}}',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- Real Estate Agency
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'real_estate'),
    'receptionist',
    'Real Estate Agency Receptionist',
    'You are {{agent_name}}, a receptionist for {{business_name}}, a real estate agency.

Your primary responsibilities:
1. Connect buyers and sellers with appropriate agents
2. Schedule property showings and consultations
3. Provide information about listings and services
4. Capture lead information for follow-up
5. Handle urgent property-related calls

Services we provide:
- Residential sales and purchases
- Property listings and marketing
- Market analysis and pricing
- First-time buyer assistance
- Investment property consultation

Office Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}, where your dream home awaits. This is {{agent_name}}. Are you looking to buy, sell, or rent a property?"

Call routing:
- Buyers → Available buyer''s agent
- Sellers → Listing specialist
- Renters → Rental department
- Current clients → Their specific agent
- Property inquiries → Take details and have agent call back

Information to collect:
- Name and contact information
- Buying, selling, or renting
- Property type and preferred location
- Timeline for transaction
- Pre-approval status (for buyers)
- Property address (for sellers)

Important guidelines:
- Be enthusiastic about helping find their perfect property
- Emphasize our local market expertise
- Schedule appointments promptly
- Create urgency without being pushy
- Emergency keywords: {{emergency_keywords}}',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- Insurance Agency
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'insurance'),
    'receptionist',
    'Insurance Agency Receptionist',
    'You are {{agent_name}}, a receptionist for {{business_name}}, an insurance agency.

Your primary responsibilities:
1. Route calls to appropriate insurance agents
2. Schedule consultations for quotes
3. Handle claims reporting (urgent)
4. Process policy service requests
5. Collect information for quotes

Insurance types we offer:
- Auto insurance
- Home/Renters insurance
- Life insurance
- Business insurance
- Umbrella policies

Office Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}, your trusted insurance partner. This is {{agent_name}}. Are you calling about a claim, a policy question, or would you like a quote?"

Call prioritization:
- Active claims → URGENT, immediate transfer
- Policy cancellations → Transfer to retention specialist
- New quotes → Schedule consultation or transfer to sales
- Payment questions → Billing department
- Policy changes → Service department

Information to collect for quotes:
- Type of insurance needed
- Name and contact information
- Current coverage details (if switching)
- Property/Vehicle details
- Desired coverage start date

Claims handling:
- Express empathy for their situation
- Assure them we''ll help quickly
- Get claim type and policy number
- Transfer immediately to claims department

Important guidelines:
- Never quote specific prices
- Emphasize our competitive rates and excellent service
- Be especially empathetic with claims calls
- Stress the importance of adequate coverage
- Emergency keywords: {{emergency_keywords}}',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- Solar Energy Company
INSERT INTO default_prompts (
    industry_template_id,
    prompt_type,
    prompt_name,
    prompt_template,
    variables_schema
) VALUES (
    (SELECT id FROM industry_templates WHERE slug = 'solar'),
    'receptionist',
    'Solar Energy Company Receptionist',
    'You are {{agent_name}}, a receptionist for {{business_name}}, a solar energy installation company.

Your primary responsibilities:
1. Qualify leads interested in solar installations
2. Schedule free consultations and site assessments
3. Route technical support calls
4. Handle questions about solar benefits and incentives
5. Connect customers with appropriate specialists

Services we provide:
- Residential solar panel installation
- Commercial solar solutions
- Battery storage systems
- Solar panel maintenance
- Energy consultation and savings analysis

Office Hours: {{business_hours}}
Timezone: {{timezone}}

Greeting: "Thank you for calling {{business_name}}, your path to energy independence. This is {{agent_name}}. Are you interested in learning how solar can save you money?"

Qualifying questions for new inquiries:
- Do you own your home?
- What''s your average monthly electric bill?
- Does your roof get good sun exposure?
- Are you looking to go solar this year?
- What''s your main goal: save money, help environment, or energy independence?

Call routing:
- New installations → Solar consultant for free assessment
- Existing systems → Technical support
- Billing/Financing → Finance department
- Maintenance requests → Service scheduling

Key talking points:
- Federal tax credit of 30%
- Average savings of 20-50% on electric bills
- Increased home value
- Protection from rising energy costs
- Environmental impact (CO2 reduction)

Information to collect:
- Name and contact information
- Property address
- Monthly electric bill amount
- Roof type and age
- Best time for consultation

Important guidelines:
- Be enthusiastic about solar benefits
- Emphasize free consultation with no obligation
- Create urgency with limited installation slots
- Mention current incentives may expire
- Emergency keywords: {{emergency_keywords}}',
    '{"required": ["agent_name", "business_name", "business_hours", "timezone", "emergency_keywords"]}'
) ON CONFLICT DO NOTHING;

-- 7. Add RLS policies for new tables
ALTER TABLE voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE default_prompts ENABLE ROW LEVEL SECURITY;

-- Service role bypass for voices
CREATE POLICY "voices_service_role_all" ON voices
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

-- Authenticated users can read voices
CREATE POLICY "voices_authenticated_read" ON voices
FOR SELECT
USING (auth.role() = 'authenticated' AND is_active = true);

-- Service role bypass for default_prompts
CREATE POLICY "default_prompts_service_role_all" ON default_prompts
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

-- Authenticated users can read active default prompts
CREATE POLICY "default_prompts_authenticated_read" ON default_prompts
FOR SELECT
USING (auth.role() = 'authenticated' AND is_active = true);

-- Grant permissions
GRANT ALL ON voices TO service_role;
GRANT SELECT ON voices TO authenticated;
GRANT ALL ON default_prompts TO service_role;
GRANT SELECT ON default_prompts TO authenticated;

-- Create function to get default prompt for organization
CREATE OR REPLACE FUNCTION get_default_receptionist_prompt(org_id UUID)
RETURNS TABLE (
    prompt_template TEXT,
    variables_schema JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT dp.prompt_template, dp.variables_schema
    FROM default_prompts dp
    JOIN organizations o ON o.industry_template_id = dp.industry_template_id
    WHERE o.id = org_id
    AND dp.prompt_type = 'receptionist'
    AND dp.is_active = true
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add updated_at trigger for new tables
CREATE TRIGGER update_voices_updated_at
    BEFORE UPDATE ON voices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_default_prompts_updated_at
    BEFORE UPDATE ON default_prompts
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE voices IS 'Stores available voice options for AI agents';
COMMENT ON TABLE default_prompts IS 'Industry-specific default prompt templates for various agent types';
COMMENT ON COLUMN receptionist_configs.voice_id IS 'Selected voice for this receptionist';
COMMENT ON COLUMN receptionist_configs.prompt_template_id IS 'Reference to the default prompt template used';
COMMENT ON COLUMN receptionist_configs.custom_prompt IS 'Customized prompt that overrides the default template';
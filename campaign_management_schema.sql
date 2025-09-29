-- Campaign Management System Schema
-- Run this script in your Supabase SQL Editor to create the campaign management tables

-- Industry templates table for campaign recommendations
CREATE TABLE IF NOT EXISTS industry_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    industry varchar(100) NOT NULL,
    template_name varchar(200) NOT NULL,
    description text,
    recommended_fields jsonb, -- JSON array of field configurations
    sample_deals jsonb, -- JSON array of example deals/offers
    call_structure_tips jsonb, -- JSON array of recommendations
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- Campaigns table
CREATE TABLE IF NOT EXISTS campaigns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    name varchar(200) NOT NULL,
    description text,
    industry varchar(100) NOT NULL,
    campaign_type varchar(50) DEFAULT 'outbound', -- outbound, inbound, mixed
    
    -- Campaign details
    deals_offers jsonb, -- JSON array of deals/offers to promote
    target_audience text,
    call_script_requirements text,
    
    -- Scheduling
    scheduled_start timestamp with time zone NOT NULL,
    scheduled_end timestamp with time zone,
    timezone varchar(50) DEFAULT 'America/New_York',
    
    -- Lead management
    lead_list_uploaded boolean DEFAULT false,
    lead_list_filename varchar(500),
    lead_list_path varchar(1000),
    total_leads integer DEFAULT 0,
    
    -- Status and workflow
    status varchar(50) DEFAULT 'draft', -- draft, pending_setup, in_setup, ready, active, paused, completed, cancelled
    setup_progress jsonb, -- JSON object tracking setup completion
    
    -- Prompt engineer assignment
    assigned_prompt_engineer_id uuid,
    assignment_notes text,
    assigned_at timestamp with time zone,
    
    -- Agent readiness
    agent_configured boolean DEFAULT false,
    agent_tested boolean DEFAULT false,
    ready_for_launch boolean DEFAULT false,
    
    -- Campaign configuration
    max_calls_per_day integer,
    call_hours_start varchar(10), -- HH:MM format
    call_hours_end varchar(10), -- HH:MM format
    
    -- Metadata
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- Campaign testing logs
CREATE TABLE IF NOT EXISTS campaign_test_calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid NOT NULL,
    tested_by_user_id uuid NOT NULL,
    test_phone_number varchar(20) NOT NULL,
    test_result varchar(50), -- success, failed, in_progress
    call_sid varchar(100), -- Twilio call SID
    call_duration integer, -- duration in seconds
    call_transcript text,
    feedback_notes text,
    test_scenario varchar(100), -- default_greeting, objection_handling, etc.
    created_at timestamp with time zone DEFAULT now()
);

-- Prompt engineers table (for assignment tracking)
CREATE TABLE IF NOT EXISTS prompt_engineers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL, -- References a user with prompt engineer role
    specialties jsonb, -- JSON array of industry specialties
    current_workload integer DEFAULT 0, -- Number of active assignments
    max_concurrent_campaigns integer DEFAULT 5,
    hourly_rate integer, -- Rate in cents
    availability_hours jsonb, -- JSON object with available time slots
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- Campaign assignment history and notes
CREATE TABLE IF NOT EXISTS campaign_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid NOT NULL,
    prompt_engineer_id uuid NOT NULL,
    assigned_by_user_id uuid NOT NULL,
    assignment_status varchar(50) DEFAULT 'assigned', -- assigned, in_progress, completed, reassigned
    
    -- Work tracking
    estimated_hours integer,
    actual_hours integer,
    hourly_rate integer, -- Rate in cents at time of assignment
    
    -- Progress tracking
    setup_notes text,
    completion_notes text,
    client_requirements_review boolean DEFAULT false,
    script_development boolean DEFAULT false,
    agent_training boolean DEFAULT false,
    testing_completed boolean DEFAULT false,
    final_review boolean DEFAULT false,
    
    assigned_at timestamp with time zone DEFAULT now(),
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- Add some foreign key constraints for data integrity
ALTER TABLE campaigns 
ADD CONSTRAINT fk_campaigns_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE campaign_test_calls 
ADD CONSTRAINT fk_test_calls_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE;

ALTER TABLE campaign_assignments 
ADD CONSTRAINT fk_assignments_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
ADD CONSTRAINT fk_assignments_engineer FOREIGN KEY (prompt_engineer_id) REFERENCES prompt_engineers(id) ON DELETE CASCADE;

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_campaigns_organization_id ON campaigns(organization_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_scheduled_start ON campaigns(scheduled_start);
CREATE INDEX IF NOT EXISTS idx_campaigns_assigned_engineer ON campaigns(assigned_prompt_engineer_id);
CREATE INDEX IF NOT EXISTS idx_campaign_test_calls_campaign_id ON campaign_test_calls(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_assignments_campaign_id ON campaign_assignments(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_assignments_engineer_id ON campaign_assignments(prompt_engineer_id);
CREATE INDEX IF NOT EXISTS idx_prompt_engineers_user_id ON prompt_engineers(user_id);

-- Insert some sample industry templates for different industries
INSERT INTO industry_templates (industry, template_name, description, recommended_fields, sample_deals, call_structure_tips) VALUES
('marijuana_dispensary', 'Dispensary Promotions', 'Template for marijuana dispensary promotional campaigns', 
 '[{"field":"deal_type","label":"Deal Type","type":"select","options":["BOGO","Percentage Off","Dollar Amount Off","New Customer Special"]},{"field":"product_category","label":"Product Category","type":"select","options":["Flower","Edibles","Concentrates","Vapes","Accessories"]},{"field":"minimum_purchase","label":"Minimum Purchase","type":"number","placeholder":"25.00"}]',
 '[{"title":"Buy One Get One 50% Off","description":"BOGO 50% off all flower products","category":"flower"},{"title":"New Customer 20% Off","description":"First-time customers get 20% off entire purchase","category":"new_customer"},{"title":"Happy Hour Specials","description":"15% off concentrates 3-6pm weekdays","category":"concentrates"}]',
 '[{"tip":"Start with friendly greeting and dispensary name","priority":"high"},{"tip":"Mention current deals early in conversation","priority":"high"},{"tip":"Ask about preferred product categories","priority":"medium"},{"tip":"Explain any purchase minimums clearly","priority":"medium"},{"tip":"End with store location and hours","priority":"high"}]'
),
('mortgage', 'Mortgage Lead Generation', 'Template for mortgage company outreach campaigns',
 '[{"field":"loan_type","label":"Loan Type","type":"select","options":["Purchase","Refinance","Cash-Out Refinance","HELOC"]},{"field":"rate_special","label":"Special Rate Offer","type":"text","placeholder":"e.g., 6.5% APR"},{"field":"qualification_criteria","label":"Qualification Criteria","type":"textarea","placeholder":"Credit score, income requirements, etc."}]',
 '[{"title":"First-Time Homebuyer Program","description":"Special rates and down payment assistance","category":"purchase"},{"title":"Refinance Special","description":"Lower your monthly payment with our refi rates","category":"refinance"},{"title":"Cash-Out Refinance","description":"Access your home equity for improvements","category":"cash_out"}]',
 '[{"tip":"Ask about current homeownership status early","priority":"high"},{"tip":"Focus on monthly payment savings","priority":"high"},{"tip":"Mention pre-approval process","priority":"medium"},{"tip":"Explain no obligation consultation","priority":"high"},{"tip":"Get contact info for follow-up","priority":"high"}]'
),
('law_firm', 'Legal Services Outreach', 'Template for law firm client acquisition campaigns',
 '[{"field":"practice_area","label":"Practice Area","type":"select","options":["Personal Injury","Family Law","Criminal Defense","Estate Planning","Business Law"]},{"field":"consultation_offer","label":"Consultation Offer","type":"select","options":["Free Consultation","Discounted Rate","No Win No Fee"]},{"field":"urgency_factor","label":"Urgency Factor","type":"text","placeholder":"e.g., statute of limitations"}]',
 '[{"title":"Free Personal Injury Consultation","description":"No fee unless we win your case","category":"personal_injury"},{"title":"Divorce & Family Law Help","description":"Compassionate legal guidance","category":"family_law"},{"title":"Criminal Defense Representation","description":"Protect your rights with experienced defense","category":"criminal_defense"}]',
 '[{"tip":"Express empathy for their situation","priority":"high"},{"tip":"Emphasize confidentiality","priority":"high"},{"tip":"Mention relevant experience/wins","priority":"medium"},{"tip":"Explain the consultation process","priority":"medium"},{"tip":"Create urgency around timing","priority":"high"}]'
);

-- Update the organizations table to ensure it has the industry field if it doesn't exist
-- ALTER TABLE organizations ADD COLUMN IF NOT EXISTS industry varchar(100);
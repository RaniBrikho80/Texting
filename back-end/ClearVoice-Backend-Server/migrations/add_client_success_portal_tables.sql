-- Client Success Portal Database Schema Migration
-- This migration adds all necessary tables for the Client Success Portal system
-- Following existing patterns for multi-tenancy, indexing, and audit trails

-- Enhanced leads table for Client Success Portal
CREATE TABLE IF NOT EXISTS portal_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context (multi-tenancy)
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Basic lead information
    organization_name VARCHAR(255) NOT NULL,
    contact_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    
    -- Lead management
    stage VARCHAR(50) NOT NULL DEFAULT 'new',
    -- Stages: 'new', 'contacted', 'qualified', 'proposal', 'negotiation', 'closed_won', 'closed_lost'
    
    last_contact TIMESTAMP WITH TIME ZONE,
    value DECIMAL(10,2), -- Potential deal value
    priority VARCHAR(20) DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
    source VARCHAR(100), -- Lead source
    
    -- Assignment
    assigned_to UUID REFERENCES users(id), -- CSM assignment
    
    -- Metadata
    tags TEXT[], -- Array of tags for categorization
    notes TEXT, -- Internal notes
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_portal_leads_organization_id ON portal_leads(organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_leads_assigned_to ON portal_leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_portal_leads_stage ON portal_leads(stage);
CREATE INDEX IF NOT EXISTS idx_portal_leads_priority ON portal_leads(priority);
CREATE INDEX IF NOT EXISTS idx_portal_leads_created_at ON portal_leads(created_at);

-- SMS conversation history and status tracking
CREATE TABLE IF NOT EXISTS portal_sms_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Lead relationship
    lead_id UUID NOT NULL REFERENCES portal_leads(id) ON DELETE CASCADE,
    
    -- Message details
    direction VARCHAR(20) NOT NULL, -- 'inbound', 'outbound'
    from_number VARCHAR(20) NOT NULL,
    to_number VARCHAR(20) NOT NULL,
    message_body TEXT NOT NULL,
    
    -- Status tracking
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Statuses: 'pending', 'sent', 'delivered', 'failed', 'read'
    
    -- Twilio integration
    twilio_message_sid VARCHAR(100),
    twilio_status VARCHAR(50),
    error_message TEXT,
    
    -- Metadata
    sent_by UUID REFERENCES users(id), -- CSM who sent (for outbound)
    template_id UUID, -- Reference to template used (if any)
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_portal_sms_lead_id ON portal_sms_messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_portal_sms_organization_id ON portal_sms_messages(organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_sms_direction ON portal_sms_messages(direction);
CREATE INDEX IF NOT EXISTS idx_portal_sms_status ON portal_sms_messages(status);
CREATE INDEX IF NOT EXISTS idx_portal_sms_created_at ON portal_sms_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_portal_sms_twilio_sid ON portal_sms_messages(twilio_message_sid);

-- CSM task management system
CREATE TABLE IF NOT EXISTS portal_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Task details
    title VARCHAR(255) NOT NULL,
    description TEXT,
    
    -- Task management
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Statuses: 'pending', 'in_progress', 'completed', 'cancelled'
    
    priority VARCHAR(20) DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
    due_date TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Relationships
    assigned_to UUID NOT NULL REFERENCES users(id), -- CSM assigned
    lead_id UUID REFERENCES portal_leads(id), -- Optional lead association
    created_by UUID NOT NULL REFERENCES users(id),
    
    -- Metadata
    tags TEXT[], -- Array of tags
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_portal_tasks_organization_id ON portal_tasks(organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_tasks_assigned_to ON portal_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_portal_tasks_lead_id ON portal_tasks(lead_id);
CREATE INDEX IF NOT EXISTS idx_portal_tasks_status ON portal_tasks(status);
CREATE INDEX IF NOT EXISTS idx_portal_tasks_priority ON portal_tasks(priority);
CREATE INDEX IF NOT EXISTS idx_portal_tasks_due_date ON portal_tasks(due_date);

-- Predefined SMS message templates for CSMs
CREATE TABLE IF NOT EXISTS portal_sms_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Template details
    name VARCHAR(255) NOT NULL,
    description TEXT,
    template_body TEXT NOT NULL,
    
    -- Template metadata
    category VARCHAR(100), -- 'follow_up', 'introduction', 'proposal', etc.
    is_active BOOLEAN DEFAULT TRUE,
    usage_count INTEGER DEFAULT 0,
    
    -- Personalization variables (JSON array of variable names)
    variables JSONB DEFAULT '[]',
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID NOT NULL REFERENCES users(id),
    updated_by UUID REFERENCES users(id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_portal_sms_templates_organization_id ON portal_sms_templates(organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_sms_templates_category ON portal_sms_templates(category);
CREATE INDEX IF NOT EXISTS idx_portal_sms_templates_active ON portal_sms_templates(is_active);

-- Comprehensive activity tracking for audit and analytics
CREATE TABLE IF NOT EXISTS portal_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Activity details
    activity_type VARCHAR(50) NOT NULL,
    -- Types: 'lead_created', 'lead_updated', 'sms_sent', 'task_created', etc.
    
    entity_type VARCHAR(50) NOT NULL, -- 'lead', 'task', 'sms', 'template'
    entity_id UUID NOT NULL, -- ID of the affected entity
    
    -- Activity metadata
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}', -- Additional activity data
    
    -- User context
    performed_by UUID NOT NULL REFERENCES users(id),
    
    -- Audit fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_portal_activity_organization_id ON portal_activity_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_activity_entity ON portal_activity_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_portal_activity_performed_by ON portal_activity_log(performed_by);
CREATE INDEX IF NOT EXISTS idx_portal_activity_created_at ON portal_activity_log(created_at);

-- Update timestamp triggers following existing patterns
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply triggers to all portal tables
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_portal_leads_updated_at') THEN
        CREATE TRIGGER update_portal_leads_updated_at 
            BEFORE UPDATE ON portal_leads 
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_portal_sms_messages_updated_at') THEN
        CREATE TRIGGER update_portal_sms_messages_updated_at 
            BEFORE UPDATE ON portal_sms_messages 
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_portal_tasks_updated_at') THEN
        CREATE TRIGGER update_portal_tasks_updated_at 
            BEFORE UPDATE ON portal_tasks 
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_portal_sms_templates_updated_at') THEN
        CREATE TRIGGER update_portal_sms_templates_updated_at 
            BEFORE UPDATE ON portal_sms_templates 
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

-- Add comments for documentation
COMMENT ON TABLE portal_leads IS 'Enhanced leads table for Client Success Portal with CSM assignment and workflow management';
COMMENT ON TABLE portal_sms_messages IS 'SMS conversation history and status tracking for lead communication';
COMMENT ON TABLE portal_tasks IS 'CSM task management system with lead associations and priority tracking';
COMMENT ON TABLE portal_sms_templates IS 'Predefined SMS message templates for consistent CSM communication';
COMMENT ON TABLE portal_activity_log IS 'Comprehensive activity tracking for audit trails and analytics';

COMMENT ON COLUMN portal_leads.stage IS 'Lead stage: new, contacted, qualified, proposal, negotiation, closed_won, closed_lost';
COMMENT ON COLUMN portal_leads.priority IS 'Lead priority: low, medium, high, urgent';
COMMENT ON COLUMN portal_sms_messages.direction IS 'Message direction: inbound or outbound';
COMMENT ON COLUMN portal_sms_messages.status IS 'Message status: pending, sent, delivered, failed, read';
COMMENT ON COLUMN portal_tasks.status IS 'Task status: pending, in_progress, completed, cancelled';
COMMENT ON COLUMN portal_sms_templates.variables IS 'JSON array of variable names for template personalization';
COMMENT ON COLUMN portal_activity_log.metadata IS 'Additional structured data about the activity';
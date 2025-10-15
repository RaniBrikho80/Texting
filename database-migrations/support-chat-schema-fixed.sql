-- Support Chat System Schema (CORRECTED)
-- Run this in Supabase SQL Editor

-- 1. Support Tickets Table
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email VARCHAR(255),
  user_name VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'open', -- open, assigned, ai_handled, resolved, closed
  priority VARCHAR(20) DEFAULT 'medium', -- low, medium, high, urgent
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  subject VARCHAR(500),
  category VARCHAR(100), -- technical, billing, general, etc.
  ai_handled BOOLEAN DEFAULT false,
  ai_takeover_at TIMESTAMP WITH TIME ZONE,
  first_response_at TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  closed_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Support Messages Table
CREATE TABLE IF NOT EXISTS support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_type VARCHAR(50) NOT NULL, -- user, staff, ai
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name VARCHAR(255),
  sender_email VARCHAR(255),
  message_text TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  read_by_staff BOOLEAN DEFAULT false,
  read_by_user BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Support Settings Table (per organization)
CREATE TABLE IF NOT EXISTS support_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  business_hours JSONB DEFAULT '{
    "monday": {"enabled": true, "start": "09:00", "end": "17:00"},
    "tuesday": {"enabled": true, "start": "09:00", "end": "17:00"},
    "wednesday": {"enabled": true, "start": "09:00", "end": "17:00"},
    "thursday": {"enabled": true, "start": "09:00", "end": "17:00"},
    "friday": {"enabled": true, "start": "09:00", "end": "17:00"},
    "saturday": {"enabled": false, "start": "09:00", "end": "17:00"},
    "sunday": {"enabled": false, "start": "09:00", "end": "17:00"}
  }',
  timezone VARCHAR(100) DEFAULT 'America/New_York',
  ai_fallback_enabled BOOLEAN DEFAULT true,
  ai_fallback_timeout_minutes INTEGER DEFAULT 5,
  after_hours_ai_enabled BOOLEAN DEFAULT true,
  notification_emails TEXT[] DEFAULT '{}',
  notification_phones TEXT[] DEFAULT '{}',
  email_notifications_enabled BOOLEAN DEFAULT true,
  sms_notifications_enabled BOOLEAN DEFAULT false,
  auto_assign_enabled BOOLEAN DEFAULT false,
  greeting_message TEXT DEFAULT 'Hi! How can we help you today?',
  offline_message TEXT DEFAULT 'We''re currently offline. Please leave a message and we''ll get back to you soon.',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_support_tickets_org_id ON support_tickets(organization_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to ON support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket_id ON support_messages(ticket_id);
CREATE INDEX IF NOT EXISTS idx_support_messages_created_at ON support_messages(created_at DESC);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_settings ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies for support_tickets
-- Users can view tickets from their organization
CREATE POLICY "Users can view tickets from their organization" ON support_tickets
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  );

-- Users can create tickets for their organization
CREATE POLICY "Users can create tickets for their organization" ON support_tickets
  FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  );

-- Staff can update tickets in their organization
CREATE POLICY "Staff can update tickets in their organization" ON support_tickets
  FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  );

-- 7. RLS Policies for support_messages
-- Users can view messages from tickets in their organization
CREATE POLICY "Users can view messages from their org tickets" ON support_messages
  FOR SELECT
  USING (
    ticket_id IN (
      SELECT id FROM support_tickets WHERE organization_id IN (
        SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
      )
    )
  );

-- Users can create messages in tickets from their organization
CREATE POLICY "Users can create messages in their org tickets" ON support_messages
  FOR INSERT
  WITH CHECK (
    ticket_id IN (
      SELECT id FROM support_tickets WHERE organization_id IN (
        SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
      )
    )
  );

-- 8. RLS Policies for support_settings
-- Users can view settings from their organization
CREATE POLICY "Users can view support settings from their organization" ON support_settings
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  );

-- Admins can manage support settings (using role slug)
CREATE POLICY "Admins can manage support settings" ON support_settings
  FOR ALL
  USING (
    organization_id IN (
      SELECT ur.organization_id 
      FROM user_roles ur
      JOIN roles r ON ur.role_id = r.id
      WHERE ur.user_id = auth.uid() 
      AND r.slug IN ('organization_admin', 'owner')
    )
  );

-- 9. Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 10. Add triggers for updated_at
CREATE TRIGGER update_support_tickets_updated_at
  BEFORE UPDATE ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_support_settings_updated_at
  BEFORE UPDATE ON support_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

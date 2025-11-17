-- =====================================================
-- Lojiq CRM Schema Migration
-- =====================================================
-- This migration creates the lojiq_clients table for the CRM feature
-- Run this manually in the Supabase SQL Editor

-- Create the lojiq_clients table
CREATE TABLE IF NOT EXISTS public.lojiq_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  
  -- Client Information
  client_id VARCHAR(50) NOT NULL,
  client_name VARCHAR(255) NOT NULL,
  contact_person VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  
  -- Financial Information
  contract_value DECIMAL(15, 2),
  mrr DECIMAL(15, 2),
  
  -- Status and Phase
  status VARCHAR(50) NOT NULL,
  current_phase VARCHAR(255) NOT NULL,
  next_action_required TEXT NOT NULL,
  action_owner VARCHAR(100),
  priority VARCHAR(20),
  
  -- Dates
  due_date DATE,
  last_contact_date DATE,
  
  -- Calculated field (computed from last_contact_date)
  days_since_contact INTEGER GENERATED ALWAYS AS (
    CASE 
      WHEN last_contact_date IS NOT NULL 
      THEN EXTRACT(DAY FROM (CURRENT_DATE - last_contact_date))::INTEGER
      ELSE NULL
    END
  ) STORED,
  
  -- Revenue and Notes
  revenue_status VARCHAR(50),
  blockers_issues TEXT,
  notes TEXT,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Unique constraint per organization
  UNIQUE(organization_id, client_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_lojiq_clients_organization_id 
  ON public.lojiq_clients(organization_id);

CREATE INDEX IF NOT EXISTS idx_lojiq_clients_status 
  ON public.lojiq_clients(status);

CREATE INDEX IF NOT EXISTS idx_lojiq_clients_priority 
  ON public.lojiq_clients(priority);

CREATE INDEX IF NOT EXISTS idx_lojiq_clients_action_owner 
  ON public.lojiq_clients(action_owner);

CREATE INDEX IF NOT EXISTS idx_lojiq_clients_revenue_status 
  ON public.lojiq_clients(revenue_status);

CREATE INDEX IF NOT EXISTS idx_lojiq_clients_client_name 
  ON public.lojiq_clients(client_name);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_lojiq_clients_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_lojiq_clients_updated_at
  BEFORE UPDATE ON public.lojiq_clients
  FOR EACH ROW
  EXECUTE FUNCTION update_lojiq_clients_updated_at();

-- Enable Row Level Security (RLS)
ALTER TABLE public.lojiq_clients ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see clients from their organization
CREATE POLICY "Users can view their organization's clients"
  ON public.lojiq_clients
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM public.user_organizations 
      WHERE user_id = auth.uid()
    )
  );

-- RLS Policy: Users can insert clients to their organization
CREATE POLICY "Users can insert clients to their organization"
  ON public.lojiq_clients
  FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id 
      FROM public.user_organizations 
      WHERE user_id = auth.uid()
    )
  );

-- RLS Policy: Users can update their organization's clients
CREATE POLICY "Users can update their organization's clients"
  ON public.lojiq_clients
  FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM public.user_organizations 
      WHERE user_id = auth.uid()
    )
  );

-- RLS Policy: Users can delete their organization's clients
CREATE POLICY "Users can delete their organization's clients"
  ON public.lojiq_clients
  FOR DELETE
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM public.user_organizations 
      WHERE user_id = auth.uid()
    )
  );

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lojiq_clients TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

-- Add helpful comment
COMMENT ON TABLE public.lojiq_clients IS 'Stores CRM client data for the Lojiq platform with organization-level isolation';

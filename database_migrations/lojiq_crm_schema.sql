-- =====================================================
-- Lojiq CRM Schema - Internal Platform Feature
-- =====================================================
-- This is for LOJIQ's internal team to track their clients
-- (organizations using the Lojiq platform)
-- NOT a multi-tenant feature for organizations
-- Run this manually in the Supabase SQL Editor

-- Create the lojiq_clients table (internal use only)
CREATE TABLE IF NOT EXISTS public.lojiq_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Client Information
  client_id VARCHAR(50) NOT NULL UNIQUE,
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
  
  -- Revenue and Notes
  revenue_status VARCHAR(50),
  blockers_issues TEXT,
  notes TEXT,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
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

-- Helper function to check if user is Lojiq internal staff
CREATE OR REPLACE FUNCTION is_lojiq_internal_staff()
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if user has a 'lojiq_internal' or 'super_admin' role in user_roles
  -- This assumes you have a way to mark internal staff in user_roles
  RETURN EXISTS (
    SELECT 1 
    FROM public.user_roles 
    WHERE user_id = auth.uid() 
    AND role IN ('super_admin', 'master_admin', 'lojiq_internal')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS Policy: Only Lojiq internal staff can access CRM
CREATE POLICY "Lojiq internal staff can view CRM clients"
  ON public.lojiq_clients
  FOR SELECT
  USING (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can insert CRM clients"
  ON public.lojiq_clients
  FOR INSERT
  WITH CHECK (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can update CRM clients"
  ON public.lojiq_clients
  FOR UPDATE
  USING (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can delete CRM clients"
  ON public.lojiq_clients
  FOR DELETE
  USING (is_lojiq_internal_staff());

-- RLS Policy: Service role has full access
CREATE POLICY "Service role has full access to clients"
  ON public.lojiq_clients
  FOR ALL
  USING (auth.jwt()->>'role' = 'service_role')
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lojiq_clients TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON public.lojiq_clients TO service_role;

-- Add helpful comment
COMMENT ON TABLE public.lojiq_clients IS 'Internal CRM for Lojiq staff to track client organizations - NOT multi-tenant';

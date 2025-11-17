-- =====================================================
-- Lojiq CRM Seed Data
-- =====================================================
-- This script seeds the lojiq_clients table with initial client data
-- Run this AFTER the schema migration
-- Replace {YOUR_ORGANIZATION_ID} with your actual organization ID

-- Helper function to parse currency strings
CREATE OR REPLACE FUNCTION parse_currency(currency_str TEXT)
RETURNS DECIMAL(15, 2) AS $$
BEGIN
  IF currency_str IS NULL OR currency_str = '' THEN
    RETURN NULL;
  END IF;
  -- Remove $, commas, and convert to decimal
  RETURN REPLACE(REPLACE(currency_str, '$', ''), ',', '')::DECIMAL(15, 2);
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Helper function to parse dates
CREATE OR REPLACE FUNCTION parse_date(date_str TEXT)
RETURNS DATE AS $$
BEGIN
  IF date_str IS NULL OR date_str = '' OR date_str = 'N/A' OR date_str = 'Ongoing' THEN
    RETURN NULL;
  END IF;
  RETURN date_str::DATE;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Insert seed data (replace {YOUR_ORGANIZATION_ID} with actual organization ID)
INSERT INTO public.lojiq_clients (
  organization_id, client_id, client_name, contact_person, email, phone,
  contract_value, mrr, status, current_phase, next_action_required,
  action_owner, priority, due_date, last_contact_date, revenue_status,
  blockers_issues, notes
) VALUES
-- C001
('{YOUR_ORGANIZATION_ID}', 'C001', 'PUFF - Franchise', 'Justin', NULL, NULL, 
 parse_currency('$200,000'), parse_currency('$10,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad', 'High', parse_date('N/A'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C002
('{YOUR_ORGANIZATION_ID}', 'C002', 'MortgagePros', NULL, NULL, NULL, 
 parse_currency('$1,000,000'), parse_currency('$100,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad', 'High', parse_date('N/A'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C003
('{YOUR_ORGANIZATION_ID}', 'C003', 'Lithia Motors', NULL, NULL, NULL, 
 parse_currency('1,000,000'), parse_currency('$50,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad', 'High', parse_date('N/A'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C004
('{YOUR_ORGANIZATION_ID}', 'C004', 'E-Mortgage', NULL, NULL, NULL, 
 parse_currency('$1,000,000'), parse_currency('$100,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad', 'High', parse_date('N/A'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C005
('{YOUR_ORGANIZATION_ID}', 'C005', 'Kash Legal', NULL, NULL, NULL, 
 parse_currency('$200,000'), parse_currency('$20,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad', 'High', parse_date('N/A'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C006
('{YOUR_ORGANIZATION_ID}', 'C006', 'Expert Mortgage', 'Peter', 'peter@expertmtg.com', '586-719-0657', 
 parse_currency('$200,000'), parse_currency('$20,000'), 'Testing', 'Platform Configuration', 
 'Send a Test Transfer', 'Rani', 'High', parse_date('11/17/2025'), parse_date('11/15/2025'), 
 'Pending First Payment', 'must update lead system to properly send', 'Must run transfer testing'),

-- C007
('{YOUR_ORGANIZATION_ID}', 'C007', 'Extreme Loans', 'Ryan Q', 'ryanq@extremeloans.com', NULL, 
 parse_currency('$200,000'), parse_currency('$20,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Rani', 'High', parse_date('N/A'), parse_date('10/18/2025'), 
 'Not Yet Paying', NULL, NULL),

-- C008
('{YOUR_ORGANIZATION_ID}', 'C008', 'The Probate Pro', 'Darren', 'darren@theprobatepro.com', NULL, 
 parse_currency('$100,000'), parse_currency('$5,000'), 'Contract Signed', 'Platform Configuration', 
 'Do Onboarding Call', 'Rani', 'High', parse_date('11/21/2025'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C009
('{YOUR_ORGANIZATION_ID}', 'C009', 'Lending Force', 'Marvin Yaldo', 'marvin@lendingfrc.com', '248-921-3414', 
 parse_currency('$400,000'), parse_currency('$60,000'), 'Onboarding', 'Platform Configuration', 
 'Engage in Email Conversation', 'Rani', 'High', parse_date('Ongoing'), parse_date('11/12/2025'), 
 'Not Yet Paying', NULL, NULL),

-- C010
('{YOUR_ORGANIZATION_ID}', 'C010', 'Globe Life Insurance', NULL, NULL, NULL, 
 parse_currency('$100,000'), parse_currency('$10,000'), 'Lead', 'In Talks', 
 'Move them through the process', 'Chad/Rani?', 'High', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C011
('{YOUR_ORGANIZATION_ID}', 'C011', 'Mike Morse Law Firm', 'Kyle/Amanda/John', NULL, NULL, 
 parse_currency('$400,000'), parse_currency('$20,000'), 'Testing', 'Testing', 
 'Get Ready for Live Testing', 'Rani', 'High', parse_date('Ongoing'), parse_date('11/14/2025'), 
 'Pending First Payment', NULL, NULL),

-- C012
('{YOUR_ORGANIZATION_ID}', 'C012', 'House Of Dank', 'Prince', NULL, NULL, 
 parse_currency('$500,000'), parse_currency('$30,000'), 'Onboarding', 'Platform Configuration', 
 'Get Deals and Details for Runs', 'Chad', 'High', parse_date('Ongoing'), NULL, 
 'Pending First Payment', NULL, NULL),

-- C013
('{YOUR_ORGANIZATION_ID}', 'C013', 'Green Lantern Pizza', 'Randy/Michael', NULL, NULL, 
 parse_currency('$200,000'), parse_currency('$10,000'), 'Lead', 'In Talks', 
 'Move them through the process', 'Chad', 'High', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C014
('{YOUR_ORGANIZATION_ID}', 'C014', 'Lend-A-Loan', ' ', NULL, NULL, 
 parse_currency('$500,000'), parse_currency('$30,000'), 'Live/Running', 'Running', 
 'Get them using it daily', 'Rani', 'High', parse_date('Ongoing'), NULL, 
 'Paying - Active', NULL, NULL),

-- C015
('{YOUR_ORGANIZATION_ID}', 'C015', 'Gatsby Cannabis', 'Brent/Eleni', NULL, NULL, 
 parse_currency('$40,000'), parse_currency('$3,000'), 'Live/Running', 'Running Periodically', 
 'Keep them loyal to platform', 'Rani', 'Medium', parse_date('Ongoing'), NULL, 
 'Paying - Active', NULL, NULL),

-- C016
('{YOUR_ORGANIZATION_ID}', 'C016', 'Kajy Law', NULL, NULL, NULL, 
 parse_currency('$60,000'), parse_currency('$5,000'), 'Lead', 'Chasing', 
 'Convince them to use us', 'Chad/Rani?', 'High', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C017
('{YOUR_ORGANIZATION_ID}', 'C017', 'SPEC', NULL, NULL, NULL, 
 parse_currency('$50,000'), parse_currency('$5,000'), 'Onboarding', 'In Talks', 
 'Move them through the process', 'Chad', 'High', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C018
('{YOUR_ORGANIZATION_ID}', 'C018', 'Simiron', NULL, NULL, NULL, 
 NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),

-- C019
('{YOUR_ORGANIZATION_ID}', 'C019', 'RUNCO Waste', NULL, NULL, NULL, 
 NULL, NULL, 'Lead', 'In Talks', 
 'Convince them to use us', 'Chad/Rani', 'Medium', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C020
('{YOUR_ORGANIZATION_ID}', 'C020', 'Client Direct Mortgage', NULL, NULL, NULL, 
 parse_currency('$1,000,000'), parse_currency('$50,000'), 'Lead', 'In Talks', 
 'Convince them to use us', 'Chad/Rani', 'High', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL),

-- C021
('{YOUR_ORGANIZATION_ID}', 'C021', 'Elevate Salon Institute', 'DezaRae', 'admissions@esiroyaloak.com', '313-492-5282', 
 parse_currency('$4,000'), parse_currency('$399'), 'Testing', 'Running', 
 'Make Changes to Their Agent', 'Rani', 'Medium', parse_date('Ongoing'), NULL, 
 'Pending First Payment', NULL, NULL),

-- C022
('{YOUR_ORGANIZATION_ID}', 'C022', 'Bio-MED', 'Kayla', NULL, NULL, 
 parse_currency('$50,000'), parse_currency('$5,000'), 'Onboarding', 'Platform Configuration', 
 'Get them User Logins', 'Rani', 'Medium', parse_date('Ongoing'), NULL, 
 'Pending First Payment', NULL, NULL),

-- C023
('{YOUR_ORGANIZATION_ID}', 'C023', 'New York Pizza', NULL, NULL, NULL, 
 parse_currency('$10,000'), parse_currency('$1,500'), 'Onboarding', 'In Talks', 
 'Get their Customer List', 'Chad/Rani', 'Medium', parse_date('Ongoing'), NULL, 
 'Not Yet Paying', NULL, NULL);

-- Clean up helper functions
DROP FUNCTION IF EXISTS parse_currency(TEXT);
DROP FUNCTION IF EXISTS parse_date(TEXT);

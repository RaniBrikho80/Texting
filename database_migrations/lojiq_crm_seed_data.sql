-- =====================================================
-- Lojiq CRM Seed Data - Internal Feature
-- =====================================================
-- This script seeds the lojiq_clients table with 23 initial client records
-- Run this AFTER the schema migration (lojiq_crm_schema.sql)
-- No organization ID needed - this is for Lojiq's internal team!
-- =====================================================

DO $$
BEGIN
  -- Helper function to parse currency strings
  CREATE OR REPLACE FUNCTION parse_currency_temp(currency_str TEXT)
  RETURNS DECIMAL(15, 2) AS $func$
  BEGIN
    IF currency_str IS NULL OR currency_str = '' THEN
      RETURN NULL;
    END IF;
    RETURN REPLACE(REPLACE(currency_str, '$', ''), ',', '')::DECIMAL(15, 2);
  EXCEPTION WHEN OTHERS THEN
    RETURN NULL;
  END;
  $func$ LANGUAGE plpgsql;

  -- Helper function to parse dates
  CREATE OR REPLACE FUNCTION parse_date_temp(date_str TEXT)
  RETURNS DATE AS $func$
  BEGIN
    IF date_str IS NULL OR date_str = '' OR date_str = 'N/A' OR date_str = 'Ongoing' THEN
      RETURN NULL;
    END IF;
    RETURN date_str::DATE;
  EXCEPTION WHEN OTHERS THEN
    RETURN NULL;
  END;
  $func$ LANGUAGE plpgsql;

  -- Insert 23 client records
  INSERT INTO public.lojiq_clients (
    client_id, client_name, contact_person, email, phone,
    contract_value, mrr, status, current_phase, next_action_required,
    action_owner, priority, due_date, last_contact_date, revenue_status,
    blockers_issues, notes
  ) VALUES
  -- C001: PUFF - Franchise
  ('C001', 'PUFF - Franchise', 'Justin', NULL, NULL, 
   parse_currency_temp('$200,000'), parse_currency_temp('$10,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad', 'High', parse_date_temp('N/A'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C002: MortgagePros
  ('C002', 'MortgagePros', NULL, NULL, NULL, 
   parse_currency_temp('$1,000,000'), parse_currency_temp('$100,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad', 'High', parse_date_temp('N/A'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C003: Lithia Motors
  ('C003', 'Lithia Motors', NULL, NULL, NULL, 
   parse_currency_temp('$1,000,000'), parse_currency_temp('$50,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad', 'High', parse_date_temp('N/A'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C004: E-Mortgage
  ('C004', 'E-Mortgage', NULL, NULL, NULL, 
   parse_currency_temp('$1,000,000'), parse_currency_temp('$100,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad', 'High', parse_date_temp('N/A'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C005: Kash Legal
  ('C005', 'Kash Legal', NULL, NULL, NULL, 
   parse_currency_temp('$200,000'), parse_currency_temp('$20,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad', 'High', parse_date_temp('N/A'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C006: Expert Mortgage
  ('C006', 'Expert Mortgage', 'Peter', 'peter@expertmtg.com', '586-719-0657', 
   parse_currency_temp('$200,000'), parse_currency_temp('$20,000'), 'Testing', 'Platform Configuration', 
   'Send a Test Transfer', 'Rani', 'High', parse_date_temp('11/17/2025'), parse_date_temp('11/15/2025'), 
   'Pending First Payment', 'must update lead system to properly send', 'Must run transfer testing'),

  -- C007: Extreme Loans
  ('C007', 'Extreme Loans', 'Ryan Q', 'ryanq@extremeloans.com', NULL, 
   parse_currency_temp('$200,000'), parse_currency_temp('$20,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Rani', 'High', parse_date_temp('N/A'), parse_date_temp('10/18/2025'), 
   'Not Yet Paying', NULL, NULL),

  -- C008: The Probate Pro
  ('C008', 'The Probate Pro', 'Darren', 'darren@theprobatepro.com', NULL, 
   parse_currency_temp('$100,000'), parse_currency_temp('$5,000'), 'Contract Signed', 'Platform Configuration', 
   'Do Onboarding Call', 'Rani', 'High', parse_date_temp('11/21/2025'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C009: Lending Force
  ('C009', 'Lending Force', 'Marvin Yaldo', 'marvin@lendingfrc.com', '248-921-3414', 
   parse_currency_temp('$400,000'), parse_currency_temp('$60,000'), 'Onboarding', 'Platform Configuration', 
   'Engage in Email Conversation', 'Rani', 'High', parse_date_temp('Ongoing'), parse_date_temp('11/12/2025'), 
   'Not Yet Paying', NULL, NULL),

  -- C010: Globe Life Insurance
  ('C010', 'Globe Life Insurance', NULL, NULL, NULL, 
   parse_currency_temp('$100,000'), parse_currency_temp('$10,000'), 'Lead', 'In Talks', 
   'Move them through the process', 'Chad/Rani?', 'High', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C011: Mike Morse Law Firm
  ('C011', 'Mike Morse Law Firm', 'Kyle/Amanda/John', NULL, NULL, 
   parse_currency_temp('$400,000'), parse_currency_temp('$20,000'), 'Testing', 'Testing', 
   'Get Ready for Live Testing', 'Rani', 'High', parse_date_temp('Ongoing'), parse_date_temp('11/14/2025'), 
   'Pending First Payment', NULL, NULL),

  -- C012: House Of Dank
  ('C012', 'House Of Dank', 'Prince', NULL, NULL, 
   parse_currency_temp('$500,000'), parse_currency_temp('$30,000'), 'Onboarding', 'Platform Configuration', 
   'Get Deals and Details for Runs', 'Chad', 'High', parse_date_temp('Ongoing'), NULL, 
   'Pending First Payment', NULL, NULL),

  -- C013: Green Lantern Pizza
  ('C013', 'Green Lantern Pizza', 'Randy/Michael', NULL, NULL, 
   parse_currency_temp('$200,000'), parse_currency_temp('$10,000'), 'Lead', 'In Talks', 
   'Move them through the process', 'Chad', 'High', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C014: Lend-A-Loan
  ('C014', 'Lend-A-Loan', ' ', NULL, NULL, 
   parse_currency_temp('$500,000'), parse_currency_temp('$30,000'), 'Live/Running', 'Running', 
   'Get them using it daily', 'Rani', 'High', parse_date_temp('Ongoing'), NULL, 
   'Paying - Active', NULL, NULL),

  -- C015: Gatsby Cannabis
  ('C015', 'Gatsby Cannabis', 'Brent/Eleni', NULL, NULL, 
   parse_currency_temp('$40,000'), parse_currency_temp('$3,000'), 'Live/Running', 'Running Periodically', 
   'Keep them loyal to platform', 'Rani', 'Medium', parse_date_temp('Ongoing'), NULL, 
   'Paying - Active', NULL, NULL),

  -- C016: Kajy Law
  ('C016', 'Kajy Law', NULL, NULL, NULL, 
   parse_currency_temp('$60,000'), parse_currency_temp('$5,000'), 'Lead', 'Chasing', 
   'Convince them to use us', 'Chad/Rani?', 'High', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C017: SPEC
  ('C017', 'SPEC', NULL, NULL, NULL, 
   parse_currency_temp('$50,000'), parse_currency_temp('$5,000'), 'Onboarding', 'In Talks', 
   'Move them through the process', 'Chad', 'High', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C018: Simiron
  ('C018', 'Simiron', NULL, NULL, NULL, 
   NULL, NULL, 'Lead', 'Initial Contact', 
   'Follow up on initial inquiry', 'Chad/Rani', 'Low', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C019: RUNCO Waste
  ('C019', 'RUNCO Waste', NULL, NULL, NULL, 
   parse_currency_temp('$75,000'), parse_currency_temp('$8,000'), 'Lead', 'In Talks', 
   'Convince them to use us', 'Chad/Rani', 'Medium', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C020: Client Direct Mortgage
  ('C020', 'Client Direct Mortgage', NULL, NULL, NULL, 
   parse_currency_temp('$1,000,000'), parse_currency_temp('$50,000'), 'Lead', 'In Talks', 
   'Convince them to use us', 'Chad/Rani', 'High', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL),

  -- C021: Elevate Salon Institute
  ('C021', 'Elevate Salon Institute', 'DezaRae', 'admissions@esiroyaloak.com', '313-492-5282', 
   parse_currency_temp('$4,000'), parse_currency_temp('$399'), 'Testing', 'Running', 
   'Make Changes to Their Agent', 'Rani', 'Medium', parse_date_temp('Ongoing'), NULL, 
   'Pending First Payment', NULL, NULL),

  -- C022: Bio-MED
  ('C022', 'Bio-MED', 'Kayla', NULL, NULL, 
   parse_currency_temp('$50,000'), parse_currency_temp('$5,000'), 'Onboarding', 'Platform Configuration', 
   'Get them User Logins', 'Rani', 'Medium', parse_date_temp('Ongoing'), NULL, 
   'Pending First Payment', NULL, NULL),

  -- C023: New York Pizza
  ('C023', 'New York Pizza', NULL, NULL, NULL, 
   parse_currency_temp('$10,000'), parse_currency_temp('$1,500'), 'Onboarding', 'In Talks', 
   'Get their Customer List', 'Chad/Rani', 'Medium', parse_date_temp('Ongoing'), NULL, 
   'Not Yet Paying', NULL, NULL);

  -- Clean up temp functions
  DROP FUNCTION IF EXISTS parse_currency_temp(TEXT);
  DROP FUNCTION IF EXISTS parse_date_temp(TEXT);

  RAISE NOTICE '✅ Successfully inserted 23 client records for Lojiq internal CRM';
END $$;

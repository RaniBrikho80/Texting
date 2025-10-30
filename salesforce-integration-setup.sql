-- ============================================================================
-- Mike Morse Salesforce Integration Setup
-- Execute these SQL statements in Supabase SQL Editor
-- ============================================================================

-- Step 1: Configure Salesforce Integration for Kyle (first receptionist)
-- This enables real-time Salesforce submission during calls
INSERT INTO salesforce_integrations (
  organization_id,
  ai_agent_id,
  salesforce_object_type,
  enable_real_time_submission,
  enable_post_call_qa,
  is_active,
  field_mappings,
  additional_fields,
  created_at,
  updated_at
) VALUES (
  '4042b82a-6abe-4f72-bffc-5ad658ada6ce', -- Mike Morse organization ID
  '292f1b6b-039c-4a42-8859-9a42e52c7ab7', -- Kyle AI agent ID
  'Lead', -- Creates Salesforce Lead objects for partial intakes
  true, -- Enable real-time submission during calls
  false, -- Disable post-call QA for now
  true, -- Active
  
  -- Field mappings: intakeData field -> Salesforce field
  -- This maps the AI-collected data to Salesforce Lead fields
  jsonb_build_object(
    'full_legal_name', 'LastName',
    'phone_number', 'Phone',
    'email_address', 'Email',
    'case_type', 'Case_Type__c',
    'incident_date', 'Incident_Date__c',
    'incident_summary', 'Description',
    'injured', 'Injured__c',
    'treatment', 'Treatment__c',
    'police_report_number', 'Police_Report_Number__c',
    'kluiq_id', 'Kluiq_ID__c',
    'lead_source', 'LeadSource',
    'text_permissions', 'Text_Permission__c'
  ),
  
  -- Additional static fields to include in every submission
  jsonb_build_object(
    'Company', 'Mike Morse Law Firm',
    'Status', 'Open - Not Contacted'
  ),
  
  NOW(),
  NOW()
)
ON CONFLICT (ai_agent_id) 
DO UPDATE SET
  salesforce_object_type = EXCLUDED.salesforce_object_type,
  enable_real_time_submission = EXCLUDED.enable_real_time_submission,
  is_active = EXCLUDED.is_active,
  field_mappings = EXCLUDED.field_mappings,
  additional_fields = EXCLUDED.additional_fields,
  updated_at = NOW();

-- Step 2: Configure Salesforce Integration for Megan (second receptionist)
INSERT INTO salesforce_integrations (
  organization_id,
  ai_agent_id,
  salesforce_object_type,
  enable_real_time_submission,
  enable_post_call_qa,
  is_active,
  field_mappings,
  additional_fields,
  created_at,
  updated_at
) VALUES (
  '4042b82a-6abe-4f72-bffc-5ad658ada6ce', -- Mike Morse organization ID
  '2d12e07a-206e-4ccd-be3e-c6c1431b06b2', -- Megan AI agent ID
  'Lead', -- Creates Salesforce Lead objects for partial intakes
  true, -- Enable real-time submission during calls
  false, -- Disable post-call QA for now
  true, -- Active
  
  -- Field mappings: intakeData field -> Salesforce field
  jsonb_build_object(
    'full_legal_name', 'LastName',
    'phone_number', 'Phone',
    'email_address', 'Email',
    'case_type', 'Case_Type__c',
    'incident_date', 'Incident_Date__c',
    'incident_summary', 'Description',
    'injured', 'Injured__c',
    'treatment', 'Treatment__c',
    'police_report_number', 'Police_Report_Number__c',
    'kluiq_id', 'Kluiq_ID__c',
    'lead_source', 'LeadSource',
    'text_permissions', 'Text_Permission__c'
  ),
  
  -- Additional static fields
  jsonb_build_object(
    'Company', 'Mike Morse Law Firm',
    'Status', 'Open - Not Contacted'
  ),
  
  NOW(),
  NOW()
)
ON CONFLICT (ai_agent_id) 
DO UPDATE SET
  salesforce_object_type = EXCLUDED.salesforce_object_type,
  enable_real_time_submission = EXCLUDED.enable_real_time_submission,
  is_active = EXCLUDED.is_active,
  field_mappings = EXCLUDED.field_mappings,
  additional_fields = EXCLUDED.additional_fields,
  updated_at = NOW();

-- Step 3: Enable the Salesforce tool for both AI agents
-- This adds submitIntakeToSalesforce to their available tools
UPDATE ai_agents 
SET tools = COALESCE(tools, '[]'::jsonb) || 
  '["hangUp", "initiateTransfer", "transferToVoicemail", "submitIntakeToSalesforce"]'::jsonb
WHERE agent_id IN (
  '292f1b6b-039c-4a42-8859-9a42e52c7ab7', -- Kyle
  '2d12e07a-206e-4ccd-be3e-c6c1431b06b2'  -- Megan
);

-- Step 4: Verify the configuration
SELECT 
  aa.agent_name,
  aa.agent_id,
  si.salesforce_object_type,
  si.enable_real_time_submission,
  si.is_active,
  si.field_mappings,
  aa.tools
FROM ai_agents aa
LEFT JOIN salesforce_integrations si ON aa.agent_id = si.ai_agent_id
WHERE aa.organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';

-- ============================================================================
-- NOTES:
-- ============================================================================
-- 
-- Field Mappings Used (you may need to adjust these to match your actual Salesforce schema):
-- - full_legal_name -> LastName (standard Lead field)
-- - phone_number -> Phone (standard Lead field)
-- - email_address -> Email (standard Lead field)
-- - case_type -> Case_Type__c (custom field - you may need to create this)
-- - incident_date -> Incident_Date__c (custom field - you may need to create this)
-- - incident_summary -> Description (standard Lead field)
-- - injured -> Injured__c (custom boolean field - you may need to create this)
-- - treatment -> Treatment__c (custom text field - you may need to create this)
-- - police_report_number -> Police_Report_Number__c (custom field - you may need to create this)
-- - kluiq_id -> Kluiq_ID__c (custom field - you may need to create this)
-- - lead_source -> LeadSource (standard Lead field - captures how caller found the firm)
-- - text_permissions -> Text_Permission__c (custom boolean field - you may need to create this)
--
-- To verify your Salesforce field names:
-- 1. Log into Salesforce
-- 2. Go to Setup > Object Manager > Lead
-- 3. Click "Fields & Relationships"
-- 4. Check the "API Name" column for each field
-- 5. Update the field_mappings in this SQL if needed
-- 
-- ============================================================================

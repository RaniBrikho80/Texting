-- Migration: Populate Industry Templates with Default Data
-- This migration populates the industry_templates table with predefined industry templates
-- and their associated default roles and permissions

-- Insert Industry Templates with roles stored in default_roles JSONB column
INSERT INTO industry_templates (slug, name, category, description, default_roles, default_permissions, ai_prompts, created_at, updated_at) VALUES

-- Mortgage Industry Template
('mortgage', 'Mortgage Company', 'financial_services', 'Complete RBAC setup for mortgage companies with loan officers, team leaders, and processors',
 '[
   {
     "slug": "loan_officer",
     "name": "Loan Officer",
     "description": "Licensed loan officer handling client applications and communications",
     "permissions": ["leads.view", "leads.create", "leads.update", "campaigns.view", "calls.view", "calls.create", "documents.view", "documents.upload", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "sales"}
   },
   {
     "slug": "team_leader",
     "name": "Team Leader",
     "description": "Team management and oversight for loan officers",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "supervisor", "department": "sales"}
   },
   {
     "slug": "loan_processor",
     "name": "Loan Processor",
     "description": "Backend processing and documentation management",
     "permissions": ["leads.view", "leads.update", "documents.view", "documents.upload", "documents.manage", "reports.view_personal"],
     "is_default": false,
     "metadata": {"level": "agent", "department": "operations"}
   },
   {
     "slug": "branch_manager",
     "name": "Branch Manager",
     "description": "Full branch management including staff and operations",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.delete", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "campaigns.delete", "calls.view", "calls.create", "users.view", "users.create", "users.update", "users.delete", "roles.view", "roles.create", "roles.update", "reports.view", "reports.export", "organization.view_reports", "organization.manage_users", "billing.view"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "management"}
   }
 ]'::jsonb,
 '["leads.view", "campaigns.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are a mortgage loan officer assistant. Help qualify leads by asking about loan amount, property type, credit score, income, and down payment. Be professional and compliant with NMLS regulations.",
   "objection_handling": "Address common mortgage objections like interest rates, down payment requirements, and processing time. Provide factual information while staying compliant with lending regulations.",
   "follow_up": "Create follow-up scripts for mortgage leads at different stages: initial contact, application submitted, underwriting, and closing preparation."
 }'::jsonb,
 NOW(), NOW()),

-- Real Estate Industry Template
('real_estate', 'Real Estate Agency', 'real_estate', 'RBAC setup for real estate agencies with agents, team leaders, and brokers',
 '[
   {
     "slug": "real_estate_agent",
     "name": "Real Estate Agent",
     "description": "Licensed real estate agent handling client communications and showings",
     "permissions": ["leads.view", "leads.create", "leads.update", "campaigns.view", "calls.view", "calls.create", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "sales"}
   },
   {
     "slug": "team_leader",
     "name": "Team Leader",
     "description": "Team management and oversight for real estate agents",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "supervisor", "department": "sales"}
   },
   {
     "slug": "broker",
     "name": "Broker",
     "description": "Licensed broker with full agency management capabilities",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.delete", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "campaigns.delete", "calls.view", "calls.create", "users.view", "users.create", "users.update", "users.delete", "roles.view", "roles.create", "roles.update", "reports.view", "reports.export", "organization.view_reports", "organization.manage_users", "billing.view", "billing.manage"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "management"}
   }
 ]'::jsonb,
 '["leads.view", "campaigns.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are a real estate assistant. Help qualify leads by asking about property type, price range, timeline, financing status, and specific location preferences.",
   "objection_handling": "Address common real estate objections about pricing, market conditions, commission rates, and timeline concerns. Provide market insights and professional guidance.",
   "follow_up": "Create follow-up scripts for real estate leads: initial inquiry, property viewing scheduled, offer preparation, and transaction management."
 }'::jsonb,
 NOW(), NOW()),

-- Insurance Industry Template
('insurance', 'Insurance Agency', 'insurance', 'RBAC setup for insurance agencies with agents, supervisors, and managers',
 '[
   {
     "slug": "insurance_agent",
     "name": "Insurance Agent",
     "description": "Licensed insurance agent handling policy sales and client service",
     "permissions": ["leads.view", "leads.create", "leads.update", "campaigns.view", "calls.view", "calls.create", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "sales"}
   },
   {
     "slug": "supervisor",
     "name": "Supervisor",
     "description": "Supervisory role overseeing insurance agents",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "supervisor", "department": "sales"}
   },
   {
     "slug": "agency_manager",
     "name": "Agency Manager",
     "description": "Full agency management including staff and operations",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.delete", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "campaigns.delete", "calls.view", "calls.create", "users.view", "users.create", "users.update", "users.delete", "roles.view", "roles.create", "roles.update", "reports.view", "reports.export", "organization.view_reports", "organization.manage_users", "billing.view"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "management"}
   }
 ]'::jsonb,
 '["leads.view", "campaigns.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are an insurance assistant. Help qualify leads by asking about coverage needs, current policies, family situation, assets to protect, and budget considerations.",
   "objection_handling": "Address common insurance objections about cost, coverage necessity, claim concerns, and competitor comparisons. Focus on protection value and peace of mind.",
   "follow_up": "Create follow-up scripts for insurance leads: initial contact, needs assessment, quote provided, policy application, and annual review."
 }'::jsonb,
 NOW(), NOW()),

-- Solar Industry Template
('solar', 'Solar Energy Company', 'energy', 'RBAC setup for solar energy companies with sales reps, managers, and installers',
 '[
   {
     "slug": "solar_consultant",
     "name": "Solar Consultant",
     "description": "Solar energy consultant handling lead qualification and sales",
     "permissions": ["leads.view", "leads.create", "leads.update", "campaigns.view", "calls.view", "calls.create", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "sales"}
   },
   {
     "slug": "sales_manager",
     "name": "Sales Manager",
     "description": "Sales team management and oversight",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "supervisor", "department": "sales"}
   },
   {
     "slug": "operations_manager",
     "name": "Operations Manager",
     "description": "Installation and operations management",
     "permissions": ["leads.view", "leads.update", "users.view", "users.update", "reports.view", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "operations"}
   }
 ]'::jsonb,
 '["leads.view", "campaigns.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are a solar energy assistant. Help qualify leads by asking about current electricity bills, roof condition, home ownership, energy usage patterns, and environmental motivations.",
   "objection_handling": "Address common solar objections about cost, payback period, roof suitability, weather dependency, and maintenance concerns. Focus on savings and environmental benefits.",
   "follow_up": "Create follow-up scripts for solar leads: initial contact, home assessment scheduled, proposal presentation, financing discussion, and installation planning."
 }'::jsonb,
 NOW(), NOW()),

-- Healthcare Industry Template
('healthcare', 'Healthcare Practice', 'healthcare', 'RBAC setup for healthcare practices with providers, staff, and administrators',
 '[
   {
     "slug": "patient_coordinator",
     "name": "Patient Coordinator",
     "description": "Patient scheduling and coordination specialist",
     "permissions": ["leads.view", "leads.create", "leads.update", "calls.view", "calls.create", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "patient_services"}
   },
   {
     "slug": "practice_manager",
     "name": "Practice Manager",
     "description": "Practice management and staff oversight",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports", "organization.manage_users"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "administration"}
   }
 ]'::jsonb,
 '["leads.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are a healthcare practice assistant. Help qualify patient inquiries by asking about services needed, insurance information, preferred appointment times, and urgency of care.",
   "objection_handling": "Address common healthcare objections about wait times, insurance coverage, cost concerns, and provider availability. Focus on quality of care and patient satisfaction.",
   "follow_up": "Create follow-up scripts for healthcare leads: initial inquiry, appointment scheduled, pre-visit preparation, post-visit follow-up, and ongoing care coordination."
 }'::jsonb,
 NOW(), NOW()),

-- General Business Template
('general_business', 'General Business', 'general', 'Basic RBAC setup suitable for most business types',
 '[
   {
     "slug": "team_member",
     "name": "Team Member",
     "description": "Standard team member with basic access",
     "permissions": ["leads.view", "campaigns.view", "calls.view", "reports.view_personal"],
     "is_default": true,
     "metadata": {"level": "agent", "department": "general"}
   },
   {
     "slug": "manager",
     "name": "Manager",
     "description": "Management role with team oversight",
     "permissions": ["leads.view", "leads.create", "leads.update", "leads.assign", "campaigns.view", "campaigns.create", "campaigns.update", "calls.view", "calls.create", "users.view", "users.update", "reports.view", "reports.export", "organization.view_reports"],
     "is_default": false,
     "metadata": {"level": "manager", "department": "management"}
   }
 ]'::jsonb,
 '["leads.view", "campaigns.view", "calls.view", "reports.view_personal"]'::jsonb,
 '{
   "lead_qualification": "You are a business assistant. Help qualify leads by asking about their needs, timeline, budget, decision-making process, and current solutions.",
   "objection_handling": "Address common business objections about price, timing, features, and competition. Focus on value proposition and return on investment.",
   "follow_up": "Create follow-up scripts for business leads: initial contact, needs assessment, proposal discussion, decision timeline, and implementation planning."
 }'::jsonb,
 NOW(), NOW());
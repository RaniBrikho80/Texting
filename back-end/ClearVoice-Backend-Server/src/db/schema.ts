import { pgTable, varchar, text, boolean, timestamp, uuid, jsonb, integer } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Roles table - matches what RoleTemplateService expects
export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: varchar('name', { length: 200 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  description: text('description'),
  is_system_template: boolean('is_system_template').default(false),
  is_active: boolean('is_active').default(true),
  permissions_locked: boolean('permissions_locked').default(false),
  organization_id: uuid('organization_id'),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Organizations table
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: varchar('name', { length: 200 }).notNull(),
  industry: varchar('industry', { length: 100 }),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Users table (profiles)
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: varchar('email', { length: 255 }).notNull().unique(),
  full_name: varchar('full_name', { length: 200 }),
  username: varchar('username', { length: 100 }),
  system_role: varchar('system_role', { length: 50 }).default('user'),
  status: varchar('status', { length: 50 }).default('active'),
  organization_id: uuid('organization_id'),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// User roles junction table
export const user_roles = pgTable('user_roles', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  user_id: uuid('user_id').notNull(),
  role_id: uuid('role_id').notNull(),
  organization_id: uuid('organization_id'),
  created_at: timestamp('created_at').defaultNow(),
});

// Permissions table
export const permissions = pgTable('permissions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: varchar('name', { length: 100 }).notNull(),
  display_name: varchar('display_name', { length: 200 }),
  description: text('description'),
  category: varchar('category', { length: 100 }),
  action: varchar('action', { length: 100 }),
  scope: varchar('scope', { length: 100 }),
  created_at: timestamp('created_at').defaultNow(),
});

// Role permissions junction table
export const role_permissions = pgTable('role_permissions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  role_id: uuid('role_id').notNull(),
  permission_id: uuid('permission_id').notNull(),
  created_at: timestamp('created_at').defaultNow(),
});

// Industry templates table for campaign recommendations
export const industry_templates = pgTable('industry_templates', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  industry: varchar('industry', { length: 100 }).notNull(),
  template_name: varchar('template_name', { length: 200 }).notNull(),
  description: text('description'),
  recommended_fields: jsonb('recommended_fields'), // JSON array of field configurations
  sample_deals: jsonb('sample_deals'), // JSON array of example deals/offers
  call_structure_tips: jsonb('call_structure_tips'), // JSON array of recommendations
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Campaigns table
export const campaigns = pgTable('campaigns', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  organization_id: uuid('organization_id').notNull(),
  created_by_user_id: uuid('created_by_user_id').notNull(),
  name: varchar('name', { length: 200 }).notNull(),
  description: text('description'),
  industry: varchar('industry', { length: 100 }).notNull(),
  campaign_type: varchar('campaign_type', { length: 50 }).default('outbound'), // outbound, inbound, mixed
  
  // Campaign details
  deals_offers: jsonb('deals_offers'), // JSON array of deals/offers to promote
  target_audience: text('target_audience'),
  call_script_requirements: text('call_script_requirements'),
  
  // Scheduling
  scheduled_start: timestamp('scheduled_start').notNull(),
  scheduled_end: timestamp('scheduled_end'),
  timezone: varchar('timezone', { length: 50 }).default('America/New_York'),
  
  // Lead management
  lead_list_uploaded: boolean('lead_list_uploaded').default(false),
  lead_list_filename: varchar('lead_list_filename', { length: 500 }),
  lead_list_path: varchar('lead_list_path', { length: 1000 }),
  total_leads: integer('total_leads').default(0),
  
  // Status and workflow
  status: varchar('status', { length: 50 }).default('draft'), // draft, pending_setup, in_setup, ready, active, paused, completed, cancelled
  setup_progress: jsonb('setup_progress'), // JSON object tracking setup completion
  
  // Prompt engineer assignment
  assigned_prompt_engineer_id: uuid('assigned_prompt_engineer_id'),
  assignment_notes: text('assignment_notes'),
  assigned_at: timestamp('assigned_at'),
  
  // Agent readiness
  agent_configured: boolean('agent_configured').default(false),
  agent_tested: boolean('agent_tested').default(false),
  ready_for_launch: boolean('ready_for_launch').default(false),
  
  // Campaign configuration
  max_calls_per_day: integer('max_calls_per_day'),
  call_hours_start: varchar('call_hours_start', { length: 10 }), // HH:MM format
  call_hours_end: varchar('call_hours_end', { length: 10 }), // HH:MM format
  
  // Metadata
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Campaign testing logs
export const campaign_test_calls = pgTable('campaign_test_calls', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  campaign_id: uuid('campaign_id').notNull(),
  tested_by_user_id: uuid('tested_by_user_id').notNull(),
  test_phone_number: varchar('test_phone_number', { length: 20 }).notNull(),
  test_result: varchar('test_result', { length: 50 }), // success, failed, in_progress
  call_sid: varchar('call_sid', { length: 100 }), // Twilio call SID
  call_duration: integer('call_duration'), // duration in seconds
  call_transcript: text('call_transcript'),
  feedback_notes: text('feedback_notes'),
  test_scenario: varchar('test_scenario', { length: 100 }), // default_greeting, objection_handling, etc.
  created_at: timestamp('created_at').defaultNow(),
});

// Prompt engineers table (for assignment tracking)
export const prompt_engineers = pgTable('prompt_engineers', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  user_id: uuid('user_id').notNull(), // References a user with prompt engineer role
  specialties: jsonb('specialties'), // JSON array of industry specialties
  current_workload: integer('current_workload').default(0), // Number of active assignments
  max_concurrent_campaigns: integer('max_concurrent_campaigns').default(5),
  hourly_rate: integer('hourly_rate'), // Rate in cents
  availability_hours: jsonb('availability_hours'), // JSON object with available time slots
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Campaign assignment history and notes
export const campaign_assignments = pgTable('campaign_assignments', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  campaign_id: uuid('campaign_id').notNull(),
  prompt_engineer_id: uuid('prompt_engineer_id').notNull(),
  assigned_by_user_id: uuid('assigned_by_user_id').notNull(),
  assignment_status: varchar('assignment_status', { length: 50 }).default('assigned'), // assigned, in_progress, completed, reassigned
  
  // Work tracking
  estimated_hours: integer('estimated_hours'),
  actual_hours: integer('actual_hours'),
  hourly_rate: integer('hourly_rate'), // Rate in cents at time of assignment
  
  // Progress tracking
  setup_notes: text('setup_notes'),
  completion_notes: text('completion_notes'),
  client_requirements_review: boolean('client_requirements_review').default(false),
  script_development: boolean('script_development').default(false),
  agent_training: boolean('agent_training').default(false),
  testing_completed: boolean('testing_completed').default(false),
  final_review: boolean('final_review').default(false),
  
  assigned_at: timestamp('assigned_at').defaultNow(),
  started_at: timestamp('started_at'),
  completed_at: timestamp('completed_at'),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// Transfer history table for tracking all transfer attempts
export const transfer_history = pgTable('transfer_history', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  call_sid: varchar('call_sid', { length: 100 }).notNull(),
  from_phone: varchar('from_phone', { length: 20 }),
  to_phone: varchar('to_phone', { length: 20 }),
  agent_id: uuid('agent_id'),
  transfer_reason: text('transfer_reason'),
  transfer_mode: varchar('transfer_mode', { length: 50 }), // phone, user, zoom, softphone
  transfer_number: varchar('transfer_number', { length: 100 }),
  transfer_type: varchar('transfer_type', { length: 50 }), // screened, direct, etc
  transfer_notes: text('transfer_notes'),
  status: varchar('status', { length: 50 }).default('initiated'), // initiated, connected, failed, completed, rejected
  disposition: varchar('disposition', { length: 100 }),
  initiated_at: timestamp('initiated_at').defaultNow(),
  start_time: timestamp('start_time'),
  end_time: timestamp('end_time'),
  connected_at: timestamp('connected_at'),
  completed_at: timestamp('completed_at'),
  rejected_at: timestamp('rejected_at'),
  duration: integer('duration'), // duration in seconds
  screening_accepted: boolean('screening_accepted'),
  rejection_reason: text('rejection_reason'),
  organization_id: uuid('organization_id').notNull(),
  lead_id: uuid('lead_id'),
  lead_data: jsonb('lead_data'),
  metadata: jsonb('metadata'),
  created_at: timestamp('created_at').defaultNow(),
});
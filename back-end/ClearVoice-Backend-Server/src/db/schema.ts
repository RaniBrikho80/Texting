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

// Phone Book Categories table
export const phone_book_categories = pgTable('phone_book_categories', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  organization_id: uuid('organization_id').notNull(),
  receptionist_config_id: uuid('receptionist_config_id'),
  
  // Category Details
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  display_order: integer('display_order').default(0),
  icon: varchar('icon', { length: 50 }),
  color: varchar('color', { length: 7 }),
  
  // Status and Metadata
  is_active: boolean('is_active').default(true),
  metadata: jsonb('metadata').default({}),
  
  // Timestamps
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
  created_by: uuid('created_by'),
});

// Enhanced Phone Book Entries table with user-specific transfers
export const phone_book_entries = pgTable('phone_book_entries', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  organization_id: uuid('organization_id').notNull(),
  receptionist_config_id: uuid('receptionist_config_id').notNull(),
  category_id: uuid('category_id'),
  
  // Contact Information
  name: varchar('name', { length: 255 }).notNull(),
  title: varchar('title', { length: 100 }),
  department: varchar('department', { length: 100 }),
  phone_number: varchar('phone_number', { length: 20 }), // Made optional for user transfers
  extension: varchar('extension', { length: 10 }),
  email: varchar('email', { length: 255 }),
  
  // Enhanced Transfer Configuration with User Support
  transfer_mode: varchar('transfer_mode', { length: 20 }).default('phone'), // phone, softphone, user
  user_id: uuid('user_id'), // NEW: Link to specific user for user transfers
  transfer_priority: integer('transfer_priority').default(5),
  is_emergency_contact: boolean('is_emergency_contact').default(false),
  emergency_keywords: jsonb('emergency_keywords').default([]),
  
  // NEW: Associated Actions for User Transfers
  associated_actions: jsonb('associated_actions').default({}), // Actions triggered on transfer
  
  // Availability and Scheduling
  business_hours: jsonb('business_hours').default({}),
  timezone: varchar('timezone', { length: 50 }).default('America/New_York'),
  availability_notes: text('availability_notes'),
  
  // Contact Preferences
  preferred_contact_method: varchar('preferred_contact_method', { length: 20 }).default('phone'),
  screening_required: boolean('screening_required').default(false),
  screening_message: text('screening_message'),
  
  // Metadata and Search
  notes: text('notes'),
  tags: jsonb('tags').default([]),
  search_keywords: jsonb('search_keywords').default([]),
  metadata: jsonb('metadata').default({}),
  
  // Status and Analytics
  is_active: boolean('is_active').default(true),
  last_contacted_at: timestamp('last_contacted_at'),
  contact_count: integer('contact_count').default(0),
  success_rate: integer('success_rate'), // Store as integer for percentage
  
  // Timestamps and Audit
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
  created_by: uuid('created_by'),
  last_modified_by: uuid('last_modified_by'),
  
  // Legacy fields for Zoom integration
  zoom_channel_id: varchar('zoom_channel_id'),
  zoom_routing_enabled: boolean('zoom_routing_enabled').default(false),
});

// Phone Book Usage Logs table
export const phone_book_usage_logs = pgTable('phone_book_usage_logs', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  organization_id: uuid('organization_id').notNull(),
  receptionist_config_id: uuid('receptionist_config_id').notNull(),
  phone_book_entry_id: uuid('phone_book_entry_id'),
  
  // Call Context
  call_sid: varchar('call_sid', { length: 255 }),
  caller_number: varchar('caller_number', { length: 20 }),
  caller_name: varchar('caller_name', { length: 255 }),
  
  // Transfer Details
  transfer_reason: text('transfer_reason'),
  transfer_method: varchar('transfer_method', { length: 20 }),
  transfer_success: boolean('transfer_success'),
  transfer_duration_seconds: integer('transfer_duration_seconds'),
  
  // User Interaction
  search_query: text('search_query'),
  response_time_ms: integer('response_time_ms'),
  user_action: varchar('user_action', { length: 50 }),
  
  // Analytics Data
  session_id: uuid('session_id'),
  user_id: uuid('user_id'),
  
  created_at: timestamp('created_at').defaultNow(),
});

// Phone Book Quick Dial table
export const phone_book_quick_dial = pgTable('phone_book_quick_dial', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  organization_id: uuid('organization_id').notNull(),
  receptionist_config_id: uuid('receptionist_config_id').notNull(),
  phone_book_entry_id: uuid('phone_book_entry_id').notNull(),
  
  // Quick Dial Configuration
  speed_dial_code: varchar('speed_dial_code', { length: 10 }).notNull(),
  is_active: boolean('is_active').default(true),
  
  created_at: timestamp('created_at').defaultNow(),
  created_by: uuid('created_by'),
});
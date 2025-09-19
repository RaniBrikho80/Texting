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
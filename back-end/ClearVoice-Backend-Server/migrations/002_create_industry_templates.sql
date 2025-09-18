-- Migration: Create industry templates table
-- This table stores pre-defined role templates for different industries

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS industry_templates (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    slug VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT,
    default_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
    default_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_prompts JSONB DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_industry_templates_category ON industry_templates(category);
CREATE INDEX idx_industry_templates_slug ON industry_templates(slug);
CREATE INDEX idx_industry_templates_active ON industry_templates(is_active) WHERE is_active = true;

-- Add check constraints
ALTER TABLE industry_templates 
    ADD CONSTRAINT industry_templates_slug_format 
    CHECK (slug ~ '^[a-z0-9_]+$');

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_industry_templates_updated_at 
    BEFORE UPDATE ON industry_templates 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE industry_templates IS 'Pre-defined role and permission templates for different industries';
COMMENT ON COLUMN industry_templates.slug IS 'URL-friendly unique identifier for the industry template';
COMMENT ON COLUMN industry_templates.category IS 'Industry category (e.g., financial_services, real_estate_property)';
COMMENT ON COLUMN industry_templates.default_roles IS 'JSON array of default role definitions for this industry';
COMMENT ON COLUMN industry_templates.default_permissions IS 'JSON array of permission sets used by this industry';
COMMENT ON COLUMN industry_templates.ai_prompts IS 'Industry-specific AI prompts and configurations';
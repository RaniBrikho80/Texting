-- Migration: Create AI Employees System
-- Date: 2025-01-09
-- Description: Creates the foundational tables for managing AI workforce employees,
-- roles, tasks, and hierarchies. This is the groundwork for a universal AI workforce
-- management platform that can scale to any industry and worker type.

-- ============================================================================
-- 1. CREATE employee_roles TABLE (Job Type Catalog)
-- ============================================================================
-- This stores the growing catalog of job types that AI agents can fill.
-- Examples: Sales Rep, Financial Analyst, Customer Support, Manager, etc.

CREATE TABLE IF NOT EXISTS employee_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Role identification
    role_name VARCHAR(255) NOT NULL,
    role_code VARCHAR(100) UNIQUE NOT NULL,
    
    -- Categorization
    category VARCHAR(100), -- e.g., 'management', 'sales', 'operations', 'support', 'research'
    industry VARCHAR(100), -- e.g., 'universal', 'finance', 'healthcare', 'retail'
    is_management_role BOOLEAN DEFAULT FALSE,
    
    -- Description and capabilities
    description TEXT,
    default_capabilities JSONB DEFAULT '[]'::jsonb, -- Array of capability strings
    
    -- Avatar/visual representation
    avatar_style VARCHAR(50) DEFAULT 'ai_agent', -- 'ai_agent', 'humanoid', 'custom'
    default_avatar_url TEXT,
    
    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for employee_roles
CREATE INDEX IF NOT EXISTS idx_employee_roles_category ON employee_roles(category);
CREATE INDEX IF NOT EXISTS idx_employee_roles_industry ON employee_roles(industry);
CREATE INDEX IF NOT EXISTS idx_employee_roles_is_management ON employee_roles(is_management_role);
CREATE INDEX IF NOT EXISTS idx_employee_roles_active ON employee_roles(is_active);

COMMENT ON TABLE employee_roles IS 'Catalog of job roles that AI employees can fill - scales to thousands of job types';

-- ============================================================================
-- 2. CREATE ai_employees TABLE (The Workforce)
-- ============================================================================
-- This stores the actual deployed AI agents as "employees" of an organization.

CREATE TABLE IF NOT EXISTS ai_employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization ownership
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Employee identity
    employee_code VARCHAR(50) NOT NULL, -- e.g., 'ALPHA-734', 'BETA-912'
    display_name VARCHAR(255) NOT NULL,
    
    -- Role assignment
    role_id UUID REFERENCES employee_roles(id) ON DELETE SET NULL,
    custom_title VARCHAR(255), -- Can override role name, e.g., "Head of Finance Division"
    division VARCHAR(100), -- e.g., 'Finance', 'Marketing', 'Operations'
    
    -- Hierarchy (self-referential for manager/subordinate relationships)
    manager_id UUID REFERENCES ai_employees(id) ON DELETE SET NULL,
    
    -- Worker type (future-proofed)
    worker_type VARCHAR(50) DEFAULT 'ai_agent', -- 'ai_agent', 'humanoid_robot', etc.
    
    -- Communication
    phone_number VARCHAR(20), -- Assigned DID for calls/texts
    phone_number_id UUID, -- Reference to phone_numbers table if applicable
    
    -- Status
    status VARCHAR(50) DEFAULT 'active', -- 'active', 'idle', 'busy', 'offline', 'terminated'
    status_message TEXT,
    
    -- Performance metrics
    tasks_completed INTEGER DEFAULT 0,
    success_rate DECIMAL(5,2) DEFAULT 0.00,
    total_calls_handled INTEGER DEFAULT 0,
    total_messages_handled INTEGER DEFAULT 0,
    
    -- AI Configuration (links to existing AI systems)
    ai_agent_config JSONB DEFAULT '{}'::jsonb, -- Stores AI-specific configuration
    memory_context_id UUID, -- Future: link to persistent memory system
    
    -- Visual representation
    avatar_url TEXT,
    
    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    terminated_at TIMESTAMP WITH TIME ZONE,
    
    -- Constraints
    CONSTRAINT unique_employee_code_per_org UNIQUE (organization_id, employee_code)
);

-- Create indexes for ai_employees
CREATE INDEX IF NOT EXISTS idx_ai_employees_organization ON ai_employees(organization_id);
CREATE INDEX IF NOT EXISTS idx_ai_employees_role ON ai_employees(role_id);
CREATE INDEX IF NOT EXISTS idx_ai_employees_manager ON ai_employees(manager_id);
CREATE INDEX IF NOT EXISTS idx_ai_employees_status ON ai_employees(status);
CREATE INDEX IF NOT EXISTS idx_ai_employees_division ON ai_employees(division);
CREATE INDEX IF NOT EXISTS idx_ai_employees_worker_type ON ai_employees(worker_type);
CREATE INDEX IF NOT EXISTS idx_ai_employees_phone_number ON ai_employees(phone_number);

COMMENT ON TABLE ai_employees IS 'AI workforce employees deployed by organizations - supports hierarchy and multiple worker types';

-- ============================================================================
-- 3. CREATE employee_tasks TABLE (Work Assignments)
-- ============================================================================
-- Tracks tasks assigned to AI employees.

CREATE TABLE IF NOT EXISTS employee_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization and employee
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES ai_employees(id) ON DELETE CASCADE,
    
    -- Task details
    task_name VARCHAR(255) NOT NULL,
    task_description TEXT,
    task_type VARCHAR(100), -- e.g., 'outbound_call', 'research', 'data_analysis', 'follow_up'
    
    -- Assignment
    assigned_by UUID, -- User who assigned the task (if applicable)
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Delegation (for manager -> subordinate task flow)
    delegated_from_task_id UUID REFERENCES employee_tasks(id) ON DELETE SET NULL,
    delegated_to_employee_id UUID REFERENCES ai_employees(id) ON DELETE SET NULL,
    
    -- Progress tracking
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'in_progress', 'paused', 'completed', 'failed', 'cancelled'
    progress_percent INTEGER DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
    progress_message TEXT,
    
    -- Priority and scheduling
    priority VARCHAR(20) DEFAULT 'normal', -- 'low', 'normal', 'high', 'urgent'
    due_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Results
    result_summary TEXT,
    result_data JSONB DEFAULT '{}'::jsonb,
    
    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for employee_tasks
CREATE INDEX IF NOT EXISTS idx_employee_tasks_organization ON employee_tasks(organization_id);
CREATE INDEX IF NOT EXISTS idx_employee_tasks_employee ON employee_tasks(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_tasks_status ON employee_tasks(status);
CREATE INDEX IF NOT EXISTS idx_employee_tasks_priority ON employee_tasks(priority);
CREATE INDEX IF NOT EXISTS idx_employee_tasks_assigned_at ON employee_tasks(assigned_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_tasks_delegated_from ON employee_tasks(delegated_from_task_id);

COMMENT ON TABLE employee_tasks IS 'Tasks assigned to AI employees with progress tracking and delegation support';

-- ============================================================================
-- 4. CREATE employee_task_actions TABLE (Action Log)
-- ============================================================================
-- Detailed log of every action taken by an AI employee on a task.

CREATE TABLE IF NOT EXISTS employee_task_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Task reference
    task_id UUID NOT NULL REFERENCES employee_tasks(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES ai_employees(id) ON DELETE CASCADE,
    
    -- Action details
    action_type VARCHAR(100) NOT NULL, -- e.g., 'phone_call', 'send_sms', 'api_request', 'data_lookup', 'decision', 'delegation'
    action_name VARCHAR(255) NOT NULL,
    action_description TEXT,
    
    -- Sequence
    sequence_number INTEGER NOT NULL DEFAULT 1,
    
    -- Status
    status VARCHAR(50) DEFAULT 'completed', -- 'pending', 'in_progress', 'completed', 'failed', 'skipped'
    
    -- Duration
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_ms INTEGER,
    
    -- Input/Output
    input_data JSONB DEFAULT '{}'::jsonb,
    output_data JSONB DEFAULT '{}'::jsonb,
    error_message TEXT,
    
    -- Communication reference (if action involved a call or message)
    call_id UUID,
    message_id UUID,
    
    -- Sub-agent involvement
    delegated_to_employee_id UUID REFERENCES ai_employees(id) ON DELETE SET NULL,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for employee_task_actions
CREATE INDEX IF NOT EXISTS idx_employee_task_actions_task ON employee_task_actions(task_id);
CREATE INDEX IF NOT EXISTS idx_employee_task_actions_employee ON employee_task_actions(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_task_actions_type ON employee_task_actions(action_type);
CREATE INDEX IF NOT EXISTS idx_employee_task_actions_sequence ON employee_task_actions(task_id, sequence_number);
CREATE INDEX IF NOT EXISTS idx_employee_task_actions_created ON employee_task_actions(created_at DESC);

COMMENT ON TABLE employee_task_actions IS 'Detailed action log for every step taken by AI employees during task execution';

-- ============================================================================
-- 5. ENABLE ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE employee_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_task_actions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. CREATE RLS POLICIES
-- ============================================================================

-- Service role full access for all tables
DO $$
BEGIN
    -- employee_roles (global catalog - read for all, write for service)
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_roles' AND policyname = 'service_role_all_employee_roles') THEN
        CREATE POLICY service_role_all_employee_roles ON employee_roles FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_roles' AND policyname = 'authenticated_read_employee_roles') THEN
        CREATE POLICY authenticated_read_employee_roles ON employee_roles FOR SELECT TO authenticated USING (is_active = true);
    END IF;
    
    -- ai_employees
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ai_employees' AND policyname = 'service_role_all_ai_employees') THEN
        CREATE POLICY service_role_all_ai_employees ON ai_employees FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ai_employees' AND policyname = 'org_access_ai_employees') THEN
        CREATE POLICY org_access_ai_employees ON ai_employees FOR ALL TO authenticated
        USING (organization_id IN (SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true))
        WITH CHECK (organization_id IN (SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true));
    END IF;
    
    -- employee_tasks
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_tasks' AND policyname = 'service_role_all_employee_tasks') THEN
        CREATE POLICY service_role_all_employee_tasks ON employee_tasks FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_tasks' AND policyname = 'org_access_employee_tasks') THEN
        CREATE POLICY org_access_employee_tasks ON employee_tasks FOR ALL TO authenticated
        USING (organization_id IN (SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true))
        WITH CHECK (organization_id IN (SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true));
    END IF;
    
    -- employee_task_actions
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_task_actions' AND policyname = 'service_role_all_employee_task_actions') THEN
        CREATE POLICY service_role_all_employee_task_actions ON employee_task_actions FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_task_actions' AND policyname = 'org_access_employee_task_actions') THEN
        CREATE POLICY org_access_employee_task_actions ON employee_task_actions FOR ALL TO authenticated
        USING (
            task_id IN (
                SELECT id FROM employee_tasks WHERE organization_id IN (
                    SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true
                )
            )
        )
        WITH CHECK (
            task_id IN (
                SELECT id FROM employee_tasks WHERE organization_id IN (
                    SELECT organization_id FROM user_roles WHERE user_id = auth.uid() AND is_active = true
                )
            )
        );
    END IF;
END $$;

-- ============================================================================
-- 7. SEED INITIAL EMPLOYEE ROLES
-- ============================================================================
-- A starter set of common roles - this will grow to thousands over time.

INSERT INTO employee_roles (role_code, role_name, category, industry, is_management_role, description, default_capabilities) VALUES
-- Management Roles
('mgr_general', 'General Manager', 'management', 'universal', true, 'Oversees multiple teams and coordinates AI agent activities', '["delegate_tasks", "monitor_performance", "manage_team"]'),
('mgr_sales', 'Sales Manager', 'management', 'universal', true, 'Manages sales team AI agents and oversees sales operations', '["delegate_tasks", "sales_strategy", "performance_tracking"]'),
('mgr_operations', 'Operations Manager', 'management', 'universal', true, 'Manages operational workflows and process optimization', '["delegate_tasks", "process_optimization", "resource_allocation"]'),
('mgr_support', 'Customer Support Manager', 'management', 'universal', true, 'Oversees customer support AI agents and escalations', '["delegate_tasks", "escalation_handling", "quality_assurance"]'),

-- Sales Roles
('sales_rep', 'Sales Representative', 'sales', 'universal', false, 'Handles outbound sales calls and lead engagement', '["make_calls", "send_sms", "qualify_leads", "schedule_appointments"]'),
('sales_sdr', 'Sales Development Rep', 'sales', 'universal', false, 'Focuses on lead qualification and appointment setting', '["qualify_leads", "schedule_appointments", "research_prospects"]'),
('sales_closer', 'Sales Closer', 'sales', 'universal', false, 'Specializes in closing deals and negotiations', '["close_deals", "negotiate", "handle_objections"]'),

-- Support Roles
('support_agent', 'Customer Support Agent', 'support', 'universal', false, 'Handles inbound customer inquiries and issues', '["answer_calls", "resolve_issues", "transfer_calls", "create_tickets"]'),
('support_tech', 'Technical Support Specialist', 'support', 'universal', false, 'Handles technical troubleshooting and guidance', '["troubleshoot", "provide_instructions", "escalate_technical"]'),

-- Operations Roles
('ops_analyst', 'Operations Analyst', 'operations', 'universal', false, 'Analyzes data and provides operational insights', '["data_analysis", "generate_reports", "identify_trends"]'),
('ops_coordinator', 'Operations Coordinator', 'operations', 'universal', false, 'Coordinates workflows and schedules', '["schedule_tasks", "coordinate_resources", "track_progress"]'),

-- Research Roles
('research_analyst', 'Research Analyst', 'research', 'universal', false, 'Conducts research and gathers intelligence', '["web_research", "data_gathering", "report_generation"]'),

-- Finance Roles
('finance_analyst', 'Financial Analyst', 'finance', 'finance', false, 'Analyzes financial data and provides insights', '["financial_analysis", "report_generation", "forecasting"]'),

-- Creative Roles
('creative_designer', 'Creative Designer', 'creative', 'universal', false, 'Creates visual content and designs', '["design_creation", "brand_assets", "mockups"]')

ON CONFLICT (role_code) DO NOTHING;

-- ============================================================================
-- 8. VERIFICATION
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '✅ AI Employees System Migration Complete';
    RAISE NOTICE '   - employee_roles table created (job type catalog)';
    RAISE NOTICE '   - ai_employees table created (workforce)';
    RAISE NOTICE '   - employee_tasks table created (work assignments)';
    RAISE NOTICE '   - employee_task_actions table created (action log)';
    RAISE NOTICE '   - RLS policies configured for multi-tenant security';
    RAISE NOTICE '   - Initial employee roles seeded';
END $$;

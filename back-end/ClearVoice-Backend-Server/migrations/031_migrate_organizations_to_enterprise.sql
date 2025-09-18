-- Migration: 031_migrate_organizations_to_enterprise.sql
-- Description: Migrate all 14 organizations to Enterprise subscriptions with balance-based billing
-- Date: 2025-08-31
-- Author: System Migration

-- Begin transaction for atomicity
BEGIN;

-- Create audit log table for this migration if it doesn't exist
CREATE TABLE IF NOT EXISTS migration_audit_log (
    id SERIAL PRIMARY KEY,
    migration_name VARCHAR(255) NOT NULL,
    operation VARCHAR(50) NOT NULL,
    table_name VARCHAR(100),
    record_id UUID,
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Function to log migration operations
CREATE OR REPLACE FUNCTION log_migration_operation(
    p_migration_name VARCHAR(255),
    p_operation VARCHAR(50),
    p_table_name VARCHAR(100),
    p_record_id UUID,
    p_old_values JSONB DEFAULT NULL,
    p_new_values JSONB DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
    INSERT INTO migration_audit_log (migration_name, operation, table_name, record_id, old_values, new_values)
    VALUES (p_migration_name, p_operation, p_table_name, p_record_id, p_old_values, p_new_values);
END;
$$ LANGUAGE plpgsql;

-- Variables for the migration
DO $$
DECLARE
    v_enterprise_plan_id UUID;
    v_org_record RECORD;
    v_existing_org_sub RECORD;
    v_existing_user_sub RECORD;
    v_starting_balance NUMERIC := 100.00; -- $100 starting balance
    v_migration_name VARCHAR(255) := '031_migrate_organizations_to_enterprise';
    v_org_count INTEGER := 0;
    v_migrated_count INTEGER := 0;
    v_new_user_sub_id UUID;
    v_admin_user_id UUID;
    
    -- Array of organization names to migrate
    v_target_orgs TEXT[] := ARRAY[
        'Rani Brikho''s Organization',
        'Rani Brikho''s Organization (1)',
        'Concord Financial',
        'First Class Cannabis',
        'Gatsby Cannabis',
        'Hyde Cannabis',
        'Joyology',
        'Lithia Motors',
        'Mike Morse',
        'Mustafa''s Real Estate',
        'Premium Merchant Funding',
        'PUFF',
        'United Health Care',
        'Zoom Mortgage'
    ];
BEGIN
    RAISE NOTICE 'Starting Enterprise subscription migration for 14 organizations...';
    
    -- Get the Enterprise plan ID for AI Receptionist
    SELECT id INTO v_enterprise_plan_id 
    FROM subscription_plans 
    WHERE plan_tier = 'enterprise' 
    AND service_type = 'receptionist'
    AND name = 'AI Receptionist Enterprise'
    LIMIT 1;
    
    IF v_enterprise_plan_id IS NULL THEN
        RAISE EXCEPTION 'AI Receptionist Enterprise plan not found. Please ensure the Enterprise subscription plan exists.';
    END IF;
    
    RAISE NOTICE 'Enterprise plan ID: %', v_enterprise_plan_id;
    
    -- Get a system admin user for creating subscriptions (we'll use the first admin user)
    SELECT u.id INTO v_admin_user_id
    FROM users u
    JOIN user_roles ur ON u.id = ur.user_id
    JOIN roles r ON ur.role_id = r.id
    WHERE r.slug = 'admin'
    LIMIT 1;
    
    IF v_admin_user_id IS NULL THEN
        -- If no admin user found, use the first available user
        SELECT id INTO v_admin_user_id
        FROM users
        WHERE status = 'active'
        LIMIT 1;
        
        IF v_admin_user_id IS NULL THEN
            RAISE EXCEPTION 'No active users found. Cannot create subscriptions without a user.';
        END IF;
        
        RAISE NOTICE 'Using first active user for subscription management: %', v_admin_user_id;
    ELSE
        RAISE NOTICE 'Using admin user for subscription management: %', v_admin_user_id;
    END IF;
    
    -- Count target organizations
    SELECT COUNT(*) INTO v_org_count
    FROM organizations 
    WHERE name = ANY(v_target_orgs);
    
    RAISE NOTICE 'Found % target organizations out of % expected', v_org_count, array_length(v_target_orgs, 1);
    
    -- Process each target organization
    FOR v_org_record IN 
        SELECT id, name 
        FROM organizations 
        WHERE name = ANY(v_target_orgs)
        ORDER BY name
    LOOP
        RAISE NOTICE 'Processing organization: % (ID: %)', v_org_record.name, v_org_record.id;
        
        -- Check for existing organization subscription
        SELECT * INTO v_existing_org_sub
        FROM organization_subscriptions 
        WHERE organization_id = v_org_record.id;
        
        -- Handle existing subscription
        IF v_existing_org_sub.id IS NOT NULL THEN
            RAISE NOTICE 'Found existing organization subscription (ID: %) for organization %', 
                v_existing_org_sub.id, v_org_record.name;
            
            -- Get the existing user subscription
            SELECT * INTO v_existing_user_sub
            FROM user_subscriptions
            WHERE id = v_existing_org_sub.user_subscription_id;
            
            IF v_existing_user_sub.id IS NOT NULL THEN
                -- Log the old subscription before updating
                PERFORM log_migration_operation(
                    v_migration_name,
                    'UPDATE_USER_SUBSCRIPTION',
                    'user_subscriptions',
                    v_existing_user_sub.id,
                    to_jsonb(v_existing_user_sub),
                    jsonb_build_object(
                        'subscription_plan_id', v_enterprise_plan_id,
                        'status', 'active',
                        'updated_at', CURRENT_TIMESTAMP
                    )
                );
                
                -- Update existing user subscription to Enterprise
                UPDATE user_subscriptions 
                SET 
                    subscription_plan_id = v_enterprise_plan_id,
                    status = 'active',
                    updated_at = CURRENT_TIMESTAMP,
                    current_period_start = CURRENT_DATE,
                    current_period_end = CURRENT_DATE + INTERVAL '1 month',
                    calls_used_this_period = 0
                WHERE id = v_existing_user_sub.id;
                
                RAISE NOTICE 'Updated existing user subscription to Enterprise for %', v_org_record.name;
            END IF;
        ELSE
            -- Create new user subscription for Enterprise
            v_new_user_sub_id := gen_random_uuid();
            
            INSERT INTO user_subscriptions (
                id,
                user_id,
                subscription_plan_id,
                status,
                current_period_start,
                current_period_end,
                cancel_at_period_end,
                calls_used_this_period,
                created_at,
                updated_at
            ) VALUES (
                v_new_user_sub_id,
                v_admin_user_id,
                v_enterprise_plan_id,
                'active',
                CURRENT_DATE,
                CURRENT_DATE + INTERVAL '1 month',
                false,
                0,
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            );
            
            -- Link organization to the new user subscription
            INSERT INTO organization_subscriptions (
                id,
                organization_id,
                user_subscription_id,
                is_primary,
                created_at,
                updated_at
            ) VALUES (
                gen_random_uuid(),
                v_org_record.id,
                v_new_user_sub_id,
                true,
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            );
            
            -- Log the new subscription
            PERFORM log_migration_operation(
                v_migration_name,
                'CREATE_USER_SUBSCRIPTION',
                'user_subscriptions',
                v_new_user_sub_id,
                NULL,
                jsonb_build_object(
                    'organization_id', v_org_record.id,
                    'subscription_plan_id', v_enterprise_plan_id,
                    'status', 'active'
                )
            );
            
            RAISE NOTICE 'Created new Enterprise subscription for %', v_org_record.name;
        END IF;
        
        -- Handle organization balance
        IF NOT EXISTS (
            SELECT 1 FROM organization_balances 
            WHERE organization_id = v_org_record.id
        ) THEN
            -- Create initial balance
            INSERT INTO organization_balances (
                id,
                organization_id,
                balance,
                currency,
                auto_recharge_enabled,
                created_at,
                updated_at
            ) VALUES (
                gen_random_uuid(),
                v_org_record.id,
                v_starting_balance,
                'USD',
                false,
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            );
            
            -- Log the balance creation
            PERFORM log_migration_operation(
                v_migration_name,
                'CREATE_BALANCE',
                'organization_balances',
                v_org_record.id,
                NULL,
                jsonb_build_object(
                    'organization_id', v_org_record.id,
                    'balance', v_starting_balance
                )
            );
            
            RAISE NOTICE 'Created initial balance of $% for %', v_starting_balance, v_org_record.name;
        ELSE
            -- Update existing balance if it's zero or negative
            UPDATE organization_balances 
            SET 
                balance = GREATEST(balance, v_starting_balance),
                updated_at = CURRENT_TIMESTAMP
            WHERE organization_id = v_org_record.id 
            AND balance < v_starting_balance;
            
            IF FOUND THEN
                RAISE NOTICE 'Updated balance to minimum $% for %', v_starting_balance, v_org_record.name;
                
                PERFORM log_migration_operation(
                    v_migration_name,
                    'UPDATE_BALANCE',
                    'organization_balances',
                    v_org_record.id,
                    NULL,
                    jsonb_build_object(
                        'organization_id', v_org_record.id,
                        'new_balance', v_starting_balance
                    )
                );
            END IF;
        END IF;
        
        v_migrated_count := v_migrated_count + 1;
    END LOOP;
    
    -- Final validation
    IF v_migrated_count != array_length(v_target_orgs, 1) THEN
        RAISE WARNING 'Migration incomplete: processed % organizations, expected %', 
            v_migrated_count, array_length(v_target_orgs, 1);
    END IF;
    
    -- Verify all organizations now have Enterprise subscriptions
    SELECT COUNT(*) INTO v_org_count
    FROM organizations o
    JOIN organization_subscriptions os ON o.id = os.organization_id
    JOIN user_subscriptions us ON os.user_subscription_id = us.id
    JOIN subscription_plans sp ON us.subscription_plan_id = sp.id
    WHERE o.name = ANY(v_target_orgs)
    AND sp.plan_tier = 'enterprise'
    AND us.status = 'active';
    
    IF v_org_count != array_length(v_target_orgs, 1) THEN
        RAISE EXCEPTION 'Validation failed: only % organizations have active Enterprise subscriptions, expected %', 
            v_org_count, array_length(v_target_orgs, 1);
    END IF;
    
    -- Verify all organizations have balances
    SELECT COUNT(*) INTO v_org_count
    FROM organizations o
    JOIN organization_balances ob ON o.id = ob.organization_id
    WHERE o.name = ANY(v_target_orgs)
    AND ob.balance >= 0;
    
    IF v_org_count != array_length(v_target_orgs, 1) THEN
        RAISE EXCEPTION 'Validation failed: only % organizations have valid balances, expected %', 
            v_org_count, array_length(v_target_orgs, 1);
    END IF;
    
    RAISE NOTICE 'Migration completed successfully! Migrated % organizations to Enterprise subscriptions.', v_migrated_count;
    
    -- Log migration completion
    PERFORM log_migration_operation(
        v_migration_name,
        'MIGRATION_COMPLETE',
        'organizations',
        NULL,
        NULL,
        jsonb_build_object(
            'total_organizations', v_migrated_count,
            'completion_time', CURRENT_TIMESTAMP
        )
    );
END $$;

-- Create indexes for better performance if they don't exist
CREATE INDEX IF NOT EXISTS idx_organization_subscriptions_org_id 
ON organization_subscriptions(organization_id);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_status 
ON user_subscriptions(subscription_plan_id, status);

CREATE INDEX IF NOT EXISTS idx_organization_balances_org_id 
ON organization_balances(organization_id);

-- Final verification query (for manual verification)
DO $$
BEGIN
    RAISE NOTICE 'Final verification - Organizations with Enterprise subscriptions:';
END $$;

SELECT 
    o.name as organization_name,
    sp.name as plan_name,
    sp.plan_tier,
    us.status as subscription_status,
    ob.balance,
    us.current_period_start,
    ob.updated_at as balance_updated
FROM organizations o
JOIN organization_subscriptions os ON o.id = os.organization_id
JOIN user_subscriptions us ON os.user_subscription_id = us.id
JOIN subscription_plans sp ON us.subscription_plan_id = sp.id
LEFT JOIN organization_balances ob ON o.id = ob.organization_id
WHERE o.name IN (
    'Rani Brikho''s Organization',
    'Rani Brikho''s Organization (1)',
    'Concord Financial',
    'First Class Cannabis',
    'Gatsby Cannabis',
    'Hyde Cannabis',
    'Joyology',
    'Lithia Motors',
    'Mike Morse',
    'Mustafa''s Real Estate',
    'Premium Merchant Funding',
    'PUFF',
    'United Health Care',
    'Zoom Mortgage'
)
ORDER BY o.name;

COMMIT;

-- Rollback script (commented out - uncomment and run if rollback is needed)
/*
-- ROLLBACK SCRIPT - ONLY RUN IF MIGRATION NEEDS TO BE REVERSED
-- WARNING: This will undo all changes made by this migration

BEGIN;

-- Get the original subscription data from audit log
WITH original_subscriptions AS (
    SELECT 
        mal.record_id,
        mal.old_values
    FROM migration_audit_log mal
    WHERE mal.migration_name = '031_migrate_organizations_to_enterprise'
    AND mal.operation = 'UPDATE_USER_SUBSCRIPTION'
    AND mal.old_values IS NOT NULL
)
UPDATE user_subscriptions us
SET 
    subscription_plan_id = (original_subscriptions.old_values->>'subscription_plan_id')::UUID,
    status = original_subscriptions.old_values->>'status',
    updated_at = CURRENT_TIMESTAMP
FROM original_subscriptions
WHERE us.id = original_subscriptions.record_id;

-- Remove user subscriptions that were created by this migration
DELETE FROM user_subscriptions 
WHERE id IN (
    SELECT record_id 
    FROM migration_audit_log 
    WHERE migration_name = '031_migrate_organizations_to_enterprise'
    AND operation = 'CREATE_USER_SUBSCRIPTION'
);

-- Remove organization subscriptions for newly created user subscriptions
DELETE FROM organization_subscriptions 
WHERE user_subscription_id IN (
    SELECT record_id 
    FROM migration_audit_log 
    WHERE migration_name = '031_migrate_organizations_to_enterprise'
    AND operation = 'CREATE_USER_SUBSCRIPTION'
);

-- Remove balances that were created by this migration
DELETE FROM organization_balances 
WHERE organization_id IN (
    SELECT record_id 
    FROM migration_audit_log 
    WHERE migration_name = '031_migrate_organizations_to_enterprise'
    AND operation = 'CREATE_BALANCE'
);

-- Log the rollback
INSERT INTO migration_audit_log (migration_name, operation, table_name, record_id, old_values, new_values)
VALUES ('031_migrate_organizations_to_enterprise', 'ROLLBACK', 'migration', NULL, NULL, 
        jsonb_build_object('rollback_time', CURRENT_TIMESTAMP));

COMMIT;
*/
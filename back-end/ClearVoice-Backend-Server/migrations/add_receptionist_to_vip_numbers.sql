-- Add receptionist_config_id to vip_numbers table to filter VIP numbers by receptionist
ALTER TABLE vip_numbers 
ADD COLUMN receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE CASCADE;

-- Add index for performance when filtering by receptionist
CREATE INDEX idx_vip_numbers_receptionist ON vip_numbers(receptionist_config_id);

-- Update the unique constraint to allow same phone number for different receptionists
ALTER TABLE vip_numbers DROP CONSTRAINT vip_numbers_organization_id_phone_number_key;
ALTER TABLE vip_numbers ADD CONSTRAINT vip_numbers_org_receptionist_phone_unique 
    UNIQUE(organization_id, receptionist_config_id, phone_number);
-- Add phone_number_id to receptionist_configs table
ALTER TABLE receptionist_configs 
ADD COLUMN phone_number_id UUID REFERENCES phone_numbers(id);

-- Add index for faster lookups
CREATE INDEX idx_receptionist_configs_phone_number ON receptionist_configs(phone_number_id);

-- Create a view to easily get receptionist with phone number details
CREATE OR REPLACE VIEW v_receptionist_phone_numbers AS
SELECT 
    rc.*,
    pn.phone_number,
    pn.area_code,
    pn.friendly_name as phone_friendly_name,
    pn.status as phone_status,
    pn.capabilities as phone_capabilities
FROM receptionist_configs rc
LEFT JOIN phone_numbers pn ON rc.phone_number_id = pn.id;

-- Update RLS policies if needed
GRANT SELECT ON v_receptionist_phone_numbers TO authenticated;
GRANT SELECT ON v_receptionist_phone_numbers TO service_role;
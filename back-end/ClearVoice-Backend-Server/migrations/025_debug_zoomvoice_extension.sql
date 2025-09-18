-- Debug existing extension for zoomvoice@clearvoice.ai in Lithia Motors organization
-- The unique constraint error shows the record exists, but the device-status endpoint can't find it

-- Check the existing extension record
SELECT 
    id,
    user_email,
    extension,
    organization_id,
    client_name,
    status,
    device_status,
    created_at,
    last_seen,
    CASE 
        WHEN extension IS NULL THEN 'EXTENSION IS NULL'
        WHEN extension = '' THEN 'EXTENSION IS EMPTY STRING'
        ELSE 'EXTENSION HAS VALUE: ' || extension
    END as extension_status
FROM softphone_extensions 
WHERE user_email = 'zoomvoice@clearvoice.ai' 
    AND organization_id = '72e3f313-208d-4f0b-835d-3378bd186243';

-- If extension is null, update it to a valid value
UPDATE softphone_extensions 
SET 
    extension = '101',
    client_name = COALESCE(client_name, 'ZoomVoice Agent Device'),
    status = COALESCE(status, 'available'),
    device_status = COALESCE(device_status, 'offline'),
    last_seen = COALESCE(last_seen, NOW())
WHERE user_email = 'zoomvoice@clearvoice.ai' 
    AND organization_id = '72e3f313-208d-4f0b-835d-3378bd186243'
    AND (extension IS NULL OR extension = '');

-- Verify the fix
SELECT 
    se.user_email,
    se.extension,
    o.name as organization_name,
    se.status,
    se.device_status
FROM softphone_extensions se
JOIN organizations o ON se.organization_id = o.id
WHERE se.user_email = 'zoomvoice@clearvoice.ai' 
    AND se.organization_id = '72e3f313-208d-4f0b-835d-3378bd186243';
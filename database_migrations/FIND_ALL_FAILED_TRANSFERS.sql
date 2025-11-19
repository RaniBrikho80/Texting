-- Find ALL failed transfers for Recent Credit Triggers campaign

SELECT 
  c.call_sid,
  c.campaign_id,
  camp.name as campaign_name,
  c.organization_id,
  c.transfer_status,
  c.transferred_at,
  c.transfer_number,
  c.to_number,
  CASE 
    WHEN EXISTS (SELECT 1 FROM call_transfers ct WHERE ct.call_sid = c.call_sid)
    THEN 'Already in call_transfers'
    ELSE 'NOT in call_transfers yet'
  END as insertion_status
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'  -- Recent Credit Triggers
  AND c.transfer_status = 'failed'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_number != c.to_number
ORDER BY c.transferred_at DESC;

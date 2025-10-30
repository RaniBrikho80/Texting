-- =====================================================
-- ADD SUBMISSION_PATH COLUMN TO SALESFORCE_SUBMISSIONS
-- Tracks whether submission went to Lead (partial) or Opportunity (complete)
-- =====================================================

-- Add submission_path column to track partial_intake vs complete_intake
ALTER TABLE salesforce_submissions
ADD COLUMN IF NOT EXISTS submission_path TEXT;

-- Add comment for documentation
COMMENT ON COLUMN salesforce_submissions.submission_path IS 'Tracks the submission path: partial_intake (Lead) or complete_intake (Person Account + Opportunity)';

-- Optional: Add index for analytics queries
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_path 
  ON salesforce_submissions(submission_path) WHERE submission_path IS NOT NULL;

-- Verification query (run this to confirm the column was added)
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'salesforce_submissions'
  AND column_name = 'submission_path';

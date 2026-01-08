Transcript Checkbox Fix

Recommended Fix:

Add a field to the form data - Add transcriptSummaryEnabled (or similar) to the receptionist configuration
Connect the toggle - Wire up checked and onChange to the form state
Persist to database - Ensure the field is saved to the receptionist_configs table
Use the setting - Update the backend call completion logic to check this setting before sending transcript summary emails
# Document Collection - Supabase Storage Setup

## Step 1: Create Storage Bucket

1. Go to your Supabase Dashboard
2. Navigate to **Storage** in the left sidebar
3. Click **New bucket**
4. Configure the bucket:
   - **Name:** `document-collection`
   - **Public bucket:** ❌ Unchecked (private bucket)
   - **Restrict file upload size:** ✅ Checked
   - **Max file size:** `10 MB` (10,000 KB)
   - **Allowed MIME types:** Leave blank or specify:
     - `image/jpeg`
     - `image/png`
     - `image/heic`
     - `application/pdf`
5. Click **Create bucket**

## Step 2: Configure RLS Policies

Run the following SQL in your Supabase SQL Editor to set up bucket policies:

```sql
-- ================================================================
-- DOCUMENT COLLECTION - STORAGE BUCKET RLS POLICIES
-- ================================================================

-- Policy 1: Allow authenticated users from organization to view their org's documents
CREATE POLICY "Users can view documents from their organization"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'document-collection'
  AND (storage.foldername(name))[1] IN (
    SELECT organization_id::text 
    FROM user_organizations 
    WHERE user_id = auth.uid()
  )
);

-- Policy 2: Allow service role (backend) to upload files
CREATE POLICY "Service role can upload documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'document-collection'
  AND auth.jwt()->>'role' = 'service_role'
);

-- Policy 3: Allow service role to delete files
CREATE POLICY "Service role can delete documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'document-collection'
  AND auth.jwt()->>'role' = 'service_role'
);

-- Policy 4: Allow public uploads via valid upload tokens (handled in app)
-- Note: The application validates the upload token before accepting the file
CREATE POLICY "Public can upload via valid token"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'document-collection'
);

-- ================================================================
-- OPTIONAL: Set up automatic file deletion after 90 days
-- ================================================================

-- This function can be called via a cron job to clean up old documents
CREATE OR REPLACE FUNCTION delete_old_documents()
RETURNS void AS $$
BEGIN
  -- Delete files from storage that are older than 90 days
  DELETE FROM storage.objects
  WHERE bucket_id = 'document-collection'
    AND created_at < NOW() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

## Step 3: File Organization Structure

Files will be organized in the bucket using this folder structure:

```
document-collection/
  ├── {organization_id}/
  │   ├── {request_id}/
  │   │   ├── {timestamp}_{filename}.jpg
  │   │   ├── {timestamp}_{filename}.pdf
  │   │   └── ...
```

**Example:**
```
document-collection/
  ├── 2285e5ba-7b4a-4c2b-8661-a4336924eec6/
  │   ├── 550e8400-e29b-41d4-a716-446655440000/
  │   │   ├── 1729123456789_drivers_license.jpg
  │   │   ├── 1729123567890_insurance_card.pdf
```

## Step 4: Verify Bucket Setup

After creating the bucket and policies, verify:

1. ✅ Bucket exists: `document-collection`
2. ✅ Bucket is private (not public)
3. ✅ File size limit is set to 10 MB
4. ✅ RLS policies are active

## Security Notes

- **Private Bucket**: All files are private by default
- **Token Validation**: Upload endpoint validates tokens before accepting files
- **Organization Isolation**: Files are organized by organization ID
- **Service Role Access**: Backend uses service role for secure file operations
- **Expiring Links**: Download URLs expire after 1 hour for security

## Next Steps

Once the bucket is created and policies are configured, the backend upload endpoint will handle:
- Generating unique upload tokens
- Validating file types and sizes
- Storing files in organized folders
- Creating signed URLs for secure access

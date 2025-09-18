import os
import requests
import tempfile
import subprocess
from supabase import create_client, Client
import uuid
from datetime import datetime
import json
import argparse
import sys

# ====== CONFIGURATION ======
ULTRAVOX_API_KEY = os.getenv("ULTRAVOX_API_KEY", "OTZvWZhW.4C1TFYhXa31DFOGBy9BQWf8pcIX6JZ4z")
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://tlknuakuqrqktrjrfogv.supabase.co")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

# Ultravox API configuration
API_URL_TEMPLATE = "https://api.ultravox.ai/api/calls/{call_id}/recording"
BUCKET_NAME = "call-recordings"
# ===========================

class UltravoxSupabaseRecorder:
    def __init__(self):
        if not SUPABASE_SERVICE_KEY:
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY environment variable is required")
        
        # Initialize Supabase client
        self.supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
        self.bucket_name = BUCKET_NAME
        
        # Initialize bucket
        self.initialize_bucket()
    
    def initialize_bucket(self):
        """Initialize the Supabase storage bucket if it doesn't exist"""
        try:
            # Check if bucket exists
            buckets = self.supabase.storage.list_buckets()
            bucket_exists = any(bucket.name == self.bucket_name for bucket in buckets)
            
            if not bucket_exists:
                # Create bucket
                self.supabase.storage.create_bucket(
                    self.bucket_name,
                    options={
                        "public": False,
                        "allowedMimeTypes": ["audio/mpeg", "audio/mp3", "audio/wav"],
                        "fileSizeLimit": 50 * 1024 * 1024  # 50MB
                    }
                )
                print(f"Created bucket: {self.bucket_name}")
            else:
                print(f"Bucket {self.bucket_name} already exists")
        except Exception as e:
            print(f"Error initializing bucket: {e}")
    
    def download_wav(self, call_id):
        """Download WAV recording from Ultravox API"""
        url = API_URL_TEMPLATE.format(call_id=call_id)
        headers = {"X-API-Key": ULTRAVOX_API_KEY}
        
        print(f"Downloading recording for call {call_id}...")
        response = requests.get(url, headers=headers)
        
        if response.status_code == 200:
            return response.content
        elif response.status_code == 302:
            # Handle redirect
            redirect_url = response.headers.get("Location")
            if redirect_url:
                response = requests.get(redirect_url, headers=headers)
                if response.status_code == 200:
                    return response.content
        elif response.status_code == 404:
            raise Exception(f"No recording found for call {call_id}")
        
        raise Exception(f"Failed to download recording: {response.status_code} {response.text}")
    
    def convert_wav_to_mp3_ffmpeg(self, wav_path, mp3_path):
        """Convert WAV to MP3 using ffmpeg"""
        try:
            subprocess.run([
                "ffmpeg", "-y", "-i", wav_path, "-codec:a", "libmp3lame", "-qscale:a", "2", mp3_path
            ], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            print(f"Converted {wav_path} to {mp3_path}")
        except FileNotFoundError:
            raise Exception("ffmpeg is not installed or not in your system PATH. Please install ffmpeg to use this feature.")
        except subprocess.CalledProcessError as e:
            raise Exception(f"ffmpeg error: {e.stderr.decode('utf-8')}")
    
    def upload_to_supabase(self, file_path, organization_id, call_id):
        """Upload file to Supabase storage"""
        storage_path = f"{organization_id}/{call_id}.mp3"
        
        print(f"Uploading to Supabase: {storage_path}")
        
        with open(file_path, 'rb') as file:
            result = self.supabase.storage.from_(self.bucket_name).upload(
                storage_path,
                file,
                file_options={
                    "content-type": "audio/mpeg",
                    "upsert": True
                }
            )
        
        if result.status_code not in [200, 201]:
            raise Exception(f"Failed to upload to Supabase: {result}")
        
        print(f"Successfully uploaded to: {storage_path}")
        return storage_path
    
    def update_call_record(self, call_id, recording_url, organization_id):
        """Update the call record in the database with the recording URL"""
        try:
            result = self.supabase.table('calls').update({
                'recording_url': recording_url
            }).eq('ultravox_call_id', call_id).eq('organization_id', organization_id).execute()
            
            if result.data:
                print(f"Updated call record for {call_id}")
                return True
            else:
                print(f"Warning: No call record found for {call_id} in organization {organization_id}")
                return False
        except Exception as e:
            print(f"Error updating call record: {e}")
            return False
    
    def get_organization_from_call(self, call_id):
        """Get organization ID from call record"""
        try:
            result = self.supabase.table('calls').select('organization_id').eq('ultravox_call_id', call_id).execute()
            
            if result.data and len(result.data) > 0:
                return result.data[0]['organization_id']
            else:
                print(f"Warning: No call record found for {call_id}")
                return None
        except Exception as e:
            print(f"Error getting organization from call: {e}")
            return None
    
    def process_call_recording(self, call_id, organization_id=None):
        """Main method to process a call recording"""
        try:
            # If organization_id not provided, try to get it from the call record
            if not organization_id:
                organization_id = self.get_organization_from_call(call_id)
                if not organization_id:
                    raise Exception("Could not determine organization ID for call")
            
            # Download recording from Ultravox
            wav_bytes = self.download_wav(call_id)
            
            # Create temporary files
            with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as wav_temp:
                wav_temp.write(wav_bytes)
                wav_path = wav_temp.name
            
            with tempfile.NamedTemporaryFile(suffix='.mp3', delete=False) as mp3_temp:
                mp3_path = mp3_temp.name
            
            try:
                # Convert to MP3
                self.convert_wav_to_mp3_ffmpeg(wav_path, mp3_path)
                
                # Upload to Supabase
                storage_path = self.upload_to_supabase(mp3_path, organization_id, call_id)
                
                # Update call record
                self.update_call_record(call_id, storage_path, organization_id)
                
                print(f"✓ Successfully processed recording for call {call_id}")
                return {
                    "success": True,
                    "call_id": call_id,
                    "organization_id": organization_id,
                    "storage_path": storage_path
                }
                
            finally:
                # Cleanup temporary files
                if os.path.exists(wav_path):
                    os.unlink(wav_path)
                if os.path.exists(mp3_path):
                    os.unlink(mp3_path)
                
        except Exception as e:
            print(f"✗ Error processing call {call_id}: {str(e)}")
            return {
                "success": False,
                "call_id": call_id,
                "error": str(e)
            }
    
    def get_recording_url(self, call_id, organization_id, expires_in=3600):
        """Get a signed URL for accessing the recording"""
        try:
            storage_path = f"{organization_id}/{call_id}.mp3"
            
            result = self.supabase.storage.from_(self.bucket_name).create_signed_url(
                storage_path, 
                expires_in
            )
            
            if 'signedURL' in result:
                return result['signedURL']
            else:
                raise Exception("Failed to create signed URL")
                
        except Exception as e:
            print(f"Error getting recording URL: {e}")
            return None
    
    def list_organization_recordings(self, organization_id, limit=50):
        """List all recordings for an organization"""
        try:
            result = self.supabase.table('calls').select(
                'ultravox_call_id, recording_url, created_at, duration, to_number, status'
            ).eq('organization_id', organization_id).not_('recording_url', 'is', None).order(
                'created_at', desc=True
            ).limit(limit).execute()
            
            recordings = []
            for call in result.data:
                # Get signed URL for each recording
                signed_url = self.get_recording_url(call['ultravox_call_id'], organization_id)
                recordings.append({
                    **call,
                    'signed_url': signed_url
                })
            
            return recordings
            
        except Exception as e:
            print(f"Error listing recordings: {e}")
            return []

def main():
    parser = argparse.ArgumentParser(description='Ultravox Supabase Recorder')
    parser.add_argument('call_id', help='Ultravox Call ID')
    parser.add_argument('--org-id', help='Organization ID (optional, will try to auto-detect)')
    parser.add_argument('--list-org', help='List recordings for organization ID')
    parser.add_argument('--get-url', help='Get signed URL for call ID (requires --org-id)')
    
    args = parser.parse_args()
    
    try:
        recorder = UltravoxSupabaseRecorder()
        
        if args.list_org:
            recordings = recorder.list_organization_recordings(args.list_org)
            print(f"\nRecordings for organization {args.list_org}:")
            for recording in recordings:
                print(f"  Call: {recording['ultravox_call_id']} | Date: {recording['created_at']} | Duration: {recording['duration']}s")
        
        elif args.get_url:
            if not args.org_id:
                print("Error: --org-id is required when using --get-url")
                sys.exit(1)
            
            url = recorder.get_recording_url(args.get_url, args.org_id)
            if url:
                print(f"Signed URL: {url}")
            else:
                print("Failed to get recording URL")
        
        else:
            # Process single call recording
            result = recorder.process_call_recording(args.call_id, args.org_id)
            if result['success']:
                print(f"\n✓ Recording processed successfully!")
                print(f"  Call ID: {result['call_id']}")
                print(f"  Organization: {result['organization_id']}")
                print(f"  Storage Path: {result['storage_path']}")
            else:
                print(f"\n✗ Failed to process recording: {result['error']}")
                sys.exit(1)
                
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
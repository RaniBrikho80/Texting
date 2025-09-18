import requests
from pathlib import Path
from pydub import AudioSegment
import os

# === USER CONFIGURATION ===
API_KEY = "PASTE_YOUR_ULTRAVOX_API_KEY_HERE"
BASE_URL = "https://api.ultravox.ai/api/calls"
DEST_FOLDER = Path("C:/Users/DESKTOP/Documents/ultravox_recordings")  # Change as needed
HEADERS = {"X-API-Key": API_KEY}
# ==========================

def fetch_all_calls():
    calls = []
    url = BASE_URL
    while url:
        resp = requests.get(url, headers=HEADERS)
        resp.raise_for_status()
        data = resp.json()
        calls.extend(data["results"])
        url = data.get("next")
    return calls

def summary_has_interest(summary):
    if not summary:
        return False
    s = summary.lower()
    return "interest" in s or "interested" in s

def download_and_convert_recording(call_id):
    rec_url = f"{BASE_URL}/{call_id}/recording"
    resp = requests.get(rec_url, headers=HEADERS, allow_redirects=False)
    if resp.status_code == 302 and "Location" in resp.headers:
        file_url = resp.headers["Location"]
        file_resp = requests.get(file_url)
        if file_resp.status_code == 200:
            wav_path = DEST_FOLDER / f"{call_id}.wav"
            mp3_path = DEST_FOLDER / f"{call_id}.mp3"
            with open(wav_path, "wb") as f:
                f.write(file_resp.content)
            try:
                audio = AudioSegment.from_wav(wav_path)
                audio.export(mp3_path, format="mp3")
                os.remove(wav_path)
                return True
            except Exception as e:
                print(f"Conversion failed for {call_id}: {e}")
                return False
    return False

def main():
    DEST_FOLDER.mkdir(parents=True, exist_ok=True)
    print("Fetching call list from Ultravox...")
    calls = fetch_all_calls()
    filtered = [
        call for call in calls
        if call.get("recordingEnabled") and summary_has_interest(call.get("summary", ""))
    ]
    print(f"Found {len(filtered)} calls with recordings and relevant summary.")
    failed = []
    for i, call in enumerate(filtered, 1):
        call_id = call["callId"]
        print(f"[{i}/{len(filtered)}] Downloading and converting {call_id}...", end=" ")
        success = download_and_convert_recording(call_id)
        print("Success." if success else "Failed.")
        if not success:
            failed.append(call_id)
    if failed:
        log_path = DEST_FOLDER / "failed_downloads.log"
        with open(log_path, "w") as log:
            for call_id in failed:
                log.write(f"{call_id}\n")
        print(f"Failed downloads logged to {log_path}")
    print("Done.")

if __name__ == "__main__":
    main()
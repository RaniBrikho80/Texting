# Ultravox Call Recording Downloader Script: Implementation Plan

## Objective

Create a Python script that:
- Authenticates with the Ultravox API using an API key from an environment variable.
- Fetches all call records (with pagination support).
- For each call with `recordingEnabled: true` **and** whose `summary` contains "interest" or "interested" (case-insensitive), downloads the call recording.
- Saves all recordings to `~/Documents/ultravox_recordings`.
- Logs any failed downloads for manual review.

---

## Step-by-Step Breakdown

### 1. Configuration

- **API Key**: Read from the `ULTRAVOX_API_KEY` environment variable.
- **Destination Folder**: `~/Documents/ultravox_recordings` (expand `~` to user home).
- **API Endpoints**:
  - List calls: `https://api.ultravox.ai/api/calls`
  - Download recording: `https://api.ultravox.ai/api/calls/{call_id}/recording`

### 2. Fetch and Filter Call IDs

- Use the `/api/calls` endpoint with the `X-API-Key` header.
- Handle pagination using the `next` field in the response.
- Collect all `callId` values where:
  - `recordingEnabled` is `true`
  - The `summary` field (if present) contains "interest" or "interested" (case-insensitive).

### 3. Download Recordings

- For each filtered `callId`, request `/api/calls/{call_id}/recording` with the same API key header.
- Handle HTTP 302 redirects to get the actual file URL.
- Download the file and save it as `{callId}.mp3` (or appropriate extension) in the destination folder.

### 4. Error Handling & Logging

- Log calls with missing or failed recordings to a log file (e.g., `failed_downloads.log`).
- Print progress and summary at the end.

### 5. Dependencies

- Use `requests` for HTTP calls.
- Use `os`, `pathlib` for file and environment management.

---

## Mermaid Diagram: High-Level Flow

```mermaid
flowchart TD
    A[Start Script] --> B[Read API Key from Env]
    B --> C[Create/Check Destination Folder]
    C --> D[Fetch Calls from /api/calls]
    D --> E{More Pages?}
    E -- Yes --> D
    E -- No --> F[For Each Call]
    F --> G{recordingEnabled?}
    G -- No --> F
    G -- Yes --> H{Summary contains "interest" or "interested"?}
    H -- No --> F
    H -- Yes --> I[Request /api/calls/{callId}/recording]
    I --> J{302 Redirect?}
    J -- Yes --> K[Download Recording File]
    J -- No --> L[Log Error/Skip]
    K --> F
    L --> F
    F --> M[Done]
```

---

## Example Script Outline

```python
import os
import requests
from pathlib import Path

API_KEY = os.getenv("ULTRAVOX_API_KEY")
BASE_URL = "https://api.ultravox.ai/api/calls"
DEST_FOLDER = Path.home() / "Documents" / "ultravox_recordings"
HEADERS = {"X-API-Key": API_KEY}

def fetch_all_calls():
    calls = []
    url = BASE_URL
    while url:
        resp = requests.get(url, headers=HEADERS)
        data = resp.json()
        calls.extend(data["results"])
        url = data.get("next")
    return calls

def summary_has_interest(summary):
    if not summary:
        return False
    return "interest" in summary.lower() or "interested" in summary.lower()

def download_recording(call_id):
    rec_url = f"{BASE_URL}/{call_id}/recording"
    resp = requests.get(rec_url, headers=HEADERS, allow_redirects=False)
    if resp.status_code == 302:
        file_url = resp.headers["Location"]
        file_resp = requests.get(file_url)
        with open(DEST_FOLDER / f"{call_id}.mp3", "wb") as f:
            f.write(file_resp.content)
        return True
    return False

def main():
    DEST_FOLDER.mkdir(parents=True, exist_ok=True)
    calls = fetch_all_calls()
    filtered = [
        call for call in calls
        if call.get("recordingEnabled") and summary_has_interest(call.get("summary", ""))
    ]
    failed = []
    for call in filtered:
        call_id = call["callId"]
        success = download_recording(call_id)
        print(f"{call_id}: {'Downloaded' if success else 'Failed'}")
        if not success:
            failed.append(call_id)
    if failed:
        with open(DEST_FOLDER / "failed_downloads.log", "w") as log:
            for call_id in failed:
                log.write(f"{call_id}\n")
        print(f"Failed downloads logged to {DEST_FOLDER / 'failed_downloads.log'}")

if __name__ == "__main__":
    main()
```

---

## Summary

- The script will only download calls with `recordingEnabled: true` and a summary containing "interest" or "interested".
- It will use environment variables and a default folder.
- Failed downloads will be logged for manual review.

---

**Please review this updated plan. Are you pleased with it, or would you like any further changes before implementation?**
import os
import requests
from tkinter import Tk, Label, Entry, Button, StringVar, messagebox
import subprocess
import tempfile
import shutil

# ====== CONFIGURATION ======
API_KEY = "OTZvWZhW.4C1TFYhXa31DFOGBy9BQWf8pcIX6JZ4z"  # <-- Replace with your actual API key
OUTPUT_DIR = r"5-14-Hyde-Recordings"
API_URL_TEMPLATE = "https://api.ultravox.ai/api/calls/{call_id}/recording"
# ===========================

def download_wav(call_id):
    url = API_URL_TEMPLATE.format(call_id=call_id)
    headers = {"X-API-Key": API_KEY}
    response = requests.get(url, headers=headers)
    if response.status_code == 200:
        return response.content
    elif response.status_code == 302:
        # Handle redirect if needed
        redirect_url = response.headers.get("Location")
        if redirect_url:
            response = requests.get(redirect_url, headers=headers)
            if response.status_code == 200:
                return response.content
    raise Exception(f"Failed to download recording: {response.status_code} {response.text}")

def save_wav_to_file(wav_bytes, wav_path):
    with open(wav_path, "wb") as f:
        f.write(wav_bytes)

def convert_wav_to_mp3_ffmpeg(wav_path, mp3_path):
    # Use ffmpeg directly to convert WAV to MP3, bypassing Python audio libraries
    try:
        subprocess.run([
            "ffmpeg", "-y", "-i", wav_path, "-codec:a", "libmp3lame", "-qscale:a", "2", mp3_path
        ], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except FileNotFoundError:
        raise Exception("ffmpeg is not installed or not in your system PATH. Please install ffmpeg to use this feature.")
    except subprocess.CalledProcessError as e:
        raise Exception(f"ffmpeg error: {e.stderr.decode('utf-8')}")

def process_call_id(call_id):
    try:
        wav_bytes = download_wav(call_id)
        wav_path = os.path.join(OUTPUT_DIR, f"{call_id}.wav")
        mp3_path = os.path.join(OUTPUT_DIR, f"{call_id}.mp3")
        save_wav_to_file(wav_bytes, wav_path)
        convert_wav_to_mp3_ffmpeg(wav_path, mp3_path)
        os.remove(wav_path)
        return mp3_path
    except Exception as e:
        raise e

def on_submit():
    call_id = call_id_var.get().strip()
    if not call_id:
        messagebox.showerror("Error", "Please enter a Call ID.")
        return
    try:
        mp3_path = process_call_id(call_id)
        messagebox.showinfo("Success", f"Recording saved as:\n{mp3_path}")
    except Exception as e:
        messagebox.showerror("Error", str(e))

def ensure_output_dir():
    if not os.path.exists(OUTPUT_DIR):
        os.makedirs(OUTPUT_DIR)

# GUI Setup
ensure_output_dir()
root = Tk()
root.title("Ultravox Call Recording Downloader")

Label(root, text="Ultravox Call ID:").grid(row=0, column=0, padx=10, pady=10)
call_id_var = StringVar()
Entry(root, textvariable=call_id_var, width=40).grid(row=0, column=1, padx=10, pady=10)

Button(root, text="Download & Convert", command=on_submit, width=20).grid(row=1, column=0, columnspan=2, pady=10)

root.mainloop()
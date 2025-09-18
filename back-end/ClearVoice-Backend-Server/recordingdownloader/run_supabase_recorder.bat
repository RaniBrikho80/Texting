@echo off
echo Installing Python dependencies...
pip install -r requirements.txt

echo.
echo Running Ultravox Supabase Recorder...
echo Usage examples:
echo   1. Process single call: python ultravox_supabase_recorder.py CALL_ID
echo   2. Process with org ID: python ultravox_supabase_recorder.py CALL_ID --org-id ORG_ID
echo   3. List recordings: python ultravox_supabase_recorder.py --list-org ORG_ID
echo   4. Get signed URL: python ultravox_supabase_recorder.py --get-url CALL_ID --org-id ORG_ID
echo.

if "%1"=="" (
    set /p CALL_ID="Enter Ultravox Call ID: "
) else (
    set CALL_ID=%1
)

if "%2"=="" (
    python ultravox_supabase_recorder.py %CALL_ID%
) else (
    python ultravox_supabase_recorder.py %1 %2 %3 %4 %5 %6 %7 %8 %9
)

pause
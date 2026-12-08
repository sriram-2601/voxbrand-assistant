# Nova — Local Voice Desktop Agent (Windows starter)

A beginner-friendly starter project with a browser UI, speech recognition, a local Python API, an allowlisted desktop command executor, and optional OpenAI-powered chat.

## Requirements
- Windows 10 or 11
- Python 3.10+
- Google Chrome or Microsoft Edge
- Microphone permission in the browser
- Internet connection for browser speech recognition and optional AI chat

## Setup
1. Extract this folder.
2. Open PowerShell in this folder.
3. Create and activate a virtual environment:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

4. Install dependencies:

   ```powershell
   pip install -r requirements.txt
   ```

5. (Optional) Set your OpenAI API key for AI chat:

   ```powershell
   $env:OPENAI_API_KEY="your_real_api_key"
   ```

   Do not put the key in frontend JavaScript or commit it to GitHub.

6. Start the local agent:

   ```powershell
   uvicorn app:app --host 127.0.0.1 --port 8000
   ```

7. Open `http://127.0.0.1:8000` in Chrome or Edge and allow microphone access.

## Built-in commands
- `open WhatsApp` — attempts to launch WhatsApp Desktop using its URI; falls back to WhatsApp Web if launching fails.
- `open Chrome`
- `open Notepad`
- `open Calculator`
- `open Paint`
- `open File Explorer`
- `open Task Manager`
- `search for Python tutorials`
- `type in Notepad Hello from Nova` — opens Notepad and types the supplied text.

Commands are intentionally allowlisted. Unknown commands are rejected rather than passed to a shell.

## Important limitations and security
- This is a starter MVP, not a fully autonomous computer-use agent.
- Browser speech recognition availability and behavior depend on the browser and its speech service. It is not guaranteed to work offline.
- The microphone button is push-to-talk. An always-listening wake word needs a separate local wake-word engine.
- Voice recognition is not speaker authentication. Anyone whose speech the microphone captures may issue commands. Do not treat voice alone as secure login.
- Keep the API bound to `127.0.0.1`; do not expose this service to your network or the public internet.
- Add confirmation steps before destructive actions (closing apps, deleting files, sending messages, purchases, etc.).
- The WhatsApp command opens the desktop app if its URI handler is installed; otherwise it opens WhatsApp Web.
- `pyautogui` types into the currently focused window. The demo types only after opening Notepad, but test carefully.

## Next development stages
1. Add a local wake-word engine (e.g. openWakeWord).
2. Add a command-intent layer that maps natural language to a strict JSON schema.
3. Add per-action confirmation and an audit log.
4. Add app-specific integrations for WhatsApp, calendar, email, and files.
5. Add a secure user authentication mechanism; voice matching alone should not authorize sensitive actions.

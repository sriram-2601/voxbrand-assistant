import os
import re
import subprocess
import webbrowser
from pathlib import Path
from urllib.parse import quote_plus

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
app = FastAPI(title="Local Voice Agent")

# Only the local browser UI is intended to call this service.
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")

class CommandRequest(BaseModel):
    command: str

class ChatRequest(BaseModel):
    message: str

def launch_windows_app(app_name: str):
    """Launch only explicitly allowlisted Windows applications."""
    if os.name != "nt":
        raise RuntimeError("This starter's desktop actions are configured for Windows.")

    targets = {
        "whatsapp": ["cmd", "/c", "start", "", "whatsapp:"],
        "notepad": ["notepad.exe"],
        "calculator": ["calc.exe"],
        "paint": ["mspaint.exe"],
        "file explorer": ["explorer.exe"],
        "task manager": ["taskmgr.exe"],
    }
    subprocess.Popen(targets[app_name], shell=False)

def execute_command(raw: str) -> str:
    command = re.sub(r"\s+", " ", raw.strip().lower())
    if not command:
        return "I didn't hear a command."

    if command in {"open whatsapp", "launch whatsapp", "start whatsapp"}:
        try:
            launch_windows_app("whatsapp")
            return "Trying to open WhatsApp Desktop."
        except Exception:
            webbrowser.open("https://web.whatsapp.com")
            return "I couldn't launch WhatsApp Desktop, so I opened WhatsApp Web."

    simple_apps = {
        "open notepad": "notepad",
        "launch notepad": "notepad",
        "open calculator": "calculator",
        "open calc": "calculator",
        "open paint": "paint",
        "open file explorer": "file explorer",
        "open task manager": "task manager",
    }
    if command in simple_apps:
        launch_windows_app(simple_apps[command])
        return f"Opening {simple_apps[command]}."

    if command in {"open chrome", "launch chrome", "start chrome"}:
        if os.name == "nt":
            # Uses the registered Chrome application; does not execute arbitrary shell input.
            candidates = [
                Path(os.environ.get("PROGRAMFILES", r"C:\Program Files")) / "Google/Chrome/Application/chrome.exe",
                Path(os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)")) / "Google/Chrome/Application/chrome.exe",
                Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/Application/chrome.exe",
            ]
            chrome = next((p for p in candidates if p.exists()), None)
            if chrome:
                subprocess.Popen([str(chrome)], shell=False)
            else:
                webbrowser.open("https://www.google.com")
        else:
            webbrowser.open("https://www.google.com")
        return "Opening Chrome or your default browser."

    search_match = re.fullmatch(r"(?:search for|google|look up) (.+)", command)
    if search_match:
        query = search_match.group(1)
        webbrowser.open("https://www.google.com/search?q=" + quote_plus(query))
        return f"Searching the web for {query}."

    # Typing arbitrary dictated text is deliberately explicit and limited to Notepad.
    type_match = re.fullmatch(r"type in notepad (.+)", raw.strip(), flags=re.IGNORECASE)
    if type_match:
        if os.name != "nt":
            raise RuntimeError("Typing automation is configured for Windows.")
        import pyautogui
        launch_windows_app("notepad")
        pyautogui.sleep(1.2)
        pyautogui.write(type_match.group(1), interval=0.02)
        return "Typed your text in Notepad."

    raise ValueError(
        "I don't have that action enabled yet. Try: open WhatsApp, open Chrome, "
        "open Notepad, open Calculator, or search for Python tutorials."
    )

@app.get("/")
def home():
    return FileResponse(BASE_DIR / "static" / "index.html")

@app.get("/api/health")
def health():
    return {"status": "ok", "agent": "local"}

@app.post("/api/command")
def command_api(payload: CommandRequest):
    try:
        return {"ok": True, "reply": execute_command(payload.command)}
    except ValueError as exc:
        return {"ok": False, "reply": str(exc)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Action failed: {exc}")

@app.post("/api/chat")
def chat_api(payload: ChatRequest):
    message = payload.message.strip()
    if not message:
        return {"reply": "Please type or say something."}

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return {
            "reply": "Chat mode is ready, but an OPENAI_API_KEY is not configured. "
                     "Add your API key to the environment to enable AI answers. "
                     "I can still perform the built-in desktop commands."
        }

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        response = client.responses.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            instructions=(
                "You are a concise, helpful desktop voice assistant. "
                "Answer conversational questions. Do not claim to have performed "
                "computer actions; desktop actions are handled by a separate local command endpoint."
            ),
            input=message,
        )
        return {"reply": response.output_text}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI request failed: {exc}")

const mic = document.getElementById("mic");
const voiceStatus = document.getElementById("voiceStatus");
const input = document.getElementById("message");
const send = document.getElementById("send");
const messages = document.getElementById("messages");
const connection = document.getElementById("connection");

async function checkConnection() {
  try {
    const r = await fetch("/api/health");
    if (!r.ok) throw new Error();
    connection.textContent = "Local agent connected";
    document.querySelector(".dot").style.background = "#34d399";
  } catch {
    connection.textContent = "Agent unavailable";
  }
}
checkConnection();

function addMessage(text, who) {
  const el = document.createElement("div");
  el.className = `bubble ${who}`;
  el.textContent = text;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

async function processText(text) {
  const value = text.trim();
  if (!value) return;
  addMessage(value, "user");
  input.value = "";
  const commandLike = /^(open|launch|start|search for|google|look up|type in notepad)\b/i.test(value);

  try {
    const endpoint = commandLike ? "/api/command" : "/api/chat";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(commandLike ? {command: value} : {message: value})
    });
    const data = await response.json();
    const reply = data.reply || data.detail || "I couldn't complete that request.";
    addMessage(reply, "assistant");
    speak(reply);
  } catch {
    addMessage("I can't reach the local agent. Make sure the Python server is running.", "assistant");
  }
}

send.addEventListener("click", () => processText(input.value));
input.addEventListener("keydown", e => { if (e.key === "Enter") processText(input.value); });
document.querySelectorAll(".chips button").forEach(button => {
  button.addEventListener("click", () => processText(button.textContent));
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) {
  mic.disabled = true;
  voiceStatus.textContent = "Speech recognition is unavailable in this browser. Use Chrome or Edge, or type below.";
} else {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  mic.addEventListener("click", () => {
    try { recognition.start(); } catch { /* already listening */ }
  });
  recognition.onstart = () => {
    mic.classList.add("listening");
    voiceStatus.textContent = "Listening…";
  };
  recognition.onresult = event => {
    let finalText = "";
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
      else interim += event.results[i][0].transcript;
    }
    voiceStatus.textContent = finalText || interim || "Listening…";
    if (finalText.trim()) processText(finalText);
  };
  recognition.onerror = event => {
    voiceStatus.textContent = `Microphone issue: ${event.error}. Check browser permissions.`;
  };
  recognition.onend = () => {
    mic.classList.remove("listening");
    if (voiceStatus.textContent === "Listening…") voiceStatus.textContent = "Press the microphone and speak";
  };
}

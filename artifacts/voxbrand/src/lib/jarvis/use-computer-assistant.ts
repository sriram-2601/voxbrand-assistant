import { useCallback, useEffect, useRef, useState } from "react";
import { useUser } from "@/lib/auth-context";
import { useQueryClient } from "@tanstack/react-query";
import { useGetJarvisStatus, useGetJarvisBudget, planComputerAction, researchLiveWeb, type ComputerStep, type ResearchSource } from "@workspace/api-client-react";
import { errMessage } from "@/lib/vox";
import { companion, type BridgeStatus } from "./bridge";
import { useLiveVoice } from "./use-live-voice";

interface Message { id: string; role: "user" | "assistant" | "system"; text: string; sources?: ResearchSource[] }
interface Step { id: string; label: string; result?: string; state: "running" | "done" | "blocked" }
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(new Error("Task cancelled. Check the target tab for any action already executed.")); };
  const timer = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, ms);
  if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
});
function bounded(value: unknown) {
  const text = JSON.stringify(value);
  if (text.length <= 24000) return text;
  if (value && typeof value === "object" && "snapshot" in value) {
    const page = value as Record<string, unknown>;
    const limited = {
      ...page, text: String(page.text || "").slice(0, 9000),
      elements: Array.isArray(page.elements) ? page.elements.slice(0, 60) : [],
      truncated: true,
    };
    while (JSON.stringify(limited).length > 24000 && limited.elements.length) limited.elements.pop();
    if (JSON.stringify(limited).length <= 24000) return JSON.stringify(limited);
  }
  // Never truncate JSON mid-token; preserve a valid envelope for the planner.
  return JSON.stringify({ message: "Observation exceeded the limit. Use a narrower page or complete this step manually." });
}

function plannerContext(request: string, observation: string, history: ComputerStep[]) {
  const input = { request, observation, history: history.slice(-20) };
  const bytes = () => new TextEncoder().encode(JSON.stringify(input)).length;
  // Keep the latest observation intact and drop oldest history first.
  while (bytes() > 32000 && input.history.length) input.history.shift();
  if (bytes() > 32000) {
    input.observation = JSON.stringify({ message: "Page observation is too large. Ask the user to narrow the page or complete this step manually." });
  }
  return input;
}

export function useComputerAssistant() {
  const statusQuery = useGetJarvisStatus({ query: { refetchInterval: 30000 } });
  const { user } = useUser();
  const queryClient = useQueryClient();
  const budgetQuery = useGetJarvisBudget({ query: {
    queryKey: ["jarvis-budget", user?.id || "local-user"],
    refetchInterval: 15000, staleTime: 0, retry: false,
  } });
  const refreshBudget = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["jarvis-budget", user?.id || "local-user"] });
  }, [queryClient, user?.id]);
  const [bridge, setBridge] = useState<BridgeStatus>({ connected: false });
  const [messages, setMessages] = useState<Message[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const lastRequest = useRef("");
  const observation = useRef("");
  const history = useRef<ComputerStep[]>([]);
  const add = useCallback((role: Message["role"], text: string, sources?: ResearchSource[]) => {
    if (mounted.current) setMessages((m) => [...m, { id: crypto.randomUUID(), role, text, sources }].slice(-100));
  }, []);
  const refreshBridge = useCallback(async () => {
    try {
      const result = await companion({ kind: "status" }, 1800);
      if (mounted.current) setBridge({ connected: true, version: String(result.version || ""), pairedOrigin: String(result.pairedOrigin || ""), siteOrigins: Array.isArray(result.siteOrigins) ? result.siteOrigins as string[] : [] });
    } catch { if (mounted.current) setBridge({ connected: false }); }
  }, []);
  const stop = useCallback(() => {
    running.current?.abort(); running.current = null;
    void companion({ kind: "cancel" }, 2000).catch(() => {});
    if (mounted.current) {
      setBusy(false); setWaiting(null);
      setSteps((s) => s.map((step) => step.state === "running" ? { ...step, state: "blocked", result: "Cancelled. Check the target page before retrying." } : step));
    }
  }, []);
  const runTask = useCallback(async (text: string): Promise<string> => {
    if (running.current) return "Another task is running. Cancel it before starting a new task.";
    if (!text.trim() || text.length > 4000) return "Enter a task of up to 4000 characters.";
    const controller = new AbortController(), signal = controller.signal;
    running.current = controller; setBusy(true); setError(null); setWaiting(null);
    add("user", text);
    // A continuation includes the original user intent and prior verified steps, without inventing new details.
    const request = lastRequest.current ? `${lastRequest.current}\nUser follow-up: ${text}`.slice(-4000) : text;
    lastRequest.current = request;
    if (history.current.length >= 20) { history.current = []; observation.current = ""; }
    try {
      await companion({ kind: "status" }, 2000);
      if (signal.aborted) throw new Error("Task cancelled.");
      if (history.current.length) {
        // A user may have changed the task tab while handling a permission or manual step.
        const page = await companion({ kind: "read" });
        if (page.blocked) throw new Error(String(page.message));
        observation.current = bounded(page);
      }
      for (let i = 0; i < 12; i++) {
        // Every planner step counts, including voice-initiated steps.
        const plan = await planComputerAction(plannerContext(request, observation.current, history.current), { signal }).finally(refreshBudget);
        if (signal.aborted) throw new Error("Task cancelled.");
        add("assistant", plan.reply);
        if (!plan.command || plan.done) {
          if (plan.done) { history.current = []; observation.current = ""; lastRequest.current = ""; }
          return plan.reply;
        }
        const command = plan.command, stepId = crypto.randomUUID();
        setSteps((s) => [...s, { id: stepId, label: `${command.kind}${command.url ? ` · ${command.url}` : command.elementId ? ` · element ${command.elementId}` : ""}`, state: "running" as const }].slice(-50));
        try {
          let result = await companion(command);
          if (result.needsApproval && result.id) {
            setWaiting(result.message || "Approve the pending action in the companion popup.");
            for (;;) {
              await wait(1500, signal);
              const status = await companion({ kind: "approval_status", id: result.id });
              if (!status.waiting) { result = (status.result || status) as typeof result; break; }
            }
            setWaiting(null);
          }
          if (signal.aborted) throw new Error("Task cancelled after a browser command. Check the target tab.");
          if (result.blocked) throw new Error(String(result.message || "The page requires manual action."));
          const resultText = bounded(result);
          history.current.push({ action: JSON.stringify(command), result: resultText });
          setSteps((s) => s.map((step) => step.id === stepId ? { ...step, state: "done", result: String(result.message || "Observed current page") } : step));
          if (command.kind !== "read") {
            await wait(1000, signal);
            const page = await companion({ kind: "read" });
            if (page.blocked) throw new Error(String(page.message));
            observation.current = bounded(page);
          } else observation.current = resultText;
        } catch (e) {
          setSteps((s) => s.map((step) => step.id === stepId ? { ...step, state: "blocked", result: errMessage(e) } : step));
          throw e;
        }
      }
      const message = "Paused after 12 steps. Review the task tab, then give a follow-up command to continue.";
      add("system", message); return message;
    } catch (e) {
      const message = signal.aborted ? "Task cancelled. Check the target tab for actions already executed." : errMessage(e, "Browser task failed. No booking or purchase is confirmed.");
      if (mounted.current) { setError(message); add("system", message); }
      return message;
    } finally {
      if (running.current === controller) {
        running.current = null;
        if (mounted.current) { setBusy(false); setWaiting(null); }
      }
    }
  }, [add, refreshBudget]);
  const research = useCallback(async (query: string): Promise<string> => {
    if (running.current) return "Another task is running. Cancel it first.";
    const controller = new AbortController(); running.current = controller;
    setBusy(true); setError(null); add("user", query);
    try {
      const result = await researchLiveWeb({ query }, { signal: controller.signal }).finally(refreshBudget);
      if (controller.signal.aborted) return "Research cancelled.";
      add("assistant", result.answer, result.sources);
      return bounded(result);
    } catch (e) {
      const message = controller.signal.aborted ? "Research cancelled." : errMessage(e, "Live research failed. No sample results were substituted.");
      if (mounted.current) { setError(message); add("system", message); }
      return message;
    } finally {
      if (running.current === controller) { running.current = null; if (mounted.current) setBusy(false); }
    }
  }, [add, refreshBudget]);
  const voice = useLiveVoice({
    onBudgetChange: refreshBudget,
    onTranscript: (role, text, id) => {
      if (!mounted.current) return;
      setMessages((m) => {
        const existing = m.find((entry) => entry.id === id);
        return existing ? m.map((entry) => entry.id === id ? { ...entry, text: entry.text + text } : entry) : [...m, { id, role, text }].slice(-100);
      });
    },
    onTool: async (name, args) => {
      if (name === "cancel_task") { stop(); return "Task cancellation requested. Actions already executed cannot be undone automatically."; }
      if (name === "computer_task" && typeof args.request === "string") return runTask(args.request);
      if (name === "research_web" && typeof args.query === "string") return research(args.query);
      return "Unsupported tool or missing arguments. No action was executed.";
    },
    onCancel: stop,
  });
  const clear = useCallback(() => {
    voice.stop(); stop(); setMessages([]); setSteps([]); setError(null);
    lastRequest.current = ""; observation.current = ""; history.current = [];
  }, [voice.stop, stop]);
  const previousUser = useRef(user?.id);
  useEffect(() => {
    if (previousUser.current !== user?.id) { clear(); previousUser.current = user?.id; }
  }, [user?.id, clear]);
  useEffect(() => {
    mounted.current = true;
    void refreshBridge();
    const interval = setInterval(() => { void refreshBridge(); }, 7000);
    return () => { mounted.current = false; clearInterval(interval); running.current?.abort(); void companion({ kind: "cancel" }, 1000).catch(() => {}); };
  }, [refreshBridge]);
  return { bridge, status: statusQuery.data, statusLoading: statusQuery.isLoading, budget: budgetQuery.data, budgetLoading: budgetQuery.isLoading, budgetError: budgetQuery.isError, signedIn: !!user || !!budgetQuery.data, refreshBudget, messages, steps, busy, waiting, error, runTask, research, stop, clear, refreshBridge, voice };
}

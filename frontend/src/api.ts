const RAW_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";
export const API_BASE = `${RAW_URL.replace(/\/$/, "")}/api`;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${txt}`);
  }
  return res.json() as Promise<T>;
}

// Types
export type Settings = {
  gsm_number: string;
  cmd_on: string;
  cmd_off: string;
  cmd_status: string;
  cmd_auto_on: string;
  cmd_auto_off: string;
  overcurrent_limit: number;
  dry_run_protection: boolean;
  auto_switch_enabled: boolean;
};

export type MotorState = {
  running: boolean;
  current_amps: number;
  voltage: number;
  last_updated: string;
  signal_strength: number;
  online: boolean;
};

export type LogEntry = {
  id: string;
  timestamp: string;
  event: string;
  source: string;
  message: string;
  current_amps?: number;
};

export type Timer = {
  id: string;
  label: string;
  action: "start" | "stop";
  delay_seconds: number;
  created_at: string;
  fire_at: string;
  enabled: boolean;
  fired: boolean;
};

// Endpoints
export const getSettings = () => request<Settings>("/settings");
export const updateSettings = (p: Partial<Settings>) =>
  request<Settings>("/settings", { method: "PUT", body: JSON.stringify(p) });

export const getState = () => request<MotorState>("/motor/state");
export const updateState = (p: Partial<MotorState>) =>
  request<MotorState>("/motor/state", { method: "PUT", body: JSON.stringify(p) });
export const motorAction = (action: "start" | "stop" | "auto_on" | "auto_off", source = "manual") =>
  request<{ state: MotorState; log: LogEntry }>("/motor/action", {
    method: "POST",
    body: JSON.stringify({ action, source }),
  });

export const listLogs = (source?: string) =>
  request<LogEntry[]>(`/logs${source && source !== "all" ? `?source=${source}` : ""}`);
export const clearLogs = () => request<{ deleted: number }>("/logs", { method: "DELETE" });

export const listTimers = () => request<Timer[]>("/timers");
export const createTimer = (label: string, action: "start" | "stop", delay_seconds: number) =>
  request<Timer>("/timers", {
    method: "POST",
    body: JSON.stringify({ label, action, delay_seconds }),
  });
export const updateTimer = (id: string, p: { enabled?: boolean; fired?: boolean }) =>
  request<Timer>(`/timers/${id}`, { method: "PUT", body: JSON.stringify(p) });
export const deleteTimer = (id: string) =>
  request<{ deleted: number }>(`/timers/${id}`, { method: "DELETE" });
export const fireTimer = (id: string) =>
  request<{ ok: boolean }>(`/timers/${id}/fire`, { method: "POST" });

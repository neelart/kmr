// Shared couple WebSocket: one connection for the whole app, auto-reconnects.
// Events: chat, task, typing, presence, couple, kit_unlocked, hello.
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { getToken } from "./api";

type Listener = (ev: any) => void;

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";
const listeners = new Set<Listener>();
const stateListeners = new Set<(s: { connected: boolean; online: string[] }) => void>();
let ws: WebSocket | null = null;
let connected = false;
let online: string[] = [];
let retry = 0;
let retryTimer: any = null;
let pingTimer: any = null;

const emitState = () => stateListeners.forEach((fn) => fn({ connected, online }));

function cleanup() {
  clearInterval(pingTimer);
  clearTimeout(retryTimer);
  pingTimer = null;
  retryTimer = null;
}

function connect() {
  if (ws || listeners.size === 0) return;
  const token = getToken();
  if (!token || !BASE) {
    // Token not loaded yet (direct page load / cold start) — try again shortly
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 800);
    return;
  }
  const url = `${BASE.replace(/^http/, "ws")}/api/ws?token=${encodeURIComponent(token)}`;
  const sock = new WebSocket(url);
  ws = sock;
  sock.onopen = () => {
    connected = true; retry = 0; emitState();
    pingTimer = setInterval(() => { try { sock.send("ping"); } catch {} }, 25000);
  };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    let ev: any;
    try { ev = JSON.parse(String(e.data)); } catch { return; }
    if (ev.type === "hello" || ev.type === "presence") { online = ev.online || []; emitState(); }
    listeners.forEach((fn) => fn(ev));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return; // a newer socket already replaced this one
    ws = null; connected = false; online = []; cleanup(); emitState();
    if (e.code === 4401 || e.code === 4403 || listeners.size === 0) return; // not allowed / nobody listening
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(connect, 1000 * 2 ** retry);
  };
  sock.onerror = () => { try { sock.close(); } catch {} };
}

function disconnect() {
  cleanup();
  if (ws) { try { ws.close(); } catch {} }
  ws = null; connected = false;
}

AppState.addEventListener("change", (s) => {
  if (s === "active") connect();
});

export function sendRealtime(msg: "typing" | "ping") {
  if (ws && connected) { try { ws.send(msg); } catch {} }
}

/** Subscribe to couple events. Returns live connection state + online user ids. */
export function useRealtime(handler: Listener) {
  const ref = useRef(handler);
  ref.current = handler;
  const [state, setState] = useState({ connected, online });
  useEffect(() => {
    const fn: Listener = (ev) => ref.current(ev);
    listeners.add(fn);
    stateListeners.add(setState);
    connect();
    setState({ connected, online });
    return () => {
      listeners.delete(fn);
      stateListeners.delete(setState);
      if (listeners.size === 0) disconnect();
    };
  }, []);
  return state;
}

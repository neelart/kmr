import { fetch as expoFetch } from "expo/fetch";
import { getToken } from "./api";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export type CoachEvent =
  | { user_message: any }
  | { delta: string }
  | { done: true; message: any; remaining: number | null }
  | { error: string };

/** Streams a coach reply over SSE. Throws Error(detail) with `status` on non-2xx. */
export async function streamCoach(text: string, onEvent: (e: CoachEvent) => void) {
  const res = await expoFetch(`${BASE}/api/ai/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream", Authorization: `Bearer ${getToken() || ""}` },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    let detail = "Something went wrong";
    try { detail = (await res.json())?.detail || detail; } catch {}
    const err: any = new Error(detail);
    err.status = res.status;
    throw err;
  }
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const chunks = buf.split("\n\n");
    buf = chunks.pop() || "";
    for (const c of chunks) {
      const line = c.trim();
      if (!line.startsWith("data:")) continue;
      try { onEvent(JSON.parse(line.slice(5).trim())); } catch {}
    }
  }
}

import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Blob } from "../src/ui";
import { CoachAvatar, QuotaPill, UpgradeCard } from "../src/ai-ui";
import { streamCoach } from "../src/ai-stream";
import api from "../src/api";

const SUGGESTIONS = [
  "How do we reconnect after a busy week?",
  "Help me apologise after an argument",
  "Ideas to make tonight feel special",
  "How can I express my needs gently?",
];

export default function Coach() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<any[]>([]);
  const [status, setStatus] = useState<any>(null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [limitMsg, setLimitMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<ScrollView>(null);

  const scrollEnd = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

  const load = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([api.get("/ai/messages"), api.get("/ai/status")]);
      setMessages(m.data.messages || []);
      setStatus(s.data);
      scrollEnd();
    } catch {} finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const send = async (raw?: string) => {
    const text = (raw ?? draft).trim();
    if (!text || streaming) return;
    setErr(""); setLimitMsg(""); setDraft(""); setStreaming(true); setReply("");
    let acc = "";
    let userMsgId = "";
    try {
      await streamCoach(text, (e: any) => {
        if (e.user_message) { userMsgId = e.user_message.id; setMessages((p) => [...p, e.user_message]); scrollEnd(); }
        else if (e.delta) { acc += e.delta; setReply(acc); scrollEnd(); }
        else if (e.done) {
          setMessages((p) => [...p, e.message]);
          setStatus((s: any) => (s && !s.unlimited ? { ...s, remaining: e.remaining } : s));
        } else if (e.error) {
          setErr(e.error);
          if (!acc) setMessages((p) => p.filter((m) => m.id !== userMsgId));
          setDraft(text);
        }
      });
    } catch (e: any) {
      if (e.status === 402) setLimitMsg(e.message); else setErr(e.message);
      setDraft(text);
    } finally {
      setReply(null); setStreaming(false); scrollEnd();
      api.get("/ai/status").then((r) => setStatus(r.data)).catch(() => {});
    }
  };

  const clear = () => {
    const run = async () => { await api.delete("/ai/messages"); setMessages([]); };
    if (Platform.OS === "web") { run(); return; }
    Alert.alert("Clear conversation?", "This removes your private coach history.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: run },
    ]);
  };

  const disabled = status && !status.enabled;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <Blob size={260} color={theme.colors.lavender} top={-80} right={-60} opacity={0.3} />
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: theme.colors.border, flexDirection: "row", alignItems: "center" }}>
        <TouchableOpacity onPress={() => router.back()} testID="coach-back" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
        </TouchableOpacity>
        <CoachAvatar />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Body style={{ fontWeight: "700" }}>Ask Kamoraa</Body>
          <Body muted style={{ fontSize: 11 }}>Private coach · only you see this</Body>
        </View>
        <TouchableOpacity onPress={() => router.push("/ideas")} testID="coach-open-ideas" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="bulb-outline" size={21} color={theme.colors.primary} />
        </TouchableOpacity>
        {messages.length ? (
          <TouchableOpacity onPress={clear} testID="coach-clear" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="trash-outline" size={20} color={theme.colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <QuotaPill status={status} testID="coach-quota" />
          {loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} /> : null}

          {!loading && messages.length === 0 && reply === null ? (
            <View style={{ marginTop: 24 }} testID="coach-empty">
              <Heading size="md">Hi {user?.name?.split(" ")[0] || "love"}, what&apos;s on your heart?</Heading>
              <Body muted style={{ marginTop: 6, fontSize: 13 }}>Ask about communication, romance, conflict or connection. Kamoraa adapts to your energy role.</Body>
              <View style={{ marginTop: 16, gap: 8 }}>
                {SUGGESTIONS.map((s, i) => (
                  <TouchableOpacity key={s} testID={`coach-suggestion-${i}`} onPress={() => send(s)} disabled={streaming || disabled}
                    style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.glass, flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Ionicons name="sparkles-outline" size={16} color={theme.colors.primary} />
                    <Body style={{ fontSize: 14, flex: 1 }}>{s}</Body>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {messages.map((m) => <Bubble key={m.id} mine={m.role === "user"} text={m.content} />)}
          {reply !== null ? <Bubble mine={false} text={reply} typing={!reply} testID="coach-streaming" /> : null}
          {limitMsg ? <UpgradeCard message={limitMsg} /> : null}
          {err ? <Body testID="coach-error" style={{ color: theme.colors.error, textAlign: "center", marginTop: 10, fontSize: 13 }}>{err}</Body> : null}
          {disabled ? <Body muted style={{ textAlign: "center", marginTop: 16 }}>The coach is currently turned off.</Body> : null}
        </ScrollView>

        <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10), borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            testID="coach-input"
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask your coach…"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            editable={!disabled}
            style={{ flex: 1, backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 22, paddingVertical: 11, paddingHorizontal: 16, color: theme.colors.text, maxHeight: 110, fontSize: 15 }}
          />
          <TouchableOpacity onPress={() => send()} disabled={!draft.trim() || streaming || disabled} testID="coach-send"
            style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: draft.trim() && !streaming ? theme.colors.primary : theme.colors.border, alignItems: "center", justifyContent: "center" }}>
            {streaming ? <ActivityIndicator color="#FFF" size="small" /> : <Ionicons name="arrow-up" size={20} color="#FFF" />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const Bubble: React.FC<{ mine: boolean; text: string; typing?: boolean; testID?: string }> = ({ mine, text, typing, testID }) => {
  const { theme } = useAuth();
  return (
    <View testID={testID || (mine ? "coach-msg-user" : "coach-msg-ai")} style={{ flexDirection: "row", alignItems: "flex-end", alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "88%", marginTop: 12, gap: 8 }}>
      {!mine ? <CoachAvatar size={26} /> : null}
      <View style={{ flexShrink: 1, backgroundColor: mine ? theme.colors.primary : theme.colors.surface, borderColor: theme.colors.border, borderWidth: mine ? 0 : 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4 }}>
        {typing ? <ActivityIndicator size="small" color={theme.colors.primary} /> : (
          <Body style={{ color: mine ? "#FFF" : theme.colors.text, fontSize: 14, lineHeight: 21 }}>{text}</Body>
        )}
      </View>
    </View>
  );
};

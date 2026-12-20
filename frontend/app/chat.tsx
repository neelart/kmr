import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";
import { useRealtime, sendRealtime } from "../src/realtime";

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

const LiveDot: React.FC<{ on: boolean }> = ({ on }) => {
  const o = useSharedValue(1);
  useEffect(() => { o.value = on ? withRepeat(withTiming(0.35, { duration: 1000 }), -1, true) : 1; }, [on, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? "#34D399" : "#B8AEB3" }, style]} />;
};

export default function Chat() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [partner, setPartner] = useState<any>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const lastRef = useRef<string>("");
  const typingTimer = useRef<any>(null);
  const lastTypingSent = useRef(0);

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/couples/me"); setPartner(data.partner); } catch {}
    })();
  }, []);

  const append = useCallback((incoming: any[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const ids = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !ids.has(m.id))];
      return next;
    });
    const last = incoming[incoming.length - 1].created_at;
    if (!lastRef.current || last > lastRef.current) lastRef.current = last;
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, []);

  const load = useCallback(async () => {
    try {
      const url = lastRef.current ? `/chat/messages?since=${encodeURIComponent(lastRef.current)}` : "/chat/messages";
      const { data } = await api.get(url);
      append(data.messages || []);
    } catch {}
  }, [append]);

  const { connected, online } = useRealtime((ev) => {
    if (ev.type === "chat" && ev.message) { append([ev.message]); setPartnerTyping(false); }
    else if (ev.type === "typing") {
      setPartnerTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setPartnerTyping(false), 3500);
    } else if (ev.type === "hello") load(); // catch up after (re)connect
  });

  useEffect(() => { load(); }, [load]);
  // Fallback: slow polling only while the live connection is down
  useEffect(() => {
    if (connected) return;
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [connected, load]);
  useEffect(() => () => clearTimeout(typingTimer.current), []);

  const onChange = (t: string) => {
    setDraft(t);
    if (t && Date.now() - lastTypingSent.current > 2000) { sendRealtime("typing"); lastTypingSent.current = Date.now(); }
  };

  const send = async () => {
    if (!draft.trim() || sending) return;
    setSending(true); setErr("");
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const { data } = await api.post("/chat/messages", { body: draft.trim() });
      append([data.message]);
      setDraft("");
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSending(false); }
  };

  if (!user?.couple_id) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
          <Heading size="xl" style={{ marginTop: 14 }}>Private Chat</Heading>
          <Card style={{ marginTop: 20 }}><Body muted>Link your partner to start chatting privately.</Body></Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const partnerOnline = !!partner && online.includes(partner.id);
  const status = partnerTyping ? "typing…" : partnerOnline ? "Online now" : connected ? "Live · messages arrive instantly" : "Reconnecting…";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: theme.colors.border, flexDirection: "row", alignItems: "center" }}>
        <TouchableOpacity onPress={() => router.back()} testID="chat-back" style={{ width: 44, height: 44, justifyContent: "center" }}><Ionicons name="chevron-back" size={24} color={theme.colors.text} /></TouchableOpacity>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
          <Body style={{ color: "#FFF", fontWeight: "700" }}>{partner?.name?.[0]?.toUpperCase() || "P"}</Body>
        </View>
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Body style={{ fontWeight: "700" }}>{partner?.name || "Partner"}</Body>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <LiveDot on={connected && (partnerOnline || partnerTyping)} />
            <Body testID="chat-status" muted style={{ fontSize: 11, color: partnerTyping ? theme.colors.primary : theme.colors.textMuted }}>{status}</Body>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 20 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
          {messages.map((m, i) => {
            const mine = m.sender_id === user.id;
            const showDay = i === 0 || dayLabel(messages[i - 1].created_at) !== dayLabel(m.created_at);
            return (
              <View key={m.id}>
                {showDay ? (
                  <View style={{ alignSelf: "center", marginVertical: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 9999, backgroundColor: theme.colors.surfaceElevated }}>
                    <Body muted style={{ fontSize: 11, fontWeight: "700" }}>{dayLabel(m.created_at)}</Body>
                  </View>
                ) : null}
                <View testID={`msg-${m.id}`} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", marginVertical: 3 }}>
                  <View style={{ backgroundColor: mine ? theme.colors.primary : theme.colors.surface, borderColor: theme.colors.border, borderWidth: mine ? 0 : 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4 }}>
                    {m.media_url ? <Image source={{ uri: m.media_url }} style={{ width: 180, height: 180, borderRadius: 10, marginBottom: m.body ? 6 : 0 }} /> : null}
                    {m.body ? <Body style={{ color: mine ? "#FFF" : theme.colors.text, fontSize: 14 }}>{m.body}</Body> : null}
                  </View>
                  <Body muted style={{ fontSize: 10, marginTop: 3, alignSelf: mine ? "flex-end" : "flex-start" }}>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Body>
                </View>
              </View>
            );
          })}
          {messages.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 40 }}>Say hi to your partner 💌</Body> : null}
          {partnerTyping ? (
            <View testID="chat-typing" style={{ alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
              <Body muted style={{ fontSize: 13 }}>{partner?.name?.split(" ")[0] || "Partner"} is typing…</Body>
            </View>
          ) : null}
        </ScrollView>

        {err ? <Body style={{ color: theme.colors.error, textAlign: "center", padding: 6 }}>{err}</Body> : null}
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            testID="chat-input"
            value={draft}
            onChangeText={onChange}
            placeholder="Write a message…"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            style={{ flex: 1, backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, color: theme.colors.text, maxHeight: 100, fontSize: 14 }}
          />
          <TouchableOpacity onPress={send} disabled={!draft.trim() || sending} testID="chat-send" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: draft.trim() ? theme.colors.primary : theme.colors.border, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="send" size={18} color="#FFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

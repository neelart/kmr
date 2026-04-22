import React, { useEffect, useRef, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function Chat() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [partner, setPartner] = useState<any>(null);
  const scrollRef = useRef<ScrollView>(null);
  const lastRef = useRef<string>("");

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/couples/me"); setPartner(data.partner); } catch {}
    })();
  }, []);

  const load = async () => {
    try {
      const url = lastRef.current ? `/chat/messages?since=${encodeURIComponent(lastRef.current)}` : "/chat/messages";
      const { data } = await api.get(url);
      if (data.messages?.length) {
        if (lastRef.current) setMessages((prev) => [...prev, ...data.messages]);
        else setMessages(data.messages);
        lastRef.current = data.messages[data.messages.length - 1].created_at;
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
      }
    } catch {}
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  const send = async () => {
    if (!draft.trim() || sending) return;
    setSending(true); setErr("");
    try {
      const { data } = await api.post("/chat/messages", { body: draft.trim() });
      setMessages((prev) => [...prev, data.message]);
      lastRef.current = data.message.created_at;
      setDraft("");
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 24, paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.colors.border, flexDirection: "row", alignItems: "center" }}>
        <TouchableOpacity onPress={() => router.back()}><Ionicons name="chevron-back" size={22} color={theme.colors.text} /></TouchableOpacity>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center", marginLeft: 10 }}>
          <Body style={{ color: "#FFF", fontWeight: "700" }}>{partner?.name?.[0]?.toUpperCase() || "P"}</Body>
        </View>
        <View style={{ marginLeft: 10 }}>
          <Body style={{ fontWeight: "700" }}>{partner?.name || "Partner"}</Body>
          <Body muted style={{ fontSize: 11 }}>Private chat · end-to-you</Body>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={80}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 20 }}>
          {messages.map((m) => {
            const mine = m.sender_id === user.id;
            return (
              <View key={m.id} testID={`msg-${m.id}`} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", marginVertical: 4 }}>
                <View style={{ backgroundColor: mine ? theme.colors.primary : theme.colors.surface, borderColor: theme.colors.border, borderWidth: mine ? 0 : 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4 }}>
                  {m.media_url ? <Image source={{ uri: m.media_url }} style={{ width: 180, height: 180, borderRadius: 10, marginBottom: m.body ? 6 : 0 }} /> : null}
                  {m.body ? <Body style={{ color: mine ? "#FFF" : theme.colors.text, fontSize: 14 }}>{m.body}</Body> : null}
                </View>
                <Body muted style={{ fontSize: 10, marginTop: 3, alignSelf: mine ? "flex-end" : "flex-start" }}>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Body>
              </View>
            );
          })}
          {messages.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 40 }}>Say hi to your partner 💌</Body> : null}
        </ScrollView>

        <View style={{ padding: 12, borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            testID="chat-input"
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message…"
            placeholderTextColor={theme.colors.textMuted}
            multiline
            style={{ flex: 1, backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, color: theme.colors.text, maxHeight: 100, fontSize: 14 }}
          />
          <TouchableOpacity onPress={send} disabled={!draft.trim() || sending} testID="chat-send" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: draft.trim() ? theme.colors.primary : theme.colors.border, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="send" size={18} color="#FFF" />
          </TouchableOpacity>
        </View>
        {err ? <Body style={{ color: theme.colors.error, textAlign: "center", padding: 6 }}>{err}</Body> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

import React, { useCallback, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

const CATS = [
  { k: "birthday", label: "Birthday", icon: "gift" },
  { k: "anniversary", label: "Anniversary", icon: "heart" },
  { k: "date", label: "Date", icon: "calendar" },
  { k: "reminder", label: "Reminder", icon: "alarm" },
];

export default function Calendar() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [form, setForm] = useState({ title: "", date: "", category: "anniversary", note: "" });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/calendar"); setEvents(data.events || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!form.title || !form.date) { setErr("Title and date required"); return; }
    setSaving(true); setErr("");
    try {
      await api.post("/calendar", form);
      setForm({ title: "", date: "", category: "anniversary", note: "" });
      await load();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    try { await api.delete(`/calendar/${id}`); await load(); } catch {}
  };

  const input = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Shared</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Memory Calendar</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>Never forget what matters.</Body>

        <Card style={{ marginBottom: 18 }}>
          <Label>Add a date</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="What's the occasion?" placeholderTextColor={theme.colors.textMuted} style={input} testID="cal-title" />
          <TextInput value={form.date} onChangeText={(t) => setForm({ ...form, date: t })} placeholder="Date (YYYY-MM-DD)" placeholderTextColor={theme.colors.textMuted} style={input} testID="cal-date" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {CATS.map((c) => (
              <TouchableOpacity key={c.k} onPress={() => setForm({ ...form, category: c.k })} style={{ flexDirection: "row", gap: 4, alignItems: "center", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: form.category === c.k ? theme.colors.primary : theme.colors.border, backgroundColor: form.category === c.k ? theme.colors.primary : "transparent" }}>
                <Ionicons name={c.icon as any} size={12} color={form.category === c.k ? "#FFF" : theme.colors.text} />
                <Body style={{ color: form.category === c.k ? "#FFF" : theme.colors.text, fontSize: 12 }}>{c.label}</Body>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput value={form.note} onChangeText={(t) => setForm({ ...form, note: t })} placeholder="Note (optional)" placeholderTextColor={theme.colors.textMuted} multiline style={input} />
          {err ? <Body style={{ color: theme.colors.error, marginBottom: 8 }}>{err}</Body> : null}
          <Button title={saving ? "Saving…" : "Save"} onPress={save} loading={saving} testID="cal-save" />
        </Card>

        <View style={{ gap: 10 }}>
          {events.map((e) => (
            <Card key={e.id} testID={`event-${e.id}`}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={(CATS.find((c) => c.k === e.category)?.icon || "calendar") as any} size={18} color={theme.colors.gold} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Body style={{ fontWeight: "700" }}>{e.title}</Body>
                  <Body muted style={{ fontSize: 12 }}>{e.date} · {e.category}</Body>
                  {e.note ? <Body muted style={{ fontSize: 12, marginTop: 2, fontStyle: "italic" }}>{e.note}</Body> : null}
                </View>
                <TouchableOpacity onPress={() => remove(e.id)} style={{ padding: 6 }}>
                  <Ionicons name="trash-outline" size={16} color={theme.colors.textMuted} />
                </TouchableOpacity>
              </View>
            </Card>
          ))}
          {events.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 20 }}>No events yet.</Body> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

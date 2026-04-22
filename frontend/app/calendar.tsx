import React, { useCallback, useMemo, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity, Modal, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";
import { scheduleReminder, setupNotifications, cancelReminder } from "../src/local-reminders";

const CATS = [
  { k: "birthday", label: "Birthday", icon: "gift" },
  { k: "anniversary", label: "Anniversary", icon: "heart" },
  { k: "date", label: "Date", icon: "calendar" },
  { k: "reminder", label: "Reminder", icon: "alarm" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function Calendar() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [form, setForm] = useState<{ title: string; date: Date; category: string; note: string; reminder: Date | null; sync: boolean }>({ title: "", date: new Date(), category: "anniversary", note: "", reminder: null, sync: true });
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [editShowDate, setEditShowDate] = useState(false);
  const [editShowTime, setEditShowTime] = useState(false);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/calendar"); setEvents(data.events || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!form.title.trim()) { setErr("Title required"); return; }
    setSaving(true); setErr("");
    try {
      await setupNotifications();
      const payload: any = {
        title: form.title,
        date: toIsoDate(form.date),
        category: form.category,
        note: form.note,
        sync_with_partner: form.sync,
        reminder_at: form.reminder ? form.reminder.toISOString() : null,
      };
      const { data } = await api.post("/calendar", payload);
      if (form.reminder && form.reminder.getTime() > Date.now()) {
        await scheduleReminder({ id: `cal-${data.event.id}`, title: form.title, body: form.note || "Upcoming memory", at: form.reminder });
      }
      setForm({ title: "", date: new Date(), category: "anniversary", note: "", reminder: null, sync: true });
      await load();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    try {
      await cancelReminder(`cal-${id}`);
      await api.delete(`/calendar/${id}`);
      await load();
    } catch {}
  };

  const openEdit = (e: any) => setEditing({
    ...e,
    _title: e.title || "",
    _date: new Date(e.date || Date.now()),
    _category: e.category || "reminder",
    _note: e.note || "",
    _reminder: e.reminder_at ? new Date(e.reminder_at) : null,
    _sync: e.sync_with_partner !== false,
  });
  const saveEdit = async () => {
    if (!editing) return;
    try {
      const payload: any = {
        title: editing._title,
        date: toIsoDate(editing._date),
        category: editing._category,
        note: editing._note,
        reminder_at: editing._reminder ? editing._reminder.toISOString() : null,
        sync_with_partner: editing._sync,
      };
      await api.patch(`/calendar/${editing.id}`, payload);
      await cancelReminder(`cal-${editing.id}`);
      if (editing._reminder && editing._reminder.getTime() > Date.now()) {
        await scheduleReminder({ id: `cal-${editing.id}`, title: editing._title, body: editing._note || "Upcoming memory", at: editing._reminder });
      }
      setEditing(null);
      await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const input = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  const dateText = useMemo(() => form.date.toLocaleDateString(), [form.date]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Memories</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Memory Calendar</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>Never forget what matters.</Body>

        <Card style={{ marginBottom: 18 }}>
          <Label>Add a date</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="What's the occasion?" placeholderTextColor={theme.colors.textMuted} style={input} testID="cal-title" />

          <TouchableOpacity onPress={() => setShowDate(true)} testID="cal-date-open" style={{ ...input, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Body>{dateText}</Body>
            <Ionicons name="calendar" size={16} color={theme.colors.primary} />
          </TouchableOpacity>
          {showDate ? (
            <DateTimePicker
              value={form.date}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              onChange={(_, d) => { setShowDate(false); if (d) setForm((f) => ({ ...f, date: d })); }}
            />
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {CATS.map((c) => (
              <TouchableOpacity key={c.k} onPress={() => setForm({ ...form, category: c.k })} style={{ flexDirection: "row", gap: 4, alignItems: "center", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: form.category === c.k ? theme.colors.primary : theme.colors.border, backgroundColor: form.category === c.k ? theme.colors.primary : "transparent" }}>
                <Ionicons name={c.icon as any} size={12} color={form.category === c.k ? "#FFF" : theme.colors.text} />
                <Body style={{ color: form.category === c.k ? "#FFF" : theme.colors.text, fontSize: 12 }}>{c.label}</Body>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput value={form.note} onChangeText={(t) => setForm({ ...form, note: t })} placeholder="Note (optional)" placeholderTextColor={theme.colors.textMuted} multiline style={input} />

          {/* Reminder */}
          <TouchableOpacity onPress={() => setShowTime(true)} testID="cal-reminder-open" style={{ ...input, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Body muted>{form.reminder ? `Remind: ${form.reminder.toLocaleString()}` : "Set reminder (optional)"}</Body>
            <Ionicons name="alarm" size={16} color={theme.colors.gold} />
          </TouchableOpacity>
          {form.reminder ? (
            <TouchableOpacity onPress={() => setForm({ ...form, reminder: null })} style={{ alignSelf: "flex-end", marginTop: -4, marginBottom: 8 }}>
              <Body style={{ color: theme.colors.error, fontSize: 12 }}>Clear reminder</Body>
            </TouchableOpacity>
          ) : null}
          {showTime ? (
            <DateTimePicker
              value={form.reminder || new Date(Date.now() + 60 * 60 * 1000)}
              mode="datetime"
              display={Platform.OS === "ios" ? "inline" : "default"}
              onChange={(_, d) => { setShowTime(false); if (d) setForm((f) => ({ ...f, reminder: d })); }}
            />
          ) : null}

          {user?.couple_id ? (
            <TouchableOpacity onPress={() => setForm((f) => ({ ...f, sync: !f.sync }))} style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }} testID="cal-sync">
              <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: form.sync ? theme.colors.primary : theme.colors.border, padding: 2 }}>
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: form.sync ? "flex-end" : "flex-start" }} />
              </View>
              <Body style={{ marginLeft: 10, fontSize: 13 }}>{form.sync ? "Shared with partner" : "Private (only you)"}</Body>
            </TouchableOpacity>
          ) : null}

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
                  {e.reminder_at ? (
                    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
                      <Ionicons name="alarm" size={10} color={theme.colors.gold} />
                      <Body muted style={{ fontSize: 11, marginLeft: 3 }}>Reminder: {new Date(e.reminder_at).toLocaleString()}</Body>
                    </View>
                  ) : null}
                </View>
                {e.user_id === user?.id ? (
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    <TouchableOpacity onPress={() => openEdit(e)} testID={`edit-event-${e.id}`} style={{ padding: 6 }}>
                      <Ionicons name="create-outline" size={16} color={theme.colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => remove(e.id)} style={{ padding: 6 }}>
                      <Ionicons name="trash-outline" size={16} color={theme.colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            </Card>
          ))}
          {events.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 20 }}>No events yet.</Body> : null}
        </View>
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: theme.colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: Platform.OS === "ios" ? 32 : 20 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <Heading size="md">Edit event</Heading>
              <TouchableOpacity onPress={() => setEditing(null)}>
                <Ionicons name="close" size={22} color={theme.colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput value={editing?._title || ""} onChangeText={(t) => setEditing((p: any) => ({ ...p, _title: t }))} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={input} />
            <TouchableOpacity onPress={() => setEditShowDate(true)} style={{ ...input, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Body>{editing ? editing._date?.toLocaleDateString() : ""}</Body>
              <Ionicons name="calendar" size={16} color={theme.colors.primary} />
            </TouchableOpacity>
            {editShowDate && editing ? (
              <DateTimePicker value={editing._date} mode="date" display={Platform.OS === "ios" ? "inline" : "default"} onChange={(_, d) => { setEditShowDate(false); if (d) setEditing((p: any) => ({ ...p, _date: d })); }} />
            ) : null}
            <TextInput value={editing?._note || ""} onChangeText={(t) => setEditing((p: any) => ({ ...p, _note: t }))} multiline placeholder="Note" placeholderTextColor={theme.colors.textMuted} style={{ ...input, minHeight: 60 }} />
            <TouchableOpacity onPress={() => setEditShowTime(true)} style={{ ...input, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Body muted>{editing?._reminder ? `Remind: ${editing._reminder.toLocaleString()}` : "Set reminder (optional)"}</Body>
              <Ionicons name="alarm" size={16} color={theme.colors.gold} />
            </TouchableOpacity>
            {editShowTime && editing ? (
              <DateTimePicker value={editing._reminder || new Date(Date.now() + 60 * 60 * 1000)} mode="datetime" display={Platform.OS === "ios" ? "inline" : "default"} onChange={(_, d) => { setEditShowTime(false); if (d) setEditing((p: any) => ({ ...p, _reminder: d })); }} />
            ) : null}
            {user?.couple_id ? (
              <TouchableOpacity onPress={() => setEditing((p: any) => ({ ...p, _sync: !p._sync }))} style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
                <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: editing?._sync ? theme.colors.primary : theme.colors.border, padding: 2 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: editing?._sync ? "flex-end" : "flex-start" }} />
                </View>
                <Body style={{ marginLeft: 10, fontSize: 13 }}>{editing?._sync ? "Shared with partner" : "Private (only you)"}</Body>
              </TouchableOpacity>
            ) : null}
            <Button title="Save changes" onPress={saveEdit} testID="cal-edit-save" />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

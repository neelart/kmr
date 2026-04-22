import React, { useCallback, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity, Modal, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function Notebook() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [entries, setEntries] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sync, setSync] = useState(true);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/notebook"); setEntries(data.entries || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    if (!body.trim()) return;
    setSaving(true); setErr("");
    try {
      await api.post("/notebook", { title, body, sync_with_partner: sync });
      setTitle(""); setBody(""); setSync(true);
      await load();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    try { await api.delete(`/notebook/${id}`); await load(); } catch {}
  };

  const openEdit = (e: any) => setEditing({ ...e, _title: e.title || "", _body: e.body || "", _sync: e.sync_with_partner !== false });
  const saveEdit = async () => {
    if (!editing) return;
    try {
      await api.patch(`/notebook/${editing.id}`, { title: editing._title, body: editing._body, sync_with_partner: editing._sync });
      setEditing(null);
      await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const input = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  const SyncToggle = ({ value, onToggle, label }: { value: boolean; onToggle: () => void; label?: string }) => (
    <TouchableOpacity onPress={onToggle} style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
      <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: value ? theme.colors.primary : theme.colors.border, padding: 2 }}>
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: value ? "flex-end" : "flex-start" }} />
      </View>
      <Body style={{ marginLeft: 10, fontSize: 13 }}>{label || (value ? "Shared with partner" : "Private (only you)")}</Body>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Journal</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Love Notebook</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>{user?.couple_id ? "Private notes between you and your partner." : "Private notes just for you."}</Body>

        <Card style={{ marginBottom: 18 }}>
          <Label>New entry</Label>
          <TextInput value={title} onChangeText={setTitle} placeholder="Title (optional)" placeholderTextColor={theme.colors.textMuted} style={{ ...input, marginTop: 10 }} />
          <TextInput value={body} onChangeText={setBody} placeholder="Write something meaningful…" placeholderTextColor={theme.colors.textMuted} multiline style={{ ...input, minHeight: 100 }} testID="notebook-body" />
          {user?.couple_id ? <SyncToggle value={sync} onToggle={() => setSync((v) => !v)} /> : null}
          {err ? <Body style={{ color: theme.colors.error, marginBottom: 8 }}>{err}</Body> : null}
          <Button title={saving ? "Saving…" : "Save to notebook"} onPress={add} disabled={!body.trim()} loading={saving} testID="notebook-save" />
        </Card>

        <View style={{ gap: 10 }}>
          {entries.map((e) => (
            <Card key={e.id} testID={`note-${e.id}`}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={{ flex: 1 }}>
                  {e.title ? <Body style={{ fontWeight: "700", fontSize: 15 }}>{e.title}</Body> : null}
                  <Body style={{ marginTop: 4, lineHeight: 21 }}>{e.body}</Body>
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
                    <Body muted style={{ fontSize: 11 }}>— {e.author_name} · {new Date(e.created_at).toLocaleDateString()}</Body>
                    {user?.couple_id ? (
                      <View style={{ marginLeft: 8, flexDirection: "row", alignItems: "center" }}>
                        <Ionicons name={e.sync_with_partner === false ? "lock-closed" : "people"} size={11} color={theme.colors.textMuted} />
                        <Body muted style={{ fontSize: 11, marginLeft: 3 }}>{e.sync_with_partner === false ? "Private" : "Shared"}</Body>
                      </View>
                    ) : null}
                  </View>
                </View>
                {e.author_id === user?.id ? (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <TouchableOpacity testID={`edit-${e.id}`} onPress={() => openEdit(e)} style={{ padding: 6 }}>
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
          {entries.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 20 }}>No notes yet. Start your first one above.</Body> : null}
        </View>
      </ScrollView>

      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: theme.colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: Platform.OS === "ios" ? 32 : 20 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <Heading size="md">Edit entry</Heading>
              <TouchableOpacity onPress={() => setEditing(null)}>
                <Ionicons name="close" size={22} color={theme.colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput value={editing?._title || ""} onChangeText={(t) => setEditing((p: any) => ({ ...p, _title: t }))} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={input} />
            <TextInput value={editing?._body || ""} onChangeText={(t) => setEditing((p: any) => ({ ...p, _body: t }))} multiline placeholder="Your note" placeholderTextColor={theme.colors.textMuted} style={{ ...input, minHeight: 120 }} />
            {user?.couple_id ? <SyncToggle value={!!editing?._sync} onToggle={() => setEditing((p: any) => ({ ...p, _sync: !p._sync }))} /> : null}
            <Button title="Save changes" onPress={saveEdit} testID="notebook-edit-save" />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

import React, { useCallback, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity } from "react-native";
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
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/notebook"); setEntries(data.entries || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    if (!body.trim()) return;
    setSaving(true); setErr("");
    try {
      await api.post("/notebook", { title, body });
      setTitle(""); setBody("");
      await load();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    try { await api.delete(`/notebook/${id}`); await load(); } catch {}
  };

  const input = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Shared</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Love Notebook</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>Private notes between you and your partner.</Body>

        {!user?.couple_id ? (
          <Card>
            <Body muted>Link your partner first to unlock the shared notebook.</Body>
            <View style={{ height: 10 }} />
            <Button title="Link partner" onPress={() => router.push("/auth/link-partner")} />
          </Card>
        ) : (
          <>
            <Card style={{ marginBottom: 18 }}>
              <Label>New entry</Label>
              <TextInput value={title} onChangeText={setTitle} placeholder="Title (optional)" placeholderTextColor={theme.colors.textMuted} style={{ ...input, marginTop: 10 }} />
              <TextInput value={body} onChangeText={setBody} placeholder="Write something meaningful…" placeholderTextColor={theme.colors.textMuted} multiline style={{ ...input, minHeight: 100 }} testID="notebook-body" />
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
                      <Body muted style={{ fontSize: 11, marginTop: 8 }}>— {e.author_name} · {new Date(e.created_at).toLocaleDateString()}</Body>
                    </View>
                    {e.author_id === user?.id ? (
                      <TouchableOpacity onPress={() => remove(e.id)} style={{ padding: 6 }}>
                        <Ionicons name="trash-outline" size={16} color={theme.colors.textMuted} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </Card>
              ))}
              {entries.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 20 }}>No notes yet. Start your first one above.</Body> : null}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

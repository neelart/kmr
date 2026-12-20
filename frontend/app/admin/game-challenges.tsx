import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

const LEVELS = ["sweet", "flirty", "spicy"] as const;

export default function AdminGameChallenges() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("sweet");
  const [items, setItems] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get(`/admin/game-challenges?intensity=${level}`); setItems(data.challenges || []); }
    catch (e) { setErr(formatApiError(e)); }
  }, [level]);
  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!text.trim()) return;
    setErr("");
    try {
      if (editing) await api.patch(`/admin/game-challenges/${editing}`, { text });
      else await api.post("/admin/game-challenges", { text, intensity: level });
      setText(""); setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };
  const toggle = async (c: any) => { await api.patch(`/admin/game-challenges/${c.id}`, { is_active: !c.is_active }); load(); };
  const remove = async (c: any) => { await api.delete(`/admin/game-challenges/${c.id}`); load(); };

  return (
    <AdminShell title="Games" testID="admin-game-challenges-page">
      <Heading size="xl">Story Mode challenges</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 16 }}>Square challenges for Love Ladders & Love Ludo. Couples pick the intensity before each game.</Body>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
        {LEVELS.map((l) => (
          <TouchableOpacity key={l} testID={`admin-level-${l}`} onPress={() => { setLevel(l); setEditing(null); setText(""); }}
            style={{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: level === l ? theme.colors.primary : "transparent" }}>
            <Body style={{ color: level === l ? "#FFF" : theme.colors.text, fontSize: 13, textTransform: "capitalize" }}>{l}</Body>
          </TouchableOpacity>
        ))}
      </View>
      <Card style={{ marginBottom: 16 }}>
        <Label>{editing ? "Edit challenge" : `New ${level} challenge`}</Label>
        <TextInput testID="admin-challenge-text" value={text} onChangeText={setText} multiline placeholder="e.g. Give your partner a 20-second hug." placeholderTextColor={theme.colors.textMuted}
          style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginVertical: 10, minHeight: 60, fontSize: 14 }} />
        {err ? <Body style={{ color: theme.colors.error, marginBottom: 8 }}>{err}</Body> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {editing ? <Button title="Cancel" variant="outline" onPress={() => { setEditing(null); setText(""); }} style={{ flex: 1 }} /> : null}
          <Button title={editing ? "Save changes" : "Add challenge"} onPress={save} style={{ flex: 1 }} testID="admin-challenge-save" />
        </View>
      </Card>
      <Body muted style={{ marginBottom: 8, fontSize: 12 }}>{items.length} challenges · {items.filter((c) => c.is_active).length} active</Body>
      {items.map((c) => (
        <Card key={c.id} testID={`admin-challenge-${c.id}`} style={{ marginBottom: 8, padding: 14, opacity: c.is_active ? 1 : 0.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Body style={{ flex: 1, fontSize: 14 }}>{c.text}</Body>
            <TouchableOpacity onPress={() => { setEditing(c.id); setText(c.text); }} style={{ padding: 6 }}><Ionicons name="create-outline" size={18} color={theme.colors.primary} /></TouchableOpacity>
            <TouchableOpacity onPress={() => toggle(c)} style={{ padding: 6 }}><Ionicons name={c.is_active ? "eye" : "eye-off"} size={18} color={theme.colors.textMuted} /></TouchableOpacity>
            <TouchableOpacity onPress={() => remove(c)} style={{ padding: 6 }}><Ionicons name="trash-outline" size={18} color={theme.colors.error} /></TouchableOpacity>
          </View>
        </Card>
      ))}
    </AdminShell>
  );
}

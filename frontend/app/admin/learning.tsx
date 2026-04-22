import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminLearning() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const empty = { title: "", description: "", category: "wellness", youtube_url: "", thumbnail_url: "", is_active: true };
  const [form, setForm] = useState<any>(empty);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/learning"); setItems(data.playlists || []); } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const save = async () => {
    setErr("");
    try {
      if (editing?.id) await api.patch(`/admin/learning/${editing.id}`, form);
      else await api.post("/admin/learning", form);
      setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };
  const remove = async (id: string) => { if (!confirm?.("Delete playlist?")) return; try { await api.delete(`/admin/learning/${id}`); await load(); } catch {} };

  const input = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Content" testID="admin-learning-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Learning playlists</Heading>
        <Button title="+ New playlist" onPress={() => { setEditing({}); setForm(empty); }} testID="admin-new-pl" />
      </View>
      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 18 }}>
          <Label>{editing?.id ? "Edit playlist" : "New playlist"}</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={input} />
          <TextInput value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} placeholder="Description" placeholderTextColor={theme.colors.textMuted} multiline style={{ ...input, minHeight: 60 }} />
          <TextInput value={form.category} onChangeText={(t) => setForm({ ...form, category: t })} placeholder="Category (yoga/dance/fitness/wellness)" placeholderTextColor={theme.colors.textMuted} style={input} />
          <TextInput value={form.youtube_url} onChangeText={(t) => setForm({ ...form, youtube_url: t })} placeholder="YouTube playlist/video URL" placeholderTextColor={theme.colors.textMuted} style={input} />
          <TextInput value={form.thumbnail_url} onChangeText={(t) => setForm({ ...form, thumbnail_url: t })} placeholder="Thumbnail URL" placeholderTextColor={theme.colors.textMuted} style={input} />
          <TouchableOpacity onPress={() => setForm({ ...form, is_active: !form.is_active })} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 }}>
            <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_active ? theme.colors.success : "transparent" }} />
            <Body style={{ fontSize: 13 }}>Active</Body>
          </TouchableOpacity>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-pl" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {items.map((p) => (
          <Card key={p.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{p.title}</Body>
                <Body muted style={{ fontSize: 12 }}>{p.category} · {p.is_active ? "active" : "inactive"}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => { setEditing(p); setForm({ title: p.title, description: p.description, category: p.category, youtube_url: p.youtube_url, thumbnail_url: p.thumbnail_url, is_active: p.is_active }); }} />
                <Button title="Delete" variant="ghost" onPress={() => remove(p.id)} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

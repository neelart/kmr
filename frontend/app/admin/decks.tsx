import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminDecks() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [decks, setDecks] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", description: "", unlock_level: "0", cover_image_url: "", is_visible: true });
  const [err, setErr] = useState("");

  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/decks");
      setDecks(data.decks || []);
    } catch (e) { setErr(formatApiError(e)); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openNew = () => {
    setEditing({});
    setForm({ name: "", slug: "", description: "", unlock_level: "0", cover_image_url: "", is_visible: true });
  };
  const openEdit = (d: any) => {
    setEditing(d);
    setForm({ name: d.name, slug: d.slug, description: d.description, unlock_level: String(d.unlock_level), cover_image_url: d.cover_image_url || "", is_visible: d.is_visible });
  };

  const save = async () => {
    setErr("");
    const payload = { ...form, unlock_level: parseInt(form.unlock_level) || 0, card_count: editing?.card_count || 0 };
    try {
      if (editing?.id) await api.patch(`/admin/decks/${editing.id}`, payload);
      else await api.post("/admin/decks", payload);
      setEditing(null);
      await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete this deck and all its cards?")) return;
    try { await api.delete(`/admin/decks/${id}`); await load(); } catch (e) { setErr(formatApiError(e)); }
  };

  const inputStyle = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Content" testID="admin-decks-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Decks</Heading>
        <Button title="+ New deck" onPress={openNew} testID="admin-new-deck" />
      </View>
      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 20 }}>
          <Label>{editing?.id ? "Edit deck" : "New deck"}</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} placeholder="Name" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.slug} onChangeText={(t) => setForm({ ...form, slug: t })} placeholder="Slug (unique, lowercase)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} placeholder="Description" placeholderTextColor={theme.colors.textMuted} multiline style={[inputStyle, { minHeight: 60 }]} />
          <TextInput value={form.unlock_level} onChangeText={(t) => setForm({ ...form, unlock_level: t })} placeholder="Unlock level (0-3)" keyboardType="numeric" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.cover_image_url} onChangeText={(t) => setForm({ ...form, cover_image_url: t })} placeholder="Cover image URL" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TouchableOpacity onPress={() => setForm({ ...form, is_visible: !form.is_visible })} style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
            <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_visible ? theme.colors.primary : "transparent" }} />
            <Body style={{ marginLeft: 10 }}>Visible to users</Body>
          </TouchableOpacity>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-deck" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 22, gap: 10 }}>
        {decks.map((d) => (
          <Card key={d.id} testID={`admin-deck-row-${d.slug}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700", fontSize: 16 }}>{d.name}</Body>
                <Body muted style={{ fontSize: 12 }}>/{d.slug} · Level {d.unlock_level} · {d.card_count} cards · {d.is_visible ? "Visible" : "Hidden"}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => openEdit(d)} />
                <Button title="Delete" variant="ghost" onPress={() => remove(d.id)} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminArticles() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const empty = { title: "", excerpt: "", category: "relationship", cover_image_url: "", content: "", tags: "", read_minutes: "5", is_active: true };
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<any | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/articles"); setItems(data.articles || []); } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const openNew = () => { setEditing({}); setForm(empty); };
  const openEdit = (a: any) => { setEditing(a); setForm({ ...a, tags: (a.tags || []).join(", "), read_minutes: String(a.read_minutes || 5) }); };

  const save = async () => {
    setErr("");
    const payload = {
      ...form,
      read_minutes: parseInt(form.read_minutes) || 5,
      tags: String(form.tags || "").split(",").map((s: string) => s.trim()).filter(Boolean),
    };
    try {
      if (editing?.id) await api.patch(`/admin/articles/${editing.id}`, payload);
      else await api.post("/admin/articles", payload);
      setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete article?")) return;
    try { await api.delete(`/admin/articles/${id}`); await load(); } catch {}
  };

  const inp = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Content" testID="admin-articles-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Articles</Heading>
        <Button title="+ New article" onPress={openNew} testID="admin-new-article" />
      </View>
      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 14 }}>
          <Label>{editing?.id ? "Edit article" : "New article"}</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={inp} testID="art-title" />
          <TextInput value={form.category} onChangeText={(t) => setForm({ ...form, category: t })} placeholder="Category (relationship / intimacy / wellness …)" placeholderTextColor={theme.colors.textMuted} style={inp} autoCapitalize="none" />
          <TextInput value={form.cover_image_url} onChangeText={(t) => setForm({ ...form, cover_image_url: t })} placeholder="Cover image URL" placeholderTextColor={theme.colors.textMuted} style={inp} />
          <TextInput value={form.excerpt} onChangeText={(t) => setForm({ ...form, excerpt: t })} placeholder="Excerpt" placeholderTextColor={theme.colors.textMuted} style={[inp, { minHeight: 50 }]} multiline />
          <TextInput value={form.content} onChangeText={(t) => setForm({ ...form, content: t })} placeholder="Body content (markdown-ish, newlines respected)" placeholderTextColor={theme.colors.textMuted} style={[inp, { minHeight: 160 }]} multiline testID="art-body" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput value={form.tags} onChangeText={(t) => setForm({ ...form, tags: t })} placeholder="Tags (comma separated)" placeholderTextColor={theme.colors.textMuted} style={[inp, { flex: 1 }]} />
            <TextInput value={form.read_minutes} onChangeText={(t) => setForm({ ...form, read_minutes: t })} placeholder="Read min" keyboardType="numeric" placeholderTextColor={theme.colors.textMuted} style={[inp, { width: 100 }]} />
          </View>
          <TouchableOpacity onPress={() => setForm({ ...form, is_active: !form.is_active })} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_active ? theme.colors.success : "transparent" }} />
            <Body style={{ fontSize: 13 }}>Active (visible to users)</Body>
          </TouchableOpacity>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-article" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {items.map((a) => (
          <Card key={a.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{a.title}</Body>
                <Body muted style={{ fontSize: 12 }}>{a.category} · {a.read_minutes || 5} min · {a.is_active ? "active" : "inactive"}</Body>
                <Body muted style={{ fontSize: 12, marginTop: 4 }} numberOfLines={2}>{a.excerpt}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => openEdit(a)} />
                <Button title="Delete" variant="ghost" onPress={() => remove(a.id)} />
              </View>
            </View>
          </Card>
        ))}
        {items.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 12 }}>No articles yet.</Body> : null}
      </View>
    </AdminShell>
  );
}

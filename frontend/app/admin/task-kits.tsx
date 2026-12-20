import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

const empty = { slug: "", name: "", tagline: "", description: "", price_inr: "299", cover_url: "", is_premium: false, is_active: true };

export default function AdminTaskKits() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/task-kits"); setItems(data.kits || []); }
    catch (e) { setErr(formatApiError(e)); }
  }, []);
  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    setErr("");
    if (!form.name.trim() || (!editing && !form.slug.trim())) { setErr("Name and slug are required"); return; }
    const payload = { ...form, price_inr: Number(form.price_inr) || 0 };
    try {
      if (editing) await api.patch(`/admin/task-kits/${editing}`, payload);
      else await api.post("/admin/task-kits", payload);
      setForm(empty); setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };
  const toggle = async (k: any) => { await api.patch(`/admin/task-kits/${k.id}`, { ...k, is_active: !k.is_active }); load(); };

  const input = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 8, fontSize: 14 };

  return (
    <AdminShell title="Task kits" testID="admin-task-kits-page">
      <Heading size="xl">Love Task Kits</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 16 }}>Premium bundles sold in the app. Add tasks to a kit from Love tasks → “Kit slug”.</Body>
      <Card style={{ marginBottom: 16 }}>
        <Label>{editing ? "Edit kit" : "New kit"}</Label>
        <View style={{ height: 10 }} />
        <TextInput testID="admin-kit-slug" editable={!editing} value={form.slug} onChangeText={(t) => setForm({ ...form, slug: t })} placeholder="slug (e.g. weekend-escape)" placeholderTextColor={theme.colors.textMuted} style={[input, editing ? { opacity: 0.5 } : null]} autoCapitalize="none" />
        <TextInput testID="admin-kit-name" value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} placeholder="Name" placeholderTextColor={theme.colors.textMuted} style={input} />
        <TextInput value={form.tagline} onChangeText={(t) => setForm({ ...form, tagline: t })} placeholder="Tagline" placeholderTextColor={theme.colors.textMuted} style={input} />
        <TextInput value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} placeholder="Description" multiline placeholderTextColor={theme.colors.textMuted} style={[input, { minHeight: 60 }]} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput testID="admin-kit-price" value={String(form.price_inr)} onChangeText={(t) => setForm({ ...form, price_inr: t })} keyboardType="numeric" placeholder="Price ₹" placeholderTextColor={theme.colors.textMuted} style={[input, { width: 110 }]} />
          <TextInput value={form.cover_url} onChangeText={(t) => setForm({ ...form, cover_url: t })} placeholder="Cover image URL" placeholderTextColor={theme.colors.textMuted} style={[input, { flex: 1 }]} autoCapitalize="none" />
        </View>
        <TouchableOpacity onPress={() => setForm({ ...form, is_premium: !form.is_premium })} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Ionicons name={form.is_premium ? "checkbox" : "square-outline"} size={18} color={theme.colors.primary} />
          <Body style={{ fontSize: 13 }}>Spicy / premium badge</Body>
        </TouchableOpacity>
        {err ? <Body style={{ color: theme.colors.error, marginBottom: 8 }}>{err}</Body> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {editing ? <Button title="Cancel" variant="outline" onPress={() => { setEditing(null); setForm(empty); }} style={{ flex: 1 }} /> : null}
          <Button title={editing ? "Save changes" : "Add kit"} onPress={save} style={{ flex: 1 }} testID="admin-kit-save" />
        </View>
      </Card>
      {items.map((k) => (
        <Card key={k.id} testID={`admin-kit-${k.slug}`} style={{ marginBottom: 8, padding: 14, opacity: k.is_active ? 1 : 0.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: "700" }}>{k.name} · ₹{k.price_inr}</Body>
              <Body muted style={{ fontSize: 12 }}>{k.slug} · {k.task_count} tasks · {k.owners} owners</Body>
            </View>
            <TouchableOpacity onPress={() => { setEditing(k.id); setForm({ ...empty, ...k, price_inr: String(k.price_inr) }); }} style={{ padding: 6 }}><Ionicons name="create-outline" size={18} color={theme.colors.primary} /></TouchableOpacity>
            <TouchableOpacity onPress={() => toggle(k)} style={{ padding: 6 }}><Ionicons name={k.is_active ? "eye" : "eye-off"} size={18} color={theme.colors.textMuted} /></TouchableOpacity>
          </View>
        </Card>
      ))}
    </AdminShell>
  );
}

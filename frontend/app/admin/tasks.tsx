import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminTasks() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const emptyStep = { title: "", partner_a_instruction: "", partner_b_instruction: "" };
  const emptyForm = { title: "", description: "", category: "romantic", estimated_minutes: "30", media_url: "", is_active: true, steps: [{ ...emptyStep }] };
  const [form, setForm] = useState<any>(emptyForm);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/tasks"); setItems(data.tasks || []); } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const openNew = () => { setEditing({}); setForm({ ...emptyForm, steps: [{ ...emptyStep }] }); };
  const openEdit = (t: any) => { setEditing(t); setForm({ ...t, estimated_minutes: String(t.estimated_minutes || 30), steps: t.steps.map((s: any) => ({ title: s.title, partner_a_instruction: s.partner_a_instruction, partner_b_instruction: s.partner_b_instruction })) }); };
  const setStep = (i: number, key: string, val: string) => { const next = form.steps.slice(); next[i] = { ...next[i], [key]: val }; setForm({ ...form, steps: next }); };
  const addStep = () => setForm({ ...form, steps: [...form.steps, { ...emptyStep }] });
  const rmStep = (i: number) => setForm({ ...form, steps: form.steps.filter((_: any, j: number) => j !== i) });

  const save = async () => {
    setErr("");
    const payload = { ...form, estimated_minutes: parseInt(form.estimated_minutes) || 30, kit_slug: (form.kit_slug || "").trim() || null };
    try {
      if (editing?.id) await api.patch(`/admin/tasks/${editing.id}`, payload);
      else await api.post("/admin/tasks", payload);
      setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete task?")) return;
    try { await api.delete(`/admin/tasks/${id}`); await load(); } catch {}
  };

  const input = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Content" testID="admin-tasks-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Love tasks</Heading>
        <Button title="+ New task" onPress={openNew} testID="admin-new-task" />
      </View>
      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 18 }}>
          <Label>{editing?.id ? "Edit task" : "New task"}</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={input} />
          <TextInput value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} placeholder="Description" placeholderTextColor={theme.colors.textMuted} multiline style={{ ...input, minHeight: 60 }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput value={form.category} onChangeText={(t) => setForm({ ...form, category: t })} placeholder="Category (romantic/playful/intimate)" placeholderTextColor={theme.colors.textMuted} style={{ ...input, flex: 2 }} />
            <TextInput value={form.estimated_minutes} onChangeText={(t) => setForm({ ...form, estimated_minutes: t })} keyboardType="numeric" placeholder="Minutes" placeholderTextColor={theme.colors.textMuted} style={{ ...input, flex: 1 }} />
          </View>
          <TextInput value={form.kit_slug || ""} onChangeText={(t) => setForm({ ...form, kit_slug: t })} placeholder="Kit slug (optional — e.g. date-night-home; empty = free task)" placeholderTextColor={theme.colors.textMuted} autoCapitalize="none" style={input} testID="admin-task-kit" />
          <Label style={{ marginTop: 4, marginBottom: 6 }}>Steps</Label>
          {form.steps.map((s: any, i: number) => (
            <View key={i} style={{ backgroundColor: theme.colors.surfaceElevated, borderRadius: 10, padding: 10, marginBottom: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <Body style={{ fontWeight: "700", fontSize: 13 }}>Step {i + 1}</Body>
                {form.steps.length > 1 ? <TouchableOpacity onPress={() => rmStep(i)}><Body style={{ color: theme.colors.error, fontSize: 12 }}>Remove</Body></TouchableOpacity> : null}
              </View>
              <TextInput value={s.title} onChangeText={(t) => setStep(i, "title", t)} placeholder="Step title" placeholderTextColor={theme.colors.textMuted} style={input} />
              <TextInput value={s.partner_a_instruction} onChangeText={(t) => setStep(i, "partner_a_instruction", t)} placeholder="Partner A instruction" placeholderTextColor={theme.colors.textMuted} multiline style={input} />
              <TextInput value={s.partner_b_instruction} onChangeText={(t) => setStep(i, "partner_b_instruction", t)} placeholder="Partner B instruction" placeholderTextColor={theme.colors.textMuted} multiline style={input} />
            </View>
          ))}
          <Button title="+ Add step" variant="outline" onPress={addStep} />
          <View style={{ height: 12 }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-task" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {items.map((t) => (
          <Card key={t.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{t.title}</Body>
                <Body muted style={{ fontSize: 12 }}>{t.category} · {t.estimated_minutes} min · {t.steps?.length || 0} steps{t.kit_slug ? ` · kit: ${t.kit_slug}` : ""}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => openEdit(t)} />
                <Button title="Delete" variant="ghost" onPress={() => remove(t.id)} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

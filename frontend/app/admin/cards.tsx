import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminCards() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [decks, setDecks] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>("");
  const [cards, setCards] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [bulk, setBulk] = useState("");
  const [err, setErr] = useState("");

  const emptyForm = { deck_id: "", title: "", instruction: "", partner_a_content: "", partner_b_content: "", media_url: "", qr_code_id: "", is_active: true };
  const [form, setForm] = useState<any>(emptyForm);

  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);

  const load = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([api.get("/admin/decks"), api.get("/admin/cards" + (filter ? `?deck_id=${filter}` : ""))]);
      setDecks(d.data.decks || []);
      setCards(c.data.cards || []);
      if (!filter && d.data.decks?.[0]) setFilter(d.data.decks[0].id);
    } catch (e) { setErr(formatApiError(e)); }
  }, [filter]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openNew = () => { setEditing({}); setForm({ ...emptyForm, deck_id: filter || decks[0]?.id || "" }); };
  const openEdit = (c: any) => { setEditing(c); setForm({ ...c }); };

  const save = async () => {
    setErr("");
    try {
      if (editing?.id) await api.patch(`/admin/cards/${editing.id}`, form);
      else await api.post("/admin/cards", form);
      setEditing(null);
      await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete this card?")) return;
    try { await api.delete(`/admin/cards/${id}`); await load(); } catch (e) { setErr(formatApiError(e)); }
  };

  const bulkImport = async () => {
    setErr("");
    try {
      const parsed = JSON.parse(bulk);
      const items = Array.isArray(parsed) ? parsed : parsed.cards || [];
      await api.post("/admin/cards/bulk-import", { cards: items });
      setBulk("");
      await load();
    } catch (e: any) {
      setErr(e.message || "Invalid JSON");
    }
  };

  const inputStyle = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Content" testID="admin-cards-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Cards</Heading>
        <Button title="+ New card" onPress={openNew} testID="admin-new-card" />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 16 }}>
        {decks.map((d) => (
          <TouchableOpacity key={d.id} onPress={() => setFilter(d.id)} testID={`filter-${d.slug}`} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: filter === d.id ? theme.colors.primary : "transparent" }}>
            <Body style={{ color: filter === d.id ? "#FFF" : theme.colors.text, fontSize: 12 }}>{d.name}</Body>
          </TouchableOpacity>
        ))}
      </View>

      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 18 }}>
          <Label>{editing?.id ? "Edit card" : "New card"}</Label>
          <View style={{ height: 10 }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {decks.map((d) => (
              <TouchableOpacity key={d.id} onPress={() => setForm({ ...form, deck_id: d.id })} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: form.deck_id === d.id ? theme.colors.primary : "transparent" }}>
                <Body style={{ color: form.deck_id === d.id ? "#FFF" : theme.colors.text, fontSize: 12 }}>{d.name}</Body>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} placeholder="Title" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.instruction} onChangeText={(t) => setForm({ ...form, instruction: t })} placeholder="Shared instruction" placeholderTextColor={theme.colors.textMuted} multiline style={[inputStyle, { minHeight: 60 }]} />
          <TextInput value={form.partner_a_content} onChangeText={(t) => setForm({ ...form, partner_a_content: t })} placeholder="Partner A content" placeholderTextColor={theme.colors.textMuted} multiline style={[inputStyle, { minHeight: 60 }]} />
          <TextInput value={form.partner_b_content} onChangeText={(t) => setForm({ ...form, partner_b_content: t })} placeholder="Partner B content" placeholderTextColor={theme.colors.textMuted} multiline style={[inputStyle, { minHeight: 60 }]} />
          <TextInput value={form.qr_code_id} onChangeText={(t) => setForm({ ...form, qr_code_id: t })} placeholder="QR Code ID (auto if empty)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.media_url} onChangeText={(t) => setForm({ ...form, media_url: t })} placeholder="Media URL (optional)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-card" />
          </View>
        </Card>
      ) : null}

      <Card style={{ marginTop: 18 }}>
        <Label>Bulk import (JSON)</Label>
        <Body muted style={{ fontSize: 12, marginTop: 4 }}>
          Paste an array of cards: [{'{'} &quot;deck_id&quot;, &quot;title&quot;, &quot;instruction&quot;, &quot;partner_a_content&quot;, &quot;partner_b_content&quot; {'}'}]
        </Body>
        <TextInput
          testID="bulk-json"
          multiline
          value={bulk}
          onChangeText={setBulk}
          placeholder='[{"deck_id":"...","title":"...","instruction":"...","partner_a_content":"...","partner_b_content":"..."}]'
          placeholderTextColor={theme.colors.textMuted}
          style={[inputStyle, { minHeight: 120, marginTop: 8, fontFamily: "Courier" }]}
        />
        <Button title="Import" onPress={bulkImport} variant="outline" testID="admin-bulk-import" />
      </Card>

      <View style={{ marginTop: 22, gap: 10 }}>
        {cards.map((c) => (
          <Card key={c.id} testID={`admin-card-row-${c.id}`}>
            <Body style={{ fontWeight: "700" }}>{c.title}</Body>
            <Body muted style={{ fontSize: 12, marginTop: 4 }}>{c.instruction}</Body>
            <Body muted style={{ fontSize: 11, marginTop: 6 }}>QR: {c.qr_code_id}</Body>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
              <Button title="Edit" variant="outline" onPress={() => openEdit(c)} />
              <Button title="Delete" variant="ghost" onPress={() => remove(c.id)} />
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

const CATS = ["decks", "gifts", "wellness"];

export default function AdminProducts() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState("decks");
  const [editing, setEditing] = useState<any | null>(null);
  const emptyForm = { name: "", category: "decks", description: "", price_inr: "499", image_url: "", is_active: true, stock: "100", is_premium: false, is_featured: false, customizable: false, deck_slug: "" };
  const [form, setForm] = useState<any>(emptyForm);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/products"); setItems(data.products || []); } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const openNew = () => { setEditing({}); setForm({ ...emptyForm, category: filter }); };
  const openEdit = (p: any) => { setEditing(p); setForm({ ...p, price_inr: String(p.price_inr), stock: String(p.stock || 100), deck_slug: p.deck_slug || "" }); };

  const save = async () => {
    setErr("");
    const payload = {
      ...form,
      price_inr: parseFloat(form.price_inr) || 0,
      stock: parseInt(form.stock) || 0,
      deck_slug: form.deck_slug || null,
    };
    try {
      if (editing?.id) await api.patch(`/admin/products/${editing.id}`, payload);
      else await api.post("/admin/products", payload);
      setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete product?")) return;
    try { await api.delete(`/admin/products/${id}`); await load(); } catch {}
  };

  const inputStyle = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };
  const visible = items.filter((i) => i.category === filter);

  return (
    <AdminShell title="Commerce" testID="admin-products-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Products</Heading>
        <Button title="+ New product" onPress={openNew} testID="admin-new-product" />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 }}>
        {CATS.map((c) => (
          <TouchableOpacity key={c} onPress={() => setFilter(c)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: filter === c ? theme.colors.primary : "transparent" }}>
            <Body style={{ color: filter === c ? "#FFF" : theme.colors.text, fontSize: 12, textTransform: "capitalize" }}>{c}</Body>
          </TouchableOpacity>
        ))}
      </View>

      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 18 }}>
          <Label>{editing?.id ? "Edit product" : "New product"}</Label>
          <View style={{ height: 10 }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            {CATS.map((c) => (
              <TouchableOpacity key={c} onPress={() => setForm({ ...form, category: c })} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: form.category === c ? theme.colors.primary : "transparent" }}>
                <Body style={{ color: form.category === c ? "#FFF" : theme.colors.text, fontSize: 12, textTransform: "capitalize" }}>{c}</Body>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} placeholder="Name" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} multiline placeholder="Description" placeholderTextColor={theme.colors.textMuted} style={[inputStyle, { minHeight: 60 }]} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput value={form.price_inr} onChangeText={(t) => setForm({ ...form, price_inr: t })} keyboardType="numeric" placeholder="Price ₹" placeholderTextColor={theme.colors.textMuted} style={[inputStyle, { flex: 1 }]} />
            <TextInput value={form.stock} onChangeText={(t) => setForm({ ...form, stock: t })} keyboardType="numeric" placeholder="Stock" placeholderTextColor={theme.colors.textMuted} style={[inputStyle, { flex: 1 }]} />
          </View>
          <TextInput value={form.image_url} onChangeText={(t) => setForm({ ...form, image_url: t })} placeholder="Image URL" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          {form.category === "decks" ? (
            <TextInput value={form.deck_slug} onChangeText={(t) => setForm({ ...form, deck_slug: t })} placeholder="Linked deck slug (blooming / romance / passion / kamasutra)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          ) : null}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 6, marginBottom: 10, flexWrap: "wrap" }}>
            <TouchableOpacity onPress={() => setForm({ ...form, is_premium: !form.is_premium })} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_premium ? theme.colors.gold : "transparent" }} />
              <Body style={{ fontSize: 13 }}>Premium</Body>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setForm({ ...form, is_featured: !form.is_featured })} style={{ flexDirection: "row", alignItems: "center", gap: 6 }} testID="product-featured-toggle">
              <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_featured ? theme.colors.primary : "transparent" }} />
              <Body style={{ fontSize: 13 }}>Featured (home carousel)</Body>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setForm({ ...form, customizable: !form.customizable })} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.customizable ? theme.colors.primary : "transparent" }} />
              <Body style={{ fontSize: 13 }}>Customizable</Body>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setForm({ ...form, is_active: !form.is_active })} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_active ? theme.colors.success : "transparent" }} />
              <Body style={{ fontSize: 13 }}>Active</Body>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-product" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {visible.map((p) => (
          <Card key={p.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{p.name}</Body>
                <Body muted style={{ fontSize: 12 }}>₹{p.price_inr} · stock {p.stock} · {p.is_active ? "active" : "inactive"}{p.is_premium ? " · premium" : ""}{p.is_featured ? " · ★ featured" : ""}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => openEdit(p)} />
                <Button title="Delete" variant="ghost" onPress={() => remove(p.id)} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

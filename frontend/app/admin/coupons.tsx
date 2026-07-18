import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminCoupons() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const empty = { code: "", discount_type: "percent", discount_value: "10", min_order_inr: "0", max_discount_inr: "", usage_limit: "", expires_at: "", is_active: true, note: "" };
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<any | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/coupons"); setItems(data.coupons || []); } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const openNew = () => { setEditing({}); setForm(empty); };
  const openEdit = (c: any) => { setEditing(c); setForm({ ...c, discount_value: String(c.discount_value), min_order_inr: String(c.min_order_inr || 0), max_discount_inr: c.max_discount_inr != null ? String(c.max_discount_inr) : "", usage_limit: c.usage_limit != null ? String(c.usage_limit) : "", expires_at: c.expires_at || "" }); };

  const save = async () => {
    setErr("");
    const payload: any = {
      code: String(form.code || "").trim().toUpperCase(),
      discount_type: form.discount_type,
      discount_value: parseFloat(form.discount_value) || 0,
      min_order_inr: parseFloat(form.min_order_inr) || 0,
      max_discount_inr: form.max_discount_inr ? parseFloat(form.max_discount_inr) : null,
      usage_limit: form.usage_limit ? parseInt(form.usage_limit) : null,
      expires_at: form.expires_at || null,
      is_active: !!form.is_active,
      note: form.note || "",
    };
    try {
      if (editing?.id) await api.patch(`/admin/coupons/${editing.id}`, payload);
      else await api.post("/admin/coupons", payload);
      setEditing(null); await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm?.("Delete coupon?")) return;
    try { await api.delete(`/admin/coupons/${id}`); await load(); } catch {}
  };

  const inp = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Commerce" testID="admin-coupons-page">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading size="xl">Coupons</Heading>
        <Button title="+ New coupon" onPress={openNew} testID="admin-new-coupon" />
      </View>
      {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}

      {editing !== null ? (
        <Card style={{ marginTop: 14 }}>
          <Label>{editing?.id ? "Edit coupon" : "New coupon"}</Label>
          <View style={{ height: 10 }} />
          <TextInput value={form.code} onChangeText={(t) => setForm({ ...form, code: t })} autoCapitalize="characters" placeholder="CODE (e.g. LOVE10)" placeholderTextColor={theme.colors.textMuted} style={inp} testID="coupon-code" />
          <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
            {["percent", "flat"].map((t) => (
              <TouchableOpacity key={t} onPress={() => setForm({ ...form, discount_type: t })} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: form.discount_type === t ? theme.colors.primary : "transparent" }}>
                <Body style={{ color: form.discount_type === t ? "#FFF" : theme.colors.text, fontSize: 12, textTransform: "capitalize" }}>{t}</Body>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput value={form.discount_value} onChangeText={(t) => setForm({ ...form, discount_value: t })} keyboardType="numeric" placeholder={form.discount_type === "percent" ? "Discount %" : "Discount ₹"} placeholderTextColor={theme.colors.textMuted} style={[inp, { flex: 1 }]} />
            <TextInput value={form.min_order_inr} onChangeText={(t) => setForm({ ...form, min_order_inr: t })} keyboardType="numeric" placeholder="Min order ₹" placeholderTextColor={theme.colors.textMuted} style={[inp, { flex: 1 }]} />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput value={form.max_discount_inr} onChangeText={(t) => setForm({ ...form, max_discount_inr: t })} keyboardType="numeric" placeholder="Max discount ₹ (percent cap)" placeholderTextColor={theme.colors.textMuted} style={[inp, { flex: 1 }]} />
            <TextInput value={form.usage_limit} onChangeText={(t) => setForm({ ...form, usage_limit: t })} keyboardType="numeric" placeholder="Usage limit" placeholderTextColor={theme.colors.textMuted} style={[inp, { flex: 1 }]} />
          </View>
          <TextInput value={form.expires_at} onChangeText={(t) => setForm({ ...form, expires_at: t })} placeholder="Expiry ISO (2026-12-31T23:59:59Z)" placeholderTextColor={theme.colors.textMuted} style={inp} autoCapitalize="none" />
          <TextInput value={form.note} onChangeText={(t) => setForm({ ...form, note: t })} placeholder="Internal note" placeholderTextColor={theme.colors.textMuted} style={inp} />
          <TouchableOpacity onPress={() => setForm({ ...form, is_active: !form.is_active })} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: theme.colors.border, backgroundColor: form.is_active ? theme.colors.success : "transparent" }} />
            <Body style={{ fontSize: 13 }}>Active</Body>
          </TouchableOpacity>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} style={{ flex: 1 }} />
            <Button title="Save" onPress={save} style={{ flex: 1 }} testID="admin-save-coupon" />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {items.map((c) => (
          <Card key={c.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{c.code}</Body>
                <Body muted style={{ fontSize: 12 }}>
                  {c.discount_type === "percent" ? `${c.discount_value}% off` : `₹${c.discount_value} off`}
                  {c.min_order_inr ? ` · min ₹${c.min_order_inr}` : ""}
                  {c.max_discount_inr ? ` · up to ₹${c.max_discount_inr}` : ""}
                  {" · "}used {c.used_count || 0}{c.usage_limit ? `/${c.usage_limit}` : ""}
                </Body>
                <Body muted style={{ fontSize: 11, marginTop: 4 }}>{c.is_active ? "Active" : "Inactive"}{c.expires_at ? ` · expires ${c.expires_at.split("T")[0]}` : ""}</Body>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Button title="Edit" variant="outline" onPress={() => openEdit(c)} />
                <Button title="Delete" variant="ghost" onPress={() => remove(c.id)} />
              </View>
            </View>
          </Card>
        ))}
        {items.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 12 }}>No coupons yet.</Body> : null}
      </View>
    </AdminShell>
  );
}

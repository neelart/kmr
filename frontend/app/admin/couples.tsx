import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Card, Label } from "../../src/ui";
import api from "../../src/api";

export default function AdminCouples() {
  const { user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/couples"); setItems(data.couples || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  return (
    <AdminShell title="People" testID="admin-couples-page">
      <Heading size="xl">Couples</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>{items.length} pairs</Body>
      <View style={{ gap: 8 }}>
        {items.map((c) => (
          <Card key={c.id}>
            <Label>{c.linked_at ? "Linked" : "Pending"}</Label>
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 16 }}>
              <View style={{ flex: 1 }}><Body style={{ fontWeight: "700" }}>{c.partner_a?.name || "—"}</Body><Body muted style={{ fontSize: 12 }}>{c.partner_a?.email}</Body></View>
              <Body muted>↔</Body>
              <View style={{ flex: 1 }}><Body style={{ fontWeight: "700" }}>{c.partner_b?.name || "—"}</Body><Body muted style={{ fontSize: 12 }}>{c.partner_b?.email || "awaiting link"}</Body></View>
            </View>
            <Body muted style={{ fontSize: 11, marginTop: 8 }}>Code: {c.invite_code}</Body>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

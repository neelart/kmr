import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Card } from "../../src/ui";
import api from "../../src/api";

export default function AdminSubs() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [subs, setSubs] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([api.get("/admin/subscriptions"), api.get("/admin/plans")]);
      setSubs(s.data.subscriptions || []);
      setPlans(p.data.plans || []);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  return (
    <AdminShell title="Revenue" testID="admin-subs-page">
      <Heading size="xl">Subscriptions</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>{subs.length} active records · {plans.length} plans configured</Body>

      <Label>Current plans</Label>
      <View style={{ marginTop: 8, marginBottom: 22, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {plans.map((p) => (
          <Card key={p.plan} style={{ flexGrow: 1, minWidth: 200 }}>
            <Label>{p.label}</Label>
            <Heading size="lg" style={{ color: theme.colors.primary, marginTop: 4 }}>₹{p.price_inr}</Heading>
            <Body muted style={{ fontSize: 12 }}>{p.duration_days} days</Body>
          </Card>
        ))}
      </View>

      <Label>Active subscribers</Label>
      <View style={{ marginTop: 8, gap: 8 }}>
        {subs.map((s) => (
          <Card key={s.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Body style={{ fontWeight: "700" }}>{s.user_name || "—"}</Body>
                <Body muted style={{ fontSize: 12 }}>{s.user_email}</Body>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Body style={{ color: theme.colors.primary, fontWeight: "600", textTransform: "capitalize" }}>{s.plan}</Body>
                <Body muted style={{ fontSize: 11 }}>₹{s.price_inr} · {new Date(s.start_date).toLocaleDateString()}</Body>
              </View>
            </View>
          </Card>
        ))}
        {subs.length === 0 ? <Body muted>No subscriptions yet.</Body> : null}
      </View>
    </AdminShell>
  );
}

import React, { useCallback, useState } from "react";
import { View, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Card } from "../../src/ui";
import api from "../../src/api";

const STATUSES = ["processing", "shipped", "delivered", "cancelled"];

export default function AdminOrders() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/orders"); setOrders(data.orders || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const setStatus = async (id: string, status: string) => {
    try { await api.patch(`/admin/orders/${id}`, { status }); await load(); } catch {}
  };

  return (
    <AdminShell title="Commerce" testID="admin-orders-page">
      <Heading size="xl">Orders</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>{orders.length} total</Body>

      <View style={{ gap: 12 }}>
        {orders.map((o) => (
          <Card key={o.id} testID={`admin-order-${o.id}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Label>#{o.id.slice(0, 8).toUpperCase()}</Label>
                <Body style={{ fontWeight: "700", marginTop: 2 }}>{o.user_name || "—"}</Body>
                <Body muted style={{ fontSize: 12 }}>{o.user_email} · {new Date(o.created_at).toLocaleString()}</Body>
              </View>
              <Heading size="md" style={{ color: theme.colors.primary }}>₹{o.total}</Heading>
            </View>

            {/* Items */}
            <View style={{ marginTop: 10, paddingLeft: 10, borderLeftWidth: 2, borderColor: theme.colors.border }}>
              {(o.items || []).map((it: any, i: number) => (
                <Body key={i} muted style={{ fontSize: 12, marginVertical: 2 }}>{it.quantity}× {it.name}</Body>
              ))}
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 }}>
              {STATUSES.map((s) => (
                <TouchableOpacity
                  key={s}
                  onPress={() => setStatus(o.id, s)}
                  testID={`status-${s}-${o.id}`}
                  style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1.5, borderColor: o.status === s ? theme.colors.primary : theme.colors.border, backgroundColor: o.status === s ? theme.colors.primary : "transparent" }}
                >
                  <Body style={{ color: o.status === s ? "#FFF" : theme.colors.text, fontSize: 12, textTransform: "capitalize" }}>{s}</Body>
                </TouchableOpacity>
              ))}
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

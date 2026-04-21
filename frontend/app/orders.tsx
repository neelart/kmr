import React, { useCallback, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card } from "../src/ui";
import api from "../src/api";

const STATUS_STEPS = ["processing", "shipped", "delivered"];

const statusIndex = (s: string) => {
  const i = STATUS_STEPS.indexOf(s);
  return i >= 0 ? i : 0;
};

export default function Orders() {
  const { theme } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/orders"); setOrders(data.orders || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Delivery</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>My orders</Heading>

        {orders.length === 0 ? (
          <Card style={{ marginTop: 24, alignItems: "center" }}>
            <Ionicons name="receipt-outline" size={32} color={theme.colors.textMuted} />
            <Body muted style={{ marginTop: 10 }}>No orders yet.</Body>
          </Card>
        ) : (
          <View style={{ marginTop: 18, gap: 12 }}>
            {orders.map((o) => {
              const stepIdx = statusIndex(o.status);
              const cancelled = o.status === "cancelled";
              return (
                <Card key={o.id} testID={`order-${o.id}`}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <View>
                      <Label>Order #{o.id.slice(0, 8).toUpperCase()}</Label>
                      <Body muted style={{ fontSize: 12, marginTop: 2 }}>{new Date(o.created_at).toLocaleDateString()}</Body>
                    </View>
                    <Heading size="md" style={{ color: theme.colors.primary }}>₹{o.total}</Heading>
                  </View>

                  {/* Items preview */}
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                    {(o.items || []).slice(0, 3).map((it: any) => (
                      <View key={it.product_id} style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: theme.colors.surfaceElevated, overflow: "hidden" }}>
                        {it.image_url ? <Image source={{ uri: it.image_url }} style={{ width: "100%", height: "100%" }} /> : null}
                      </View>
                    ))}
                    {o.items?.length > 3 ? (
                      <View style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: theme.colors.surfaceElevated, alignItems: "center", justifyContent: "center" }}>
                        <Body muted style={{ fontSize: 12 }}>+{o.items.length - 3}</Body>
                      </View>
                    ) : null}
                  </View>

                  {/* Status progress */}
                  {cancelled ? (
                    <View style={{ marginTop: 16, backgroundColor: theme.colors.surfaceElevated, padding: 10, borderRadius: 8 }}>
                      <Body style={{ color: theme.colors.error, fontWeight: "600" }}>Cancelled</Body>
                    </View>
                  ) : (
                    <View style={{ marginTop: 16 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        {STATUS_STEPS.map((s, i) => (
                          <React.Fragment key={s}>
                            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: i <= stepIdx ? theme.colors.primary : theme.colors.border, alignItems: "center", justifyContent: "center" }}>
                              {i <= stepIdx ? <Ionicons name="checkmark" size={11} color="#FFF" /> : null}
                            </View>
                            {i < STATUS_STEPS.length - 1 ? <View style={{ flex: 1, height: 2, backgroundColor: i < stepIdx ? theme.colors.primary : theme.colors.border }} /> : null}
                          </React.Fragment>
                        ))}
                      </View>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                        {STATUS_STEPS.map((s, i) => (
                          <Body key={s} style={{ fontSize: 10, textTransform: "capitalize", color: i <= stepIdx ? theme.colors.primary : theme.colors.textMuted, fontWeight: i === stepIdx ? "700" : "500" }}>
                            {s}
                          </Body>
                        ))}
                      </View>
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

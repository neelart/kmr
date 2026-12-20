import React, { useCallback, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card, Button } from "../src/ui";
import api from "../src/api";

export default function Notifications() {
  const { theme } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/notifications");
      setItems(data.notifications || []);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markAll = async () => { try { await api.post("/notifications/read-all"); await load(); } catch {} };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 14 }}>
          <View>
            <Label>Activity</Label>
            <Heading size="xl" style={{ marginTop: 4 }}>Notifications</Heading>
          </View>
          {items.some((i) => !i.is_read) ? <Button title="Mark all read" variant="ghost" onPress={markAll} /> : null}
        </View>

        <View style={{ gap: 10, marginTop: 18 }}>
          {items.map((n) => (
            <Card key={n.id} style={{ backgroundColor: n.is_read ? theme.colors.surface : theme.colors.goldSubtle, borderColor: n.is_read ? theme.colors.border : theme.colors.gold }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                <Ionicons name={n.kind === "order" ? "cube" : n.kind === "chat" ? "chatbubble" : n.kind === "checkin" ? "leaf" : "notifications"} size={18} color={theme.colors.primary} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Body style={{ fontWeight: "700" }}>{n.title}</Body>
                  <Body style={{ marginTop: 4, fontSize: 13 }}>{n.body}</Body>
                  <Body muted style={{ fontSize: 11, marginTop: 6 }}>{new Date(n.created_at).toLocaleString()}</Body>
                </View>
              </View>
            </Card>
          ))}
          {items.length === 0 ? <Body muted style={{ textAlign: "center", marginTop: 20 }}>No notifications yet.</Body> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

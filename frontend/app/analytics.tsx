import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card } from "../src/ui";
import api from "../src/api";

export default function Analytics() {
  const { theme } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    (async () => { try { const { data } = await api.get("/analytics/love"); setData(data); } catch {} })();
  }, []);

  const tiles = data ? [
    { label: "Completed this week", value: data.tasks_completed_week },
    { label: "All-time", value: data.tasks_completed_total },
    { label: "Active days (7d)", value: data.active_days_week },
    { label: "Notebook entries", value: data.notebook_entries },
  ] : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Love analytics</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Your rhythm</Heading>

        {data ? (
          <>
            <Card style={{ marginTop: 20, backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }}>
              <Label style={{ color: theme.colors.gold }}>This week</Label>
              <Heading size="lg" style={{ color: "#FFF", marginTop: 8, fontStyle: "italic", lineHeight: 32 }}>{data.message}</Heading>
            </Card>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
              {tiles.map((t) => (
                <Card key={t.label} style={{ flexGrow: 1, minWidth: "46%" }}>
                  <Body muted style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 1 }}>{t.label}</Body>
                  <Heading size="xl" style={{ color: theme.colors.primary, marginTop: 8 }}>{t.value}</Heading>
                </Card>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Card } from "../../src/ui";
import api from "../../src/api";

export default function AdminDashboard() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    if (user === null) router.replace("/admin/login");
    else if (user && user.role !== "admin") router.replace("/(tabs)");
  }, [user, router]);

  useEffect(() => {
    if (user?.role === "admin") {
      (async () => {
        try {
          const { data } = await api.get("/admin/stats");
          setStats(data);
        } catch {}
      })();
    }
  }, [user]);

  if (!user || user.role !== "admin") {
    return <View style={{ flex: 1, backgroundColor: theme.colors.bg, justifyContent: "center", alignItems: "center" }}><ActivityIndicator color={theme.colors.primary} /></View>;
  }

  const tiles = [
    { label: "Total users", value: stats?.total_users ?? "—" },
    { label: "Active couples", value: stats?.total_couples ?? "—" },
    { label: "Cards played today", value: stats?.cards_today ?? "—" },
    { label: "Top deck", value: stats?.top_deck?.name || "—", sub: stats?.top_deck ? `${stats.top_deck.plays} plays` : "" },
  ];

  return (
    <AdminShell title="Overview" testID="admin-dashboard">
      <Heading size="xl" style={{ marginTop: 6 }}>Dashboard</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 22 }}>Key numbers at a glance.</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {tiles.map((t) => (
          <Card key={t.label} style={{ flexGrow: 1, minWidth: 220 }} testID={`stat-${t.label}`}>
            <Body muted style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1.2 }}>{t.label}</Body>
            <Heading size="xl" style={{ marginTop: 8, color: theme.colors.primary }}>{t.value}</Heading>
            {t.sub ? <Body muted style={{ fontSize: 12, marginTop: 2 }}>{t.sub}</Body> : null}
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

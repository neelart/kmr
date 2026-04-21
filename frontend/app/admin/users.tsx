import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Card } from "../../src/ui";
import api from "../../src/api";

export default function AdminUsers() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<any[]>([]);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/admin/users"); setUsers(data.users || []); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  return (
    <AdminShell title="People" testID="admin-users-page">
      <Heading size="xl">Users</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>{users.length} registered</Body>
      <View style={{ gap: 8 }}>
        {users.map((u) => (
          <Card key={u.id} testID={`user-row-${u.id}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{u.name}</Body>
                <Body muted style={{ fontSize: 12 }}>{u.email}</Body>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Body style={{ fontSize: 12, color: theme.colors.primary, fontWeight: "600" }}>{u.subscription_tier}</Body>
                <Body muted style={{ fontSize: 11 }}>{u.role}{u.couple_id ? " · linked" : ""}</Body>
              </View>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

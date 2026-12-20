import React, { useCallback, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function KitsList() {
  const { theme } = useAuth();
  const router = useRouter();
  const [kits, setKits] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { const { data } = await api.get("/task-kits"); setKits(data.kits || []); setErr(""); }
    catch (e) { setErr(formatApiError(e)); setKits([]); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.colors.primary} />}>
        <TouchableOpacity onPress={() => router.back()} testID="kits-back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ width: 44, height: 44, justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
        </TouchableOpacity>
        <Label style={{ color: theme.colors.gold }}>Love Task Kits</Label>
        <Heading size="xl" style={{ marginTop: 4 }}>Curated bundles</Heading>
        <Body muted style={{ marginTop: 6, fontSize: 13 }}>Five guided Love Tasks per kit. Unlock once, enjoy together — your partner gets it too.</Body>

        {kits === null ? <Body muted style={{ marginTop: 24 }}>Loading kits…</Body> : null}
        {err ? <Body style={{ color: theme.colors.error, marginTop: 12 }}>{err}</Body> : null}

        <View style={{ marginTop: 20, gap: 16 }}>
          {(kits || []).map((k) => (
            <Card key={k.slug} testID={`kit-${k.slug}`} onPress={() => router.push(`/kits/${k.slug}` as any)} style={{ padding: 0, overflow: "hidden" }}>
              <View style={{ height: 150, backgroundColor: theme.colors.surfaceElevated }}>
                {k.cover_url ? <Image source={{ uri: k.cover_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
                <View style={{ position: "absolute", top: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999, backgroundColor: k.owned ? theme.colors.success : "rgba(20,10,25,0.7)" }}>
                  <Ionicons name={k.owned ? "checkmark-circle" : "lock-closed"} size={12} color="#FFF" />
                  <Body style={{ color: "#FFF", fontSize: 11, fontWeight: "800" }}>{k.owned ? "OWNED" : "LOCKED"}</Body>
                </View>
                {k.is_premium ? (
                  <View style={{ position: "absolute", top: 12, left: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999, backgroundColor: theme.colors.gold }}>
                    <Body style={{ color: "#1C1618", fontSize: 11, fontWeight: "800" }}>SPICY</Body>
                  </View>
                ) : null}
              </View>
              <View style={{ padding: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  <View style={{ flex: 1 }}>
                    <Heading size="md">{k.name}</Heading>
                    <Body muted style={{ fontSize: 13, marginTop: 2 }}>{k.tagline}</Body>
                  </View>
                  {k.owned ? null : <Heading size="md" style={{ color: theme.colors.primary }}>₹{k.price_inr}</Heading>}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10, gap: 6 }}>
                  <Ionicons name="heart-circle" size={16} color={theme.colors.primary} />
                  <Body style={{ fontSize: 12, fontWeight: "700", flex: 1 }}>{k.task_count} Love Tasks</Body>
                  <Body style={{ fontSize: 12, fontWeight: "700", color: theme.colors.primary }}>{k.owned ? "Open kit" : "See inside"} →</Body>
                </View>
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

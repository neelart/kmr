import React, { useCallback, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Dimensions, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label } from "../../src/ui";
import { ScanFAB } from "../../src/scan-fab";
import api from "../../src/api";

const { width } = Dimensions.get("window");

export default function DecksTab() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [decks, setDecks] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const energy = user?.energy_role;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/decks");
      setDecks(data.decks || []);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Label>Kamoraa</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Decks</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: energy ? 10 : 20 }}>Curated experiences to deepen your bond.</Body>
        {energy ? (
          <View testID="decks-energy-badge" style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, backgroundColor: theme.colors.goldSubtle, borderWidth: 1, borderColor: theme.colors.gold, marginBottom: 18 }}>
            <Ionicons name={energy === "masculine" ? "flash" : "flower"} size={12} color={theme.colors.primary} />
            <Body style={{ marginLeft: 6, fontSize: 11, color: theme.colors.primary, fontWeight: "700" }}>
              For your {energy} energy
            </Body>
          </View>
        ) : null}

        {decks.map((d) => {
          const w = width - 48;
          const h = w * 1.1;
          return (
            <TouchableOpacity
              key={d.id}
              testID={`deck-${d.slug}`}
              onPress={() => {
                if (d.is_unlocked) router.push(`/deck/${d.slug}` as any);
                else router.push(`/unlock/${d.slug}` as any);
              }}
              activeOpacity={0.9}
              style={{ marginBottom: 18, borderRadius: 20, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}
            >
              <View style={{ height: h * 0.55, backgroundColor: theme.colors.primaryLight, position: "relative" }}>
                {d.cover_image_url ? (
                  <Image source={{ uri: d.cover_image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                ) : null}
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: d.is_unlocked ? "rgba(18,11,13,0.25)" : "rgba(18,11,13,0.7)" }} />
                {!d.is_unlocked ? (
                  <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(212,175,55,0.2)", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: theme.colors.gold }}>
                      <Ionicons name="lock-closed" size={24} color={theme.colors.gold} />
                    </View>
                    <Body style={{ color: theme.colors.gold, marginTop: 10, letterSpacing: 2, textTransform: "uppercase", fontSize: 11, fontWeight: "700" }}>Unlock Guided Intimacy</Body>
                  </View>
                ) : null}
                <View style={{ position: "absolute", bottom: 16, left: 20, right: 20 }}>
                  <Label style={{ color: theme.colors.goldSubtle }}>{d.is_unlocked ? "Unlocked" : `Tier ${d.unlock_level}`}</Label>
                  <Heading size="lg" style={{ color: "#FFF", marginTop: 4 }}>{d.name}</Heading>
                </View>
              </View>
              <View style={{ padding: 18 }}>
                <Body muted>{d.description}</Body>
                <View style={{ flexDirection: "row", marginTop: 10, alignItems: "center", justifyContent: "space-between" }}>
                  <Body style={{ fontSize: 12, color: theme.colors.textMuted }}>{d.card_count} cards</Body>
                  <Ionicons name={d.is_unlocked ? "arrow-forward-circle" : "key"} size={22} color={theme.colors.primary} />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <ScanFAB bottom={92} />
    </SafeAreaView>
  );
}

import React, { useEffect, useState, useCallback } from "react";
import { View, ScrollView, TouchableOpacity, RefreshControl, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function Home() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [today, setToday] = useState<any>(null);
  const [todayCount, setTodayCount] = useState<{ played_today: number; limit: number | null }>({ played_today: 0, limit: 5 });
  const [recent, setRecent] = useState<any[]>([]);
  const [partner, setPartner] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [savedSkipped, setSavedSkipped] = useState<"none" | "saved" | "skipped" | "planned">("none");

  const load = useCallback(async () => {
    try {
      const [feed, count, rec, couple] = await Promise.all([
        api.get("/daily-feed"),
        api.get("/activities/today"),
        api.get("/activities/recent"),
        api.get("/couples/me"),
      ]);
      setToday(feed.data.today);
      setTodayCount({ played_today: count.data.played_today, limit: count.data.limit });
      setRecent(rec.data.activities?.slice(0, 3) || []);
      setPartner(couple.data.partner);
      setSavedSkipped("none");
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const act = async (action: "saved" | "skipped" | "planned") => {
    setSavedSkipped(action);
    try {
      await api.post("/activities", { card_id: today?.id || "daily-feed", action });
    } catch {}
  };

  const limitBadge = todayCount.limit === null ? "Unlimited" : `${todayCount.played_today} / ${todayCount.limit}`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingBottom: 80 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View>
            <Label>Welcome</Label>
            <Heading size="lg" style={{ marginTop: 4 }}>{user?.name?.split(" ")[0] || "Love"}</Heading>
            {partner ? (
              <Body muted style={{ marginTop: 2 }}>
                <Ionicons name="heart" size={12} color={theme.colors.primary} />  Linked with {partner.name}
              </Body>
            ) : (
              <TouchableOpacity onPress={() => router.push("/auth/link-partner")}>
                <Body style={{ color: theme.colors.primary, marginTop: 2 }}>Invite your partner →</Body>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            onPress={() => router.push("/qr-scanner")}
            testID="home-qr"
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.border }}
          >
            <Ionicons name="qr-code" size={22} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Daily limit badge */}
        <View style={{ flexDirection: "row", marginTop: 18, alignSelf: "flex-start", backgroundColor: theme.colors.goldSubtle, borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 6 }} testID="daily-limit-badge">
          <Ionicons name="flash" size={13} color={theme.colors.primary} />
          <Body style={{ marginLeft: 6, color: theme.colors.primary, fontSize: 12, fontWeight: "700" }}>Today: {limitBadge}</Body>
        </View>

        {/* Today's Idea */}
        <Card style={{ marginTop: 18, backgroundColor: theme.colors.primary, borderColor: theme.colors.primary, padding: 24 }} testID="today-idea-card">
          <Label style={{ color: theme.colors.gold }}>Idea of the day</Label>
          <Heading size="md" style={{ color: "#FFF", marginTop: 10, lineHeight: 30, fontStyle: "italic" }}>
            {today?.text || "Loading a thoughtful prompt for you..."}
          </Heading>
          <Label style={{ color: theme.colors.goldSubtle, marginTop: 14 }}>{today?.category || ""}</Label>
          <View style={{ flexDirection: "row", marginTop: 22, gap: 8 }}>
            <TouchableOpacity
              testID="today-skip"
              onPress={() => act("skipped")}
              style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center" }}
            >
              <Body style={{ color: "#FFF" }}>Skip</Body>
            </TouchableOpacity>
            <TouchableOpacity
              testID="today-save"
              onPress={() => act("saved")}
              style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center" }}
            >
              <Body style={{ color: "#FFF" }}>Save</Body>
            </TouchableOpacity>
            <TouchableOpacity
              testID="today-plan"
              onPress={() => act("planned")}
              style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: theme.colors.gold, alignItems: "center" }}
            >
              <Body style={{ color: theme.colors.primary, fontWeight: "700" }}>Plan it</Body>
            </TouchableOpacity>
          </View>
          {savedSkipped !== "none" ? (
            <Body style={{ color: theme.colors.goldSubtle, marginTop: 12, fontSize: 12 }} testID="today-acted">
              {savedSkipped === "saved" ? "Saved." : savedSkipped === "skipped" ? "Skipped." : "Added to your plans."}
            </Body>
          ) : null}
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: "row", marginTop: 18, gap: 12 }}>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/decks")}
            testID="cta-play-card"
            style={{ flex: 1, backgroundColor: theme.colors.surface, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: theme.colors.border }}
          >
            <Ionicons name="albums" size={24} color={theme.colors.primary} />
            <Heading size="md" style={{ marginTop: 10 }}>Play a Card</Heading>
            <Body muted style={{ fontSize: 13, marginTop: 2 }}>Guided prompts</Body>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/games")}
            testID="cta-play-game"
            style={{ flex: 1, backgroundColor: theme.colors.surface, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: theme.colors.border }}
          >
            <Ionicons name="game-controller" size={24} color={theme.colors.primary} />
            <Heading size="md" style={{ marginTop: 10 }}>Play a Game</Heading>
            <Body muted style={{ fontSize: 13, marginTop: 2 }}>Truth & Dare</Body>
          </TouchableOpacity>
        </View>

        {/* Continue / Recent */}
        {recent.length > 0 ? (
          <>
            <Label style={{ marginTop: 28 }}>Continue</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 10, paddingRight: 10 }}>
              {recent.map((a) => (
                <View key={a.id} style={{ width: 180, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
                  <Label style={{ fontSize: 10 }}>{a.action}</Label>
                  <Body style={{ marginTop: 6, fontSize: 13 }}>{new Date(a.timestamp).toLocaleDateString()}</Body>
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}

        {/* Upgrade nudge for free */}
        {user?.subscription_tier === "free" ? (
          <Card style={{ marginTop: 24, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }}>
            <Label style={{ color: theme.colors.primary }}>Unlock more</Label>
            <Body style={{ marginTop: 6, color: "#1C1618" }}>Go unlimited and unlock Romance & Passion decks.</Body>
            <View style={{ height: 12 }} />
            <Button title="See plans" variant="gold" onPress={() => router.push("/subscription")} testID="home-see-plans" />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

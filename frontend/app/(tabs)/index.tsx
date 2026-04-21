import React, { useEffect, useState, useCallback } from "react";
import { View, ScrollView, TouchableOpacity, RefreshControl, Modal, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import SwipeDeck, { SwipeItem } from "../../src/swipe-deck";
import api from "../../src/api";

const STORY_IMAGES: Record<string, string> = {
  romantic: "https://images.pexels.com/photos/7723477/pexels-photo-7723477.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=200&w=200",
  playful: "https://images.unsplash.com/photo-1774814318335-2862c91a8bd4?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMjd8MHwxfHNlYXJjaHwzfHxhYnN0cmFjdCUyMGNvdXBsZSUyMHNpbGhvdWV0dGUlMjBzdW5zZXR8ZW58MHx8fHwxNzc2Nzg4NjMxfDA&ixlib=rb-4.1.0&q=85",
  intimate: "https://images.unsplash.com/photo-1614992528406-ea2dd88ea7bc?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzB8MHwxfHNlYXJjaHw0fHxhYnN0cmFjdCUyMGZpcmUlMjBkYXJrfGVufDB8fHx8MTc3Njc4ODY0Mnww&ixlib=rb-4.1.0&q=85",
};

export default function Home() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [feed, setFeed] = useState<SwipeItem[]>([]);
  const [todayCount, setTodayCount] = useState<{ played_today: number; limit: number | null }>({ played_today: 0, limit: 5 });
  const [recent, setRecent] = useState<any[]>([]);
  const [partner, setPartner] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [storyIdx, setStoryIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [feedRes, count, rec, couple] = await Promise.all([
        api.get("/daily-feed"),
        api.get("/activities/today"),
        api.get("/activities/recent"),
        api.get("/couples/me"),
      ]);
      const items = (feedRes.data.feed || []) as any[];
      // Rotate the "today" item to the front
      const today = feedRes.data.today;
      const ordered = today ? [today, ...items.filter((x) => x.id !== today.id)] : items;
      setFeed(ordered);
      setTodayCount({ played_today: count.data.played_today, limit: count.data.limit });
      setRecent(rec.data.activities?.slice(0, 5) || []);
      setPartner(couple.data.partner);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const swipe = async (item: SwipeItem, dir: "left" | "right") => {
    const action = dir === "right" ? "saved" : "skipped";
    try {
      await api.post("/activities", { card_id: item.id, action });
    } catch {}
  };

  const limitBadge = todayCount.limit === null ? "Unlimited" : `${todayCount.played_today} / ${todayCount.limit}`;
  const storyCats = ["romantic", "playful", "intimate"];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
      >
        {/* Header */}
        <View style={{ paddingHorizontal: 24, paddingTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Label>Welcome</Label>
            <Heading size="lg" style={{ marginTop: 4 }}>{user?.name?.split(" ")[0] || "Love"}</Heading>
            {partner ? (
              <Body muted style={{ marginTop: 2, fontSize: 13 }}>
                <Ionicons name="heart" size={11} color={theme.colors.primary} />  Linked with {partner.name}
              </Body>
            ) : (
              <TouchableOpacity onPress={() => router.push("/auth/link-partner")}>
                <Body style={{ color: theme.colors.primary, marginTop: 2, fontSize: 13 }}>Invite your partner →</Body>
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

        {/* Story strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 14 }}>
          {storyCats.map((cat, i) => {
            const items = feed.filter((f: any) => f.category === cat);
            if (!items.length) return null;
            return (
              <TouchableOpacity
                key={cat}
                testID={`story-${cat}`}
                onPress={() => setStoryIdx(i)}
                style={{ alignItems: "center", width: 72 }}
              >
                <View style={{ padding: 2, borderRadius: 36, borderWidth: 2, borderColor: theme.colors.gold }}>
                  <View style={{ padding: 2, borderRadius: 34, backgroundColor: theme.colors.bg }}>
                    <Image source={{ uri: STORY_IMAGES[cat] }} style={{ width: 60, height: 60, borderRadius: 30 }} />
                  </View>
                </View>
                <Body style={{ marginTop: 6, fontSize: 11, textTransform: "capitalize", fontWeight: "600" }}>{cat}</Body>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Badges */}
        <View style={{ paddingHorizontal: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row", backgroundColor: theme.colors.goldSubtle, borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 6, alignItems: "center" }} testID="daily-limit-badge">
            <Ionicons name="flash" size={12} color={theme.colors.primary} />
            <Body style={{ marginLeft: 6, color: theme.colors.primary, fontSize: 12, fontWeight: "700" }}>Today: {limitBadge}</Body>
          </View>
          {user?.subscription_tier !== "free" ? (
            <View style={{ flexDirection: "row", backgroundColor: theme.colors.primary, borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 6, alignItems: "center" }}>
              <Ionicons name="sparkles" size={12} color={theme.colors.gold} />
              <Body style={{ marginLeft: 6, color: "#FFF", fontSize: 12, fontWeight: "700", textTransform: "capitalize" }}>{user?.subscription_tier}</Body>
            </View>
          ) : null}
        </View>

        {/* Swipe deck */}
        <View style={{ marginTop: 20, paddingHorizontal: 24 }}>
          <Label style={{ marginBottom: 10, color: theme.colors.primary }}>Ideas of the day</Label>
          <SwipeDeck
            items={feed}
            onSwipe={swipe}
            onTap={(it) => setStoryIdx(0)}
            emptyText="All done. Pull to refresh for more ideas."
          />
          <Body muted style={{ textAlign: "center", marginTop: 10, fontSize: 12 }}>Swipe right to save · left to skip</Body>
        </View>

        {/* CTAs */}
        <View style={{ paddingHorizontal: 24, marginTop: 22, flexDirection: "row", gap: 12 }}>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/decks")}
            testID="cta-play-card"
            style={{ flex: 1, backgroundColor: theme.colors.surface, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: theme.colors.border }}
          >
            <Ionicons name="albums" size={22} color={theme.colors.primary} />
            <Heading size="md" style={{ marginTop: 10, fontSize: 17 }}>Play a Card</Heading>
            <Body muted style={{ fontSize: 12, marginTop: 2 }}>Guided prompts</Body>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/games")}
            testID="cta-play-game"
            style={{ flex: 1, backgroundColor: theme.colors.surface, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: theme.colors.border }}
          >
            <Ionicons name="game-controller" size={22} color={theme.colors.primary} />
            <Heading size="md" style={{ marginTop: 10, fontSize: 17 }}>Play a Game</Heading>
            <Body muted style={{ fontSize: 12, marginTop: 2 }}>Truth & Dare</Body>
          </TouchableOpacity>
        </View>

        {recent.length > 0 ? (
          <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
            <Label>Recent</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 10 }}>
              {recent.map((a) => (
                <View key={a.id} style={{ width: 160, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
                  <Label style={{ fontSize: 10 }}>{a.action}</Label>
                  <Body style={{ marginTop: 6, fontSize: 12 }}>{new Date(a.timestamp).toLocaleString()}</Body>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {user?.subscription_tier === "free" ? (
          <Card style={{ marginHorizontal: 24, marginTop: 24, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }}>
            <Label style={{ color: theme.colors.primary }}>Unlock more</Label>
            <Body style={{ marginTop: 6, color: "#1C1618" }}>Go unlimited and unlock Romance & Passion decks.</Body>
            <View style={{ height: 12 }} />
            <Button title="See plans" variant="gold" onPress={() => router.push("/subscription")} testID="home-see-plans" />
          </Card>
        ) : null}
      </ScrollView>

      {/* Story viewer modal */}
      <Modal visible={storyIdx !== null} transparent animationType="fade" onRequestClose={() => setStoryIdx(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(18,11,13,0.94)", padding: 24, justifyContent: "center" }}>
          <TouchableOpacity onPress={() => setStoryIdx(null)} style={{ position: "absolute", top: 50, right: 24, padding: 10 }} testID="story-close">
            <Ionicons name="close" size={28} color="#FFF" />
          </TouchableOpacity>
          {storyIdx !== null && feed.length ? (
            <View>
              <Label style={{ color: theme.colors.gold }}>{(feed[0] as any).category?.toUpperCase() || "IDEA"}</Label>
              <Heading size="xl" style={{ color: "#FFF", marginTop: 16, lineHeight: 44, fontStyle: "italic" }}>
                {feed[0]?.text}
              </Heading>
            </View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

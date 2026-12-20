import React, { useCallback, useState, useEffect } from "react";
import { View, ScrollView, TouchableOpacity, RefreshControl, Image, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card, GradientCard, Blob } from "../../src/ui";
import { ScanFAB } from "../../src/scan-fab";
import { WeeklyCheckinCard } from "../../src/weekly-checkin-card";
import { LoveHero } from "../../src/love-hero";
import api, { formatApiError } from "../../src/api";

const STORY_IMAGES: Record<string, string> = {
  romantic: "https://images.pexels.com/photos/7723477/pexels-photo-7723477.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=200&w=200",
  playful: "https://images.unsplash.com/photo-1774814318335-2862c91a8bd4?auto=format&fit=crop&w=400&q=80",
  intimate: "https://images.unsplash.com/photo-1614992528406-ea2dd88ea7bc?auto=format&fit=crop&w=400&q=80",
};

export default function Home() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [task, setTask] = useState<any>(null);
  const [assignment, setAssignment] = useState<any>(null);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [partner, setPartner] = useState<any>(null);
  const [feed, setFeed] = useState<any[]>([]);
  const [storyItem, setStoryItem] = useState<any | null>(null);
  const [unread, setUnread] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [heroKey, setHeroKey] = useState(0);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const [tRes, upc, an, couple, feedRes, notif] = await Promise.all([
        api.get("/tasks/today"),
        api.get("/tasks/upcoming"),
        api.get("/analytics/love"),
        api.get("/couples/me"),
        api.get("/daily-feed"),
        api.get("/notifications"),
      ]);
      setTask(tRes.data.task);
      setAssignment(tRes.data.assignment);
      setUpcoming(upc.data.upcoming || []);
      setAnalytics(an.data);
      setPartner(couple.data.partner);
      const mergedFeed = [
        ...(feedRes.data.today ? [{ ...feedRes.data.today, _who: "you" }] : []),
        ...(feedRes.data.partner_today && feedRes.data.partner_today?.id !== feedRes.data.today?.id ? [{ ...feedRes.data.partner_today, _who: "partner" }] : []),
        ...(feedRes.data.feed || []).filter((f: any) => f.id !== feedRes.data.today?.id && f.id !== feedRes.data.partner_today?.id).map((f: any) => ({ ...f, _who: null })),
      ];
      setFeed(mergedFeed);
      setUnread(notif.data.unread || 0);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); setHeroKey((k) => k + 1); }, [load]));
  const onRefresh = async () => { setRefreshing(true); setHeroKey((k) => k + 1); await load(); setRefreshing(false); };

  const accept = async () => {
    setErr("");
    try {
      const { data } = await api.post("/tasks/accept", { task_id: task.id });
      setAssignment(data.assignment);
    } catch (e) { setErr(formatApiError(e)); }
  };

  const update = async (action: "skip" | "reschedule" | "complete") => {
    if (!assignment) return;
    try {
      const { data } = await api.patch(`/tasks/assignments/${assignment.id}`, { action });
      setAssignment(data.assignment);
      await load();
    } catch {}
  };

  const categoryCover = STORY_IMAGES[task?.category || "romantic"];
  const storyCats = ["romantic", "playful", "intimate"];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}>
        {/* Decorative floating blobs */}
        <Blob size={280} color={theme.colors.lavender} top={-60} right={-40} opacity={0.35} />
        <Blob size={220} color={theme.colors.peach} top={140} left={-60} opacity={0.30} />

        {/* Header */}
        <View style={{ paddingHorizontal: 24, paddingTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Label>Today</Label>
            <Heading size="lg" style={{ marginTop: 4 }}>Hi {user?.name?.split(" ")[0] || "Love"}</Heading>
            {partner ? (
              <Body muted style={{ marginTop: 2, fontSize: 13 }}>
                <Ionicons name="heart" size={11} color={theme.colors.primary} />  with {partner.name}
              </Body>
            ) : (
              <TouchableOpacity onPress={() => router.push("/auth/link-partner")}>
                <Body style={{ color: theme.colors.primary, marginTop: 2, fontSize: 13 }}>Invite your partner →</Body>
              </TouchableOpacity>
            )}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity onPress={() => router.push("/chat")} testID="home-chat" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.border }}>
              <Ionicons name="chatbubble-ellipses" size={18} color={theme.colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push("/notifications")} testID="home-notif" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.border }}>
              <Ionicons name="notifications" size={18} color={theme.colors.primary} />
              {unread > 0 ? <View style={{ position: "absolute", top: 4, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.gold }} /> : null}
            </TouchableOpacity>
          </View>
        </View>

        {/* Hero: Relationship score + Day counter */}
        <LoveHero refreshKey={heroKey} />

        {/* Story strip (daily ideas) — your story + partner's story first, then category picks */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 14 }}>
          {feed.filter((f: any) => f._who === "you").map((f: any) => (
            <TouchableOpacity key={`you-${f.id}`} testID="story-you" onPress={() => setStoryItem(f)} style={{ alignItems: "center", width: 72 }}>
              <View style={{ padding: 2, borderRadius: 36, borderWidth: 2, borderColor: theme.colors.gold }}>
                <View style={{ padding: 2, borderRadius: 34, backgroundColor: theme.colors.bg }}>
                  <Image source={{ uri: STORY_IMAGES[f.category] || STORY_IMAGES.romantic }} style={{ width: 60, height: 60, borderRadius: 30 }} />
                </View>
              </View>
              <Body style={{ marginTop: 6, fontSize: 11, fontWeight: "700", color: theme.colors.primary }}>For you</Body>
            </TouchableOpacity>
          ))}
          {feed.filter((f: any) => f._who === "partner").map((f: any) => (
            <TouchableOpacity key={`partner-${f.id}`} testID="story-partner" onPress={() => setStoryItem(f)} style={{ alignItems: "center", width: 72 }}>
              <View style={{ padding: 2, borderRadius: 36, borderWidth: 2, borderColor: theme.colors.primary }}>
                <View style={{ padding: 2, borderRadius: 34, backgroundColor: theme.colors.bg }}>
                  <Image source={{ uri: STORY_IMAGES[f.category] || STORY_IMAGES.playful }} style={{ width: 60, height: 60, borderRadius: 30 }} />
                </View>
              </View>
              <Body style={{ marginTop: 6, fontSize: 11, fontWeight: "600" }}>{partner?.name?.split(" ")[0] || "Partner"}</Body>
            </TouchableOpacity>
          ))}
          {storyCats.map((cat) => {
            const items = feed.filter((f: any) => f.category === cat && f._who === null);
            if (!items.length) return null;
            return (
              <TouchableOpacity key={cat} testID={`story-${cat}`} onPress={() => setStoryItem(items[0])} style={{ alignItems: "center", width: 72 }}>
                <View style={{ padding: 2, borderRadius: 36, borderWidth: 1, borderColor: theme.colors.border }}>
                  <View style={{ padding: 2, borderRadius: 34, backgroundColor: theme.colors.bg }}>
                    <Image source={{ uri: STORY_IMAGES[cat] }} style={{ width: 60, height: 60, borderRadius: 30 }} />
                  </View>
                </View>
                <Body style={{ marginTop: 6, fontSize: 11, textTransform: "capitalize", fontWeight: "600" }}>{cat}</Body>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Today's Love Task (hero, Tinder-style single card) */}
        <View style={{ paddingHorizontal: 24 }}>
          <Label style={{ color: theme.colors.primary }}>Today's Love Task</Label>
          {task ? (
            <GradientCard testID="today-task-card" onPress={() => router.push(`/task/${task.id}` as any)} style={{ marginTop: 10, padding: 0, overflow: "hidden" }}>
              <Image source={{ uri: categoryCover }} style={{ width: "100%", height: 180 }} resizeMode="cover" />
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 180, backgroundColor: "rgba(20,10,25,0.35)" }} />
              <View style={{ padding: 22, paddingTop: 18 }}>
                <Body style={{ color: "rgba(255,255,255,0.85)", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: "700" }}>{task.category} · ~{task.estimated_minutes} min</Body>
                <Heading size="lg" style={{ color: "#FFF", marginTop: 10, fontStyle: "italic", lineHeight: 34 }}>{task.title}</Heading>
                <Body style={{ color: "rgba(255,255,255,0.9)", marginTop: 8, fontSize: 13 }}>{task.description}</Body>
                <View style={{ flexDirection: "row", marginTop: 18, gap: 8 }}>
                  {assignment?.status === "completed" ? (
                    <View style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: theme.colors.success, alignItems: "center" }}>
                      <Body style={{ color: "#FFF", fontWeight: "700" }}>Completed ✓</Body>
                    </View>
                  ) : assignment ? (
                    <>
                      <TouchableOpacity testID="task-skip" onPress={() => update("skip")} style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center" }}>
                        <Body style={{ color: "#FFF" }}>Skip</Body>
                      </TouchableOpacity>
                      <TouchableOpacity testID="task-reschedule" onPress={() => update("reschedule")} style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center" }}>
                        <Body style={{ color: "#FFF" }}>Tomorrow</Body>
                      </TouchableOpacity>
                      <TouchableOpacity testID="task-open" onPress={() => router.push(`/task/${task.id}` as any)} style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "#FFF", alignItems: "center" }}>
                        <Body style={{ color: theme.colors.primary, fontWeight: "700" }}>Open</Body>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity testID="task-accept" onPress={accept} style={{ flex: 1, paddingVertical: 12, borderRadius: 9999, backgroundColor: "#FFF", alignItems: "center" }}>
                      <Body style={{ color: theme.colors.primary, fontWeight: "700" }}>Accept today&apos;s task</Body>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </GradientCard>
          ) : (
            <Card style={{ marginTop: 10 }}><Body muted>No tasks available yet.</Body></Card>
          )}
          {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}
        </View>

        {/* Upcoming */}
        {upcoming.length > 0 ? (
          <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
            <Label>Upcoming</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 10 }}>
              {upcoming.map((u) => (
                <TouchableOpacity key={u.id} onPress={() => router.push(`/task/${u.task_id}` as any)} style={{ width: 180, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 14 }}>
                  <Body muted style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: theme.colors.primary, fontWeight: "700" }}>{u.scheduled_for}</Body>
                  <Body style={{ fontWeight: "700", marginTop: 6, fontSize: 13 }} numberOfLines={2}>{u.task?.title}</Body>
                  <Body muted style={{ fontSize: 11, marginTop: 4 }}>{u.status}</Body>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Weekly check-in + AI Coach */}
        <View style={{ paddingHorizontal: 24 }}>
          <WeeklyCheckinCard />
          <Label style={{ marginTop: 22 }}>Ask Kamoraa</Label>
          <GradientCard testID="home-ai-coach" onPress={() => router.push("/coach")} style={{ marginTop: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="sparkles" size={22} color="#FFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Body style={{ color: "#FFF", fontWeight: "700", fontSize: 16 }}>Your private love coach</Body>
                <Body style={{ color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 }}>Talk through feelings, get gentle next steps</Body>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#FFF" />
            </View>
            <TouchableOpacity testID="home-ai-ideas" onPress={() => router.push("/ideas")} style={{ marginTop: 14, minHeight: 44, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.2)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Ionicons name="bulb" size={15} color="#FFF" />
              <Body style={{ color: "#FFF", fontWeight: "700", fontSize: 13 }}>AI date ideas & Love Tasks</Body>
            </TouchableOpacity>
          </GradientCard>
        </View>

        {/* Shortcuts */}
        <View style={{ paddingHorizontal: 24, marginTop: 18, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {[
            { path: "/notebook", label: "Love Notebook", icon: "book" },
            { path: "/calendar", label: "Memory Calendar", icon: "calendar" },
            { path: "/analytics", label: "Analytics", icon: "pulse" },
            { path: "/learning", label: "Learning Hub", icon: "school" },
            { path: "/kits", label: "Task Kits", icon: "gift" },
            { path: "/ideas", label: "AI Date Ideas", icon: "bulb" },
          ].map((s) => (
            <TouchableOpacity key={s.path} onPress={() => router.push(s.path as any)} testID={`shortcut-${s.label.toLowerCase().replace(/\s+/g, "-")}`} style={{ flex: 1, minWidth: "46%", backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 16, padding: 16 }}>
              <Ionicons name={s.icon as any} size={20} color={theme.colors.primary} />
              <Body style={{ marginTop: 8, fontWeight: "700", fontSize: 14 }}>{s.label}</Body>
              <Ionicons name="chevron-forward" size={14} color={theme.colors.textMuted} style={{ position: "absolute", top: 16, right: 14 }} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Progress summary */}
        {analytics ? (
          <Card style={{ marginHorizontal: 24, marginTop: 18, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }}>
            <Label style={{ color: theme.colors.primary }}>This week</Label>
            <Heading size="md" style={{ marginTop: 6, color: "#1C1618" }}>{analytics.message}</Heading>
            <View style={{ flexDirection: "row", marginTop: 14, gap: 18 }}>
              <View><Body muted style={{ fontSize: 11 }}>Completed</Body><Heading size="md" style={{ color: theme.colors.primary }}>{analytics.tasks_completed_week}</Heading></View>
              <View><Body muted style={{ fontSize: 11 }}>Active days</Body><Heading size="md" style={{ color: theme.colors.primary }}>{analytics.active_days_week}</Heading></View>
              <View><Body muted style={{ fontSize: 11 }}>Notes</Body><Heading size="md" style={{ color: theme.colors.primary }}>{analytics.notebook_entries}</Heading></View>
            </View>
          </Card>
        ) : null}
      </ScrollView>

      {/* Story modal */}
      <Modal visible={!!storyItem} transparent animationType="fade" onRequestClose={() => setStoryItem(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(18,11,13,0.94)", padding: 24, justifyContent: "center" }}>
          <TouchableOpacity onPress={() => setStoryItem(null)} style={{ position: "absolute", top: 50, right: 24, padding: 10 }}>
            <Ionicons name="close" size={28} color="#FFF" />
          </TouchableOpacity>
          {storyItem ? (
            <View>
              <Label style={{ color: theme.colors.gold }}>{storyItem.category?.toUpperCase() || "IDEA"}</Label>
              <Heading size="xl" style={{ color: "#FFF", marginTop: 16, lineHeight: 44, fontStyle: "italic" }}>{storyItem.text}</Heading>
            </View>
          ) : null}
        </View>
      </Modal>
      <ScanFAB bottom={92} />
    </SafeAreaView>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Modal, Platform, ActivityIndicator, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card } from "../src/ui";
import api from "../src/api";

function toEmbed(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}?playsinline=1&modestbranding=1&rel=0` : null;
    }
    if (u.hostname.includes("youtube.com")) {
      if (u.pathname.startsWith("/embed/")) return url + (url.includes("?") ? "&" : "?") + "modestbranding=1&rel=0&playsinline=1";
      const list = u.searchParams.get("list");
      const v = u.searchParams.get("v");
      if (list) return `https://www.youtube.com/embed/videoseries?list=${list}&modestbranding=1&rel=0&playsinline=1`;
      if (v) return `https://www.youtube.com/embed/${v}?modestbranding=1&rel=0&playsinline=1`;
    }
  } catch {}
  return url;
}

export default function LearningHub() {
  const { theme } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"videos" | "articles">("videos");
  const [items, setItems] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState<any | null>(null);
  const [reading, setReading] = useState<any | null>(null);
  const [loadingPlayer, setLoadingPlayer] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [v, a] = await Promise.all([api.get("/learning"), api.get("/articles")]);
        setItems(v.data.playlists || []);
        setArticles(a.data.articles || []);
      } catch {}
    })();
  }, []);

  // Server-side search when a query is entered
  useEffect(() => {
    if (tab !== "articles") return;
    const t = setTimeout(async () => {
      try {
        const url = q ? `/articles?q=${encodeURIComponent(q)}` : "/articles";
        const { data } = await api.get(url);
        setArticles(data.articles || []);
      } catch {}
    }, 250);
    return () => clearTimeout(t);
  }, [q, tab]);

  const source = tab === "videos" ? items : articles;
  const cats = useMemo(() => ["all", ...Array.from(new Set(source.map((i) => i.category).filter(Boolean)))], [source]);
  const visible = useMemo(() => {
    let list = cat === "all" ? source : source.filter((i) => i.category === cat);
    if (tab === "videos" && q) {
      const lq = q.toLowerCase();
      list = list.filter((i) => (i.title || "").toLowerCase().includes(lq) || (i.description || "").toLowerCase().includes(lq));
    }
    return list;
  }, [source, cat, q, tab]);

  const embedUrl = playing ? toEmbed(playing.youtube_url) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Grow together</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Learning Hub</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 14 }}>Guided videos and articles for couples.</Body>

        {/* Tabs */}
        <View style={{ flexDirection: "row", backgroundColor: theme.colors.surfaceElevated, padding: 4, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 14 }}>
          {(["videos", "articles"] as const).map((t) => (
            <TouchableOpacity key={t} onPress={() => { setTab(t); setCat("all"); setQ(""); }} testID={`learn-tab-${t}`} style={{ flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 9999, backgroundColor: tab === t ? theme.colors.primary : "transparent" }}>
              <Body style={{ fontWeight: "700", color: tab === t ? "#FFF" : theme.colors.text, textTransform: "capitalize" }}>{t}</Body>
            </TouchableOpacity>
          ))}
        </View>

        {/* Search */}
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, marginBottom: 14 }}>
          <Ionicons name="search" size={16} color={theme.colors.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={tab === "videos" ? "Search videos…" : "Search articles…"}
            placeholderTextColor={theme.colors.textMuted}
            style={{ flex: 1, paddingVertical: 10, marginLeft: 8, color: theme.colors.text }}
            testID="learn-search"
          />
          {q ? (
            <TouchableOpacity onPress={() => setQ("")}><Ionicons name="close-circle" size={16} color={theme.colors.textMuted} /></TouchableOpacity>
          ) : null}
        </View>

        {/* Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 12 }}>
          {cats.map((c) => (
            <TouchableOpacity key={c} onPress={() => setCat(c)} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: cat === c ? theme.colors.primary : "transparent" }}>
              <Body style={{ color: cat === c ? "#FFF" : theme.colors.text, fontSize: 13, textTransform: "capitalize" }}>{c}</Body>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Grid */}
        <View style={{ gap: 14, marginTop: 10 }}>
          {tab === "videos" ? visible.map((p) => (
            <TouchableOpacity key={p.id} onPress={() => { setPlaying(p); setLoadingPlayer(true); }} testID={`playlist-${p.id}`} activeOpacity={0.85} style={{ borderRadius: 18, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
              {p.thumbnail_url ? (
                <View style={{ position: "relative" }}>
                  <Image source={{ uri: p.thumbnail_url }} style={{ width: "100%", height: 180 }} resizeMode="cover" />
                  <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.25)" }} />
                  <View style={{ position: "absolute", top: "50%", left: "50%", marginLeft: -28, marginTop: -28, width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(212,175,55,0.92)", alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="play" size={26} color="#1C1618" />
                  </View>
                </View>
              ) : null}
              <View style={{ padding: 16 }}>
                <Label style={{ textTransform: "uppercase" }}>{p.category}</Label>
                <Body style={{ fontWeight: "700", fontSize: 16, marginTop: 6 }}>{p.title}</Body>
                <Body muted style={{ fontSize: 13, marginTop: 4 }} numberOfLines={2}>{p.description}</Body>
              </View>
            </TouchableOpacity>
          )) : visible.map((a) => (
            <TouchableOpacity key={a.id} onPress={() => setReading(a)} testID={`article-${a.id}`} activeOpacity={0.85} style={{ borderRadius: 18, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
              {a.cover_image_url ? <Image source={{ uri: a.cover_image_url }} style={{ width: "100%", height: 140 }} resizeMode="cover" /> : null}
              <View style={{ padding: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Label style={{ textTransform: "uppercase" }}>{a.category}</Label>
                  <Body muted style={{ fontSize: 11 }}>· {a.read_minutes} min read</Body>
                </View>
                <Body style={{ fontWeight: "700", fontSize: 16, marginTop: 6 }}>{a.title}</Body>
                <Body muted style={{ fontSize: 13, marginTop: 4 }} numberOfLines={2}>{a.excerpt}</Body>
              </View>
            </TouchableOpacity>
          ))}
          {visible.length === 0 ? (
            <Card><Body muted style={{ textAlign: "center" }}>No {tab} found{q ? ` for “${q}”` : ""}.</Body></Card>
          ) : null}
        </View>
      </ScrollView>

      {/* Video player */}
      <Modal visible={!!playing} animationType="slide" onRequestClose={() => setPlaying(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }} edges={["top"]}>
          <View style={{ flexDirection: "row", alignItems: "center", padding: 14, justifyContent: "space-between" }}>
            <TouchableOpacity onPress={() => setPlaying(null)} testID="learn-close" style={{ padding: 6 }}>
              <Ionicons name="chevron-down" size={28} color="#FFF" />
            </TouchableOpacity>
            <View style={{ flex: 1, marginHorizontal: 10 }}>
              <Body style={{ color: "#FFF", fontWeight: "700" }} numberOfLines={1}>{playing?.title}</Body>
              <Body style={{ color: "rgba(255,255,255,0.6)", fontSize: 11, textTransform: "capitalize" }}>{playing?.category}</Body>
            </View>
            <View style={{ width: 40 }} />
          </View>
          <View style={{ flex: 1, justifyContent: "center" }}>
            {embedUrl ? (
              Platform.OS === "web" ? (
                // @ts-ignore
                <iframe src={embedUrl} style={{ width: "100%", aspectRatio: 16/9, border: 0 }} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
              ) : (
                <>
                  {loadingPlayer ? <View style={{ position: "absolute", alignSelf: "center" }}><ActivityIndicator color="#FFF" size="large" /></View> : null}
                  <WebView source={{ uri: embedUrl }} allowsFullscreenVideo allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} javaScriptEnabled domStorageEnabled onLoadEnd={() => setLoadingPlayer(false)} style={{ backgroundColor: "#000" }} />
                </>
              )
            ) : (
              <Body style={{ color: "#FFF", textAlign: "center" }}>Unable to play this content.</Body>
            )}
          </View>
          <View style={{ padding: 18, backgroundColor: "#000" }}>
            <Body style={{ color: "#FFF", fontSize: 13 }} numberOfLines={3}>{playing?.description}</Body>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Article reader */}
      <Modal visible={!!reading} animationType="slide" onRequestClose={() => setReading(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
          <View style={{ flexDirection: "row", alignItems: "center", padding: 14, justifyContent: "space-between" }}>
            <TouchableOpacity onPress={() => setReading(null)} testID="article-close" style={{ padding: 6 }}>
              <Ionicons name="chevron-down" size={28} color={theme.colors.text} />
            </TouchableOpacity>
            <Body muted style={{ fontSize: 11 }}>{reading?.read_minutes} min read</Body>
          </View>
          <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60 }}>
            {reading?.cover_image_url ? <Image source={{ uri: reading.cover_image_url }} style={{ width: "100%", height: 180, borderRadius: 14 }} resizeMode="cover" /> : null}
            <Label style={{ textTransform: "uppercase", marginTop: 16 }}>{reading?.category}</Label>
            <Heading size="xl" style={{ marginTop: 8 }}>{reading?.title}</Heading>
            <Body muted style={{ marginTop: 8, fontStyle: "italic" }}>{reading?.excerpt}</Body>
            <View style={{ height: 16 }} />
            {(reading?.content || "").split("\n").map((line: string, i: number) => (
              <Body key={i} style={{ marginBottom: 8, lineHeight: 22 }}>{line}</Body>
            ))}
            {reading?.tags?.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 20 }}>
                {reading.tags.map((t: string) => (
                  <View key={t} style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 9999, backgroundColor: theme.colors.surfaceElevated, borderWidth: 1, borderColor: theme.colors.border }}>
                    <Body style={{ fontSize: 11 }}>#{t}</Body>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

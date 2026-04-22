import React, { useEffect, useMemo, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Modal, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { useAuth } from "../src/auth";
import { Heading, Body, Label } from "../src/ui";
import api from "../src/api";

// Extract YouTube video or playlist identifier and return an embed URL
function toEmbed(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    // youtu.be/VIDEO_ID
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
  return url; // fallback, may still render if it's an embed-ready URL
}

export default function LearningHub() {
  const { theme } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [cat, setCat] = useState("all");
  const [playing, setPlaying] = useState<any | null>(null);
  const [loadingPlayer, setLoadingPlayer] = useState(false);

  useEffect(() => {
    (async () => { try { const { data } = await api.get("/learning"); setItems(data.playlists || []); } catch {} })();
  }, []);

  const cats = useMemo(() => ["all", ...Array.from(new Set(items.map((i) => i.category)))], [items]);
  const visible = cat === "all" ? items : items.filter((i) => i.category === cat);
  const embedUrl = playing ? toEmbed(playing.youtube_url) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Grow together</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Learning Hub</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>Curated series for couples · watch inside the app.</Body>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 12 }}>
          {cats.map((c) => (
            <TouchableOpacity key={c} onPress={() => setCat(c)} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: cat === c ? theme.colors.primary : "transparent" }}>
              <Body style={{ color: cat === c ? "#FFF" : theme.colors.text, fontSize: 13, textTransform: "capitalize" }}>{c}</Body>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={{ gap: 14, marginTop: 10 }}>
          {visible.map((p) => (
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
                <Body muted style={{ fontSize: 13, marginTop: 4 }}>{p.description}</Body>
                <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10, gap: 4 }}>
                  <Ionicons name="play-circle" size={14} color={theme.colors.primary} />
                  <Body style={{ color: theme.colors.primary, fontSize: 12, fontWeight: "600" }}>Watch in app</Body>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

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
                // @ts-ignore - iframe works on web
                <iframe src={embedUrl} style={{ width: "100%", aspectRatio: 16 / 9, border: 0 }} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
              ) : (
                <>
                  {loadingPlayer ? (
                    <View style={{ position: "absolute", alignSelf: "center" }}>
                      <ActivityIndicator color="#FFF" size="large" />
                    </View>
                  ) : null}
                  <WebView
                    source={{ uri: embedUrl }}
                    allowsFullscreenVideo
                    allowsInlineMediaPlayback
                    mediaPlaybackRequiresUserAction={false}
                    javaScriptEnabled
                    domStorageEnabled
                    onLoadEnd={() => setLoadingPlayer(false)}
                    style={{ backgroundColor: "#000" }}
                  />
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
    </SafeAreaView>
  );
}

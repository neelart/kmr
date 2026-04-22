import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Linking, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Card } from "../src/ui";
import api from "../src/api";

export default function LearningHub() {
  const { theme } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [cat, setCat] = useState("all");

  useEffect(() => {
    (async () => { try { const { data } = await api.get("/learning"); setItems(data.playlists || []); } catch {} })();
  }, []);

  const cats = ["all", ...Array.from(new Set(items.map((i) => i.category)))];
  const visible = cat === "all" ? items : items.filter((i) => i.category === cat);

  const open = (url: string) => {
    if (Platform.OS === "web") window.open(url, "_blank");
    else Linking.openURL(url);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Grow together</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Learning Hub</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 18 }}>Curated playlists for couples.</Body>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 12 }}>
          {cats.map((c) => (
            <TouchableOpacity key={c} onPress={() => setCat(c)} style={{ paddingVertical: 6, paddingHorizontal: 14, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: cat === c ? theme.colors.primary : "transparent" }}>
              <Body style={{ color: cat === c ? "#FFF" : theme.colors.text, fontSize: 13, textTransform: "capitalize" }}>{c}</Body>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={{ gap: 14, marginTop: 10 }}>
          {visible.map((p) => (
            <TouchableOpacity key={p.id} onPress={() => open(p.youtube_url)} testID={`playlist-${p.id}`} activeOpacity={0.85} style={{ borderRadius: 18, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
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
                  <Ionicons name="logo-youtube" size={14} color="#C0392B" />
                  <Body style={{ color: theme.colors.primary, fontSize: 12, fontWeight: "600" }}>Open on YouTube</Body>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

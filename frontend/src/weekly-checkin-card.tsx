import React, { useEffect, useState } from "react";
import { View, Modal, TouchableOpacity, ActivityIndicator, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "./auth";
import { Heading, Body, Label, Button, Card } from "./ui";
import api from "./api";

export const WeeklyCheckinCard: React.FC = () => {
  const { theme } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [checkin, setCheckin] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    let tries = 0;
    const load = async () => {
      try {
        const { data } = await api.get("/ai/weekly-checkin", { timeout: 60000 });
        if (!alive) return;
        if (data.checkin) { setCheckin(data.checkin); setState("ready"); }
        else if (data.generating && tries++ < 4) setTimeout(load, 8000);
        else setState("none");
      } catch { if (alive) setState("none"); }
    };
    load();
    return () => { alive = false; };
  }, []);

  if (state === "none") return null;
  if (state === "loading") {
    return (
      <Card glass testID="checkin-loading" style={{ marginTop: 22, flexDirection: "row", alignItems: "center", gap: 10, padding: 16 }}>
        <ActivityIndicator color={theme.colors.primary} />
        <Body muted style={{ fontSize: 13 }}>Preparing your weekly check-in…</Body>
      </Card>
    );
  }

  const stats = checkin.stats || {};
  return (
    <>
      <Card glass elevated testID="checkin-card" onPress={() => setOpen(true)} style={{ marginTop: 22 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.goldSubtle, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="leaf" size={16} color={theme.colors.success} />
          </View>
          <Label style={{ flex: 1 }}>Weekly check-in · {checkin.week.split("-")[1]}</Label>
          <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
        </View>
        <Body numberOfLines={3} style={{ marginTop: 10, fontSize: 14, lineHeight: 21 }}>{checkin.reflection}</Body>
        <Body style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: theme.colors.primary }}>Read reflection & your private tip →</Body>
      </Card>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(20,10,25,0.45)", justifyContent: "flex-end" }}>
          <View testID="checkin-sheet" style={{ maxHeight: "88%", backgroundColor: theme.colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: Math.max(insets.bottom, 16) }}>
            <View style={{ alignItems: "center", paddingTop: 10 }}><View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.border }} /></View>
            <ScrollView contentContainerStyle={{ padding: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Label style={{ flex: 1 }}>Your week together</Label>
                <TouchableOpacity testID="checkin-close" onPress={() => setOpen(false)} style={{ width: 44, height: 44, alignItems: "flex-end", justifyContent: "center" }}>
                  <Ionicons name="close" size={24} color={theme.colors.text} />
                </TouchableOpacity>
              </View>
              <Heading size="md" style={{ fontStyle: "italic" }}>Weekly check-in 🌿</Heading>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                {[["checkbox", stats.tasks_completed ?? 0, "Tasks"], ["book", stats.notes ?? 0, "Notes"], ["chatbubbles", stats.chat_messages ?? 0, "Messages"]].map(([icon, n, l]) => (
                  <View key={l as string} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center" }}>
                    <Ionicons name={icon as any} size={16} color={theme.colors.primary} />
                    <Heading size="md" style={{ marginTop: 4 }}>{String(n)}</Heading>
                    <Body muted style={{ fontSize: 11 }}>{l}</Body>
                  </View>
                ))}
              </View>
              <Body testID="checkin-reflection" style={{ marginTop: 18, fontSize: 15, lineHeight: 24 }}>{checkin.reflection}</Body>
              {checkin.my_tip ? (
                <View testID="checkin-tip" style={{ marginTop: 18, padding: 16, borderRadius: 18, backgroundColor: theme.colors.goldSubtle }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Ionicons name="lock-closed" size={13} color={theme.colors.primary} />
                    <Label>Just for you</Label>
                  </View>
                  <Body style={{ marginTop: 8, fontSize: 14, lineHeight: 21, color: theme.colors.text }}>{checkin.my_tip}</Body>
                </View>
              ) : null}
              <Button title="Talk it through with your coach" testID="checkin-coach" onPress={() => { setOpen(false); router.push("/coach"); }} style={{ marginTop: 20 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

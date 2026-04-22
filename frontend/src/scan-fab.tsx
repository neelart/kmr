import React, { useState } from "react";
import { View, Modal, TouchableOpacity, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "./auth";
import { Heading, Body } from "./ui";
import api from "./api";

export const ScanFAB: React.FC<{ bottom?: number }> = ({ bottom = 92 }) => {
  const { theme } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const shuffleDigital = async () => {
    setOpen(false);
    try {
      const { data } = await api.get("/decks");
      const unlocked = (data.decks || []).filter((d: any) => d.is_unlocked && d.card_count > 0);
      if (!unlocked.length) {
        router.push("/subscription");
        return;
      }
      const pick = unlocked[Math.floor(Math.random() * unlocked.length)];
      router.push(`/deck/${pick.slug}?shuffle=1` as any);
    } catch {
      router.push("/(tabs)/decks");
    }
  };

  const scanPhysical = () => {
    setOpen(false);
    router.push("/qr-scanner");
  };

  return (
    <>
      <TouchableOpacity
        testID="scan-fab"
        onPress={() => setOpen(true)}
        activeOpacity={0.85}
        style={{
          position: "absolute", right: 20, bottom,
          width: 60, height: 60, borderRadius: 30,
          backgroundColor: theme.colors.primary,
          alignItems: "center", justifyContent: "center",
          borderWidth: 2, borderColor: theme.colors.gold,
          shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 8,
        }}
      >
        <Ionicons name="scan" size={26} color={theme.colors.gold} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(12,8,10,0.55)", justifyContent: "flex-end" }}>
          <Pressable onPress={() => {}} style={{ backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36, borderTopWidth: 1, borderColor: theme.colors.border }}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.border, marginBottom: 16 }} />
            <Heading size="md">Start a card</Heading>
            <Body muted style={{ marginTop: 4, marginBottom: 18 }}>Choose how you want to play.</Body>

            <TouchableOpacity testID="fab-scan-physical" onPress={scanPhysical} style={{ flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 10 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="qr-code" size={20} color={theme.colors.gold} />
              </View>
              <View style={{ marginLeft: 14, flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>Scan physical card</Body>
                <Body muted style={{ fontSize: 12 }}>Use your camera on a Kamoraa card.</Body>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity testID="fab-shuffle-digital" onPress={shuffleDigital} style={{ flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.gold, backgroundColor: theme.colors.goldSubtle }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.gold, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="shuffle" size={20} color={theme.colors.primary} />
              </View>
              <View style={{ marginLeft: 14, flex: 1 }}>
                <Body style={{ fontWeight: "700", color: theme.colors.primary }}>Shuffle digital card</Body>
                <Body style={{ fontSize: 12, color: theme.colors.primary, opacity: 0.8 }}>Pick a random unlocked deck.</Body>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

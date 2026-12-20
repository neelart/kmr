import React from "react";
import { View, Modal, TouchableOpacity } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth";
import { Heading, Body } from "../ui";

export type Challenge = { title: string; text: string; note?: string };

export const INTENSITY_META: Record<string, { label: string; emoji: string; blurb: string }> = {
  sweet: { label: "Sweet", emoji: "🌸", blurb: "Tender, warm and cosy" },
  flirty: { label: "Flirty", emoji: "😘", blurb: "Playful sparks and teasing" },
  spicy: { label: "Spicy", emoji: "🔥", blurb: "Bold, passionate, still tasteful" },
};

export const ChallengeModal: React.FC<{ challenge: Challenge | null; player: string; color: string; intensity: string; onClose: (done: boolean) => void }> = ({ challenge, player, color, intensity, onClose }) => {
  const { theme } = useAuth();
  const meta = INTENSITY_META[intensity] || INTENSITY_META.sweet;
  return (
    <Modal visible={!!challenge} transparent animationType="fade" onRequestClose={() => onClose(false)}>
      <View style={{ flex: 1, backgroundColor: "rgba(20,10,25,0.55)", justifyContent: "center", padding: 24 }}>
        {challenge ? (
          <View testID="challenge-modal" style={{ borderRadius: 28, overflow: "hidden", backgroundColor: theme.colors.surface, maxWidth: 420, width: "100%", alignSelf: "center" }}>
            <LinearGradient colors={theme.gradients.primary as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 22 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Body style={{ color: "#FFF", fontSize: 11, letterSpacing: 2, fontWeight: "700", textTransform: "uppercase" }}>{challenge.title}</Body>
                <Body style={{ color: "#FFF", fontSize: 12, fontWeight: "700" }}>{meta.emoji} {meta.label}</Body>
              </View>
              {challenge.note ? <Body testID="challenge-note" style={{ color: "#FFF", fontWeight: "700", marginTop: 10, fontSize: 15 }}>{challenge.note}</Body> : null}
            </LinearGradient>
            <View style={{ padding: 22 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
                <Body style={{ fontWeight: "700", color: theme.colors.textMuted, fontSize: 13 }}>Challenge for {player}</Body>
              </View>
              <Heading size="md" testID="challenge-text" style={{ marginTop: 10, fontStyle: "italic", lineHeight: 30 }}>{challenge.text}</Heading>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 22 }}>
                <TouchableOpacity testID="challenge-skip" onPress={() => onClose(false)} style={{ flex: 1, minHeight: 48, borderRadius: 9999, borderWidth: 1.5, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
                  <Body style={{ fontWeight: "700", color: theme.colors.textMuted }}>Skip</Body>
                </TouchableOpacity>
                <TouchableOpacity testID="challenge-done" onPress={() => onClose(true)} style={{ flex: 1.4, minHeight: 48, borderRadius: 9999, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
                  <Ionicons name="heart" size={16} color="#FFF" />
                  <Body style={{ fontWeight: "700", color: "#FFF" }}>Done</Body>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
};

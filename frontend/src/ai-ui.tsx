import React from "react";
import { View, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "./auth";
import { Body, Button, Card } from "./ui";

export const CoachAvatar: React.FC<{ size?: number }> = ({ size = 36 }) => {
  const { theme } = useAuth();
  return (
    <LinearGradient colors={theme.gradients.primary as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name="sparkles" size={size * 0.48} color="#FFF" />
    </LinearGradient>
  );
};

export const QuotaPill: React.FC<{ status: any; testID?: string }> = ({ status, testID }) => {
  const { theme } = useAuth();
  if (!status) return null;
  const label = status.unlimited ? "Unlimited · Premium" : `${status.remaining} of ${status.limit} free today`;
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9999, backgroundColor: theme.colors.goldSubtle }}>
      <Ionicons name={status.unlimited ? "infinite" : "flash"} size={12} color={theme.colors.primary} />
      <Body style={{ fontSize: 11, fontWeight: "700", color: theme.colors.primary }}>{label}</Body>
    </View>
  );
};

export const UpgradeCard: React.FC<{ message: string }> = ({ message }) => {
  const { theme } = useAuth();
  const router = useRouter();
  return (
    <Card testID="ai-upgrade-card" style={{ marginTop: 12, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }}>
      <Body style={{ fontWeight: "700", color: theme.colors.text }}>Daily limit reached</Body>
      <Body muted style={{ marginTop: 4, fontSize: 13 }}>{message}</Body>
      <Button title="Upgrade to Premium" onPress={() => router.push("/subscription")} style={{ marginTop: 12 }} testID="ai-upgrade-btn" />
    </Card>
  );
};

export const Chip: React.FC<{ label: string; active: boolean; onPress: () => void; testID?: string }> = ({ label, active, onPress, testID }) => {
  const { theme } = useAuth();
  return (
    <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.85}
      style={{ paddingVertical: 9, paddingHorizontal: 14, minHeight: 38, borderRadius: 9999, borderWidth: 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primary : theme.colors.surface }}>
      <Body style={{ fontSize: 13, fontWeight: "600", color: active ? "#FFF" : theme.colors.text, textTransform: "capitalize" }}>{label}</Body>
    </TouchableOpacity>
  );
};

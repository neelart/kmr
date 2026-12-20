import React, { useRef, useState } from "react";
import { View, TouchableOpacity, Animated, Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { useAuth } from "../auth";
import { Body } from "../ui";

const DOTS: Record<number, [number, number][]> = {
  1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
};

export const haptic = (kind: "light" | "success" = "light") => {
  if (Platform.OS === "web") return;
  if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const DiceFace: React.FC<{ value: number; size?: number; color: string }> = ({ value, size = 64, color }) => {
  const dot = size * 0.17;
  const pad = size * 0.16;
  const step = (size - pad * 2 - dot) / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: color }}>
      {DOTS[value].map(([r, c], i) => (
        <View key={i} style={{ position: "absolute", width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color, top: pad + r * step, left: pad + c * step }} />
      ))}
    </View>
  );
};

export function useDice() {
  const [face, setFace] = useState(1);
  const [rolling, setRolling] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;
  const roll = () => new Promise<number>((resolve) => {
    setRolling(true);
    haptic();
    spin.setValue(0);
    Animated.timing(spin, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== "web" }).start();
    let n = 0;
    const t = setInterval(() => {
      setFace(1 + Math.floor(Math.random() * 6));
      if (++n >= 8) {
        clearInterval(t);
        const v = 1 + Math.floor(Math.random() * 6);
        setFace(v); setRolling(false); resolve(v);
      }
    }, 75);
  });
  return { face, rolling, roll, spin };
}

export const DiceButton: React.FC<{ dice: ReturnType<typeof useDice>; onPress: () => void; disabled?: boolean; color: string; hint: string }> = ({ dice, onPress, disabled, color, hint }) => {
  const { theme } = useAuth();
  const rotate = dice.spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <TouchableOpacity testID="game-roll" onPress={onPress} disabled={disabled} activeOpacity={0.85} style={{ alignItems: "center", opacity: disabled ? 0.55 : 1 }}>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <DiceFace value={dice.face} size={68} color={color} />
      </Animated.View>
      <Body style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: theme.colors.textMuted }}>{hint}</Body>
    </TouchableOpacity>
  );
};

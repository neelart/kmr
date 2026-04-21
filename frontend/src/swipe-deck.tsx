import React, { useRef, useState } from "react";
import { View, Dimensions, StyleSheet, Animated, PanResponder, TouchableWithoutFeedback } from "react-native";
import { Heading, Body, Label } from "./ui";
import { useAuth } from "./auth";

const { width: SCREEN_W } = Dimensions.get("window");
const CARD_W = Math.min(SCREEN_W - 48, 420);
const SWIPE_THRESHOLD = CARD_W * 0.25;

export type SwipeItem = { id: string; category?: string; text: string };

type Props = {
  items: SwipeItem[];
  onSwipe: (item: SwipeItem, direction: "left" | "right") => void;
  onTap?: (item: SwipeItem) => void;
  emptyText?: string;
};

export default function SwipeDeck({ items, onSwipe, onTap, emptyText = "That's all for today." }: Props) {
  const { theme } = useAuth();
  const [idx, setIdx] = useState(0);
  const position = useRef(new Animated.ValueXY()).current;
  const topOpacity = useRef(new Animated.Value(1)).current;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onPanResponderMove: (_e, g) => position.setValue({ x: g.dx, y: g.dy * 0.4 }),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > SWIPE_THRESHOLD) return complete("right");
        if (g.dx < -SWIPE_THRESHOLD) return complete("left");
        Animated.spring(position, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: true }).start();
      },
    })
  ).current;

  const complete = (dir: "left" | "right") => {
    const item = items[idx];
    if (!item) return;
    Animated.parallel([
      Animated.timing(position, { toValue: { x: dir === "right" ? SCREEN_W * 1.2 : -SCREEN_W * 1.2, y: 40 }, duration: 260, useNativeDriver: true }),
      Animated.timing(topOpacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => {
      onSwipe(item, dir);
      position.setValue({ x: 0, y: 0 });
      topOpacity.setValue(1);
      setIdx((i) => i + 1);
    });
  };

  const rotate = position.x.interpolate({ inputRange: [-SCREEN_W, 0, SCREEN_W], outputRange: ["-10deg", "0deg", "10deg"] });
  const saveOpacity = position.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: "clamp" });
  const skipOpacity = position.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1, 0], extrapolate: "clamp" });

  const top = items[idx];
  const next = items[idx + 1];

  if (!top) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }]}>
        <Body muted style={{ textAlign: "center" }}>{emptyText}</Body>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      {next ? (
        <View style={[styles.card, styles.behind, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }]}>
          <Label style={{ color: theme.colors.primary }}>{(next.category || "").toUpperCase()}</Label>
          <Heading size="md" style={{ marginTop: 12, fontStyle: "italic", color: theme.colors.text }}>{next.text}</Heading>
        </View>
      ) : null}

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.primary,
            borderColor: theme.colors.primary,
            shadowColor: "#000",
            transform: [{ translateX: position.x }, { translateY: position.y }, { rotate }],
            opacity: topOpacity,
          },
        ]}
      >
        <TouchableWithoutFeedback onPress={() => onTap?.(top)}>
          <View style={{ flex: 1, justifyContent: "space-between" }}>
            <View>
              <Label style={{ color: theme.colors.gold }}>{(top.category || "idea").toUpperCase()}</Label>
              <Heading size="lg" style={{ marginTop: 16, color: "#FFFFFF", lineHeight: 34, fontStyle: "italic" }}>
                {top.text}
              </Heading>
            </View>
            <Body style={{ color: theme.colors.goldSubtle, fontSize: 12, letterSpacing: 2, textTransform: "uppercase" }}>
              ← Skip   ·   Save →
            </Body>
          </View>
        </TouchableWithoutFeedback>

        <Animated.View pointerEvents="none" style={[styles.stamp, { borderColor: theme.colors.gold, opacity: saveOpacity, top: 28, right: 28, transform: [{ rotate: "-14deg" }] }]}>
          <Body style={{ color: theme.colors.gold, fontWeight: "800", letterSpacing: 3 }}>SAVE</Body>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, { borderColor: "#FFFFFF", opacity: skipOpacity, top: 28, left: 28, transform: [{ rotate: "14deg" }] }]}>
          <Body style={{ color: "#FFFFFF", fontWeight: "800", letterSpacing: 3 }}>SKIP</Body>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { height: 360, alignItems: "center", justifyContent: "center" },
  card: {
    position: "absolute", width: CARD_W, height: 340, borderRadius: 24, padding: 26, borderWidth: 1,
    shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 6,
  },
  behind: { transform: [{ scale: 0.94 }, { translateY: 12 }], opacity: 0.6 },
  empty: { width: CARD_W, height: 200, borderRadius: 24, borderWidth: 1, padding: 26, alignSelf: "center", alignItems: "center", justifyContent: "center" },
  stamp: { position: "absolute", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, borderWidth: 2 },
});

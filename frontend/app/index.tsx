import React, { useEffect } from "react";
import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/auth";
import { palette } from "../src/theme";

export default function Splash() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user === undefined) return;
    const t = setTimeout(() => {
      if (!user) router.replace("/auth/login");
      else if (user.role === "admin") router.replace("/admin/dashboard");
      else if (!user.couple_id) router.replace("/auth/link-partner");
      else router.replace("/(tabs)");
    }, 700);
    return () => clearTimeout(t);
  }, [user, router]);

  return (
    <View style={styles.c} testID="splash-screen">
      <Text style={styles.brand}>Kamoraa</Text>
      <Text style={styles.tag}>Guided intimacy for two</Text>
      <ActivityIndicator color={palette.gold} style={{ marginTop: 40 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: palette.primary, alignItems: "center", justifyContent: "center" },
  brand: { color: palette.gold, fontSize: 56, fontFamily: "Georgia", fontWeight: "600", letterSpacing: 2 },
  tag: { color: palette.goldSubtle, fontSize: 14, marginTop: 8, letterSpacing: 3, textTransform: "uppercase" },
});

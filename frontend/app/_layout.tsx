import React, { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "../src/auth";
import { CartProvider } from "../src/cart";
import { View, Text, ActivityIndicator, Platform } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
// Import the font asset directly so Metro bundles it as an asset
// and the file is available on native (Expo Go, dev, prod).
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";

// Keep the native splash visible while we load fonts.
SplashScreen.preventAutoHideAsync().catch(() => {});

function Inner() {
  const { theme } = useAuth();
  // On web preview at desktop widths, keep the app phone-sized in a centered card
  // so it feels like a mobile app, not a stretched website.
  const [isWide, setIsWide] = React.useState<boolean>(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return false;
    return window.innerWidth > 780;
  });
  React.useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onResize = () => setIsWide(window.innerWidth > 780);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const inner = (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, animation: "fade", contentStyle: { backgroundColor: theme.colors.bg } }} />
    </View>
  );

  if (Platform.OS === "web" && isWide) {
    return (
      <View style={{ flex: 1, backgroundColor: "#F5EEF6", alignItems: "center", justifyContent: "center" }}>
        {/* Ambient gradient backdrop for the web preview */}
        <LinearGradient
          colors={["#FFE9F1", "#EEE1FF", "#FFE5D2"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{ width: 420, height: "94%", maxHeight: 900, borderRadius: 40, overflow: "hidden", backgroundColor: theme.colors.bg, borderWidth: 1, borderColor: "rgba(0,0,0,0.06)",
          // @ts-ignore boxShadow works on web
          boxShadow: "0 30px 80px rgba(139,92,246,0.25), 0 10px 30px rgba(226,75,143,0.15)"
        }}>
          {inner}
        </View>
      </View>
    );
  }
  return inner;
}

function KamoraaSplash() {
  return (
    <LinearGradient
      colors={["#FF7EB3", "#8B5CF6", "#FFA46B"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ color: "#FFF", fontSize: 44, fontWeight: "700", fontStyle: "italic", letterSpacing: -1 }}>Kamoraa</Text>
      <Text style={{ color: "rgba(255,255,255,0.85)", marginTop: 8, letterSpacing: 4, textTransform: "uppercase", fontSize: 11, fontWeight: "600" }}>Guided Intimacy</Text>
      <ActivityIndicator color="#FFF" style={{ marginTop: 32 }} />
    </LinearGradient>
  );
}

export default function RootLayout() {
  // Preload Ionicons font (and any other icon set we actively use).
  // This is what fixes the "ExpoFontLoader.loadAsync rejected — ionicons is empty" error
  // on Expo Go: the font map must be resolved via require() at bundle time.
  const [fontsLoaded, fontsError] = useFonts({
    // The `.font` static on each icon component contains the correct { fontName: require(...) }
    ...Ionicons.font,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontsError) {
      // Hide the native splash and reveal the app
      SplashScreen.hideAsync().catch(() => {});
      // Small delay so the splash gradient blends out smoothly
      const t = setTimeout(() => setReady(true), 150);
      return () => clearTimeout(t);
    }
  }, [fontsLoaded, fontsError]);

  // On web the icon font is embedded via CSS by @expo/vector-icons so we can render immediately.
  if (Platform.OS !== "web" && !ready) {
    return <KamoraaSplash />;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CartProvider>
          <Inner />
        </CartProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

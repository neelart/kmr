import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { useCart } from "../../src/cart";
import { View, Text } from "react-native";

export default function TabsLayout() {
  const { theme } = useAuth();
  const { count } = useCart();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 10, letterSpacing: 1, textTransform: "uppercase", fontWeight: "600" },
        tabBarIcon: ({ color, size }) => {
          const icons: Record<string, any> = {
            index: "heart", decks: "albums", games: "game-controller", store: "bag", profile: "person-circle",
          };
          const name = icons[route.name] || "ellipse";
          if (route.name === "store" && count > 0) {
            return (
              <View>
                <Ionicons name={name} size={22} color={color} />
                <View style={{ position: "absolute", top: -4, right: -6, backgroundColor: theme.colors.gold, minWidth: 14, height: 14, borderRadius: 7, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 9, fontWeight: "800", color: "#1C1618" }}>{count}</Text>
                </View>
              </View>
            );
          }
          return <Ionicons name={name} size={22} color={color} />;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="decks" options={{ title: "Decks" }} />
      <Tabs.Screen name="store" options={{ title: "Store" }} />
      <Tabs.Screen name="games" options={{ title: "Games" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}

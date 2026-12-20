import React from "react";
import { View, ScrollView, TouchableOpacity, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "./auth";
import { Body, Label } from "./ui";

const NAV = [
  { path: "/admin/dashboard", label: "Dashboard", icon: "speedometer" },
  { path: "/admin/decks", label: "Decks", icon: "albums" },
  { path: "/admin/cards", label: "Cards", icon: "card" },
  { path: "/admin/tasks", label: "Love tasks", icon: "heart" },
  { path: "/admin/task-kits", label: "Task kits", icon: "gift" },
  { path: "/admin/learning", label: "Learning", icon: "school" },
  { path: "/admin/articles", label: "Articles", icon: "document-text" },
  { path: "/admin/users", label: "Users", icon: "people" },
  { path: "/admin/couples", label: "Couples", icon: "heart" },
  { path: "/admin/codes", label: "Unlock codes", icon: "key" },
  { path: "/admin/subscriptions", label: "Subscriptions", icon: "pricetags" },
  { path: "/admin/products", label: "Products", icon: "bag" },
  { path: "/admin/coupons", label: "Coupons", icon: "pricetag" },
  { path: "/admin/orders", label: "Orders", icon: "cube" },
  { path: "/admin/themes", label: "Themes", icon: "color-palette" },
  { path: "/admin/game-challenges", label: "Game challenges", icon: "dice" },
  { path: "/admin/ai-settings", label: "AI settings", icon: "sparkles" },
  { path: "/admin/settings", label: "Settings", icon: "settings" },
];

export default function AdminShell({ children, title, testID }: { children: React.ReactNode; title?: string; testID?: string }) {
  const { theme, user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isWide = Platform.OS === "web";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <View style={{ flex: 1, flexDirection: isWide ? "row" : "column" }}>
        <View
          style={{
            width: isWide ? 240 : "100%",
            borderRightWidth: isWide ? 1 : 0,
            borderBottomWidth: isWide ? 0 : 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
            padding: 16,
          }}
        >
          <Label style={{ color: theme.colors.gold }}>Kamoraa</Label>
          <Body style={{ fontWeight: "700", marginTop: 4, fontSize: 18 }}>Admin</Body>
          <View style={{ marginTop: 18, flexDirection: isWide ? "column" : "row", flexWrap: isWide ? "nowrap" : "wrap", gap: 6 }}>
            {NAV.map((n) => {
              const active = pathname === n.path;
              return (
                <TouchableOpacity
                  key={n.path}
                  onPress={() => router.replace(n.path as any)}
                  testID={`nav-${n.label.toLowerCase().replace(/\s+/g, "-")}`}
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderRadius: 9,
                    backgroundColor: active ? theme.colors.primary : "transparent",
                    flexDirection: "row",
                    alignItems: "center",
                  }}
                >
                  <Ionicons name={n.icon as any} size={16} color={active ? "#FFF" : theme.colors.text} />
                  <Body style={{ color: active ? "#FFF" : theme.colors.text, marginLeft: 10, fontSize: 14 }}>{n.label}</Body>
                </TouchableOpacity>
              );
            })}
          </View>
          {isWide ? (
            <View style={{ marginTop: 24, paddingTop: 18, borderTopWidth: 1, borderColor: theme.colors.border }}>
              <Body muted style={{ fontSize: 12 }}>{user?.email}</Body>
              <TouchableOpacity onPress={async () => { await logout(); router.replace("/admin/login"); }} style={{ marginTop: 10 }} testID="admin-logout">
                <Body style={{ color: theme.colors.error, fontSize: 13 }}>Sign out →</Body>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, maxWidth: 1100, width: "100%", alignSelf: "center" }} testID={testID}>
          {title ? <Label>{title}</Label> : null}
          {children}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

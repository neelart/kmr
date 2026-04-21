import React, { useCallback, useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card, Divider } from "../../src/ui";
import api from "../../src/api";

export default function ProfileTab() {
  const { user, theme, logout, themeKey, availableThemes, setThemeKey, refreshUser } = useAuth();
  const router = useRouter();
  const [partner, setPartner] = useState<any>(null);
  const [prefs, setPrefs] = useState({ fav_food: "", fav_color: "", comfort_zones: "", important_dates: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/couples/me");
      setPartner(data.partner);
    } catch {}
    if (user?.preferences) {
      setPrefs({
        fav_food: user.preferences.fav_food || "",
        fav_color: user.preferences.fav_color || "",
        comfort_zones: (user.preferences.comfort_zones || []).join(", "),
        important_dates: (user.preferences.important_dates || []).map((d: any) => typeof d === "string" ? d : `${d.label}: ${d.date}`).join(", "),
      });
    }
  }, [user]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const savePrefs = async () => {
    setSaving(true);
    try {
      await api.patch("/auth/me", {
        preferences: {
          fav_food: prefs.fav_food,
          fav_color: prefs.fav_color,
          comfort_zones: prefs.comfort_zones.split(",").map((s) => s.trim()).filter(Boolean),
          important_dates: prefs.important_dates.split(",").map((s) => {
            const [label, date] = s.split(":").map((x) => x.trim());
            return { label: label || s, date: date || "" };
          }).filter((d) => d.label),
        },
      });
      await refreshUser();
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } finally { setSaving(false); }
  };

  const inputStyle = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <Label>Profile</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>{user?.name || "You"}</Heading>
        <Body muted style={{ marginTop: 4 }}>{user?.email}</Body>

        <Card style={{ marginTop: 22 }}>
          <Label>Linked partner</Label>
          {partner ? (
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Body style={{ color: "#FFF", fontWeight: "700" }}>{partner.name?.[0]?.toUpperCase() || "P"}</Body>
              </View>
              <View style={{ marginLeft: 12 }}>
                <Body>{partner.name}</Body>
                <Body muted style={{ fontSize: 12 }}>{partner.role === "partner_a" ? "Partner A" : "Partner B"}</Body>
              </View>
            </View>
          ) : (
            <>
              <Body muted style={{ marginTop: 8 }}>Not linked yet. Invite your partner to unlock the dual experience.</Body>
              <View style={{ height: 10 }} />
              <Button title="Link now" variant="outline" onPress={() => router.push("/auth/link-partner")} testID="profile-link" />
            </>
          )}
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Label>Subscription</Label>
          <Heading size="md" style={{ marginTop: 8, textTransform: "capitalize" }}>{user?.subscription_tier}</Heading>
          <Body muted style={{ marginTop: 4 }}>
            {user?.subscription_tier === "free" ? "Limited to 5 cards/day" : "Unlimited access"}
          </Body>
          <View style={{ height: 10 }} />
          <Button title={user?.subscription_tier === "free" ? "Upgrade" : "Manage plans"} onPress={() => router.push("/subscription")} testID="profile-subscribe" />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Label>Memory preferences</Label>
          <Body muted style={{ marginTop: 4, marginBottom: 10, fontSize: 13 }}>These help us tailor suggestions.</Body>
          <TextInput testID="pref-food" value={prefs.fav_food} onChangeText={(t) => setPrefs({ ...prefs, fav_food: t })} placeholder="Favourite food" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput testID="pref-color" value={prefs.fav_color} onChangeText={(t) => setPrefs({ ...prefs, fav_color: t })} placeholder="Favourite color" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <TextInput testID="pref-comfort" value={prefs.comfort_zones} onChangeText={(t) => setPrefs({ ...prefs, comfort_zones: t })} placeholder="Comfort zones (comma separated)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} multiline />
          <TextInput testID="pref-dates" value={prefs.important_dates} onChangeText={(t) => setPrefs({ ...prefs, important_dates: t })} placeholder="Important dates (e.g., Anniversary: Oct 12)" placeholderTextColor={theme.colors.textMuted} style={inputStyle} multiline />
          <Button title={saved ? "Saved ✓" : "Save"} onPress={savePrefs} loading={saving} testID="pref-save" />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Label>Appearance</Label>
          <Body muted style={{ marginTop: 4, marginBottom: 10, fontSize: 12 }}>Choose a palette that suits your mood.</Body>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(["light_premium", "dark_elegant", "romantic", "minimal"] as const).filter((t) => availableThemes.includes(t)).map((t) => {
              const labels: Record<string, string> = {
                light_premium: "Light Premium", dark_elegant: "Dark Elegant", romantic: "Romantic", minimal: "Minimal",
              };
              const active = themeKey === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => setThemeKey(t)}
                  testID={`theme-${t}`}
                  style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 9999, borderWidth: 1.5, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primary : "transparent" }}
                >
                  <Body style={{ color: active ? "#FFF" : theme.colors.text, fontSize: 12, fontWeight: "600" }}>{labels[t]}</Body>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        <Divider />

        <TouchableOpacity onPress={() => router.push("/qr-scanner")} style={{ paddingVertical: 14, flexDirection: "row", alignItems: "center" }} testID="profile-qr">
          <Ionicons name="qr-code" size={20} color={theme.colors.text} />
          <Body style={{ marginLeft: 12 }}>Scan a physical card</Body>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push("/subscription")} style={{ paddingVertical: 14, flexDirection: "row", alignItems: "center" }} testID="profile-plans">
          <Ionicons name="sparkles" size={20} color={theme.colors.gold} />
          <Body style={{ marginLeft: 12 }}>Subscription plans</Body>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={async () => { await logout(); router.replace("/auth/login"); }}
          style={{ paddingVertical: 14, flexDirection: "row", alignItems: "center" }}
          testID="profile-logout"
        >
          <Ionicons name="log-out" size={20} color={theme.colors.error} />
          <Body style={{ marginLeft: 12, color: theme.colors.error }}>Sign out</Body>
        </TouchableOpacity>

        <Body muted style={{ fontSize: 11, marginTop: 24, textAlign: "center" }}>Kamoraa · V01 · Artora Agency Pvt. Ltd.</Body>
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useCallback, useState } from "react";
import { View, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminThemes() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [themes, setThemes] = useState<any[]>([]);
  const [defaultTheme, setDefault] = useState("light_premium");
  const [enabled, setEnabled] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/themes");
      setThemes(data.themes || []);
      setDefault(data.default_theme);
      setEnabled(data.enabled || []);
    } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const toggle = (key: string) => {
    if (enabled.includes(key)) {
      if (key === defaultTheme) return; // cannot disable default
      setEnabled(enabled.filter((k) => k !== key));
    } else {
      setEnabled([...enabled, key]);
    }
  };

  const save = async () => {
    setErr(""); setSaved(false);
    try {
      await api.put("/admin/themes", { default_theme: defaultTheme, enabled });
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setErr(formatApiError(e)); }
  };

  return (
    <AdminShell title="Appearance" testID="admin-themes-page">
      <Heading size="xl">Themes</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 22 }}>Control the default theme and which themes users can pick.</Body>

      <View style={{ gap: 10 }}>
        {themes.map((t) => {
          const isEnabled = enabled.includes(t.key);
          const isDefault = defaultTheme === t.key;
          return (
            <Card key={t.key} testID={`theme-${t.key}`}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Body style={{ fontWeight: "700", fontSize: 16 }}>{t.name}</Body>
                    {isDefault ? <View style={{ backgroundColor: theme.colors.gold, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9999 }}><Body style={{ fontSize: 10, color: "#1C1618", fontWeight: "800" }}>DEFAULT</Body></View> : null}
                  </View>
                  <Body muted style={{ fontSize: 13, marginTop: 4 }}>{t.description}</Body>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Button title={isEnabled ? "Enabled" : "Disabled"} variant={isEnabled ? "primary" : "outline"} onPress={() => toggle(t.key)} />
                  {!isDefault ? <Button title="Set default" variant="ghost" onPress={() => { setDefault(t.key); if (!enabled.includes(t.key)) setEnabled([...enabled, t.key]); }} /> : null}
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      {err ? <Body style={{ color: theme.colors.error, marginTop: 12 }}>{err}</Body> : null}
      <View style={{ height: 16 }} />
      <Button title={saved ? "Saved ✓" : "Save theme settings"} onPress={save} testID="admin-themes-save" />
    </AdminShell>
  );
}

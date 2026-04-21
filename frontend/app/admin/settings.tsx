import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminSettings() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [cfg, setCfg] = useState<any>(null);
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/settings/razorpay");
      setCfg(data);
      setKeyId(data.key_id || "");
      setEnabled(!!data.enabled);
    } catch (e) { setErr(formatApiError(e)); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    setErr(""); setSaved(false);
    try {
      await api.put("/admin/settings/razorpay", {
        key_id: keyId.trim(),
        key_secret: keySecret.trim(),
        enabled,
      });
      setKeySecret("");
      await load();
      setSaved(true);
      setTimeout(() => setSaved(false), 2400);
    } catch (e) { setErr(formatApiError(e)); }
  };

  const inputStyle = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Configuration" testID="admin-settings-page">
      <Heading size="xl">Payment gateways</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 22 }}>Stripe is configured via server env (STRIPE_API_KEY). Razorpay keys can be pasted here.</Body>

      <Card style={{ marginBottom: 14 }}>
        <Label>Stripe</Label>
        <Body muted style={{ marginTop: 6 }}>Active · key sourced from server env.</Body>
        <Body style={{ marginTop: 6, color: theme.colors.success, fontWeight: "600" }}>Enabled by default for international users.</Body>
      </Card>

      <Card>
        <Label>Razorpay (India)</Label>
        <Body muted style={{ marginTop: 6, marginBottom: 12 }}>
          {cfg?.lib_available ? "Razorpay SDK available." : "Razorpay SDK not installed on server."} Paste your test/live keys to enable live orders.
        </Body>
        <Label style={{ marginBottom: 6 }}>Key ID</Label>
        <TextInput
          testID="rzp-key-id"
          value={keyId}
          onChangeText={setKeyId}
          autoCapitalize="none"
          placeholder="rzp_test_xxxxxxxx"
          placeholderTextColor={theme.colors.textMuted}
          style={inputStyle}
        />
        <Label style={{ marginBottom: 6 }}>Key secret {cfg?.key_secret_preview ? `(current: ${cfg.key_secret_preview})` : ""}</Label>
        <TextInput
          testID="rzp-key-secret"
          value={keySecret}
          onChangeText={setKeySecret}
          autoCapitalize="none"
          secureTextEntry
          placeholder="Paste secret to update"
          placeholderTextColor={theme.colors.textMuted}
          style={inputStyle}
        />
        <TouchableOpacity onPress={() => setEnabled((v) => !v)} style={{ flexDirection: "row", alignItems: "center", marginTop: 8, marginBottom: 14 }} testID="rzp-enabled">
          <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: enabled ? theme.colors.primary : theme.colors.border, padding: 2 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: enabled ? "flex-end" : "flex-start" }} />
          </View>
          <Body style={{ marginLeft: 10 }}>{enabled ? "Live · Razorpay will be used for India" : "Disabled · India falls back to local mock"}</Body>
        </TouchableOpacity>
        {err ? <Body style={{ color: theme.colors.error, marginBottom: 10 }}>{err}</Body> : null}
        <Button title={saved ? "Saved ✓" : "Save"} onPress={save} testID="rzp-save" />
      </Card>
    </AdminShell>
  );
}

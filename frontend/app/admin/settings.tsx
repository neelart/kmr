import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card, Divider } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminSettings() {
  const { theme, user } = useAuth();
  const router = useRouter();

  // Razorpay state
  const [cfg, setCfg] = useState<any>(null);
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [rzpEnabled, setRzpEnabled] = useState(false);

  // Stripe state
  const [stripeCfg, setStripeCfg] = useState<any>(null);
  const [stripeKey, setStripeKey] = useState("");
  const [stripeEnabled, setStripeEnabled] = useState(true);

  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.get("/admin/settings/razorpay"), api.get("/admin/settings/stripe")]);
      setCfg(r.data); setKeyId(r.data.key_id || ""); setRzpEnabled(!!r.data.enabled);
      setStripeCfg(s.data); setStripeEnabled(s.data.enabled !== false);
    } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const saveRzp = async () => {
    setErr(""); setSaved("");
    try {
      await api.put("/admin/settings/razorpay", { key_id: keyId.trim(), key_secret: keySecret.trim(), enabled: rzpEnabled });
      setKeySecret(""); await load();
      setSaved("razorpay"); setTimeout(() => setSaved(""), 2000);
    } catch (e) { setErr(formatApiError(e)); }
  };

  const saveStripe = async () => {
    setErr(""); setSaved("");
    try {
      await api.put("/admin/settings/stripe", { api_key: stripeKey.trim(), enabled: stripeEnabled });
      setStripeKey(""); await load();
      setSaved("stripe"); setTimeout(() => setSaved(""), 2000);
    } catch (e) { setErr(formatApiError(e)); }
  };

  const inputStyle = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Configuration" testID="admin-settings-page">
      <Heading size="xl">Payment gateways</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 22 }}>Admin keys override the server env fallback when enabled.</Body>

      {/* Stripe */}
      <Card style={{ marginBottom: 14 }}>
        <Label>Stripe (International)</Label>
        <Body muted style={{ marginTop: 6, marginBottom: 10 }}>
          {stripeCfg?.lib_available ? "Stripe SDK active." : "Stripe SDK unavailable."}{" "}
          {stripeCfg?.env_fallback_present ? "Env fallback present." : "No env fallback set."}
        </Body>
        <Label style={{ marginBottom: 6 }}>API key {stripeCfg?.api_key_preview ? `(current: ${stripeCfg.api_key_preview})` : ""}</Label>
        <TextInput
          testID="stripe-api-key"
          value={stripeKey}
          onChangeText={setStripeKey}
          autoCapitalize="none"
          secureTextEntry
          placeholder="sk_test_xxxxxxxx (leave blank to keep current)"
          placeholderTextColor={theme.colors.textMuted}
          style={inputStyle}
        />
        <TouchableOpacity onPress={() => setStripeEnabled((v) => !v)} style={{ flexDirection: "row", alignItems: "center", marginTop: 4, marginBottom: 14 }} testID="stripe-enabled">
          <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: stripeEnabled ? theme.colors.primary : theme.colors.border, padding: 2 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: stripeEnabled ? "flex-end" : "flex-start" }} />
          </View>
          <Body style={{ marginLeft: 10 }}>{stripeEnabled ? "Admin key active (overrides env)" : "Admin key disabled · using env fallback"}</Body>
        </TouchableOpacity>
        <Button title={saved === "stripe" ? "Saved ✓" : "Save Stripe"} onPress={saveStripe} testID="stripe-save" />
      </Card>

      <Divider />

      {/* Razorpay */}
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
        <TouchableOpacity onPress={() => setRzpEnabled((v) => !v)} style={{ flexDirection: "row", alignItems: "center", marginTop: 8, marginBottom: 14 }} testID="rzp-enabled">
          <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: rzpEnabled ? theme.colors.primary : theme.colors.border, padding: 2 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: rzpEnabled ? "flex-end" : "flex-start" }} />
          </View>
          <Body style={{ marginLeft: 10 }}>{rzpEnabled ? "Live · Razorpay will be used for India" : "Disabled · India falls back to local mock"}</Body>
        </TouchableOpacity>
        {err ? <Body style={{ color: theme.colors.error, marginBottom: 10 }}>{err}</Body> : null}
        <Button title={saved === "razorpay" ? "Saved ✓" : "Save Razorpay"} onPress={saveRzp} testID="rzp-save" />
      </Card>
    </AdminShell>
  );
}

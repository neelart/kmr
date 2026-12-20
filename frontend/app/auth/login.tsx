import React, { useState } from "react";
import { View, TextInput, KeyboardAvoidingView, Platform, TouchableOpacity, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button } from "../../src/ui";
import { formatApiError } from "../../src/api";

export default function Login() {
  const { login, adminLogin, theme } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    setErr("");
    if (!email || !password) { setErr("Please enter email and password"); return; }
    setLoading(true);
    try {
      const u = await login(email.trim().toLowerCase(), password);
      if (!u.couple_id) router.replace("/auth/link-partner");
      else router.replace("/(tabs)");
    } catch (e) {
      const msg = formatApiError(e);
      if (msg === "Use admin login") {
        // Admin used the regular sign-in screen — take them straight to the admin panel
        try { await adminLogin(email.trim().toLowerCase(), password); router.replace("/admin/dashboard" as any); return; }
        catch (e2) { setErr(formatApiError(e2)); return; }
      }
      setErr(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <Label>Welcome back</Label>
          <Heading size="xl" style={{ marginTop: 8 }}>Sign in</Heading>
          <Body muted style={{ marginTop: 6, marginBottom: 28 }}>Continue your connection journey.</Body>

          <Label style={{ marginBottom: 6 }}>Email</Label>
          <TextInput
            testID="login-email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={theme.colors.textMuted}
            style={{ backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginBottom: 16, fontSize: 15 }}
          />
          <Label style={{ marginBottom: 6 }}>Password</Label>
          <TextInput
            testID="login-password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={theme.colors.textMuted}
            style={{ backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginBottom: 12, fontSize: 15 }}
          />
          {err ? <Body style={{ color: theme.colors.error, marginBottom: 12 }} testID="login-error">{err}</Body> : null}
          <Button title="Sign in" onPress={submit} loading={loading} testID="login-submit" />
          <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 20, gap: 6 }}>
            <Body muted>New here?</Body>
            <TouchableOpacity onPress={() => router.push("/auth/signup")} testID="go-signup">
              <Body style={{ color: theme.colors.primary, fontWeight: "600" }}>Create account</Body>
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => router.push("/admin/login")} style={{ alignSelf: "center", marginTop: 24 }} testID="go-admin">
            <Body muted style={{ fontSize: 12 }}>Admin login</Body>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

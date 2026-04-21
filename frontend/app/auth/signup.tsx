import React, { useState } from "react";
import { View, TextInput, KeyboardAvoidingView, Platform, TouchableOpacity, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button } from "../../src/ui";
import { formatApiError } from "../../src/api";

export default function Signup() {
  const { signup, theme } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"partner_a" | "partner_b">("partner_a");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    setErr("");
    if (!name || !email || !password) { setErr("All fields required"); return; }
    if (password.length < 6) { setErr("Password must be 6+ characters"); return; }
    setLoading(true);
    try {
      await signup(name.trim(), email.trim().toLowerCase(), password, role);
      router.replace("/auth/link-partner");
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginBottom: 16, fontSize: 15 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <Label>Begin together</Label>
          <Heading size="xl" style={{ marginTop: 8 }}>Create account</Heading>
          <Body muted style={{ marginTop: 6, marginBottom: 28 }}>Invite your partner after you sign up.</Body>

          <Label style={{ marginBottom: 6 }}>Name</Label>
          <TextInput testID="signup-name" value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <Label style={{ marginBottom: 6 }}>Email</Label>
          <TextInput testID="signup-email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
          <Label style={{ marginBottom: 6 }}>Password</Label>
          <TextInput testID="signup-password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />

          <Label style={{ marginBottom: 8 }}>I am</Label>
          <View style={{ flexDirection: "row", gap: 10, marginBottom: 20 }}>
            {(["partner_a", "partner_b"] as const).map((r) => (
              <TouchableOpacity
                key={r}
                onPress={() => setRole(r)}
                testID={`signup-role-${r}`}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, borderColor: role === r ? theme.colors.primary : theme.colors.border, backgroundColor: role === r ? theme.colors.primary : "transparent", alignItems: "center" }}
              >
                <Body style={{ color: role === r ? "#FFF" : theme.colors.text, fontWeight: "600" }}>
                  {r === "partner_a" ? "Partner A" : "Partner B"}
                </Body>
              </TouchableOpacity>
            ))}
          </View>

          {err ? <Body style={{ color: theme.colors.error, marginBottom: 12 }} testID="signup-error">{err}</Body> : null}
          <Button title="Create account" onPress={submit} loading={loading} testID="signup-submit" />
          <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 20, gap: 6 }}>
            <Body muted>Already have an account?</Body>
            <TouchableOpacity onPress={() => router.replace("/auth/login")} testID="go-login">
              <Body style={{ color: theme.colors.primary, fontWeight: "600" }}>Sign in</Body>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

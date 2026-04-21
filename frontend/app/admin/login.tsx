import React, { useState } from "react";
import { View, TextInput, TouchableOpacity, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import { formatApiError } from "../../src/api";

export default function AdminLogin() {
  const { theme, adminLogin } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("Admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    setErr("");
    setLoading(true);
    try {
      await adminLogin(username.trim(), password);
      router.replace("/admin/dashboard");
    } catch (e) { setErr(formatApiError(e)); }
    finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 32, flexGrow: 1, justifyContent: "center", alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 420 }}>
          <Label style={{ color: theme.colors.gold }}>Kamoraa</Label>
          <Heading size="xl" style={{ marginTop: 6 }}>Admin Panel</Heading>
          <Body muted style={{ marginTop: 8, marginBottom: 24 }}>Content, users, decks, codes.</Body>
          <Card>
            <Label style={{ marginBottom: 6 }}>Username</Label>
            <TextInput
              testID="admin-username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholderTextColor={theme.colors.textMuted}
              style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 12, fontSize: 15 }}
            />
            <Label style={{ marginBottom: 6 }}>Password</Label>
            <TextInput
              testID="admin-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholderTextColor={theme.colors.textMuted}
              style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 14, fontSize: 15 }}
            />
            {err ? <Body style={{ color: theme.colors.error, marginBottom: 10 }} testID="admin-error">{err}</Body> : null}
            <Button title="Sign in" onPress={submit} loading={loading} testID="admin-submit" />
          </Card>
          <TouchableOpacity onPress={() => router.replace("/auth/login")} style={{ alignSelf: "center", marginTop: 18 }}>
            <Body muted style={{ fontSize: 12 }}>← Back to app login</Body>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

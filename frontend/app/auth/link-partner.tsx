import React, { useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card, Divider } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function LinkPartner() {
  const { theme, refreshUser, logout, user } = useAuth();
  const router = useRouter();
  const [myCode, setMyCode] = useState<string>("");
  const [enterCode, setEnterCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [loadingCode, setLoadingCode] = useState(false);

  useEffect(() => {
    if (user?.couple_id) {
      // already linked? check couple
      (async () => {
        try {
          const { data } = await api.get("/couples/me");
          if (data?.partner) router.replace("/(tabs)");
        } catch {}
      })();
    }
  }, [user, router]);

  const generate = async () => {
    setErr("");
    setLoadingCode(true);
    try {
      const { data } = await api.post("/couples/invite");
      setMyCode(data.invite_code);
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setLoadingCode(false);
    }
  };

  const join = async () => {
    setErr("");
    if (!enterCode.trim()) { setErr("Please enter your partner's code"); return; }
    setLoading(true);
    try {
      await api.post("/couples/link", { invite_code: enterCode.trim().toUpperCase() });
      await refreshUser();
      router.replace("/(tabs)");
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const skip = async () => {
    // Allow skip — user explores solo until linking
    router.replace("/(tabs)");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <Label>Step two</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Invite your partner</Heading>
        <Body muted style={{ marginTop: 8, marginBottom: 24 }}>Generate a code for them, or enter the code they sent you.</Body>

        <Card>
          <Label>Your invite code</Label>
          {myCode ? (
            <Heading size="lg" style={{ marginTop: 10, color: theme.colors.primary, letterSpacing: 6 }} testID="invite-code">{myCode}</Heading>
          ) : (
            <Body muted style={{ marginTop: 10 }}>Generate a code, then share it with your partner.</Body>
          )}
          <View style={{ height: 12 }} />
          <Button title={myCode ? "Regenerate code" : "Generate my code"} onPress={generate} variant={myCode ? "outline" : "primary"} loading={loadingCode} testID="gen-invite" />
        </Card>

        <Divider />

        <Card>
          <Label>Enter partner&apos;s code</Label>
          <TextInput
            testID="enter-code"
            value={enterCode}
            onChangeText={(t) => setEnterCode(t.toUpperCase())}
            autoCapitalize="characters"
            placeholder="e.g. 4K9XP2"
            placeholderTextColor={theme.colors.textMuted}
            style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginTop: 10, marginBottom: 12, fontSize: 18, letterSpacing: 4, textAlign: "center", fontWeight: "600" }}
          />
          <Button title="Link with partner" onPress={join} loading={loading} testID="link-partner-submit" />
        </Card>

        {err ? <Body style={{ color: theme.colors.error, marginTop: 12 }} testID="link-error">{err}</Body> : null}

        <TouchableOpacity onPress={skip} style={{ alignSelf: "center", marginTop: 28 }} testID="skip-link">
          <Body muted>Skip for now</Body>
        </TouchableOpacity>
        <TouchableOpacity onPress={logout} style={{ alignSelf: "center", marginTop: 12 }} testID="logout-here">
          <Body muted style={{ fontSize: 12 }}>Sign out</Body>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

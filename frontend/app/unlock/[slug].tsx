import React, { useState } from "react";
import { View, ScrollView, TextInput, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card, Divider } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function Unlock() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { theme, refreshUser } = useAuth();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const redeem = async () => {
    setErr(""); setLoading(true);
    try {
      await api.post("/unlock/redeem", { code: code.trim() });
      await refreshUser();
      setDone(true);
      setTimeout(() => router.replace(`/deck/${slug}` as any), 900);
    } catch (e) { setErr(formatApiError(e)); }
    finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Locked</Label>
        <Heading size="xl" style={{ marginTop: 6, textTransform: "capitalize" }}>Unlock {slug}</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 20 }}>Enter your physical deck code, or unlock digitally.</Body>

        <Card>
          <Label>Deck code</Label>
          <TextInput
            testID="unlock-code-input"
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            autoCapitalize="characters"
            placeholder="Enter 8-character code"
            placeholderTextColor={theme.colors.textMuted}
            style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginVertical: 12, fontSize: 18, letterSpacing: 3, textAlign: "center", fontWeight: "600" }}
          />
          <Button title={done ? "Unlocked ✓" : "Redeem code"} onPress={redeem} loading={loading} disabled={!code.trim() || done} testID="unlock-redeem" />
          {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="unlock-error">{err}</Body> : null}
        </Card>

        <Divider />

        <Card style={{ backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }}>
          <Label style={{ color: theme.colors.primary }}>Digital unlock</Label>
          <Heading size="md" style={{ marginTop: 6, color: "#1C1618" }}>Get instant access</Heading>
          <Body style={{ marginTop: 6, color: "#1C1618" }}>Includes a <Body style={{ fontWeight: "700" }}>15% saving</Body> compared to buying packs separately.</Body>
          <View style={{ height: 12 }} />
          <Button title="View plans" variant="gold" onPress={() => router.push("/subscription")} testID="unlock-see-plans" />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Label>How physical codes work</Label>
          <Body muted style={{ marginTop: 6 }}>Purchase a Kamoraa physical deck. Inside you'll find a unique 8-character code that unlocks the matching digital deck forever.</Body>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

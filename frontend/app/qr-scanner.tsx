import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, TextInput, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function QRScanner() {
  const { theme } = useAuth();
  const router = useRouter();
  const [manualCode, setManualCode] = useState("");
  const [err, setErr] = useState("");
  const [card, setCard] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [CamComp, setCamComp] = useState<any>(null);

  useEffect(() => {
    // Load expo-camera only on native to avoid web issues
    if (Platform.OS === "web") { setHasCamera(false); return; }
    (async () => {
      try {
        const mod = await import("expo-camera");
        const { status } = await mod.Camera.requestCameraPermissionsAsync();
        setHasCamera(status === "granted");
        setCamComp(() => mod.CameraView);
      } catch {
        setHasCamera(false);
      }
    })();
  }, []);

  const resolveCode = async (code: string) => {
    setErr("");
    setLoading(true);
    try {
      const { data } = await api.get(`/cards/qr/${encodeURIComponent(code)}`);
      setCard(data.card);
    } catch (e) { setErr(formatApiError(e)); }
    finally { setLoading(false); }
  };

  const onBarCodeScanned = ({ data }: any) => {
    if (card || loading) return;
    resolveCode(data);
  };

  if (card) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <TouchableOpacity onPress={() => { setCard(null); setManualCode(""); }} testID="qr-scan-again">
            <Body style={{ color: theme.colors.primary }}>← Scan another</Body>
          </TouchableOpacity>
          <Label style={{ marginTop: 18 }}>{card.deck_name} deck</Label>
          <Heading size="lg" style={{ marginTop: 6, fontStyle: "italic" }}>{card.title}</Heading>
          <Body muted style={{ marginTop: 10 }}>{card.instruction}</Body>

          {card.is_unlocked ? (
            <Card style={{ marginTop: 22, backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }} testID="qr-role-card">
              <Label style={{ color: theme.colors.gold }}>
                For {card.role === "partner_b" ? "Partner B (you)" : "Partner A (you)"}
              </Label>
              <Heading size="md" style={{ color: "#FFF", marginTop: 12, lineHeight: 28, fontStyle: "italic" }}>{card.role_content}</Heading>
              <Body style={{ color: theme.colors.goldSubtle, marginTop: 16, fontSize: 12 }}>Your partner sees a different version of this card — each side shaped for their role.</Body>
            </Card>
          ) : (
            <Card style={{ marginTop: 22, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }} testID="qr-locked-card">
              <Label style={{ color: theme.colors.primary }}>Locked</Label>
              <Body style={{ marginTop: 6, color: "#1C1618" }}>This card belongs to the {card.deck_name} deck. Unlock to view your role.</Body>
              <View style={{ height: 10 }} />
              <Button title="Unlock now" variant="gold" onPress={() => router.push(`/unlock/${card.deck_slug}` as any)} />
            </Card>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14 }}>QR scanner</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Scan your card</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 20 }}>Hold a physical Kamoraa card to the camera, or enter the code below.</Body>

        {hasCamera && CamComp ? (
          <View style={{ height: 280, borderRadius: 18, overflow: "hidden", marginBottom: 20, backgroundColor: "#000" }}>
            <CamComp
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={onBarCodeScanned}
            />
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
              <View style={{ width: 180, height: 180, borderWidth: 2, borderColor: theme.colors.gold, borderRadius: 20 }} />
            </View>
          </View>
        ) : (
          <Card style={{ backgroundColor: theme.colors.surfaceElevated, marginBottom: 20, alignItems: "center" }}>
            <Ionicons name="camera-outline" size={36} color={theme.colors.textMuted} />
            <Body muted style={{ marginTop: 10, textAlign: "center" }}>Camera unavailable in this preview. Enter the card code manually.</Body>
          </Card>
        )}

        <Label style={{ marginBottom: 6 }}>Card code</Label>
        <TextInput
          testID="qr-manual-input"
          value={manualCode}
          onChangeText={(t) => setManualCode(t.toUpperCase())}
          autoCapitalize="characters"
          placeholder="e.g., KMR-BLO-A1B2C3"
          placeholderTextColor={theme.colors.textMuted}
          style={{ backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 14, color: theme.colors.text, marginBottom: 12, fontSize: 14, letterSpacing: 1 }}
        />
        <Button title="Resolve card" onPress={() => resolveCode(manualCode.trim())} loading={loading} disabled={!manualCode.trim()} testID="qr-manual-submit" />
        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="qr-error">{err}</Body> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, TextInput, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function QRScanner() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [manualCode, setManualCode] = useState("");
  const [err, setErr] = useState("");
  const [card, setCard] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [CamComp, setCamComp] = useState<any>(null);
  const [shuffling, setShuffling] = useState(false);

  const isSubscribed = user && (user.subscription_tier !== "free" || user.kamasutra_unlocked);

  useEffect(() => {
    if (Platform.OS === "web") { setHasCamera(false); return; }
    (async () => {
      try {
        const mod = await import("expo-camera");
        const { status } = await mod.Camera.requestCameraPermissionsAsync();
        setHasCamera(status === "granted");
        setCamComp(() => mod.CameraView);
      } catch { setHasCamera(false); }
    })();
  }, []);

  const resolveCode = async (code: string) => {
    setErr(""); setLoading(true);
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

  const digitalShuffle = async () => {
    if (!isSubscribed) return router.push("/subscription");
    setShuffling(true); setErr("");
    try {
      const { data: decks } = await api.get("/decks");
      const unlocked = (decks.decks || []).filter((d: any) => d.is_unlocked);
      if (!unlocked.length) throw new Error("No unlocked decks available");
      const d = unlocked[Math.floor(Math.random() * unlocked.length)];
      const { data: deckData } = await api.get(`/decks/${d.slug}`);
      const cards = deckData.deck?.cards || [];
      if (!cards.length) throw new Error("No cards in this deck");
      const c = cards[Math.floor(Math.random() * cards.length)];
      await resolveCode(c.qr_code_id);
    } catch (e: any) {
      setErr(formatApiError(e));
    } finally { setShuffling(false); }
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
            <>
              {/* Partner role label */}
              <View style={{ marginTop: 22, flexDirection: "row", alignItems: "center", gap: 8 }} testID="qr-role-label">
                <View style={{ backgroundColor: theme.colors.gold, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999 }}>
                  <Body style={{ color: "#1C1618", fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>PARTNER-SPECIFIC VIEW</Body>
                </View>
                <Body muted style={{ fontSize: 12 }}>{card.role === "partner_b" ? "For Partner B" : "For Partner A"} (you)</Body>
              </View>

              <Card style={{ marginTop: 12, backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }} testID="qr-role-card">
                <Heading size="md" style={{ color: "#FFF", marginTop: 2, lineHeight: 28, fontStyle: "italic" }}>{card.role_content}</Heading>
                <View style={{ marginTop: 18, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="lock-closed" size={12} color={theme.colors.gold} />
                  <Body style={{ color: theme.colors.goldSubtle, fontSize: 11 }}>Your partner sees a different version · shaped for their role.</Body>
                </View>
              </Card>
            </>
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
          <View style={{ height: 280, borderRadius: 20, overflow: "hidden", marginBottom: 18, backgroundColor: "#000" }}>
            <CamComp style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onBarCodeScanned} />
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
              <View style={{ width: 200, height: 200, borderWidth: 2, borderColor: theme.colors.gold, borderRadius: 22 }} />
              {loading ? (
                <View style={{ position: "absolute", bottom: 20, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(18,11,13,0.8)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9999 }}>
                  <ActivityIndicator color={theme.colors.gold} size="small" />
                  <Body style={{ color: "#FFF", marginLeft: 8, fontSize: 12 }}>Reading card…</Body>
                </View>
              ) : null}
            </View>
          </View>
        ) : (
          <Card style={{ backgroundColor: theme.colors.surfaceElevated, marginBottom: 18, alignItems: "center" }}>
            <Ionicons name="camera-outline" size={32} color={theme.colors.textMuted} />
            <Body muted style={{ marginTop: 10, textAlign: "center", fontSize: 13 }}>Camera unavailable in this preview.{"\n"}Enter the card code manually below.</Body>
          </Card>
        )}

        {/* Digital shuffle — for subscribers */}
        <Card style={{ marginBottom: 18, backgroundColor: isSubscribed ? theme.colors.surface : theme.colors.surfaceElevated, borderColor: isSubscribed ? theme.colors.gold : theme.colors.border, borderWidth: isSubscribed ? 1.5 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <Label style={{ color: isSubscribed ? theme.colors.gold : theme.colors.textMuted }}>{isSubscribed ? "Included with your plan" : "Subscriber feature"}</Label>
              <Heading size="md" style={{ marginTop: 6 }}>Digital shuffle</Heading>
              <Body muted style={{ marginTop: 4, fontSize: 13 }}>Skip the physical deck — draw a random card from your unlocked decks.</Body>
            </View>
            <Ionicons name="shuffle" size={28} color={isSubscribed ? theme.colors.gold : theme.colors.textMuted} />
          </View>
          <View style={{ height: 12 }} />
          <Button
            title={isSubscribed ? "Shuffle a random card" : "Unlock with a plan"}
            variant={isSubscribed ? "gold" : "outline"}
            onPress={digitalShuffle}
            loading={shuffling}
            testID="qr-digital-shuffle"
          />
        </Card>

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
        <Button title={loading ? "Reading card…" : "Resolve card"} onPress={() => resolveCode(manualCode.trim())} loading={loading} disabled={!manualCode.trim()} testID="qr-manual-submit" />
        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="qr-error">{err}</Body> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

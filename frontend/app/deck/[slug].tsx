import React, { useEffect, useState, useCallback, useRef } from "react";
import { View, ScrollView, TouchableOpacity, Animated, Easing } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function DeckDetail() {
  const { slug, shuffle: shuffleParam } = useLocalSearchParams<{ slug: string; shuffle?: string }>();
  const { theme, user } = useAuth();
  const router = useRouter();
  const [deck, setDeck] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [viewAs, setViewAs] = useState<"me" | "partner">("me");
  const [err, setErr] = useState("");
  const [limitReached, setLimitReached] = useState(false);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);

  const flipAnim = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/decks/${slug}`);
      setDeck(data.deck);
    } catch (e) { setErr(formatApiError(e)); }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  // Auto-shuffle once deck loads when coming from FAB
  useEffect(() => {
    if (shuffleParam === "1" && deck?.cards?.length) {
      const next = Math.floor(Math.random() * deck.cards.length);
      setIdx(next);
      doFlip(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck?.id, shuffleParam]);

  const doFlip = (to: boolean) => {
    setFlipped(to);
    Animated.timing(flipAnim, {
      toValue: to ? 1 : 0,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const shuffle = () => {
    if (!deck?.cards?.length) return;
    const next = Math.floor(Math.random() * deck.cards.length);
    setIdx(next);
    doFlip(false);
    setViewAs("me");
  };

  const logAction = async (action: "played" | "saved" | "done" | "skipped") => {
    if (!card) return;
    try {
      await api.post("/activities", { card_id: card.id, action });
      setLimitReached(false);
      if (action === "skipped") setSkippedIds((ids) => ids.includes(card.id) ? ids : [...ids, card.id]);
    } catch (e: any) {
      if (e?.response?.status === 402) setLimitReached(true);
    }
  };

  const reveal = async () => {
    doFlip(true);
    await logAction("played");
  };

  const revisitSkipped = () => {
    if (!skippedIds.length) return;
    const first = skippedIds[0];
    const i = deck?.cards?.findIndex((c: any) => c.id === first);
    if (i >= 0) { setIdx(i); doFlip(false); setSkippedIds(skippedIds.slice(1)); }
  };

  if (!deck) return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} />;

  const card = deck.cards?.[idx];
  const roleIsA = user?.role !== "partner_b";
  const myContent = roleIsA ? card?.partner_a_content : card?.partner_b_content;
  const partnerContent = roleIsA ? card?.partner_b_content : card?.partner_a_content;

  const frontRotate = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const backRotate = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "360deg"] });
  const frontOpacity = flipAnim.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [1, 1, 0, 0] });
  const backOpacity = flipAnim.interpolate({ inputRange: [0, 0.49, 0.5, 1], outputRange: [0, 0, 1, 1] });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <TouchableOpacity onPress={() => router.back()} testID="deck-back">
            <Body style={{ color: theme.colors.primary }}>← Back</Body>
          </TouchableOpacity>
          <Label>{deck.cards?.length || 0} cards</Label>
        </View>

        <Heading size="xl" style={{ marginTop: 14 }}>{deck.name}</Heading>
        <Body muted style={{ marginTop: 6 }}>{deck.description}</Body>

        {!card ? (
          <Card style={{ marginTop: 20 }}><Body>No cards yet.</Body></Card>
        ) : (
          <>
            {/* Flip card */}
            <View style={{ marginTop: 24, height: 380 }}>
              <Animated.View
                pointerEvents={flipped ? "none" : "auto"}
                style={{
                  position: "absolute", width: "100%", height: "100%",
                  transform: [{ perspective: 1000 }, { rotateY: frontRotate }],
                  opacity: frontOpacity,
                  backfaceVisibility: "hidden" as any,
                }}
              >
                <TouchableOpacity activeOpacity={0.9} onPress={reveal} testID="card-flip-front" style={{ flex: 1, backgroundColor: theme.colors.primary, borderRadius: 20, padding: 26, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.primary }}>
                  <Label style={{ color: theme.colors.gold }}>{deck.name} · {idx + 1}</Label>
                  <Heading size="xl" style={{ color: "#FFF", marginTop: 18, textAlign: "center", fontStyle: "italic", lineHeight: 44 }}>{card.title}</Heading>
                  <View style={{ marginTop: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Ionicons name="finger-print" size={16} color={theme.colors.gold} />
                    <Body style={{ color: theme.colors.goldSubtle, fontSize: 12, letterSpacing: 2, textTransform: "uppercase" }}>Tap to flip</Body>
                  </View>
                </TouchableOpacity>
              </Animated.View>

              <Animated.View
                pointerEvents={flipped ? "auto" : "none"}
                style={{
                  position: "absolute", width: "100%", height: "100%",
                  transform: [{ perspective: 1000 }, { rotateY: backRotate }],
                  opacity: backOpacity,
                  backfaceVisibility: "hidden" as any,
                }}
              >
                <TouchableOpacity activeOpacity={0.95} onPress={() => doFlip(false)} testID="card-flip-back" style={{ flex: 1, backgroundColor: theme.colors.surface, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: theme.colors.border }}>
                  <Label>Instruction</Label>
                  <Body style={{ marginTop: 10, fontSize: 15, lineHeight: 22 }}>{card.instruction}</Body>

                  <View style={{ marginTop: 18, backgroundColor: theme.colors.primary, borderRadius: 14, padding: 16 }} testID="card-role-content">
                    <Label style={{ color: theme.colors.gold }}>
                      {(() => {
                        const myEnergy = user?.energy_role;
                        const otherEnergy = myEnergy === "masculine" ? "feminine" : myEnergy === "feminine" ? "masculine" : null;
                        if (viewAs === "me") {
                          return myEnergy ? `For your ${myEnergy} energy` : roleIsA ? "For Partner A (you)" : "For Partner B (you)";
                        }
                        return otherEnergy ? `For their ${otherEnergy} energy` : roleIsA ? "For Partner B" : "For Partner A";
                      })()}
                    </Label>
                    <Body style={{ color: "#FFF", marginTop: 8, fontSize: 14, lineHeight: 22 }}>
                      {viewAs === "me" ? myContent : partnerContent}
                    </Body>
                  </View>

                  <TouchableOpacity
                    onPress={() => setViewAs(viewAs === "me" ? "partner" : "me")}
                    testID="card-toggle-role"
                    style={{ marginTop: 12, alignSelf: "center", flexDirection: "row", alignItems: "center" }}
                  >
                    <Ionicons name="swap-horizontal" size={14} color={theme.colors.primary} />
                    <Body style={{ color: theme.colors.primary, marginLeft: 6, fontSize: 12 }}>
                      {viewAs === "me" ? "Preview partner's role" : "Back to your role"}
                    </Body>
                  </TouchableOpacity>
                  <Body muted style={{ textAlign: "center", fontSize: 11, marginTop: 8 }}>Tap card to flip back</Body>
                </TouchableOpacity>
              </Animated.View>
            </View>

            {limitReached ? (
              <Card style={{ marginTop: 14, backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold }} testID="limit-card">
                <Label style={{ color: theme.colors.primary }}>Daily limit reached</Label>
                <Body style={{ marginTop: 6, color: "#1C1618" }}>Upgrade for unlimited daily cards.</Body>
                <View style={{ height: 10 }} />
                <Button title="See plans" variant="gold" onPress={() => router.push("/subscription")} />
              </Card>
            ) : null}

            <View style={{ flexDirection: "row", marginTop: 18, gap: 8 }}>
              <Button title="Skip" variant="outline" onPress={() => { logAction("skipped"); shuffle(); }} style={{ flex: 1 }} testID="card-skip" />
              <Button title="Save" variant="outline" onPress={() => logAction("saved")} style={{ flex: 1 }} testID="card-save" />
              <Button title="Mark done" onPress={() => { logAction("done"); shuffle(); }} style={{ flex: 1 }} testID="card-done" />
            </View>
            <Button title={`Shuffle cards (${deck.cards.length})`} variant="gold" onPress={shuffle} style={{ marginTop: 12 }} testID="card-shuffle" />
            {skippedIds.length > 0 ? (
              <Button title={`Revisit skipped (${skippedIds.length})`} variant="ghost" onPress={revisitSkipped} style={{ marginTop: 8 }} testID="card-revisit-skipped" />
            ) : null}
          </>
        )}

        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }}>{err}</Body> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useEffect, useState, useCallback } from "react";
import { View, ScrollView, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function DeckDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { theme, user } = useAuth();
  const router = useRouter();
  const [deck, setDeck] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [viewAs, setViewAs] = useState<"me" | "partner">("me");
  const [err, setErr] = useState("");
  const [limitReached, setLimitReached] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/decks/${slug}`);
      setDeck(data.deck);
    } catch (e) { setErr(formatApiError(e)); }
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  const shuffle = () => {
    if (!deck?.cards?.length) return;
    const next = Math.floor(Math.random() * deck.cards.length);
    setIdx(next);
    setRevealed(false);
    setViewAs("me");
  };

  const logAction = async (action: "played" | "saved" | "done" | "skipped") => {
    if (!card) return;
    try {
      await api.post("/activities", { card_id: card.id, action });
      setLimitReached(false);
    } catch (e: any) {
      if (e?.response?.status === 402) setLimitReached(true);
    }
  };

  const reveal = async () => {
    setRevealed(true);
    await logAction("played");
  };

  if (!deck) return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} />;

  const card = deck.cards?.[idx];
  const roleIsA = user?.role !== "partner_b";
  const myContent = roleIsA ? card?.partner_a_content : card?.partner_b_content;
  const partnerContent = roleIsA ? card?.partner_b_content : card?.partner_a_content;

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
            <Card style={{ marginTop: 22, minHeight: 340, justifyContent: "center", backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }} testID="deck-card">
              <Label>{deck.name} · {idx + 1}</Label>
              <Heading size="lg" style={{ marginTop: 10, fontStyle: "italic" }}>{card.title}</Heading>
              <Body muted style={{ marginTop: 10, fontSize: 15, lineHeight: 22 }}>{card.instruction}</Body>

              {!revealed ? (
                <>
                  <View style={{ height: 24 }} />
                  <Button title="Reveal your role" onPress={reveal} testID="card-reveal" />
                  <Body muted style={{ fontSize: 12, marginTop: 10, textAlign: "center" }}>Tap to see the version for your role.</Body>
                </>
              ) : (
                <>
                  <View style={{ marginTop: 22, backgroundColor: theme.colors.primary, borderRadius: 14, padding: 18 }} testID="card-role-content">
                    <Label style={{ color: theme.colors.gold }}>
                      {viewAs === "me"
                        ? roleIsA ? "For Partner A (you)" : "For Partner B (you)"
                        : roleIsA ? "For Partner B" : "For Partner A"}
                    </Label>
                    <Body style={{ color: "#FFF", marginTop: 10, fontSize: 16, lineHeight: 24 }}>
                      {viewAs === "me" ? myContent : partnerContent}
                    </Body>
                  </View>

                  <TouchableOpacity
                    onPress={() => setViewAs(viewAs === "me" ? "partner" : "me")}
                    testID="card-toggle-role"
                    style={{ marginTop: 12, alignSelf: "center", flexDirection: "row", alignItems: "center" }}
                  >
                    <Ionicons name="swap-horizontal" size={16} color={theme.colors.primary} />
                    <Body style={{ color: theme.colors.primary, marginLeft: 6, fontSize: 13 }}>
                      {viewAs === "me" ? "Preview partner's role" : "Back to your role"}
                    </Body>
                  </TouchableOpacity>
                </>
              )}
            </Card>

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
            <Button title="Shuffle next" variant="ghost" onPress={shuffle} style={{ marginTop: 10 }} testID="card-shuffle" />
          </>
        )}

        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }}>{err}</Body> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

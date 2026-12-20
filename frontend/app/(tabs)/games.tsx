import React, { useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card, GradientCard } from "../../src/ui";
import { useRouter } from "expo-router";
import api from "../../src/api";

export default function GamesTab() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"menu" | "truth-dare" | "challenge">("menu");
  const [setId, setSetId] = useState<1 | 2>(1);
  const [questions, setQuestions] = useState<any[]>([]);
  const [idx, setIdx] = useState(0);
  const [challenge, setChallenge] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const startTND = async (sid: 1 | 2) => {
    setSetId(sid);
    setLoading(true);
    try {
      const { data } = await api.get(`/games/truth-dare?set_id=${sid}`);
      setQuestions(data.questions || []);
      setIdx(0);
      setMode("truth-dare");
    } finally { setLoading(false); }
  };

  const randomChallenge = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/games/random-challenge");
      setChallenge(data.challenge);
      setMode("challenge");
    } finally { setLoading(false); }
  };

  if (mode === "truth-dare") {
    const q = questions[idx];
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1 }}>
          <TouchableOpacity onPress={() => setMode("menu")} testID="game-back">
            <Body style={{ color: theme.colors.primary }}>← Back</Body>
          </TouchableOpacity>
          <Label style={{ marginTop: 18 }}>Set {setId} · {idx + 1} / {questions.length}</Label>
          <Heading size="lg" style={{ marginTop: 6 }}>Truth & Dare</Heading>
          <View style={{ flex: 1, minHeight: 380, marginTop: 24, backgroundColor: q?.type === "dare" ? theme.colors.primary : theme.colors.surfaceElevated, borderRadius: 24, padding: 28, justifyContent: "center", borderWidth: 1, borderColor: theme.colors.border }} testID="tnd-card">
            <Label style={{ color: q?.type === "dare" ? theme.colors.gold : theme.colors.primary }}>{q?.type?.toUpperCase()}</Label>
            <Heading size="md" style={{ marginTop: 14, color: q?.type === "dare" ? "#FFF" : theme.colors.text, lineHeight: 32, fontStyle: "italic" }}>
              {q?.text}
            </Heading>
          </View>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            <Button title="Previous" variant="outline" onPress={() => setIdx(Math.max(0, idx - 1))} style={{ flex: 1 }} />
            <Button title={idx === questions.length - 1 ? "Restart" : "Next"} onPress={() => setIdx(idx === questions.length - 1 ? 0 : idx + 1)} style={{ flex: 1 }} testID="tnd-next" />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (mode === "challenge") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1 }}>
          <TouchableOpacity onPress={() => setMode("menu")}>
            <Body style={{ color: theme.colors.primary }}>← Back</Body>
          </TouchableOpacity>
          <Label style={{ marginTop: 18 }}>Random Challenge</Label>
          <Heading size="lg" style={{ marginTop: 6 }}>A spark for tonight</Heading>
          <Card style={{ marginTop: 24, backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }} testID="challenge-card">
            <Label style={{ color: theme.colors.gold }}>{challenge?.category || "Challenge"}</Label>
            <Heading size="md" style={{ color: "#FFF", marginTop: 12, fontStyle: "italic" }}>{challenge?.text || "No challenges available."}</Heading>
          </Card>
          <View style={{ height: 18 }} />
          <Button title="Another one" onPress={randomChallenge} loading={loading} variant="outline" testID="challenge-another" />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // menu
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Label>Play together</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Games</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 24 }}>Light, tasteful ways to connect.</Body>

        <Card testID="game-tnd-1" onPress={() => startTND(1)} style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Label>Truth & Dare · Set 1</Label>
              <Heading size="md" style={{ marginTop: 6 }}>Beginner deck</Heading>
              <Body muted style={{ marginTop: 4 }}>10 gentle prompts to ease into vulnerability.</Body>
            </View>
            <Ionicons name="play-circle" size={32} color={theme.colors.primary} />
          </View>
        </Card>

        <Card testID="game-tnd-2" onPress={() => startTND(2)} style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Label>Truth & Dare · Set 2</Label>
              <Heading size="md" style={{ marginTop: 6 }}>Deeper questions</Heading>
              <Body muted style={{ marginTop: 4 }}>10 reflective prompts for established couples.</Body>
            </View>
            <Ionicons name="play-circle" size={32} color={theme.colors.primary} />
          </View>
        </Card>

        <Card testID="game-random" onPress={randomChallenge} style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Label style={{ color: theme.colors.gold }}>Generator</Label>
              <Heading size="md" style={{ marginTop: 6 }}>Random challenge</Heading>
              <Body muted style={{ marginTop: 4 }}>Surprise yourselves with a tiny quest.</Body>
            </View>
            <Ionicons name="shuffle" size={30} color={theme.colors.gold} />
          </View>
        </Card>

        <Label style={{ marginTop: 10, marginBottom: 10 }}>Story Mode · board games for two</Label>
        {[
          { path: "/story/snakes", id: "game-story-snakes", emoji: "🪜", title: "Love Ladders", sub: "Snakes & Ladders with a romantic challenge on every square." },
          { path: "/story/ludo", id: "game-story-ludo", emoji: "🎲", title: "Love Ludo", sub: "Race your hearts home — captures come with a sweet twist." },
        ].map((g) => (
          <GradientCard key={g.id} testID={g.id} onPress={() => router.push(g.path as any)} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Body style={{ fontSize: 34, lineHeight: 42 }}>{g.emoji}</Body>
              <View style={{ flex: 1 }}>
                <Heading size="md" style={{ color: "#FFF", fontStyle: "italic" }}>{g.title}</Heading>
                <Body style={{ color: "rgba(255,255,255,0.92)", marginTop: 4, fontSize: 13 }}>{g.sub}</Body>
              </View>
              <Ionicons name="play-circle" size={32} color="#FFF" />
            </View>
          </GradientCard>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

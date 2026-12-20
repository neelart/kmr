import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth";
import { Heading, Body, Label, Button, GradientCard, TextInput2, Blob } from "../ui";
import api, { formatApiError } from "../api";
import { INTENSITY_META } from "./challenge-modal";

const shortName = (n: string | undefined, fallback: string) => (!n ? fallback : n.length <= 14 ? n : n.split(" ")[0].slice(0, 14));

export type GameConfig = { intensity: string; names: [string, string]; challenges: { id: string; text: string }[] };

export const GameTopBar: React.FC<{ title: string; subtitle?: string; onRestart?: () => void }> = ({ title, subtitle, onRestart }) => {
  const { theme } = useAuth();
  const router = useRouter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6 }}>
      <TouchableOpacity testID="game-back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: "700", fontSize: 16 }}>{title}</Body>
        {subtitle ? <Body muted style={{ fontSize: 11 }}>{subtitle}</Body> : null}
      </View>
      {onRestart ? (
        <TouchableOpacity testID="game-restart" onPress={onRestart} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="refresh" size={20} color={theme.colors.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export const GameSetup: React.FC<{ title: string; tagline: string; emoji: string; rules: string[]; onStart: (c: GameConfig) => void }> = ({ title, tagline, emoji, rules, onStart }) => {
  const { theme, user } = useAuth();
  const [intensity, setIntensity] = useState("sweet");
  const [names, setNames] = useState<[string, string]>([shortName(user?.name, "You"), "Partner"]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/couples/me").then(({ data }) => {
      if (data.partner?.name) setNames((n) => [n[0], shortName(data.partner.name, "Partner")]);
    }).catch(() => {});
  }, []);

  const start = async () => {
    setLoading(true); setErr("");
    try {
      const { data } = await api.get(`/games/challenges?intensity=${intensity}`);
      if (!data.challenges?.length) { setErr("No challenges available for this intensity yet."); return; }
      onStart({ intensity, names: [names[0].trim() || "Player 1", names[1].trim() || "Player 2"], challenges: data.challenges });
    } catch (e) { setErr(formatApiError(e)); } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top", "bottom"]}>
      <GameTopBar title="Story Mode" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Blob size={240} color={theme.colors.lavender} top={-40} right={-70} opacity={0.3} />
        <GradientCard>
          <Body style={{ fontSize: 40, lineHeight: 48 }}>{emoji}</Body>
          <Heading size="lg" style={{ color: "#FFF", marginTop: 6, fontStyle: "italic" }}>{title}</Heading>
          <Body style={{ color: "rgba(255,255,255,0.92)", marginTop: 6, fontSize: 13 }}>{tagline}</Body>
          <View style={{ marginTop: 12, gap: 4 }}>
            {rules.map((r) => <Body key={r} style={{ color: "#FFF", fontSize: 12 }}>• {r}</Body>)}
          </View>
        </GradientCard>

        <Label style={{ marginTop: 24, marginBottom: 10 }}>Choose your vibe</Label>
        <View style={{ gap: 10 }}>
          {Object.entries(INTENSITY_META).map(([k, m]) => {
            const active = intensity === k;
            return (
              <TouchableOpacity key={k} testID={`intensity-${k}`} onPress={() => setIntensity(k)} activeOpacity={0.85}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, borderWidth: active ? 2 : 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.goldSubtle : theme.colors.surface }}>
                <Body style={{ fontSize: 26, lineHeight: 32 }}>{m.emoji}</Body>
                <View style={{ flex: 1 }}>
                  <Body style={{ fontWeight: "700" }}>{m.label}</Body>
                  <Body muted style={{ fontSize: 12 }}>{m.blurb}</Body>
                </View>
                <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={20} color={active ? theme.colors.primary : theme.colors.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>

        <Label style={{ marginTop: 24, marginBottom: 10 }}>Players</Label>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {[0, 1].map((i) => (
            <View key={i} style={{ flex: 1 }}>
              <TextInput2 testID={`player-name-${i}`} value={names[i]} maxLength={14}
                onChangeText={(t: string) => setNames((n) => (i === 0 ? [t, n[1]] : [n[0], t]))}
                style={{ borderLeftWidth: 4, borderLeftColor: i === 0 ? theme.colors.primary : theme.colors.violet }} />
            </View>
          ))}
        </View>
        {err ? <Body style={{ color: theme.colors.error, marginBottom: 10 }}>{err}</Body> : null}
        <Button title="Start game" onPress={start} loading={loading} testID="game-start" icon={<Ionicons name="play" size={16} color="#FFF" />} style={{ marginTop: 6 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

export const PlayerPills: React.FC<{ names: string[]; colors: string[]; turn: number; detail: (i: number) => string }> = ({ names, colors, turn, detail }) => {
  const { theme } = useAuth();
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16 }}>
      {names.map((n, i) => (
        <View key={i} testID={`player-pill-${i}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 16, borderWidth: turn === i ? 2 : 1, borderColor: turn === i ? colors[i] : theme.colors.border, backgroundColor: theme.colors.surface }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors[i], alignItems: "center", justifyContent: "center" }}>
            <Body style={{ color: "#FFF", fontWeight: "700", fontSize: 12 }}>{n[0]?.toUpperCase()}</Body>
          </View>
          <View style={{ flex: 1 }}>
            <Body numberOfLines={1} style={{ fontWeight: "700", fontSize: 13 }}>{n}</Body>
            <Body muted style={{ fontSize: 11 }}>{detail(i)}</Body>
          </View>
        </View>
      ))}
    </View>
  );
};

export const WinnerOverlay: React.FC<{ name: string | null; done: number; onReplay: () => void }> = ({ name, done, onReplay }) => {
  const router = useRouter();
  if (!name) return null;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,10,25,0.55)", justifyContent: "center", padding: 24 }}>
      <GradientCard testID="game-winner" style={{ alignItems: "center", padding: 28 }}>
        <Body style={{ fontSize: 48, lineHeight: 56 }}>🏆</Body>
        <Heading size="lg" style={{ color: "#FFF", marginTop: 8, textAlign: "center", fontStyle: "italic" }}>{name} wins!</Heading>
        <Body style={{ color: "rgba(255,255,255,0.92)", marginTop: 6, textAlign: "center" }}>You completed {done} romantic challenge{done === 1 ? "" : "s"} together. The winner picks tonight&apos;s reward 💞</Body>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 20, alignSelf: "stretch" }}>
          <TouchableOpacity testID="game-exit" onPress={() => router.back()} style={{ flex: 1, minHeight: 48, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" }}>
            <Body style={{ color: "#FFF", fontWeight: "700" }}>Exit</Body>
          </TouchableOpacity>
          <TouchableOpacity testID="game-replay" onPress={onReplay} style={{ flex: 1, minHeight: 48, borderRadius: 9999, backgroundColor: "#FFF", alignItems: "center", justifyContent: "center" }}>
            <Body style={{ color: "#8B5CF6", fontWeight: "700" }}>Play again</Body>
          </TouchableOpacity>
        </View>
      </GradientCard>
    </View>
  );
};

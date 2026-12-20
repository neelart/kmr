// Home hero: Relationship Score ring + "Day X together" counter (since the day you met).
import React, { useCallback, useEffect, useState } from "react";
import { View, TouchableOpacity, Modal, ScrollView, Platform, TextInput, ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import Animated, { useSharedValue, useAnimatedProps, withTiming, Easing, useAnimatedStyle } from "react-native-reanimated";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "./auth";
import { Heading, Body, Label, Button } from "./ui";
import api, { formatApiError } from "./api";
import { useRealtime } from "./realtime";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const MILESTONES = [7, 30, 50, 100, 200, 300, 365, 500, 730, 1000, 1095, 1461, 1826, 2000, 2500, 3000, 3653, 5000, 7305, 10000];

const tap = () => { if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

export function daysTogether(metOn?: string | null): number | null {
  if (!metOn) return null;
  const [y, m, d] = metOn.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today.getTime() - start.getTime()) / 86400000) + 1);
}

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const ScoreRing: React.FC<{ score: number; size?: number }> = ({ score, size = 128 }) => {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(Math.min(score, 100) / 100, { duration: 1100, easing: Easing.out(Easing.cubic) }); }, [score, p]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.25)" strokeWidth={stroke} fill="none" />
        {Platform.OS === "web" ? (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="#FFF" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c}`} strokeDashoffset={c * (1 - Math.min(score, 100) / 100)} />
        ) : (
          <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke="#FFF" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c}`} animatedProps={animatedProps} />
        )}
      </Svg>
      <Heading testID="hero-score" style={{ color: "#FFF", fontSize: 44, lineHeight: 50 }}>{score}</Heading>
      <Body style={{ color: "rgba(255,255,255,0.85)", fontSize: 11, marginTop: -4, fontWeight: "700", letterSpacing: 1 }}>/ 100</Body>
    </View>
  );
};

const Bar: React.FC<{ part: any }> = ({ part }) => {
  const { theme } = useAuth();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(part.points / part.max, { duration: 800 }); }, [part, w]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(w.value * 100, 2)}%` }));
  return (
    <View testID={`score-part-${part.key}`} style={{ marginTop: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Body style={{ flex: 1, fontWeight: "700", fontSize: 14 }}>{part.label}</Body>
        <Body muted style={{ fontSize: 12 }}>{Math.round(part.points)} / {part.max}</Body>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceElevated, marginTop: 8, overflow: "hidden" }}>
        <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: theme.colors.primary }, style]} />
      </View>
      {part.points < part.max ? <Body muted style={{ fontSize: 12, marginTop: 6 }}>{part.tip}</Body> : <Body style={{ fontSize: 12, marginTop: 6, color: theme.colors.success }}>Full marks this week ✨</Body>}
    </View>
  );
};

const Sheet: React.FC<{ visible: boolean; onClose: () => void; testID: string; children: React.ReactNode }> = ({ visible, onClose, testID, children }) => {
  const { theme } = useAuth();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(20,10,25,0.45)", justifyContent: "flex-end" }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View testID={testID} style={{ maxHeight: "88%", backgroundColor: theme.colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: Math.max(insets.bottom, 16) }}>
          <View style={{ alignItems: "center", paddingTop: 10 }}><View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.border }} /></View>
          <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export const LoveHero: React.FC<{ refreshKey?: number }> = ({ refreshKey }) => {
  const { theme, user } = useAuth();
  const [score, setScore] = useState<any>(null);
  const [metOn, setMetOn] = useState<string | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(new Date());
  const [webDraft, setWebDraft] = useState("");
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([api.get("/couples/score"), api.get("/couples/me")]);
      setScore(s.data);
      setMetOn(c.data.met_on || null);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);
  useRealtime((ev) => { if (ev.type === "couple") setMetOn(ev.met_on || null); if (ev.type === "chat" || ev.type === "task") load(); });

  const openDate = () => {
    tap();
    setErr("");
    const base = metOn ? (() => { const [y, m, d] = metOn.split("-").map(Number); return new Date(y, m - 1, d); })() : new Date();
    setDraft(base);
    setWebDraft(metOn || "");
    setDateOpen(true);
    if (Platform.OS === "android") setShowAndroidPicker(true);
  };

  const saveDate = async () => {
    const value = Platform.OS === "web" ? webDraft.trim() : toIso(draft);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) { setErr("Use the format YYYY-MM-DD, e.g. 2023-02-14"); return; }
    setSaving(true); setErr("");
    try {
      const { data } = await api.patch("/couples/met-on", { met_on: value });
      setMetOn(data.met_on);
      setDateOpen(false);
    } catch (e) { setErr(formatApiError(e)); }
    finally { setSaving(false); }
  };

  const days = daysTogether(metOn);
  const next = days ? MILESTONES.find((m) => m > days) : null;
  const isMilestone = days ? MILESTONES.includes(days) : false;
  const delta = score?.delta ?? 0;

  return (
    <View style={{ paddingHorizontal: 24, marginTop: 16 }}>
      <LinearGradient colors={theme.gradients.primary as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 20, overflow: "hidden" }}>
        <TouchableOpacity testID="hero-score-card" activeOpacity={0.9} onPress={() => { tap(); setScoreOpen(true); }} style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
          {score ? <ScoreRing score={score.score} /> : <View style={{ width: 128, height: 128, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color="#FFF" /></View>}
          <View style={{ flex: 1 }}>
            <Body style={{ color: "rgba(255,255,255,0.9)", fontSize: 11, letterSpacing: 2, fontWeight: "800", textTransform: "uppercase" }}>Relationship score</Body>
            {score ? (
              <>
                <View style={{ alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 9999, backgroundColor: "rgba(255,255,255,0.95)" }}>
                  <Body testID="hero-score-label" style={{ color: theme.colors.primary, fontWeight: "800", fontSize: 13 }}>{score.label}</Body>
                </View>
                <Body style={{ color: "#FFF", fontSize: 12, marginTop: 8, fontWeight: "700" }}>
                  {delta > 0 ? `▲ +${delta} vs last week` : delta < 0 ? `▼ ${delta} vs last week` : "Steady vs last week"}
                </Body>
                <Body numberOfLines={2} style={{ color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 4, lineHeight: 17 }}>{score.next_step}</Body>
              </>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.85)" />
        </TouchableOpacity>

        <View style={{ height: 1, backgroundColor: "rgba(255,255,255,0.25)", marginVertical: 16 }} />

        {days ? (
          <TouchableOpacity testID="hero-days" activeOpacity={0.85} onPress={openDate} style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="heart" size={20} color="#FFF" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Heading testID="hero-days-count" style={{ color: "#FFF", fontSize: 28, lineHeight: 34 }}>Day {days.toLocaleString()}</Heading>
              <Body style={{ color: "rgba(255,255,255,0.9)", fontSize: 12 }}>
                {isMilestone ? `Happy Day ${days}! 🎉 ` : ""}Together since {fmtDate(metOn!)}{next ? ` · ${next - days} days to Day ${next}` : ""}
              </Body>
            </View>
            <Ionicons name="create-outline" size={18} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity testID="hero-set-met" onPress={openDate} style={{ minHeight: 48, borderRadius: 9999, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.8)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Ionicons name="calendar-outline" size={16} color="#FFF" />
            <Body style={{ color: "#FFF", fontWeight: "800", fontSize: 14 }}>Set the day you met · start Day 1</Body>
          </TouchableOpacity>
        )}
      </LinearGradient>

      {/* Score breakdown */}
      <Sheet visible={scoreOpen} onClose={() => setScoreOpen(false)} testID="score-sheet">
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Label style={{ flex: 1 }}>Last 7 days</Label>
          <TouchableOpacity testID="score-close" onPress={() => setScoreOpen(false)} style={{ width: 44, height: 44, alignItems: "flex-end", justifyContent: "center" }}>
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </TouchableOpacity>
        </View>
        <Heading size="md">Your score: {score?.score ?? 0} · {score?.label}</Heading>
        <Body muted style={{ marginTop: 6, fontSize: 13 }}>Built from what you both do together in Kamoraa. Small daily moments add up.</Body>
        {(score?.components || []).map((p: any) => <Bar key={p.key} part={p} />)}
        {!user?.couple_id ? <Body style={{ marginTop: 18, color: theme.colors.primary, fontSize: 13 }}>Link your partner to count conversations and shared moments.</Body> : null}
      </Sheet>

      {/* Day you met */}
      <Sheet visible={dateOpen} onClose={() => setDateOpen(false)} testID="met-sheet">
        <Label>Your Day 1</Label>
        <Heading size="md" style={{ marginTop: 6 }}>When did you first meet?</Heading>
        <Body muted style={{ marginTop: 6, fontSize: 13 }}>We'll count every day together from this date. Your partner sees the same counter.</Body>
        {Platform.OS === "web" ? (
          <TextInput
            testID="met-input"
            value={webDraft}
            onChangeText={setWebDraft}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.colors.textMuted}
            maxLength={10}
            style={{ marginTop: 16, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 14, color: theme.colors.text, fontSize: 16 }}
          />
        ) : Platform.OS === "ios" ? (
          <DateTimePicker value={draft} mode="date" display="inline" maximumDate={new Date()} onChange={(_, d) => d && setDraft(d)} />
        ) : (
          <>
            <TouchableOpacity onPress={() => setShowAndroidPicker(true)} style={{ marginTop: 16, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 14, padding: 14, flexDirection: "row", justifyContent: "space-between" }}>
              <Body>{draft.toLocaleDateString()}</Body>
              <Ionicons name="calendar" size={18} color={theme.colors.primary} />
            </TouchableOpacity>
            {showAndroidPicker ? <DateTimePicker value={draft} mode="date" maximumDate={new Date()} onChange={(_, d) => { setShowAndroidPicker(false); if (d) setDraft(d); }} /> : null}
          </>
        )}
        {err ? <Body testID="met-error" style={{ color: theme.colors.error, marginTop: 10, fontSize: 13 }}>{err}</Body> : null}
        <Button title="Save our Day 1" onPress={saveDate} loading={saving} testID="met-save" style={{ marginTop: 18 }} />
      </Sheet>
    </View>
  );
};

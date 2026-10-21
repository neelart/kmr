import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card, GradientCard, Blob } from "../src/ui";
import { Chip, QuotaPill, UpgradeCard } from "../src/ai-ui";
import api, { formatApiError } from "../src/api";

const MOODS = ["romantic", "cozy", "playful", "adventurous"];
const BUDGETS = ["free", "low", "medium", "splurge"];
const SETTINGS = ["home", "outdoors", "city", "any"];
const THEMES = ["reconnect", "gratitude", "playful", "communication", "romance"];
const MINUTES = [15, 30, 60];

type Mode = "dates" | "task";

export default function Ideas() {
  const { theme } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("dates");
  const [status, setStatus] = useState<any>(null);
  const [limitMsg, setLimitMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mood, setMood] = useState("romantic");
  const [budget, setBudget] = useState("low");
  const [setting, setSetting] = useState("home");
  const [ideas, setIdeas] = useState<any[]>([]);
  const [taskTheme, setTaskTheme] = useState("reconnect");
  const [minutes, setMinutes] = useState(30);
  const [task, setTask] = useState<any>(null);

  useEffect(() => { api.get("/ai/status").then((r) => setStatus(r.data)).catch(() => {}); }, []);

  const run = async (fn: () => Promise<any>) => {
    setErr(""); setLimitMsg(""); setLoading(true);
    try {
      const data = await fn();
      if (!data.unlimited) setStatus((s: any) => ({ ...s, ...data }));
    } catch (e: any) {
      if (e?.response?.status === 402) setLimitMsg(formatApiError(e)); else setErr(formatApiError(e));
    } finally { setLoading(false); }
  };

  const genDates = () => run(async () => {
    const { data } = await api.post("/ai/generate/date-ideas", { mood, budget, setting }, { timeout: 60000 });
    setIdeas(data.ideas || []);
    return data;
  });

  const genTask = () => run(async () => {
    const { data } = await api.post("/ai/generate/love-task", { theme: taskTheme, minutes }, { timeout: 60000 });
    setTask(data.task);
    return data;
  });

  const saveTask = async () => {
    setSaving(true); setErr("");
    try {
      const { data } = await api.post("/ai/love-task/save", task);
      router.push(`/task/${data.task.id}` as any);
    } catch (e) { setErr(formatApiError(e)); } finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Blob size={240} color={theme.colors.peach} top={-60} right={-60} opacity={0.3} />
        <TouchableOpacity onPress={() => router.back()} testID="ideas-back" style={{ width: 44, height: 44, justifyContent: "center", marginLeft: -6 }}>
          <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
        </TouchableOpacity>
        <Label>AI Studio</Label>
        <Heading size="lg" style={{ marginTop: 4 }}>Spark something new</Heading>
        <View style={{ marginTop: 10 }}><QuotaPill status={status} testID="ideas-quota" /></View>

        {/* Segmented control */}
        <View style={{ flexDirection: "row", marginTop: 18, padding: 4, borderRadius: 9999, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
          {([["dates", "Date ideas", "heart-circle"], ["task", "Love Task", "checkbox"]] as const).map(([k, label, icon]) => (
            <TouchableOpacity key={k} testID={`ideas-tab-${k}`} onPress={() => { setMode(k); setErr(""); setLimitMsg(""); }}
              style={{ flex: 1, minHeight: 44, borderRadius: 9999, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: mode === k ? theme.colors.primary : "transparent" }}>
              <Ionicons name={icon as any} size={16} color={mode === k ? "#FFF" : theme.colors.textMuted} />
              <Body style={{ fontWeight: "700", fontSize: 14, color: mode === k ? "#FFF" : theme.colors.textMuted }}>{label}</Body>
            </TouchableOpacity>
          ))}
        </View>

        {mode === "dates" ? (
          <View style={{ marginTop: 18 }}>
            <ChipRow label="Mood" options={MOODS} value={mood} onChange={setMood} prefix="mood" />
            <ChipRow label="Budget" options={BUDGETS} value={budget} onChange={setBudget} prefix="budget" />
            <ChipRow label="Setting" options={SETTINGS} value={setting} onChange={setSetting} prefix="setting" />
            <Button title={ideas.length ? "Generate new ideas" : "Generate date ideas"} onPress={genDates} loading={loading} testID="ideas-generate-dates"
              icon={<Ionicons name="sparkles" size={16} color="#FFF" />} style={{ marginTop: 8 }} />
            {ideas.map((d, i) => (
              <Card key={`${d.title}-${i}`} testID={`date-idea-${i}`} style={{ marginTop: 12 }}>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <Body style={{ fontSize: 28, lineHeight: 34 }}>{d.emoji || "💞"}</Body>
                  <View style={{ flex: 1 }}>
                    <Body style={{ fontWeight: "700", fontSize: 16 }}>{d.title}</Body>
                    <Body muted style={{ fontSize: 13, marginTop: 4 }}>{d.description}</Body>
                    <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
                      <Meta icon="time-outline" text={`${d.duration_minutes || 60} min`} />
                      <Meta icon="wallet-outline" text={d.cost || "low"} />
                    </View>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        ) : (
          <View style={{ marginTop: 18 }}>
            <ChipRow label="Theme" options={THEMES} value={taskTheme} onChange={setTaskTheme} prefix="theme" />
            <ChipRow label="Time together" options={MINUTES.map(String)} value={String(minutes)} onChange={(v) => setMinutes(Number(v))} prefix="min" suffix=" min" />
            <Button title={task ? "Regenerate task" : "Create a Love Task"} onPress={genTask} loading={loading} testID="ideas-generate-task"
              icon={<Ionicons name="sparkles" size={16} color="#FFF" />} style={{ marginTop: 8 }} />
            {task ? (
              <GradientCard testID="ai-task-preview" style={{ marginTop: 16 }}>
                <Body style={{ color: "rgba(255,255,255,0.85)", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: "700" }}>{task.category} · ~{task.estimated_minutes} min</Body>
                <Heading size="md" style={{ color: "#FFF", marginTop: 8, fontStyle: "italic" }}>{task.title}</Heading>
                <Body style={{ color: "rgba(255,255,255,0.92)", marginTop: 6, fontSize: 13 }}>{task.description}</Body>
                {task.steps.map((s: any, i: number) => (
                  <View key={i} style={{ marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.16)" }}>
                    <Body style={{ color: "#FFF", fontWeight: "700", fontSize: 14 }}>{i + 1}. {s.title}</Body>
                    <Body style={{ color: "rgba(255,255,255,0.92)", fontSize: 12, marginTop: 6 }}>A · {s.partner_a_instruction}</Body>
                    <Body style={{ color: "rgba(255,255,255,0.92)", fontSize: 12, marginTop: 4 }}>B · {s.partner_b_instruction}</Body>
                  </View>
                ))}
                <TouchableOpacity testID="ai-task-save" onPress={saveTask} disabled={saving}
                  style={{ marginTop: 16, minHeight: 48, borderRadius: 9999, backgroundColor: "#FFF", alignItems: "center", justifyContent: "center" }}>
                  <Body style={{ color: theme.colors.primary, fontWeight: "700" }}>{saving ? "Saving…" : "Save & start today"}</Body>
                </TouchableOpacity>
              </GradientCard>
            ) : null}
          </View>
        )}

        {limitMsg ? <UpgradeCard message={limitMsg} /> : null}
        {err ? <Body testID="ideas-error" style={{ color: theme.colors.error, marginTop: 12, textAlign: "center", fontSize: 13 }}>{err}</Body> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const ChipRow: React.FC<{ label: string; options: string[]; value: string; onChange: (v: string) => void; prefix: string; suffix?: string }> = ({ label, options, value, onChange, prefix, suffix = "" }) => (
  <View style={{ marginBottom: 14 }}>
    <Label style={{ marginBottom: 8 }}>{label}</Label>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => <Chip key={o} label={`${o}${suffix}`} active={value === o} onPress={() => onChange(o)} testID={`chip-${prefix}-${o}`} />)}
    </View>
  </View>
);

const Meta: React.FC<{ icon: string; text: string }> = ({ icon, text }) => {
  const { theme } = useAuth();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Ionicons name={icon as any} size={13} color={theme.colors.primary} />
      <Body muted style={{ fontSize: 12, textTransform: "capitalize" }}>{text}</Body>
    </View>
  );
};

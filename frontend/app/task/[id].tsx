import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, user } = useAuth();
  const router = useRouter();
  const [task, setTask] = useState<any>(null);
  const [assignment, setAssignment] = useState<any>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const roleIsA = user?.role !== "partner_b";

  const load = async () => {
    try {
      const [tList, aList] = await Promise.all([api.get("/tasks"), api.get("/tasks/assignments")]);
      const t = (tList.data.tasks || []).find((x: any) => x.id === id);
      setTask(t);
      const a = (aList.data.assignments || []).find((x: any) => x.task_id === id && ["accepted", "rescheduled"].includes(x.status));
      if (a) { setAssignment(a); setCompleted(a.completed_step_ids || []); }
    } catch (e) { setErr(formatApiError(e)); }
  };

  useEffect(() => { load(); }, [id]);

  const ensureAssignment = async () => {
    if (assignment) return assignment;
    const { data } = await api.post("/tasks/accept", { task_id: id });
    setAssignment(data.assignment);
    return data.assignment;
  };

  const toggleStep = async (sid: string) => {
    const a = await ensureAssignment();
    const next = completed.includes(sid) ? completed.filter((x) => x !== sid) : [...completed, sid];
    setCompleted(next);
    try { await api.patch(`/tasks/assignments/${a.id}`, { action: "reschedule", scheduled_for: a.scheduled_for, completed_step_ids: next }); } catch {}
  };

  const complete = async () => {
    const a = await ensureAssignment();
    await api.patch(`/tasks/assignments/${a.id}`, { action: "complete", completed_step_ids: task.steps.map((s: any) => s.id) });
    router.replace("/(tabs)");
  };

  if (!task) return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14, color: theme.colors.gold, textTransform: "uppercase" }}>{task.category} · ~{task.estimated_minutes} min</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>{task.title}</Heading>
        <Body muted style={{ marginTop: 8 }}>{task.description}</Body>

        <View style={{ marginTop: 22, gap: 10 }}>
          {task.steps.map((s: any, i: number) => {
            const done = completed.includes(s.id);
            const instr = roleIsA ? s.partner_a_instruction : s.partner_b_instruction;
            return (
              <Card key={s.id} testID={`step-${i}`} style={{ opacity: done ? 0.7 : 1, borderColor: done ? theme.colors.success : theme.colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  <TouchableOpacity onPress={() => toggleStep(s.id)} testID={`step-toggle-${i}`} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: done ? theme.colors.success : theme.colors.border, backgroundColor: done ? theme.colors.success : "transparent", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
                    {done ? <Ionicons name="checkmark" size={14} color="#FFF" /> : null}
                  </TouchableOpacity>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Body style={{ fontWeight: "700", fontSize: 15, textDecorationLine: done ? "line-through" : "none" }}>{i + 1}. {s.title}</Body>
                    <View style={{ marginTop: 8, backgroundColor: theme.colors.surfaceElevated, padding: 10, borderRadius: 10 }}>
                      <Body style={{ fontSize: 11, color: theme.colors.gold, letterSpacing: 1, fontWeight: "700", textTransform: "uppercase" }}>
                        {roleIsA ? "For Partner A (you)" : "For Partner B (you)"}
                      </Body>
                      <Body style={{ marginTop: 4, fontSize: 13, lineHeight: 19 }}>{instr || "—"}</Body>
                    </View>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>

        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }}>{err}</Body> : null}
        <View style={{ height: 20 }} />
        <Button title="Mark task completed" onPress={complete} testID="task-complete" />
        <Body muted style={{ textAlign: "center", fontSize: 11, marginTop: 10 }}>Partner sees their own instructions on their device.</Body>
      </ScrollView>
    </SafeAreaView>
  );
}

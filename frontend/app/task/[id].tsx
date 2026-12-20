import React, { useCallback, useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";
import { useRealtime } from "../../src/realtime";

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, user } = useAuth();
  const router = useRouter();
  const [task, setTask] = useState<any>(null);
  const [mine, setMine] = useState<any>(null);
  const [partner, setPartner] = useState<any>(null);
  const [partnerInfo, setPartnerInfo] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);

  const energy = user?.energy_role;
  const roleIsA = user?.role !== "partner_b";
  const myRoleLabel = energy === "masculine" ? "For your masculine energy" : energy === "feminine" ? "For your feminine energy" : roleIsA ? "For Partner A (you)" : "For Partner B (you)";

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/tasks/${id}/progress`);
      setTask(data.task);
      setMine(data.mine);
      setPartner(data.partner);
      setPartnerInfo(data.partner_info);
    } catch (e: any) {
      if (e?.response?.status === 403) setLocked(true);
      setErr(formatApiError(e));
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Live partner progress over the couple socket; slow polling only as a fallback
  const { connected } = useRealtime((ev) => { if (ev.type === "task" && ev.task_id === id) load(); });
  useEffect(() => {
    if (connected) return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [connected, load]);

  const ensureAssignment = async () => {
    if (mine) return mine;
    const { data } = await api.post("/tasks/accept", { task_id: id });
    setMine(data.assignment);
    return data.assignment;
  };

  const toggleStep = async (sid: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const a = await ensureAssignment();
      const done = !(mine?.completed_step_ids || []).includes(sid);
      const { data } = await api.post(`/tasks/assignments/${a.id}/check-step`, { step_id: sid, done });
      setMine(data.assignment);
    } catch (e) { setErr(formatApiError(e)); }
    finally { setBusy(false); }
  };

  const complete = async () => {
    const a = await ensureAssignment();
    await api.patch(`/tasks/assignments/${a.id}`, { action: "complete", completed_step_ids: (task?.steps || []).map((s: any) => s.id) });
    router.replace("/(tabs)");
  };

  if (!task) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg, padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}><Body style={{ color: theme.colors.primary }}>← Back</Body></TouchableOpacity>
        {locked ? (
          <Card testID="task-locked" style={{ marginTop: 24, alignItems: "center" }}>
            <Ionicons name="lock-closed" size={28} color={theme.colors.primary} />
            <Body style={{ marginTop: 10, fontWeight: "700", textAlign: "center" }}>{err}</Body>
            <Button title="Browse Task Kits" onPress={() => router.replace("/kits" as any)} style={{ marginTop: 14 }} />
          </Card>
        ) : err ? <Body style={{ color: theme.colors.error, marginTop: 20 }}>{err}</Body> : null}
      </SafeAreaView>
    );
  }

  const myDone: string[] = mine?.completed_step_ids || [];
  const partnerDone: string[] = partner?.completed_step_ids || [];
  const allSteps: any[] = task.steps || [];
  const allDoneMine = allSteps.length > 0 && allSteps.every((s: any) => myDone.includes(s.id));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14, color: theme.colors.gold, textTransform: "uppercase" }}>{task.category} · ~{task.estimated_minutes} min</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>{task.title}</Heading>
        <Body muted style={{ marginTop: 8 }}>{task.description}</Body>

        {partnerInfo ? (
          <Card style={{ marginTop: 14, backgroundColor: theme.colors.surfaceElevated }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Body style={{ color: "#FFF", fontWeight: "700" }}>{partnerInfo.name?.[0]?.toUpperCase()}</Body>
              </View>
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Body style={{ fontWeight: "700" }}>{partnerInfo.name}</Body>
                <Body muted style={{ fontSize: 11 }}>{partner ? `${partnerDone.length}/${allSteps.length} steps done` : "hasn't started yet"}</Body>
              </View>
            </View>
          </Card>
        ) : null}

        <View style={{ marginTop: 22, gap: 10 }}>
          {allSteps.map((s: any, i: number) => {
            const doneMe = myDone.includes(s.id);
            const donePartner = partnerDone.includes(s.id);
            const instr = roleIsA ? s.partner_a_instruction : s.partner_b_instruction;
            return (
              <Card key={s.id} testID={`step-${i}`} style={{ opacity: doneMe ? 0.85 : 1, borderColor: doneMe ? theme.colors.success : theme.colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  <TouchableOpacity onPress={() => toggleStep(s.id)} testID={`step-toggle-${i}`} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: doneMe ? theme.colors.success : theme.colors.border, backgroundColor: doneMe ? theme.colors.success : "transparent", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
                    {doneMe ? <Ionicons name="checkmark" size={14} color="#FFF" /> : null}
                  </TouchableOpacity>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                      <Body style={{ fontWeight: "700", fontSize: 15, textDecorationLine: doneMe ? "line-through" : "none", flex: 1 }}>{i + 1}. {s.title}</Body>
                      {donePartner ? (
                        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.goldSubtle, borderRadius: 9999, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}>
                          <Ionicons name="heart" size={10} color={theme.colors.primary} />
                          <Body style={{ fontSize: 10, color: theme.colors.primary, marginLeft: 4, fontWeight: "700" }}>{partnerInfo?.name?.split(" ")[0] || "Partner"} done</Body>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ marginTop: 8, backgroundColor: theme.colors.surfaceElevated, padding: 10, borderRadius: 10 }}>
                      <Body style={{ fontSize: 11, color: theme.colors.gold, letterSpacing: 1, fontWeight: "700", textTransform: "uppercase" }}>
                        {myRoleLabel}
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
        <Button title={allDoneMine ? "Mark task completed ✓" : "Mark task completed"} onPress={complete} testID="task-complete" />
        <Body muted style={{ textAlign: "center", fontSize: 11, marginTop: 10 }}>{connected ? "● Live — " : ""}Steps sync between you and {partnerInfo?.name?.split(" ")[0] || "your partner"} instantly.</Body>
      </ScrollView>
    </SafeAreaView>
  );
}

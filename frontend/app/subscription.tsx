import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function Subscription() {
  const { theme, user, refreshUser } = useAuth();
  const router = useRouter();
  const [plans, setPlans] = useState<any[]>([]);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/subscription/plans");
        setPlans(data.plans || []);
      } catch {}
    })();
  }, []);

  const purchase = async (plan: string) => {
    setErr(""); setSuccess(""); setPurchasing(plan);
    try {
      await api.post("/subscription/mock-purchase", { plan });
      await refreshUser();
      setSuccess(plan === "kamasutra" ? "Kamasutra unlocked." : "Subscription activated.");
      setTimeout(() => setSuccess(""), 2500);
    } catch (e) { setErr(formatApiError(e)); }
    finally { setPurchasing(null); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14, color: theme.colors.gold }}>Kamoraa Plus</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Choose your plan</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 22 }}>Unlimited daily cards and deeper guided experiences.</Body>

        <Body muted style={{ fontSize: 12, marginBottom: 14 }}>
          Current plan: <Body style={{ fontWeight: "700", textTransform: "capitalize" }}>{user?.subscription_tier}</Body>
          {user?.kamasutra_unlocked ? " · Kamasutra add-on active" : ""}
        </Body>

        {plans.map((p) => {
          const isHighlight = p.highlight;
          const isAddon = p.plan === "kamasutra";
          return (
            <Card
              key={p.plan}
              testID={`plan-${p.plan}`}
              style={{
                marginBottom: 14,
                backgroundColor: isHighlight ? theme.colors.primary : isAddon ? theme.colors.surfaceElevated : theme.colors.surface,
                borderColor: isHighlight ? theme.colors.gold : theme.colors.border,
                borderWidth: isHighlight ? 2 : 1,
              }}
            >
              {isHighlight ? <Label style={{ color: theme.colors.gold }}>Best value · Save 15%</Label> : <Label style={{ color: isHighlight ? "#FFF" : theme.colors.primary }}>{p.label}</Label>}
              <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 10 }}>
                <Heading size="xl" style={{ color: isHighlight ? "#FFF" : theme.colors.text }}>₹{p.price_inr}</Heading>
                <Body muted style={{ color: isHighlight ? theme.colors.goldSubtle : theme.colors.textMuted, marginLeft: 8 }}>/{p.plan === "monthly" ? "month" : "year"}</Body>
              </View>
              {p.benefits.map((b: string, i: number) => (
                <View key={i} style={{ flexDirection: "row", marginTop: 8, alignItems: "flex-start" }}>
                  <Ionicons name="checkmark-circle" size={16} color={isHighlight ? theme.colors.gold : theme.colors.primary} style={{ marginTop: 2 }} />
                  <Body style={{ marginLeft: 8, color: isHighlight ? "#FFF" : theme.colors.text, flex: 1 }}>{b}</Body>
                </View>
              ))}
              <View style={{ height: 14 }} />
              <Button
                title={purchasing === p.plan ? "Processing…" : "Choose this plan"}
                variant={isHighlight ? "gold" : "primary"}
                onPress={() => purchase(p.plan)}
                loading={purchasing === p.plan}
                testID={`plan-${p.plan}-buy`}
              />
            </Card>
          );
        })}

        {success ? <Body style={{ color: theme.colors.success, marginTop: 10 }} testID="sub-success">{success}</Body> : null}
        {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="sub-error">{err}</Body> : null}

        <Body muted style={{ fontSize: 11, marginTop: 20, textAlign: "center" }}>V01 uses a mock purchase flow. Real payments arrive in V02.</Body>
      </ScrollView>
    </SafeAreaView>
  );
}

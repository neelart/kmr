import React, { useEffect, useMemo, useState } from "react";
import { View, ScrollView, TouchableOpacity, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Localization from "expo-localization";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";
import { openRazorpay } from "../src/razorpay";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export default function Subscription() {
  const { theme, user, refreshUser } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ stripe_session_id?: string; stripe_canceled?: string }>();
  const [tiers, setTiers] = useState<any[]>([]);
  const [razorpay, setRazorpay] = useState<{ enabled: boolean; key_id?: string } | null>(null);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");
  const [polling, setPolling] = useState(false);

  const regionCode = (Localization.getLocales?.()[0]?.regionCode || "").toUpperCase();
  const isIndia = regionCode === "IN";

  useEffect(() => {
    (async () => {
      try {
        const p = await api.get("/subscription/plans-v2");
        setTiers(p.data.tiers || []);
      } catch (e) { setErr(formatApiError(e)); }
      try {
        const rz = await api.get("/subscription/razorpay/config");
        setRazorpay(rz.data);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    const sessionId = params.stripe_session_id as string | undefined;
    if (!sessionId) return;
    pollStripe(sessionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.stripe_session_id]);

  const pollStripe = async (sessionId: string) => {
    setPolling(true); setErr(""); setSuccess("");
    for (let i = 0; i < 10; i++) {
      try {
        const { data } = await api.get(`/subscription/stripe/status/${sessionId}`);
        if (data.payment_status === "paid") {
          await refreshUser();
          setSuccess("Payment successful · your plan is active.");
          setPolling(false);
          setTimeout(() => setSuccess(""), 2500);
          router.setParams({ stripe_session_id: undefined, stripe_canceled: undefined } as any);
          return;
        }
        if (data.status === "expired") { setErr("Payment expired. Try again."); setPolling(false); return; }
      } catch {}
      await new Promise((r) => setTimeout(r, 1800));
    }
    setPolling(false);
    setErr("Still processing. Pull to refresh in a moment.");
  };

  const purchaseStripe = async (plan: string) => {
    setErr(""); setSuccess(""); setPurchasing(plan);
    try {
      const origin = Platform.OS === "web" ? window.location.origin : (BACKEND || "https://kamoraa.app");
      const { data } = await api.post("/subscription/stripe/checkout", { plan, origin_url: origin });
      if (Platform.OS === "web") {
        window.location.href = data.url;
      } else {
        const r = await WebBrowser.openAuthSessionAsync(data.url, `${origin}/subscription`);
        if (r.type === "success" || r.type === "dismiss") await pollStripe(data.session_id);
      }
    } catch (e) {
      setErr(formatApiError(e));
    } finally { setPurchasing(null); }
  };

  const purchaseRazorpay = async (plan: string) => {
    setErr(""); setSuccess(""); setPurchasing(plan);
    try {
      const { data } = await api.post("/subscription/razorpay/create-order", { plan });
      if (data.mode === "mock" || !data.key_id) {
        const payment_id = `pay_mock_${Math.random().toString(36).slice(2, 12)}`;
        await api.post("/subscription/razorpay/verify", { order_id: data.order_id, payment_id });
        await refreshUser();
        setSuccess(plan === "kamasutra" ? "Kamasutra unlocked." : "Subscription activated.");
        setTimeout(() => setSuccess(""), 2500);
        return;
      }
      const rz = await openRazorpay({
        key: data.key_id,
        order_id: data.order_id,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "Kamoraa",
        description: `Kamoraa · ${plan.replaceAll("_", " ")}`,
        prefill: { name: user?.name, email: user?.email },
      });
      await api.post("/subscription/razorpay/verify", { order_id: data.order_id, payment_id: rz.razorpay_payment_id, signature: rz.razorpay_signature });
      await refreshUser();
      setSuccess("Subscription activated.");
      setTimeout(() => setSuccess(""), 2500);
    } catch (e: any) {
      if (String(e?.message || "").toLowerCase() === "cancelled") setErr("Payment cancelled");
      else setErr(formatApiError(e));
    }
    finally { setPurchasing(null); }
  };

  const purchase = (plan: string) => {
    if (isIndia) purchaseRazorpay(plan);
    else purchaseStripe(plan);
  };

  const gateway = isIndia ? (razorpay?.enabled ? "Razorpay" : "Razorpay (test)") : "Stripe";

  const currentTier = user?.subscription_tier || "free";
  const currentLabel = useMemo(() => ({
    free_love: "Free Love", free: "Free Love",
    pro_love: "Pro Love", monthly: "Unlimited Love", yearly: "Unlimited Love",
    unlimited_love: "Unlimited Love", premium: "Unlimited Love",
  } as any)[currentTier] || "Free Love", [currentTier]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14, color: theme.colors.gold }}>Kamoraa Plus</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Choose your plan</Heading>
        <Body muted style={{ marginTop: 6 }}>Deepen your connection with guided experiences.</Body>

        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10, gap: 6 }}>
          <Ionicons name="shield-checkmark" size={14} color={theme.colors.success} />
          <Body muted style={{ fontSize: 12 }}>Secured by {gateway}</Body>
          <View style={{ flex: 1 }} />
          <Body muted style={{ fontSize: 11 }}>Current: <Body style={{ fontWeight: "700" }}>{currentLabel}</Body></Body>
        </View>

        {/* Monthly / Yearly toggle */}
        <View style={{ marginTop: 20, backgroundColor: theme.colors.surfaceElevated, borderRadius: 9999, padding: 4, flexDirection: "row", borderWidth: 1, borderColor: theme.colors.border }}>
          {(["monthly", "yearly"] as const).map((c) => (
            <TouchableOpacity
              key={c}
              testID={`cycle-${c}`}
              onPress={() => setCycle(c)}
              style={{ flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 9999, backgroundColor: cycle === c ? theme.colors.primary : "transparent" }}
            >
              <Body style={{ fontWeight: "700", color: cycle === c ? "#FFF" : theme.colors.text, textTransform: "capitalize" }}>
                {c}{c === "yearly" ? " · Save up to 27%" : ""}
              </Body>
            </TouchableOpacity>
          ))}
        </View>

        {polling ? (
          <Card style={{ marginTop: 14, backgroundColor: theme.colors.surfaceElevated }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <ActivityIndicator color={theme.colors.primary} />
              <Body style={{ marginLeft: 10 }}>Confirming your payment…</Body>
            </View>
          </Card>
        ) : null}

        {/* Tier cards */}
        <View style={{ marginTop: 18, gap: 14 }}>
          {tiers.map((t) => {
            const pricing = t.pricing?.[cycle] || t.pricing?.onetime;
            const priceInr = pricing?.price_inr ?? 0;
            const plan = pricing?.plan;
            const isFree = t.is_free;
            const highlight = t.highlight;
            const isAddon = t.is_addon;
            const monthly = t.pricing?.monthly;
            const yearly = t.pricing?.yearly;
            const savings = cycle === "yearly" ? t.pricing?.savings_pct : 0;
            return (
              <Card
                key={t.tier}
                testID={`tier-${t.tier}`}
                style={{
                  backgroundColor: highlight ? theme.colors.primary : isAddon ? theme.colors.surfaceElevated : theme.colors.surface,
                  borderColor: highlight ? theme.colors.gold : theme.colors.border,
                  borderWidth: highlight ? 2 : 1,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Label style={{ color: highlight ? theme.colors.gold : theme.colors.primary }}>{t.label}</Label>
                  {highlight ? (
                    <View style={{ marginLeft: 8, backgroundColor: theme.colors.gold, borderRadius: 9999, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Body style={{ fontSize: 10, color: theme.colors.primary, fontWeight: "700" }}>BEST VALUE</Body>
                    </View>
                  ) : null}
                  {savings && savings > 0 ? (
                    <View style={{ marginLeft: 8, backgroundColor: theme.colors.success, borderRadius: 9999, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Body style={{ fontSize: 10, color: "#FFF", fontWeight: "700" }}>SAVE {savings}%</Body>
                    </View>
                  ) : null}
                </View>
                <Body style={{ marginTop: 4, color: highlight ? theme.colors.goldSubtle : theme.colors.textMuted, fontSize: 13 }}>{t.tagline}</Body>

                <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 12 }}>
                  <Heading size="xl" style={{ color: highlight ? "#FFF" : theme.colors.text }}>
                    {isFree ? "Free" : `₹${priceInr}`}
                  </Heading>
                  {!isFree ? (
                    <Body muted style={{ color: highlight ? theme.colors.goldSubtle : theme.colors.textMuted, marginLeft: 8 }}>
                      /{isAddon ? "one-time" : cycle === "yearly" ? "year" : "month"}
                    </Body>
                  ) : null}
                </View>

                {/* Show discount hint under yearly */}
                {cycle === "yearly" && monthly && yearly && !isFree && !isAddon ? (
                  <Body muted style={{ marginTop: 2, fontSize: 11, color: highlight ? theme.colors.goldSubtle : theme.colors.textMuted }}>
                    That's ≈ ₹{Math.round(yearly.price_inr / 12)}/month · instead of ₹{monthly.price_inr}
                  </Body>
                ) : null}

                <View style={{ height: 10 }} />
                {(t.features || []).map((f: string, i: number) => (
                  <View key={i} style={{ flexDirection: "row", marginTop: 6, alignItems: "flex-start" }}>
                    <Ionicons name="checkmark-circle" size={16} color={highlight ? theme.colors.gold : theme.colors.primary} style={{ marginTop: 2 }} />
                    <Body style={{ marginLeft: 8, flex: 1, color: highlight ? "#FFF" : theme.colors.text, fontSize: 14 }}>{f}</Body>
                  </View>
                ))}

                <View style={{ height: 14 }} />
                {isFree ? (
                  <Button title="Included" variant="outline" onPress={() => {}} disabled />
                ) : (
                  <Button
                    title={purchasing === plan ? "Processing…" : `Pay via ${isIndia ? "Razorpay" : "Stripe"}`}
                    variant={highlight ? "gold" : "primary"}
                    onPress={() => plan && purchase(plan)}
                    loading={purchasing === plan}
                    testID={`tier-${t.tier}-buy`}
                  />
                )}
              </Card>
            );
          })}
        </View>

        {success ? <Body style={{ color: theme.colors.success, marginTop: 14 }} testID="sub-success">{success}</Body> : null}
        {err ? <Body style={{ color: theme.colors.error, marginTop: 14 }} testID="sub-error">{err}</Body> : null}

        <Body muted style={{ fontSize: 11, marginTop: 24, textAlign: "center" }}>
          {isIndia ? "Indian users are routed to Razorpay automatically." : "International users are routed to Stripe automatically."}
        </Body>
      </ScrollView>
    </SafeAreaView>
  );
}

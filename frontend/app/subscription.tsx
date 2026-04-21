import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, Platform, ActivityIndicator, AppState } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Localization from "expo-localization";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { Heading, Body, Label, Button, Card } from "../src/ui";
import api, { formatApiError } from "../src/api";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export default function Subscription() {
  const { theme, user, refreshUser } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ stripe_session_id?: string; stripe_canceled?: string }>();
  const [plans, setPlans] = useState<any[]>([]);
  const [razorpay, setRazorpay] = useState<{ enabled: boolean; key_id?: string } | null>(null);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");
  const [polling, setPolling] = useState(false);

  const regionCode = (Localization.getLocales?.()[0]?.regionCode || "").toUpperCase();
  const isIndia = regionCode === "IN";

  useEffect(() => {
    (async () => {
      try {
        const [p, rz] = await Promise.all([api.get("/subscription/plans"), api.get("/subscription/razorpay/config")]);
        setPlans(p.data.plans || []);
        setRazorpay(rz.data);
      } catch {}
    })();
  }, []);

  // Auto-poll Stripe status when returning via success URL
  useEffect(() => {
    const sessionId = params.stripe_session_id as string | undefined;
    if (!sessionId) return;
    pollStripe(sessionId);
  }, [params.stripe_session_id]);

  const pollStripe = async (sessionId: string) => {
    setPolling(true); setErr(""); setSuccess("");
    for (let i = 0; i < 8; i++) {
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
        if (data.status === "expired") {
          setErr("Payment expired. Try again.");
          setPolling(false);
          return;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 1800));
    }
    setPolling(false);
    setErr("Still processing. Pull to refresh in a moment.");
  };

  const purchaseStripe = async (plan: string) => {
    setErr(""); setSuccess(""); setPurchasing(plan);
    try {
      const origin = Platform.OS === "web" ? window.location.origin : BACKEND;
      const { data } = await api.post("/subscription/stripe/checkout", { plan, origin_url: origin });
      if (Platform.OS === "web") {
        window.location.href = data.url;
      } else {
        const r = await WebBrowser.openAuthSessionAsync(data.url, `${origin}/subscription`);
        // After return, poll by session_id
        if (r.type === "success" || r.type === "dismiss") {
          await pollStripe(data.session_id);
        }
      }
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setPurchasing(null);
    }
  };

  const purchaseRazorpay = async (plan: string) => {
    setErr(""); setSuccess(""); setPurchasing(plan);
    try {
      const { data } = await api.post("/subscription/razorpay/create-order", { plan });
      // Mock mode: auto-verify locally
      if (data.mode === "mock") {
        const payment_id = `pay_mock_${Math.random().toString(36).slice(2, 12)}`;
        await api.post("/subscription/razorpay/verify", { order_id: data.order_id, payment_id });
        await refreshUser();
        setSuccess(plan === "kamasutra" ? "Kamasutra unlocked." : "Subscription activated.");
        setTimeout(() => setSuccess(""), 2500);
        return;
      }
      // Live mode: open Razorpay hosted checkout URL. We construct checkout URL manually; in production
      // a native razorpay-react-native SDK would be used. For now, we open a simple page pattern:
      setErr("Razorpay native checkout needs the react-native-razorpay module. Please install it or use Stripe for now.");
    } catch (e) {
      setErr(formatApiError(e));
    } finally {
      setPurchasing(null);
    }
  };

  const purchase = (plan: string) => {
    if (isIndia && razorpay?.enabled) purchaseRazorpay(plan);
    else if (isIndia && !razorpay?.enabled) purchaseRazorpay(plan); // mock fallback in India when keys not set
    else purchaseStripe(plan);
  };

  const gateway = isIndia ? (razorpay?.enabled ? "Razorpay (India)" : "Razorpay (test)") : "Stripe";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14, color: theme.colors.gold }}>Kamoraa Plus</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Choose your plan</Heading>
        <Body muted style={{ marginTop: 6, marginBottom: 10 }}>Unlimited daily cards and deeper guided experiences.</Body>

        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 18, gap: 6 }}>
          <Ionicons name="shield-checkmark" size={14} color={theme.colors.success} />
          <Body muted style={{ fontSize: 12 }}>Processed by {gateway}</Body>
        </View>

        {polling ? (
          <Card style={{ marginBottom: 14, backgroundColor: theme.colors.surfaceElevated }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <ActivityIndicator color={theme.colors.primary} />
              <Body style={{ marginLeft: 10 }}>Confirming your payment…</Body>
            </View>
          </Card>
        ) : null}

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
                title={purchasing === p.plan ? "Processing…" : `Pay via ${isIndia ? "Razorpay" : "Stripe"}`}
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

        <Body muted style={{ fontSize: 11, marginTop: 20, textAlign: "center" }}>
          {isIndia ? "Indian users are routed to Razorpay automatically." : "International users are routed to Stripe automatically."}
        </Body>
      </ScrollView>
    </SafeAreaView>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

const PROVIDERS = ["gemini", "openai", "anthropic"];

export default function AdminAiSettings() {
  const { theme, user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<any>({ provider: "gemini", model: "gemini-3-flash-preview", system_prompt: "", temperature: "0.7", max_tokens: "800", is_enabled: true, api_key: "" });
  const [preview, setPreview] = useState<string>("");
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/ai-settings");
      setForm({ provider: data.provider, model: data.model, system_prompt: data.system_prompt, temperature: String(data.temperature), max_tokens: String(data.max_tokens), is_enabled: data.is_enabled, api_key: "" });
      setPreview(data.api_key_preview || "");
    } catch (e) { setErr(formatApiError(e)); }
  }, []);
  useEffect(() => { if (user && user.role !== "admin") router.replace("/admin/login"); }, [user, router]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    setErr(""); setSaved(false);
    try {
      await api.put("/admin/ai-settings", {
        provider: form.provider,
        model: form.model,
        system_prompt: form.system_prompt,
        temperature: parseFloat(form.temperature) || 0.7,
        max_tokens: parseInt(form.max_tokens) || 800,
        is_enabled: !!form.is_enabled,
        api_key: form.api_key || "",
      });
      setForm((f: any) => ({ ...f, api_key: "" }));
      await load();
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setErr(formatApiError(e)); }
  };

  const inp = { backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  return (
    <AdminShell title="Intelligence" testID="admin-ai-page">
      <Heading size="xl">AI Assistant Settings</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>Powers "Ask Kamoraa" coach chat, AI date ideas and AI Love Tasks. Free users get 5 AI requests/day; Premium is unlimited.</Body>
      <Card>
        <Label>Provider</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8, marginBottom: 12 }}>
          {PROVIDERS.map((p) => (
            <TouchableOpacity key={p} onPress={() => setForm({ ...form, provider: p })} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: form.provider === p ? theme.colors.primary : "transparent" }}>
              <Body style={{ color: form.provider === p ? "#FFF" : theme.colors.text, fontSize: 12, textTransform: "capitalize" }}>{p}</Body>
            </TouchableOpacity>
          ))}
        </View>
        <Label>Model</Label>
        <TextInput value={form.model} onChangeText={(t) => setForm({ ...form, model: t })} placeholder="gemini-3-flash-preview / gemini-3.1-pro-preview …" placeholderTextColor={theme.colors.textMuted} style={[inp, { marginTop: 8 }]} testID="ai-model" autoCapitalize="none" />

        <Label>System prompt</Label>
        <TextInput value={form.system_prompt} onChangeText={(t) => setForm({ ...form, system_prompt: t })} multiline placeholder="Personality / instructions for the AI" placeholderTextColor={theme.colors.textMuted} style={[inp, { minHeight: 80, marginTop: 8 }]} />

        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Label>Temperature</Label>
            <TextInput value={form.temperature} onChangeText={(t) => setForm({ ...form, temperature: t })} keyboardType="numeric" style={[inp, { marginTop: 8 }]} placeholderTextColor={theme.colors.textMuted} />
          </View>
          <View style={{ flex: 1 }}>
            <Label>Max tokens</Label>
            <TextInput value={form.max_tokens} onChangeText={(t) => setForm({ ...form, max_tokens: t })} keyboardType="numeric" style={[inp, { marginTop: 8 }]} placeholderTextColor={theme.colors.textMuted} />
          </View>
        </View>

        <Label>API key {preview ? `(current: ${preview})` : "(blank = use GEMINI_API_KEY from server env)"}</Label>
        <TextInput value={form.api_key} onChangeText={(t) => setForm({ ...form, api_key: t })} secureTextEntry autoCapitalize="none" placeholder="Paste to update, leave blank to keep" placeholderTextColor={theme.colors.textMuted} style={[inp, { marginTop: 8 }]} testID="ai-key" />

        <TouchableOpacity onPress={() => setForm({ ...form, is_enabled: !form.is_enabled })} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, marginBottom: 12 }} testID="ai-enabled">
          <View style={{ width: 42, height: 24, borderRadius: 12, backgroundColor: form.is_enabled ? theme.colors.success : theme.colors.border, padding: 2 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFF", alignSelf: form.is_enabled ? "flex-end" : "flex-start" }} />
          </View>
          <Body style={{ fontSize: 13 }}>{form.is_enabled ? "Enabled" : "Disabled (no AI calls made)"}</Body>
        </TouchableOpacity>

        {err ? <Body style={{ color: theme.colors.error, marginBottom: 8 }}>{err}</Body> : null}
        <Button title={saved ? "Saved ✓" : "Save settings"} onPress={save} testID="ai-save" />
      </Card>
    </AdminShell>
  );
}

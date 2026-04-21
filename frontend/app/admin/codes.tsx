import React, { useCallback, useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/auth";
import AdminShell from "../../src/admin-shell";
import { Heading, Body, Card, Label, Button } from "../../src/ui";
import api, { formatApiError } from "../../src/api";

export default function AdminCodes() {
  const { user, theme } = useAuth();
  const router = useRouter();
  const [codes, setCodes] = useState<any[]>([]);
  const [decks, setDecks] = useState<any[]>([]);
  const [pickDeck, setPickDeck] = useState("");
  const [count, setCount] = useState("5");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const [c, d] = await Promise.all([api.get("/admin/unlock-codes"), api.get("/admin/decks")]);
      setCodes(c.data.codes || []);
      setDecks(d.data.decks || []);
      if (!pickDeck && d.data.decks?.[1]) setPickDeck(d.data.decks[1].id);
    } catch {}
  }, [pickDeck]);

  useFocusEffect(useCallback(() => { if (user && user.role !== "admin") router.replace("/admin/login"); else load(); }, [user, load, router]));

  const generate = async () => {
    setErr("");
    try {
      await api.post("/admin/unlock-codes", { deck_id: pickDeck, count: parseInt(count) || 1 });
      await load();
    } catch (e) { setErr(formatApiError(e)); }
  };

  const deckNameById = (id: string) => decks.find((d) => d.id === id)?.name || "—";

  return (
    <AdminShell title="Access" testID="admin-codes-page">
      <Heading size="xl">Unlock codes</Heading>
      <Body muted style={{ marginTop: 6, marginBottom: 20 }}>Generate codes for physical decks.</Body>

      <Card>
        <Label>Generate codes</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {decks.map((d) => (
            <TouchableOpacity key={d.id} onPress={() => setPickDeck(d.id)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: pickDeck === d.id ? theme.colors.primary : "transparent" }}>
              <Body style={{ color: pickDeck === d.id ? "#FFF" : theme.colors.text, fontSize: 12 }}>{d.name}</Body>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
          <TextInput value={count} onChangeText={setCount} keyboardType="numeric" placeholder="Count" placeholderTextColor={theme.colors.textMuted} style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: theme.colors.text, fontSize: 14, width: 80 }} />
          <Button title="Generate" onPress={generate} testID="admin-gen-codes" />
        </View>
        {err ? <Body style={{ color: theme.colors.error, marginTop: 8 }}>{err}</Body> : null}
      </Card>

      <View style={{ marginTop: 22, gap: 8 }}>
        {codes.map((c) => (
          <Card key={c.id} testID={`code-${c.code}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Body style={{ fontWeight: "700", letterSpacing: 2, fontFamily: "Courier" }}>{c.code}</Body>
                <Body muted style={{ fontSize: 12, marginTop: 4 }}>{deckNameById(c.deck_id)}</Body>
              </View>
              <Body style={{ color: c.is_used ? theme.colors.error : theme.colors.success, fontSize: 12, fontWeight: "600" }}>
                {c.is_used ? "Used" : "Available"}
              </Body>
            </View>
          </Card>
        ))}
      </View>
    </AdminShell>
  );
}

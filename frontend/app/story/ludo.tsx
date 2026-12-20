import React, { useRef, useState } from "react";
import { View, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth";
import { Body } from "../../src/ui";
import { GameSetup, GameTopBar, PlayerPills, WinnerOverlay, GameConfig } from "../../src/games/setup";
import { LudoBoard } from "../../src/games/ludo-board";
import { ChallengeModal, Challenge, INTENSITY_META } from "../../src/games/challenge-modal";
import { useDice, DiceButton, sleep, haptic } from "../../src/games/dice";
import { canMove, globalIndex, SAFE, FINISH } from "../../src/games/ludo-path";

const START = [[-1, -1], [-1, -1]];

export default function LoveLudo() {
  const { theme } = useAuth();
  const [game, setGame] = useState<GameConfig | null>(null);
  const tokRef = useRef(START);
  const [tokens, setTokens] = useState(START);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [rolled, setRolled] = useState(0);
  const [movable, setMovable] = useState<number[]>([]);
  const [challenge, setChallenge] = useState<(Challenge & { bonus: boolean }) | null>(null);
  const [winner, setWinner] = useState<number | null>(null);
  const [done, setDone] = useState(0);
  const [msg, setMsg] = useState("");
  const [boardW, setBoardW] = useState(0);
  const dice = useDice();
  const colors = [theme.colors.primary, theme.colors.violet];

  const setTok = (p: number, k: number, v: number) => {
    const n = tokRef.current.map((a) => [...a]); n[p][k] = v; tokRef.current = n; setTokens(n);
  };
  const reset = () => { tokRef.current = START; setTokens(START); setTurn(0); setWinner(null); setDone(0); setMsg(""); setMovable([]); setBusy(false); };

  if (!game) {
    return (
      <GameSetup title="Love Ludo" emoji="🎲" tagline="Classic Ludo for two — race your hearts home, one romantic challenge at a time."
        rules={["Roll a 6 to bring a token out", "Each player has 2 tokens", "Land on your partner to send them home (hearts & stars are safe)", "6s and captures earn a bonus roll", "Get both tokens to the centre to win"]}
        onStart={(g) => { reset(); setGame(g); }} />
    );
  }

  const name = game.names[turn];
  const opp = 1 - turn;

  const move = async (k: number, v: number) => {
    setMovable([]);
    const from = tokRef.current[turn][k];
    let final: number;
    if (from === -1) { final = 0; setTok(turn, k, 0); }
    else { final = from + v; for (let s = from + 1; s <= final; s++) { setTok(turn, k, s); await sleep(150); } }
    const g = globalIndex(turn, final);
    let captured = false;
    if (g >= 0 && !SAFE.has(g)) {
      tokRef.current[opp].forEach((p, j) => {
        if (globalIndex(opp, p) === g) { setTok(opp, j, -1); captured = true; }
      });
    }
    haptic(captured || final === FINISH ? "success" : "light");
    const idx = (g >= 0 ? g : 52 + final) % game.challenges.length;
    const note = captured ? `Captured! ${game.names[opp]} goes back home 💥` : final === FINISH ? "Token home! 🏠" : from === -1 ? "Out of base — let the love begin!" : "";
    setChallenge({ title: final === FINISH ? "Home" : final > 50 ? "Home stretch" : `Square ${g + 1}`, text: game.challenges[idx].text, note, bonus: v === 6 || captured || final === FINISH });
  };

  const roll = async () => {
    if (busy) return;
    setBusy(true); setMsg("");
    const v = await dice.roll();
    setRolled(v);
    const mine = tokRef.current[turn];
    const options = [0, 1].filter((k) => canMove(mine[k], v));
    if (!options.length) {
      setMsg(mine.every((t) => t === -1) ? `${name} needs a 6 to leave base` : `No moves for ${v} — passing turn`);
      await sleep(1100);
      setTurn(opp); setBusy(false);
      return;
    }
    if (options.length === 1 || mine[0] === mine[1]) { await move(options[0], v); return; }
    setMovable(options);
    setMsg(`${name}, tap a glowing token to move ${v}`);
  };

  const closeChallenge = (didIt: boolean) => {
    const bonus = challenge?.bonus;
    setChallenge(null);
    if (didIt) setDone((d) => d + 1);
    if (tokRef.current[turn].every((t) => t === FINISH)) { setWinner(turn); setBusy(false); return; }
    if (bonus) setMsg(`Bonus roll for ${name}! 🎉`); else setTurn(opp);
    setBusy(false);
  };

  const detail = (i: number) => {
    const t = tokens[i];
    const home = t.filter((x) => x === FINISH).length;
    const out = t.filter((x) => x >= 0 && x < FINISH).length;
    return `${out} out · ${home} home`;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top", "bottom"]}>
      <GameTopBar title="Love Ludo" subtitle={`${INTENSITY_META[game.intensity].emoji} ${INTENSITY_META[game.intensity].label} · ${done} challenges done`} onRestart={reset} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <PlayerPills names={game.names} colors={colors} turn={turn} detail={detail} />
        <View style={{ paddingHorizontal: 16, marginTop: 14, alignItems: "center" }} onLayout={(e) => setBoardW(Math.min(e.nativeEvent.layout.width - 32, 420))}>
          {boardW > 0 ? <LudoBoard size={boardW} tokens={tokens} colors={colors} names={game.names} turn={turn} movable={movable} onTokenPress={(k) => move(k, rolled)} /> : null}
        </View>
        <View style={{ alignItems: "center", marginTop: 18, gap: 10 }}>
          <Body testID="game-turn" style={{ fontWeight: "700", color: colors[turn] }}>{name}&apos;s turn</Body>
          <DiceButton dice={dice} onPress={roll} disabled={busy || winner !== null} color={colors[turn]} hint={dice.rolling ? "Rolling…" : movable.length ? "Choose a token" : busy ? "Moving…" : "Tap to roll"} />
          {msg ? <Body testID="game-msg" muted style={{ fontSize: 13, textAlign: "center", paddingHorizontal: 24 }}>{msg}</Body> : null}
        </View>
      </ScrollView>
      <ChallengeModal challenge={challenge} player={name} color={colors[turn]} intensity={game.intensity} onClose={closeChallenge} />
      <WinnerOverlay name={winner !== null ? game.names[winner] : null} done={done} onReplay={reset} />
    </SafeAreaView>
  );
}

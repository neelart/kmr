import React, { useRef, useState } from "react";
import { View, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth";
import { Body } from "../../src/ui";
import { GameSetup, GameTopBar, PlayerPills, WinnerOverlay, GameConfig } from "../../src/games/setup";
import { SnakesBoard, LADDERS, SNAKES } from "../../src/games/snakes-board";
import { ChallengeModal, Challenge, INTENSITY_META } from "../../src/games/challenge-modal";
import { useDice, DiceButton, sleep, haptic } from "../../src/games/dice";

export default function SnakesAndLadders() {
  const { theme } = useAuth();
  const [game, setGame] = useState<GameConfig | null>(null);
  const posRef = useRef([0, 0]);
  const [pos, setPos] = useState([0, 0]);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<(Challenge & { square: number }) | null>(null);
  const [winner, setWinner] = useState<number | null>(null);
  const [done, setDone] = useState(0);
  const [msg, setMsg] = useState("");
  const [boardW, setBoardW] = useState(0);
  const dice = useDice();
  const colors = [theme.colors.primary, theme.colors.violet];

  const setP = (i: number, v: number) => {
    const n = [...posRef.current]; n[i] = v; posRef.current = n; setPos(n);
  };
  const reset = () => { posRef.current = [0, 0]; setPos([0, 0]); setTurn(0); setWinner(null); setDone(0); setMsg(""); setBusy(false); };

  if (!game) {
    return (
      <GameSetup title="Love Ladders" emoji="🪜" tagline="Snakes & Ladders for two — every square holds a romantic challenge."
        rules={["Take turns rolling on one phone", "Ladders lift you up, snakes slide you down", "Do the challenge on the square you land on", "First to reach 100 wins"]}
        onStart={(g) => { reset(); setGame(g); }} />
    );
  }

  const name = game.names[turn];
  const roll = async () => {
    if (busy) return;
    setBusy(true); setMsg("");
    const v = await dice.roll();
    const from = posRef.current[turn];
    const target = from + v;
    if (target > 100) {
      setMsg(`${name} rolled ${v} — needs exactly ${100 - from} to finish`);
      await sleep(1100);
      setTurn(1 - turn); setBusy(false);
      return;
    }
    for (let s = from + 1; s <= target; s++) { setP(turn, s); await sleep(160); }
    let final = target;
    let note = "";
    if (LADDERS[target]) { final = LADDERS[target]; note = `Ladder! Climb up to ${final} 🪜`; }
    else if (SNAKES[target]) { final = SNAKES[target]; note = `Snake! Slide down to ${final} 🐍`; }
    if (final !== target) { await sleep(300); setP(turn, final); }
    haptic(final === 100 ? "success" : "light");
    const ch = game.challenges[(final - 1) % game.challenges.length];
    setChallenge({ square: final, title: final === 100 ? "Square 100 · Finish" : `Square ${final}`, text: ch.text, note });
  };

  const closeChallenge = (didIt: boolean) => {
    const sq = challenge?.square;
    setChallenge(null);
    if (didIt) setDone((d) => d + 1);
    if (sq === 100) setWinner(turn); else setTurn(1 - turn);
    setBusy(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top", "bottom"]}>
      <GameTopBar title="Love Ladders" subtitle={`${INTENSITY_META[game.intensity].emoji} ${INTENSITY_META[game.intensity].label} · ${done} challenges done`} onRestart={reset} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <PlayerPills names={game.names} colors={colors} turn={turn} detail={(i) => (pos[i] ? `Square ${pos[i]}` : "Start")} />
        <View style={{ paddingHorizontal: 16, marginTop: 14, alignItems: "center" }} onLayout={(e) => setBoardW(Math.min(e.nativeEvent.layout.width - 32, 420))}>
          {boardW > 0 ? <SnakesBoard size={boardW} positions={pos} colors={colors} names={game.names} /> : null}
        </View>
        <View style={{ alignItems: "center", marginTop: 18, gap: 10 }}>
          <Body testID="game-turn" style={{ fontWeight: "700", color: colors[turn] }}>{name}&apos;s turn</Body>
          <DiceButton dice={dice} onPress={roll} disabled={busy || winner !== null} color={colors[turn]} hint={dice.rolling ? "Rolling…" : busy ? "Moving…" : "Tap to roll"} />
          {msg ? <Body testID="game-msg" muted style={{ fontSize: 13, textAlign: "center", paddingHorizontal: 24 }}>{msg}</Body> : null}
        </View>
      </ScrollView>
      <ChallengeModal challenge={challenge} player={name} color={colors[turn]} intensity={game.intensity} onClose={closeChallenge} />
      <WinnerOverlay name={winner !== null ? game.names[winner] : null} done={done} onReplay={reset} />
    </SafeAreaView>
  );
}

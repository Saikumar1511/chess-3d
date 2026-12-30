import Account, { type Profile } from "./components/Account";
import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import PrivateInvite from "./components/PrivateInvite";
import type { Difficulty } from "./services/computer";
import MatchClock from "./components/MatchClock";
import { apiRequest, matchGame, sendOffer, inheritSeats, type OfferAction } from "./services/gameApi";
import ChessBoard from "./components/ChessBoard";
import { createGame, finishGame, getGame, getGames, hasSeat, joinGame } from "./services/gameApi";
import type { GameResponse } from "./services/gameTypes";
import { newLocal, localClock, localResult, resultLabel, type LocalGame } from "./services/lobby";
import "./App.css";

function readLocalGames(localKey: string): LocalGame[] {
  const saved: LocalGame[] = JSON.parse(localStorage.getItem(localKey) ?? "[]");
  const legacy = sessionStorage.getItem(localKey);
  if (legacy) {
    saved.push(...JSON.parse(legacy));
    localStorage.setItem(localKey, JSON.stringify(saved));
    sessionStorage.removeItem(localKey);
  }
  return saved;
}

function readInvite() {
  return /^#invite=(\d+)\.([\w-]{43})$/.exec(location.hash);
}

const modes = ["One device", "Computer", "Invite", "Join", "Random", "Watch"] as const;
type Mode = typeof modes[number];

function ownsGame(id: number) {
  return hasSeat(id, "WHITE") || hasSeat(id, "BLACK");
}

function App() {
  const [profile, change] = useState<Profile | null | undefined>();
  useEffect(() => {
    let active = true;
    apiRequest<{ profile?: Profile }>("/account")
      .then(data => { if (active) change(data.profile ?? null); })
      .catch(() => { if (active) change(null); });
    return () => { active = false; };
  }, []);
  if (profile === undefined) return <main className="game-container lobby">Loading games...</main>;
  return <Lobby key={profile?.username ?? ""} profile={profile} change={change} />;
}

function Lobby({ profile, change }: { profile: Profile | null; change: (p: Profile | null) => void }) {
  const username = profile?.username;
  const localKey = "chess.localGames" + (username ? "." + username : "");
  const [archiveError, setArchiveError] = useState("");
  const archived = useRef(new Set<string>());
  const newGame = (white: string, black: string, time: number) => {
    const game = newLocal(white, black, time);
    if (username) {
      game.owner = username;
      game.archiveId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
    }
    return game;
  };
  const awaiting = useRef<number | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [clockTick, setClockTick] = useState(Date.now);
  const [invite, setInvite] = useState(readInvite);
  const [mode, setMode] = useState<Mode>(invite ? "Join" : "One device");
  useEffect(() => {
    function followLink() {
      const match = readInvite();
      setInvite(match);
      setId(match?.[1] ?? "");
      if (match) setMode("Join");
    }
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);
  const [privateGame, setPrivateGame] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [spectator, setSpectator] = useState(false);
  function clearInvite() {
    if (invite) window.history.replaceState(null, "", location.pathname + location.search);
    setInvite(null);
  }
  const [name, setName] = useState("");
  const [black, setBlack] = useState("");
  const [id, setId] = useState(invite?.[1] ?? "");
  const [games, setGames] = useState<GameResponse[]>([]);
  const [online, setOnline] = useState<boolean | null>(null);
  const [server, setServer] = useState<GameResponse | null>(null);
  const [locals, setLocals] = useState<LocalGame[]>(() => {
    try {
      return readLocalGames(localKey);
    } catch {
      return [];
    }
  });
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const local = index === null ? null : locals[index];
  const playing = !!(local || server);
  const results = useMemo(() => locals.map(g => localResult(g, clockTick)), [locals, clockTick]);
  useEffect(() => {
    const now = Date.now();
    const deadlines = locals.flatMap((g, i) => {
      if (!g.minutes || results[i] || !g.started) return [];
      return [g.started + ((g.moves.length % 2 ? g.blackMs : g.whiteMs) ?? 0)];
    });
    if (!deadlines.length) return;
    const timer = window.setTimeout(() => setClockTick(Date.now()), Math.max(0, Math.min(...deadlines) - now));
    return () => window.clearTimeout(timer);
  }, [locals, results]);
  useEffect(() => {
    if (!username || playing) return;
    let disposed = false;
    apiRequest<string[]>("/account/history").then(entries => {
      if (disposed) return;
      const records: LocalGame[] = [];
      for (const entry of entries) {
        try {
          const game: LocalGame = JSON.parse(entry);
          if (!game.archiveId || game.owner !== username || typeof game.whitePlayerName !== "string" ||
              typeof game.blackPlayerName !== "string" || !Array.isArray(game.moves) || !localResult(game)) continue;
          archived.current.add(game.archiveId);
          records.push(game);
        } catch { /* Ignore malformed legacy entries. */ }
      }
      const current = readLocalGames(localKey);
      const missing = records.filter(g => !current.some(item => item.archiveId === g.archiveId));
      if (missing.length) {
        const next = [...current, ...missing];
        localStorage.setItem(localKey, JSON.stringify(next));
        setLocals(next);
      }
    }).catch(() => { if (!disposed) setArchiveError("Unable to load your saved local history."); });
    return () => { disposed = true; };
  }, [username, playing, localKey]);

  useEffect(() => {
    if (!username) return;
    for (const [i, game] of locals.entries()) {
      const id = game.archiveId;
      if (!results[i] || !id || game.owner !== username || archived.current.has(id)) continue;
      archived.current.add(id);
      apiRequest("/account/history", { method: "POST", body: JSON.stringify({ id, content: JSON.stringify(game) }) })
        .then(() => setArchiveError(""))
        .catch(() => { archived.current.delete(id); setArchiveError("Saved locally. Sign in and refresh to retry history sync."); });
    }
  }, [username, locals, results, online, playing]);
  const waiting = server?.status === "WAITING";
  const shared = server && !server.accountSeat && hasSeat(server.id, "WHITE") && hasSeat(server.id, "BLACK");
  const seat = !spectator && server && (server.accountSeat ?? (shared ? server.currentTurn : hasSeat(server.id, "WHITE") ? "WHITE" : "BLACK"));
  const board = local ?? server;
  const isLocal = mode === "One device";
  const vsComputer = mode === "Computer";
  const random = mode === "Random";
  const watching = mode === "Watch";
  const joining = mode === "Join";

  useEffect(() => {
    window.scrollTo(0, 0);
    if (playing) return;
    let disposed = false;
    let timer: number;
    let request = 0;
    async function refresh() {
      const current = ++request;
      try {
        const list = await getGames();
        const account = await apiRequest<{ profile?: Profile }>("/account");
        if (!disposed && current === request) change(account.profile ?? null);
        if (!disposed && current === request) {
          setGames(list);
          setOnline(true);
        }
      } catch {
        if (!disposed && current === request) setOnline(false);
      } finally {
        if (!disposed && current === request) timer = window.setTimeout(refresh, 10000);
      }
    }
    function reconnect() {
      window.clearTimeout(timer);
      void refresh();
    }
    window.addEventListener("online", reconnect);
    void refresh();
    return () => {
      window.removeEventListener("online", reconnect);
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [playing, change]);

  useEffect(() => {
    function refreshLocal(event: StorageEvent) {
      if (event.key !== localKey) return;
      const saved = readLocalGames(localKey);
      if (index !== null && JSON.stringify(saved[index]) !== JSON.stringify(local)) {
        setIndex(null);
        setError("This board changed in another tab. Resume to see its latest position.");
      }
      setLocals(saved);
    }
    window.addEventListener("storage", refreshLocal);
    return () => window.removeEventListener("storage", refreshLocal);
  }, [index, local, localKey]);

  function save(next: LocalGame[]) {
    try {
      const latest = readLocalGames(localKey);
      if (JSON.stringify(latest) !== JSON.stringify(locals)) {
        setLocals(latest);
        setIndex(null);
        setError("Your games changed in another tab. Please try again.");
        return false;
      }
      localStorage.setItem(localKey, JSON.stringify(next));
    } catch {
      setError("Unable to save this move. Check browser storage and resume the last saved position.");
      setIndex(null);
      return false;
    }
    setClockTick(Date.now());
    setLocals(next);
    return true;
  }

  function updateLocal(change: Partial<LocalGame>) {
    if (!local || localResult(local)) {
      setClockTick(Date.now());
      return;
    }
    if (change.moves || change.ended) {
      change = { ...change, ...localClock(local, Date.now()), drawOffered: false };
    }
    save(locals.map((game, i) => i === index ? { ...game, ...change } : game));
  }

  function leave() {
    if (server) setGames(previous => [
      ...previous.filter(game => game.id !== server.id), server,
    ]);
    awaiting.current = null;
    clearInvite();
    setSpectator(false);
    setServer(null);
    setIndex(null);
    setClockTick(Date.now());
    setError("");
    setName("");
    setBlack("");
    setId("");
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to open the game.");
    } finally {
      setBusy(false);
    }
  }

  function start() {
    const playerName = username ?? name.trim();
    const blackPlayerName = black.trim();
    setError("");
    if (!playerName || (isLocal && !blackPlayerName)) return;
    if (vsComputer) {
      const game = newGame(playerName, "Computer (" + difficulty + ")", minutes);
      game.computer = { difficulty, color: "b" };
      if (save([...locals, game])) setIndex(locals.length);
      return;
    }
    if (isLocal) {
      if (playerName.toLowerCase() === blackPlayerName.toLowerCase()) {
        setError("Choose different names for White and Black.");
        return;
      }
      if (save([...locals, newGame(playerName, blackPlayerName, minutes)])) setIndex(locals.length);
      return;
    }
    void run(async () => {
      if (random) {
        const existing = games.find(g => g.matchmaking && g.status === "WAITING" && (g.accountSeat || ownsGame(g.id)));
        if (existing) {
          const current = await getGame(existing.id);
          if (current.status !== "COMPLETED") {
            setServer(current);
            return;
          }
        }
        setServer(await matchGame(playerName, minutes));
        return;
      }
      if (!joining) {
        setServer(await createGame(playerName, minutes, privateGame));
        return;
      }
      const number = Number(id);
      if (!Number.isSafeInteger(number) || number < 1) throw Error("Enter a valid game ID.");
      if (ownsGame(number) || games.some(g => g.id === number && g.accountSeat)) throw Error("You already have a seat. Open this game from Your games.");
      try {
        setServer(await joinGame(number, playerName, invite?.[2]));
        clearInvite();
      } catch (cause) {
        if (invite) throw Error("Could not join. Check your connection, use a different name from White and make sure the link is still open.");
        throw cause;
      }
    });
  }

  function finish() {
    if (local) {
      if (window.confirm("End this game for both players? You can still review the moves.")) {
        updateLocal({ ended: true });
      }
    } else if (server && seat) {
      const question = waiting ? "Cancel this invitation?" :
        "Resign as " + (seat === "WHITE" ? "White" : "Black") + "? Your opponent wins.";
      if (!server.matchmaking && !window.confirm(question)) return;
      void run(async () => {
        const result = await finishGame(server.id, seat, waiting ? "cancel" : "resign");
        if (waiting) {
          leave();
          setGames(previous => previous.filter(game => game.id !== server.id));
        }
        else setServer(result);
      });
    }
  }

  const syncBoard = useCallback((next: GameResponse) => {
    setServer(current => {
      if (!current || current.id !== next.id || current.boardRevision > next.boardRevision) return current;
      if (current.status === "COMPLETED" && next.status === "ACTIVE" &&
          current.boardRevision === next.boardRevision) return current;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!server || server.status !== "COMPLETED") return;
    if (server.offeredBy === seat && server.offeredBy) {
      awaiting.current = server.id;
    } else if (server.id === awaiting.current) {
      awaiting.current = null;
      if (server.rematchId) openRematch(server);
    }
  }, [server, seat]);

  function openRematch(game: GameResponse) {
    inheritSeats(game);
    const id = game.rematchId;
    if (id) void run(async () => setServer(await getGame(id)));
  }

  function offer(action: OfferAction) {
    if (local) {
      if (action === "REMATCH" || action === "SWAP") {
        const { whitePlayerName: w, blackPlayerName: b } = local;
        const next = newGame(action === "SWAP" ? b : w, action === "SWAP" ? w : b, local.minutes ?? 0);
        if (local.computer) {
          const color = local.computer.color;
          next.computer = { ...local.computer, color: action === "SWAP" ? (color === "w" ? "b" : "w") : color };
        }
        if (save([...locals, next])) setIndex(locals.length);
      } else if (action === "ACCEPT") {
        updateLocal({ ended: true, result: "AGREED_DRAW" });
      } else updateLocal({ drawOffered: action === "DRAW" });
    } else if (server && seat) {
      void run(async () => {
        const actor = shared && server.offeredBy && action !== "CANCEL"
          ? (server.offeredBy === "WHITE" ? "BLACK" : "WHITE") : seat;
        const updated = await sendOffer(server, actor, action);
        if (updated.rematchId) {
          inheritSeats(updated);
          setServer(await getGame(updated.rematchId));
        } else setServer(updated);
      });
    }
  }

  if (board) {
    const finished = index === null ? server?.status === "COMPLETED" : !!results[index];
    const outcome = index === null ? resultLabel(server?.gameResult ?? null) : results[index];
    const winner = outcome.startsWith("White wins") ? board.whitePlayerName :
      outcome.startsWith("Black wins") ? board.blackPlayerName : null;
    const pending = server?.offeredBy || (!finished && local?.drawOffered);
    const mine = server && !shared && server.offeredBy === seat;
    const offerName = !finished ? "draw" : server?.offerType === "SWAP" ? "rematch with swapped colors" : "rematch";
    const actions = pending ? <>
      <span>{local ? "Draw offered. Pass to the other player." : (mine ? "You offered a " : "Opponent offered a ") + offerName + "."}</span>
      {mine ? <button onClick={() => offer("CANCEL")}>Withdraw</button> : <>
        <button onClick={() => offer("ACCEPT")}>Accept</button>
        <button onClick={() => offer("DECLINE")}>Decline</button>
      </>}
    </> : finished ? server?.rematchId ?
      <button onClick={() => openRematch(server)}>Open rematch</button> :
      <>
        <button onClick={() => offer("REMATCH")}>Rematch</button>
        <button onClick={() => offer("SWAP")}>Rematch &amp; swap colors</button>
      </> : <button onClick={() => offer("DRAW")}>Offer draw</button>;
    return (
      <main className="game-container match">
        <header className="match-bar">
          <button onClick={waiting && server.matchmaking ? finish : leave} disabled={busy}>&larr; Lobby</button>
          <div>
            <strong>{board.whitePlayerName} (White) {board.blackPlayerName && <>vs {board.blackPlayerName} (Black)</>}</strong>
            <small>{server ? "Game #" + server.id : local?.computer ? "Computer / " + local.computer.difficulty : "One device"}
              {server?.rated && " / Rated"}
              {spectator && " / Spectator"}
              {server && !spectator && !shared && (seat === "WHITE" ? " / You are White" : " / You are Black")}
              {shared && " / Shared board"}
            </small>
          </div>
          {!spectator && !finished && !server?.matchmaking && <button className="danger" disabled={busy} onClick={finish}>
            {waiting ? "Cancel invite" : local ? "End game" : shared ? "Resign as " + seat : "Resign"}
          </button>}
        </header>
        {error && <p role="alert">{error}</p>}
        {server?.gameResult === "EXPIRED" && <p role="status">{server.matchmaking ? "No match found. Return to the lobby to search again." : "This invitation expired after 24 hours. Return to the lobby to invite again."}</p>}
        {server?.gameResult === "CANCELLED" && <p role="status">Invitation cancelled.</p>}
        {waiting && server.matchmaking && <section className="panel">
          <h2>Finding an opponent...</h2>
          <p>{server.minutes ? server.minutes + " minutes per side" : "Untimed"} &middot; The search ends after two minutes. Returning to the lobby cancels it.</p>
          <button className="primary" disabled={busy} onClick={finish}>Cancel search</button>
        </section>}
        {waiting && !server.matchmaking && <section className="panel">
          <h2>Waiting for Black</h2>
          {server.privateGame ? <PrivateInvite id={server.id} /> : <p>{server.minutes ? server.minutes + " minutes per side. " : ""}Share game ID <strong>#{server.id}</strong>. Your opponent can select Join and enter this ID on their device.</p>}
          <p>The board opens when they join. Unused invitations expire after 24 hours.</p>
        </section>}
        {board.blackPlayerName && <>
          {finished ? <section className="outcome" role="status">
            <small>GAME OVER</small>
            <h2>{winner ? winner + " wins" : outcome}</h2>
            {server?.accountSeat && server.ratingChange != null && <p>
              Elo change {server.accountSeat === "WHITE" ? server.ratingChange : -server.ratingChange}
            </p>}
            {winner && <p>{outcome.endsWith("wins") ? outcome + " by checkmate" : outcome}</p>}
            {!spectator && <fieldset className="match-actions" disabled={busy}>{actions}</fieldset>}
          </section> : <>
            {!!board.minutes && <MatchClock board={board} />}
            {!spectator && !local?.computer && !server?.undoRequestedBy && <fieldset className="match-actions" disabled={busy}>{actions}</fieldset>}
          </>}
        </>}
        <ChessBoard key={server ? "server" + server.id : "local" + index}
          spectator={spectator} computer={local?.computer}
          game={server} shared={!!shared} ended={!!local && finished}
          playerName={(seat === "BLACK" ? board.blackPlayerName : board.whitePlayerName) ?? ""}
          initialMoves={local?.moves} onLocalChange={moves => updateLocal({ moves })}
          onGameUpdated={syncBoard} />
      </main>
    );
  }

  const liveGames = games.filter(g => g.status === "ACTIVE" && !g.privateGame && !g.accountSeat && !ownsGame(g.id));
  const invitations = games.filter(g => g.status === "WAITING" && !g.privateGame && !g.matchmaking && !g.accountSeat && !ownsGame(g.id));
  const rows = [
    ...locals.map((g, i) => ({
      ...g, key: "Local #" + (i + 1), result: results[i],
      detail: (g.moves.length % 2 ? "Black" : "White") + " to move",
      open: () => { setError(""); setIndex(i); },
    })).reverse(),
    ...games.filter(g => (g.accountSeat || ownsGame(g.id)) && g.gameResult !== "CANCELLED" && g.gameResult !== "EXPIRED").map(g => ({
      ...g, key: (g.privateGame ? "Private #" : "Game #") + g.id, result: g.status === "COMPLETED" ? resultLabel(g.gameResult) : "",
      detail: g.matchmaking ? "Searching" : g.status === "WAITING" ? "Waiting for Black" :
        (g.currentTurn === "WHITE" ? "White" : "Black") + " to move",
      open: () => run(async () => {
        const saved = await getGame(g.id);
        if (saved.gameResult === "CANCELLED") throw Error("This invitation was cancelled.");
        setServer(saved);
      }),
    })).reverse(),
  ];
  function list(done: boolean) {
    return rows.filter(row => !!row.result === done).map(row => (
      <div className="match-row" key={row.key}>
        <div><strong>{row.whitePlayerName}{row.blackPlayerName && " vs " + row.blackPlayerName}</strong>
          <small>{row.key} {row.minutes ? " / " + row.minutes + " min" : ""} &middot; {row.result || row.detail}</small>
        </div>
        <button disabled={busy} onClick={row.open}>{done ? "Review" : row.blackPlayerName || ("matchmaking" in row && row.matchmaking) ? "Resume" : "Open invite"}</button>
      </div>
    ));
  }
  const current = list(false);
  const history = list(true);

  return (
    <main className="game-container lobby">
      <header className="game-header"><h1>ANIMAL CHESS</h1>
        <Account profile={profile} change={change} />
      </header>
      {archiveError && <p role="alert">{archiveError}</p>}
      <section className="panel">
        <nav aria-label="Play options">
          {modes.map(option => <button key={option} aria-pressed={option === mode} disabled={busy}
            onClick={() => { if (mode !== option) { clearInvite(); setId(""); setMode(option); setError(""); setName(""); } }}>
            {option}
          </button>)}
        </nav>
        {watching ? <>
          <p>Watch a public game live. You can review moves while the players continue.</p>
          {online && !liveGames.length && <p>No public games in progress.</p>}
          <div className="invites">{liveGames.map(g =>
            <button key={g.id} disabled={busy} onClick={() => {
              setError("");
              setSpectator(true);
              setServer(g);
            }}>#{g.id} &middot; {g.whitePlayerName} vs {g.blackPlayerName}</button>)}</div>
        </> : <>
        <p>{vsComputer ? "Play White against the computer. Swap colors in a rematch." :
          random ? "Find an opponent with the same time control. Matched games are public." :
          invite ? "Private game #" + id + ". Enter your name to join as Black." :
          mode === "Invite" && privateGame ? "Invite one player by link. This game stays hidden from spectators." :
          isLocal ? "Take turns on this device. White moves first." : joining
          ? "Play as Black. Enter a game ID or select an open invitation."
          : "Play as White. Anyone with the game ID or access to the lobby can join as Black."}</p>
        <form onSubmit={event => { event.preventDefault(); start(); }}>
          <label>{isLocal ? "White" : "Your name"}
            <input required placeholder={isLocal ? "White player" : "Your name"} readOnly={!!username} value={username ?? name}
              onChange={e => setName(e.target.value)} />
          </label>
          {isLocal && <label>Black<input required placeholder="Black player" value={black}
            onChange={e => setBlack(e.target.value)} /></label>}
          {vsComputer && <label>Difficulty<select value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty)}>
            <option>Easy</option><option>Medium</option><option>Hard</option>
          </select></label>}
          {mode === "Invite" && <label>Access<select value={privateGame ? "Private" : "Public"} onChange={e => setPrivateGame(e.target.value === "Private")}>
            <option>Public</option><option>Private</option>
          </select></label>}
          {joining && !invite && <label>Game ID<input required inputMode="numeric" pattern="[0-9]+" value={id}
            onChange={e => setId(e.target.value)} /></label>}
          {!joining && <label>Time per side<select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
            {[0, 3, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m ? m + " min" : "Untimed"}</option>)}
          </select></label>}
          <button className="primary" disabled={busy || !(username ?? name).trim() || (isLocal && !black.trim()) || (joining && !id)}>
            {random ? "Find match" : isLocal || vsComputer ? "Start game" : joining ? "Join game" : "Create invite"}
          </button>
        </form>
        {!joining && minutes > 0 && <p>Clocks run even when you leave the board.</p>}
        {joining && !invite && <div className="invites">
          {!invitations.length && online && <p>No open invitations.</p>}
          {invitations.map(g => <button key={g.id} aria-pressed={id === String(g.id)}
            onClick={() => setId(String(g.id))}>#{g.id} &middot; {g.whitePlayerName} ({g.minutes ? g.minutes + " min" : "untimed"})</button>)}
        </div>}
        </>}
      </section>
      {error && <p role="alert">{error}</p>}
      {online === false && <p role="status">Unable to refresh online games. Retrying automatically. You can still play on one device.</p>}
      <section className="library">
        <h2>Your games</h2>
        <p>{profile ? "Online games and finished local games follow your account. Unfinished local games stay in this browser." :
          "Guest games stay in this browser. Clearing site data removes access."} Timed games keep running.</p>
        {current.length ? current : <p>No games in progress in this browser.</p>}
        {!!history.length && <details><summary>Finished games ({history.length})</summary>{history}</details>}
      </section>
    </main>
  );
}

export default App;

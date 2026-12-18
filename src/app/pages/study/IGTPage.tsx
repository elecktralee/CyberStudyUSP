import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { StudyLayout } from "../../components/StudyLayout";
import { VictoryConfettiCanvas } from "../../components/VictoryConfettiCanvas";
import {
  drawLoss,
  IGT_DECKS,
  IGT_INITIAL_BALANCE,
  IGT_RANDOMIZATION_GROUPS,
  IGT_TOTAL_TRIALS,
  initPools,
  isAdvantageous,
  type DeckId,
  type DeckPools,
} from "../../data/igt-config";
import { studyApi } from "../../utils/api";
import { enqueuePendingSync, isNetworkError } from "../../utils/pendingSync";
import {
  getOwnedDraft,
  getParticipantId,
  markStepComplete,
  requireParticipant,
  setOwnedDraft,
  STORAGE_KEYS,
  storage,
} from "../../utils/storage";

interface HoverEvent {
  deck: DeckId;
  enter_ms: number;
  exit_ms: number;
}

interface Trial {
  trial_number: number;
  deck_chosen: DeckId;
  deck_position: number;
  gain: number;
  loss: number;
  net_gain: number;
  running_total: number;
  response_time_ms: number;
  mouse_hovers: HoverEvent[];
  hover_switches: number;
  advantageous: boolean;
  input_type: string;
  deck_tap_x: number | null;
  deck_tap_y: number | null;
  click_x: number | null;
  click_y: number | null;
  screen_taps: ScreenTap[];
  mouse_trail: MousePoint[];
  // Pausas: horário (ms desde 1970) da escolha e da coleta, tempo com a página escondida
  // antes da escolha e na tela de resultado, e se a jogada veio logo após a pessoa voltar ao jogo
  ts_escolha?: number;
  ts_coleta?: number | null;
  oculto_ms?: number;
  oculto_resultado_ms?: number;
  retomada?: boolean;
  retomada_apos_ms?: number | null;
}

// Trilha do mouse no PC durante a escolha (amostrada), para o mapa de hesitação
interface MousePoint {
  x: number;
  y: number;
  t_ms: number;
  alvo: string;
  bx: number | null;
  by: number | null;
}

// Cada toque na tela do jogo: posição, instante desde o início da rodada e onde caiu
interface ScreenTap {
  x: number | null;
  y: number | null;
  t_ms: number;
  alvo: string;
  fase: "escolha" | "resultado";
  vw: number;
  vh: number;
  bx: number | null;
  by: number | null;
}

type Phase = "instructions" | "choosing" | "feedback" | "saving" | "results";

const REWARD_COUNT = 14;

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

// Verso clássico vermelho #ff4c4c com estrela dourada e moldura branca (sem letras A/B/C/D)
function ClassicRedCardBackSvg() {
  return (
    <svg viewBox="0 0 140 210" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>
      <rect x="0" y="0" width="140" height="210" rx="10" fill="#ffffff" />
      <rect x="8" y="8" width="124" height="194" rx="6" fill="#ff4c4c" />
      <rect
        x="12"
        y="12"
        width="116"
        height="186"
        rx="4"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeDasharray="2.5 3.5"
      />
      <rect x="17" y="17" width="106" height="176" rx="3" fill="none" stroke="#ffffff" strokeWidth="1.6" />
      <rect x="21" y="21" width="98" height="168" rx="2" fill="none" stroke="#ffffff" strokeWidth="0.9" />
      <polygon points="21,36 21,21 36,21" fill="#ffffff" fillOpacity="0.28" />
      <polygon points="119,36 119,21 104,21" fill="#ffffff" fillOpacity="0.28" />
      <polygon points="21,174 21,189 36,189" fill="#ffffff" fillOpacity="0.28" />
      <polygon points="119,174 119,189 104,189" fill="#ffffff" fillOpacity="0.28" />
      <path
        d="M21 76 L27 76 M21 105 L29 105 M21 134 L27 134 M119 76 L113 76 M119 105 L111 105 M119 134 L113 134"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <polygon points="70,30 82,42 70,54 58,42" fill="none" stroke="#ffffff" strokeWidth="1.5" />
      <polygon points="70,35 76,42 70,49 64,42" fill="#ffffff" />
      <polygon points="70,156 82,168 70,180 58,168" fill="none" stroke="#ffffff" strokeWidth="1.5" />
      <polygon points="70,161 76,168 70,175 64,168" fill="#ffffff" />
      <path
        d="M34 58 C50 48, 90 48, 106 58 M34 152 C50 162, 90 162, 106 152"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M36 66 Q70 54 104 66 M36 144 Q70 156 104 144"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      <circle
        cx="70"
        cy="105"
        r="36"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2"
        strokeDasharray="2.4 3.8"
        strokeLinecap="round"
      />
      <circle cx="70" cy="105" r="30" fill="#ffffff" fillOpacity="0.16" stroke="#fde68a" strokeWidth="1.6" />
      <path
        d="M70 72 L76.5 96.5 L101 105 L76.5 113.5 L70 138 L63.5 113.5 L39 105 L63.5 96.5 Z"
        fill="#fde68a"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M70 84 L74 99 L89 105 L74 111 L70 126 L66 111 L51 105 L66 99 Z" fill="#f59e0b" />
      <polygon points="70,96 76,105 70,114 64,105" fill="#ffffff" />
    </svg>
  );
}

export default function IGTPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("instructions");
  const [balance, setBalance] = useState(IGT_INITIAL_BALANCE);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [pools, setPools] = useState<DeckPools>(() => initPools());
  const [lastTrial, setLastTrial] = useState<Trial | null>(null);
  const [group, setGroup] = useState(0);
  const [chosenDeck, setChosenDeck] = useState<DeckId | null>(null);
  const [apiError, setApiError] = useState("");
  const [savedOffline, setSavedOffline] = useState(false);

  const rewardCardUri = useMemo(() => {
    const idx = Math.floor(Math.random() * REWARD_COUNT) + 1;
    return `/cards/rewards/reward-${String(idx).padStart(2, "0")}.svg`;
  }, []);

  const trialStartTime = useRef<number>(Date.now());
  const hoverEventsRef = useRef<HoverEvent[]>([]);
  const progressTimer = useRef<number | null>(null);
  const latestTrialsRef = useRef<Trial[]>([]);
  const latestPoolsRef = useRef<DeckPools | null>(null);
  const latestBalanceRef = useRef<number>(IGT_INITIAL_BALANCE);
  const screenTapsRef = useRef<ScreenTap[]>([]);

  const mouseTrailRef = useRef<MousePoint[]>([]);
  // Tempo com a página escondida (tela apagada, outro app ou aba) desde o último zeramento
  const ocultoDesdeRef = useRef<number | null>(document.visibilityState === "hidden" ? Date.now() : null);
  const ocultoAcumRef = useRef(0);
  const tomarOculto = () => {
    const agora = Date.now();
    const total = ocultoAcumRef.current + (ocultoDesdeRef.current != null ? agora - ocultoDesdeRef.current : 0);
    ocultoAcumRef.current = 0;
    if (ocultoDesdeRef.current != null) ocultoDesdeRef.current = agora;
    return total;
  };
  // Preenchido quando o jogo é reaberto com jogadas já feitas; vai na próxima jogada
  const retomadaRef = useRef<{ apos_ms: number | null } | null>(null);
  const relToTable = (x: number, y: number) => {
    const r = document.querySelector(".table-stage")?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0
      ? { bx: Math.round(((x - r.left) / r.width) * 1000) / 1000, by: Math.round(((y - r.top) / r.height) * 1000) / 1000 }
      : { bx: null, by: null };
  };

  // No PC: guarda por onde o mouse passeia antes da escolha (um ponto a cada 50 ms, no máximo 600 por rodada)
  useEffect(() => {
    if (phase !== "choosing") return;
    let last = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const now = Date.now();
      if (now - last < 50 || mouseTrailRef.current.length >= 600) return;
      last = now;
      const el = (e.target as HTMLElement | null)?.closest?.("[data-alvo]") as HTMLElement | null;
      mouseTrailRef.current.push({
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        t_ms: now - trialStartTime.current,
        alvo: el?.dataset.alvo || "fora",
        ...relToTable(e.clientX, e.clientY),
      });
    };
    document.addEventListener("pointermove", onMove, true);
    return () => document.removeEventListener("pointermove", onMove, true);
  }, [phase]);

  // Registra qualquer toque na tela inteira durante o jogo (base para mapa de calor)
  useEffect(() => {
    if (phase !== "choosing" && phase !== "feedback") return;
    const onPointerDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-alvo]") as HTMLElement | null;
      screenTapsRef.current.push({
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        t_ms: Date.now() - trialStartTime.current,
        alvo: el?.dataset.alvo || "fora",
        fase: phase === "feedback" ? "resultado" : "escolha",
        vw: window.innerWidth,
        vh: window.innerHeight,
        // Posição relativa à mesa dos baralhos (0 a 1), comparável entre telas de tamanhos diferentes
        ...relToTable(e.clientX, e.clientY),
      });
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [phase]);

  const handleHoverEnter = (deckId: DeckId) => {
    hoverEventsRef.current.push({
      deck: deckId,
      enter_ms: Date.now() - trialStartTime.current,
      exit_ms: -1,
    });
  };

  const handleHoverExit = (deckId: DeckId) => {
    for (let i = hoverEventsRef.current.length - 1; i >= 0; i -= 1) {
      const ev = hoverEventsRef.current[i];
      if (ev.deck === deckId && ev.exit_ms === -1) {
        ev.exit_ms = Date.now() - trialStartTime.current;
        break;
      }
    }
  };

  useEffect(() => {
    const pid = getParticipantId();
    const savedTrials = getOwnedDraft<Trial[]>(STORAGE_KEYS.IGT_TRIALS, pid) || [];
    const savedPools = getOwnedDraft<DeckPools>(STORAGE_KEYS.IGT_DECK_INDEXES, pid);
    const savedBalance = getOwnedDraft<number>(STORAGE_KEYS.IGT_BALANCE, pid);
    const savedGroup = storage.get<number>(STORAGE_KEYS.IGT_GROUP) ?? 0;
    setGroup(savedGroup);

    if (savedTrials.length > 0) {
      setTrials(savedTrials);
      latestTrialsRef.current = savedTrials;
      latestPoolsRef.current = savedPools ?? null;
      latestBalanceRef.current = savedBalance ?? IGT_INITIAL_BALANCE;
      setBalance(savedBalance ?? IGT_INITIAL_BALANCE);
      if (savedPools) setPools(savedPools);
      if (savedTrials.length >= IGT_TOTAL_TRIALS) {
        setPhase("results");
      } else {
        const ult = savedTrials[savedTrials.length - 1];
        const ultTs = ult?.ts_coleta || ult?.ts_escolha;
        retomadaRef.current = { apos_ms: typeof ultTs === "number" ? Math.max(0, Date.now() - ultTs) : null };
        setPhase("choosing");
        trialStartTime.current = Date.now();
        tomarOculto();
      }
    }
  }, []);

  useEffect(() => {
    const flush = () => {
      const pid = getParticipantId();
      const t = latestTrialsRef.current;
      if (pid && t.length > 0 && t.length < IGT_TOTAL_TRIALS) {
        studyApi.flushIGTProgress(pid, t, latestPoolsRef.current, latestBalanceRef.current);
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        if (ocultoDesdeRef.current == null) ocultoDesdeRef.current = Date.now();
        flush();
      } else if (ocultoDesdeRef.current != null) {
        ocultoAcumRef.current += Date.now() - ocultoDesdeRef.current;
        ocultoDesdeRef.current = null;
      }
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
      if (progressTimer.current) window.clearTimeout(progressTimer.current);
    };
  }, []);

  const deckMapping = IGT_RANDOMIZATION_GROUPS[group] || IGT_RANDOMIZATION_GROUPS[0];
  const currentBlock = Math.min(5, Math.floor(trials.length / 20) + 1);

  const saveAndCelebrate = async (currentTrials: Trial[], currentBalance: number) => {
    setPhase("saving");
    setApiError("");
    setSavedOffline(false);
    const id = requireParticipant();

    try {
      await studyApi.saveIGT(id, currentTrials, currentBalance);
      const completeRes = await studyApi.complete(id);
      storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(completeRes.needsSupport));
      markStepComplete("igt");
      storage.remove(STORAGE_KEYS.IGT_TRIALS);
      storage.remove(STORAGE_KEYS.IGT_DECK_INDEXES);
      storage.remove(STORAGE_KEYS.IGT_BALANCE);
      setPhase("results");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({
          participantId: id,
          type: "igt",
          payload: { trials: currentTrials, finalBalance: currentBalance },
          savedAt: new Date().toISOString(),
        });
        enqueuePendingSync({ participantId: id, type: "complete", savedAt: new Date().toISOString() });
        markStepComplete("igt");
        setSavedOffline(true);
        setPhase("results");
      } else {
        setApiError("Não foi possível enviar o jogo ao servidor agora. Tente novamente.");
      }
    }
  };

  // Toque no baralho = escolha (como na versão de 15/12): a carta vira na hora
  const chooseDeck = (deckId: DeckId, event?: React.MouseEvent<HTMLButtonElement>, via?: "keyboard") => {
    if (phase !== "choosing" || trials.length >= IGT_TOTAL_TRIALS) return;
    const posIdx = deckMapping.indexOf(deckId);

    const pid = getParticipantId();
    const tsEscolha = Date.now();
    const responseTime = tsEscolha - trialStartTime.current;
    const ocultoMs = tomarOculto();
    const retomada = retomadaRef.current;
    retomadaRef.current = null;
    hoverEventsRef.current.forEach((ev) => {
      if (ev.exit_ms === -1) ev.exit_ms = responseTime;
    });
    const hovers = hoverEventsRef.current;
    const hoverSwitches = hovers.filter((ev) => ev.deck !== deckId).length;
    hoverEventsRef.current = [];

    const pe = event?.nativeEvent as Partial<PointerEvent> | undefined;
    const inputType =
      via ||
      pe?.pointerType ||
      (event?.detail === 0
        ? "keyboard"
        : window.matchMedia("(pointer: coarse)").matches
        ? "touch"
        : "mouse");

    const screenTaps = screenTapsRef.current;
    screenTapsRef.current = [];
    const mouseTrail = mouseTrailRef.current;
    mouseTrailRef.current = [];
    const trialNum = trials.length + 1;
    const { loss, newPools } = drawLoss(deckId, pools);
    const gain = IGT_DECKS[deckId].gain;
    const netGain = gain - loss;
    const newBalance = balance + netGain;

    const trial: Trial = {
      trial_number: trialNum,
      deck_chosen: deckId,
      deck_position: posIdx + 1,
      gain,
      loss,
      net_gain: netGain,
      running_total: newBalance,
      response_time_ms: responseTime,
      mouse_hovers: hovers,
      hover_switches: hoverSwitches,
      advantageous: isAdvantageous(deckId),
      input_type: inputType,
      deck_tap_x: typeof event?.clientX === "number" ? Math.round(event.clientX) : null,
      deck_tap_y: typeof event?.clientY === "number" ? Math.round(event.clientY) : null,
      click_x: null,
      click_y: null,
      screen_taps: screenTaps,
      mouse_trail: mouseTrail,
      ts_escolha: tsEscolha,
      ts_coleta: null,
      oculto_ms: ocultoMs,
      oculto_resultado_ms: 0,
      retomada: Boolean(retomada),
      retomada_apos_ms: retomada ? retomada.apos_ms : null,
    };

    const newTrials = [...trials, trial];
    setLastTrial(trial);
    setTrials(newTrials);
    setBalance(newBalance);
    setPools(newPools);
    setChosenDeck(deckId);
    setPhase("feedback");
    setOwnedDraft(STORAGE_KEYS.IGT_TRIALS, pid, newTrials);
    setOwnedDraft(STORAGE_KEYS.IGT_DECK_INDEXES, pid, newPools);
    setOwnedDraft(STORAGE_KEYS.IGT_BALANCE, pid, newBalance);

    latestTrialsRef.current = newTrials;
    latestPoolsRef.current = newPools;
    latestBalanceRef.current = newBalance;
    if (pid && newTrials.length < IGT_TOTAL_TRIALS) {
      if (progressTimer.current) window.clearTimeout(progressTimer.current);
      progressTimer.current = window.setTimeout(() => {
        const latest = latestTrialsRef.current;
        if (latest.length > 0 && latest.length < IGT_TOTAL_TRIALS) {
          studyApi.saveIGTProgress(pid, latest, latestPoolsRef.current, latestBalanceRef.current).catch(() => {});
        }
      }, newTrials.length % 10 === 0 ? 0 : 1200); // a cada 10 jogadas salva na hora, mesmo sem pausa
    }

  };

  // Um toque em "Coletar e continuar" fecha a rodada e já abre a próxima
  // Teclado no PC, junto com o clique: 1 a 4 escolhem o baralho pela posição na tela; Enter ou espaço coletam.
  // Cada tecla entra na trilha de toques da jogada (alvo "tecla_..."), sem posição na tela.
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const n = /^(Digit|Numpad)([1-4])$/.exec(e.code)?.[2];
    const isCollectKey = e.key === "Enter" || e.key === " ";
    if (!n && !isCollectKey) return;
    if (phase !== "choosing" && phase !== "feedback") return;
    e.preventDefault();
    screenTapsRef.current.push({
      x: null,
      y: null,
      t_ms: Date.now() - trialStartTime.current,
      alvo: n ? `tecla_${n}` : e.key === "Enter" ? "tecla_enter" : "tecla_espaco",
      fase: phase === "feedback" ? "resultado" : "escolha",
      vw: window.innerWidth,
      vh: window.innerHeight,
      bx: null,
      by: null,
    });
    if (n && phase === "choosing") chooseDeck(deckMapping[Number(n) - 1], undefined, "keyboard");
    else if (isCollectKey && phase === "feedback") collect();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const collect = (event?: React.MouseEvent<HTMLButtonElement>) => {
    if (phase !== "feedback") return;
    const pid = getParticipantId();
    const tsColeta = Date.now();
    const ocultoResultado = tomarOculto();
    let atual = trials;
    if (trials.length > 0) {
      const temClique = typeof event?.clientX === "number";
      atual = trials.map((t, i) =>
        i === trials.length - 1
          ? {
              ...t,
              ...(temClique ? { click_x: Math.round(event!.clientX), click_y: Math.round(event!.clientY) } : {}),
              ts_coleta: tsColeta,
              oculto_resultado_ms: ocultoResultado,
            }
          : t
      );
      setTrials(atual);
      latestTrialsRef.current = atual;
      setOwnedDraft(STORAGE_KEYS.IGT_TRIALS, pid, atual);
    }
    if (atual.length >= IGT_TOTAL_TRIALS) {
      saveAndCelebrate(atual, balance);
      return;
    }
    setPhase("choosing");
    setChosenDeck(null);
    hoverEventsRef.current = [];
    trialStartTime.current = Date.now();
  };

  if (phase === "instructions") {
    return (
      <StudyLayout currentStep="igt" toolName="Iowa Gambling Task" substepCurrent={1} substepTotal={2} substepLabel="Instruções" narrow>
        <div
          className="study-card"
          onContextMenu={(e) => e.preventDefault()}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "1.1rem",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
            touchAction: "pan-x pan-y",
          }}
        >
          <div>
            <span className="stage-pill">Bechara et al. (1994)</span>
            <h1 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0.6rem 0 0.25rem" }}>
              Jogo das cartas (IGT)
            </h1>
            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", margin: 0 }}>
              Respire com calma e leia as regras abaixo antes de virar a primeira carta.
            </p>
          </div>

          <div
            style={{
              padding: "1rem",
              borderRadius: "14px",
              background: "var(--surface-muted)",
              border: "1px solid var(--border)",
              fontSize: "0.88rem",
              lineHeight: 1.6,
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            <p style={{ margin: 0 }}>
              <strong>1. Escolha um baralho:</strong> toque em qualquer um dos quatro baralhos idênticos (1, 2, 3 ou 4).
            </p>
            <p style={{ margin: 0 }}>
              <strong>2. Veja o ganho e a taxa:</strong> toda carta entrega um ganho fictício e algumas cobram taxa para o banco.
            </p>
            <p style={{ margin: 0 }}>
              <strong>3. Colete para seguir:</strong> você começa com <strong>{fmt(IGT_INITIAL_BALANCE)}</strong> e fará{" "}
              <strong>{IGT_TOTAL_TRIALS} escolhas</strong> em 5 blocos de 20 cartas.
            </p>
          </div>

          <div className="table-stage">
            <div className="decks-grid">
              {deckMapping.map((deckId, idx) => (
                <div key={deckId} style={{ textAlign: "center" }}>
                  <div className="card-scene igt-entrance-tile" style={{ animationDelay: `${idx * 65}ms`, maxWidth: "104px" }}>
                    <div className="card-flipper">
                      <div className="card-face">
                        <ClassicRedCardBackSvg />
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: "0.4rem", fontSize: "0.74rem", fontWeight: 700, color: "#cbd5e1" }}>
                    Baralho {idx + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="study-actions">
            <button
              type="button"
              onClick={() => {
                setPhase("choosing");
                trialStartTime.current = Date.now();
                tomarOculto();
              }}
              className="btn-primary is-ready"
            >
              Iniciar jogo das cartas →
            </button>
            <button type="button" onClick={() => navigate("/gse")} className="btn-secondary-pill">
              ← Voltar para GSE
            </button>
          </div>
        </div>
      </StudyLayout>
    );
  }

  if (phase === "saving") {
    return (
      <StudyLayout currentStep="igt" toolName="IGT" narrow lockTheme lockThemeReason="Tema fixado durante o envio">
        <div className="study-card" style={{ textAlign: "center", padding: "2.25rem 1.5rem" }}>
          <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: "0 0 0.5rem" }}>
            Registrando suas 100 escolhas...
          </h2>
          <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", margin: "0 0 1.2rem" }}>
            Não feche esta aba enquanto salvamos sua sessão.
          </p>
          {apiError && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", alignItems: "center" }}>
              <div
                role="alert"
                style={{
                  padding: "0.85rem 1rem",
                  borderRadius: "12px",
                  border: "1px solid var(--danger)",
                  background: "var(--danger-soft)",
                  color: "var(--danger)",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {apiError}
              </div>
              <button
                type="button"
                onClick={() => saveAndCelebrate(trials, balance)}
                className="btn-primary is-ready"
              >
                Tentar enviar novamente
              </button>
            </div>
          )}
        </div>
      </StudyLayout>
    );
  }

  if (phase === "results") {
    const netDiff = balance - IGT_INITIAL_BALANCE;
    return (
      <StudyLayout currentStep="igt" toolName="IGT" substepCurrent={2} substepTotal={2} substepLabel="Jogo concluído" narrow>
        <div className="victory-stage">
          <VictoryConfettiCanvas />

          <div style={{ position: "relative", zIndex: 2 }}>
            <div className="victory-ace-stage">
              <div className="victory-ace-flipper">
                <div
                  className="card-face"
                  style={{
                    background: "#fffdf8",
                    borderRadius: "14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px solid #f1f5f9",
                  }}
                >
                  <svg viewBox="0 0 64 96" width="100%" height="100%" aria-hidden="true">
                    <rect x="0" y="0" width="64" height="96" fill="#fffdf8" />
                    <polygon points="53,8 55.5,15.5 58,18 55.5,20.5 53,28 50.5,20.5 48,18 50.5,15.5" fill="#ff4c4c" />
                    <polygon points="32,29 46,48 32,67 18,48" fill="#ff4c4c" />
                  </svg>
                </div>
                <div className="card-face" style={{ transform: "rotateY(180deg)", background: "#ffffff" }}>
                  <img
                    src={rewardCardUri}
                    alt="Carta comemorativa"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    draggable={false}
                  />
                </div>
              </div>
            </div>

            <span
              style={{
                display: "inline-block",
                padding: "0.3rem 0.8rem",
                borderRadius: "999px",
                background: "rgba(56, 189, 248, 0.2)",
                color: "#bae6fd",
                fontSize: "0.76rem",
                fontWeight: 700,
                textTransform: "uppercase",
                marginBottom: "0.65rem",
              }}
            >
              100 de 100 cartas concluídas
            </span>

            <h1 style={{ fontSize: "1.6rem", fontWeight: 700, margin: "0 0 0.5rem" }}>
              Tarefa de cartas finalizada!
            </h1>
            <p style={{ fontSize: "0.9rem", color: "#cbd5e1", maxWidth: "480px", margin: "0 auto 1.25rem", lineHeight: 1.55 }}>
              Obrigada por completar os 5 blocos do jogo. Abaixo está o resumo do seu saldo fictício na tarefa.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
                gap: "0.7rem",
                maxWidth: "520px",
                margin: "0 auto 1.35rem",
              }}
            >
              <div style={{ padding: "0.8rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Saldo inicial</div>
                <div style={{ fontSize: "1.02rem", fontWeight: 700, marginTop: "0.18rem" }}>{fmt(IGT_INITIAL_BALANCE)}</div>
              </div>
              <div style={{ padding: "0.8rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Saldo final fictício</div>
                <div style={{ fontSize: "1.02rem", fontWeight: 700, marginTop: "0.18rem" }}>{fmt(balance)}</div>
              </div>
              <div style={{ padding: "0.8rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Variação</div>
                <div style={{ fontSize: "1.02rem", fontWeight: 700, marginTop: "0.18rem" }}>
                  {netDiff >= 0 ? `+ ${fmt(netDiff)}` : fmt(netDiff)}
                </div>
              </div>
            </div>

            {savedOffline && (
              <div
                style={{
                  maxWidth: "520px",
                  margin: "0 auto 1.1rem",
                  padding: "0.75rem 1rem",
                  borderRadius: "12px",
                  background: "rgba(245, 158, 11, 0.22)",
                  border: "1px solid rgba(251, 191, 36, 0.5)",
                  fontSize: "0.84rem",
                  color: "#fef3c7",
                }}
              >
                Sua rede oscilou no envio final, mas todas as 100 jogadas ficaram salvas neste aparelho. Na tela seguinte você pode reenviar ou baixar a cópia local.
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate("/conclusao")}
              className="btn-primary is-ready"
              style={{ padding: "0.9rem 1.8rem" }}
            >
              Ir para o encerramento →
            </button>
          </div>
        </div>
      </StudyLayout>
    );
  }

  const netFromStart = balance - IGT_INITIAL_BALANCE;
  const trialInBlock =
    trials.length === 0
      ? 0
      : phase === "choosing"
        ? trials.length % 20
        : ((trials.length - 1) % 20) + 1;
  const balancePct = Math.max(8, Math.min(96, Math.round((balance / (IGT_INITIAL_BALANCE * 2)) * 100)));
  const blockPct = trialInBlock === 0 ? 0 : Math.max(5, Math.round((trialInBlock / 20) * 100));

  return (
    <StudyLayout
      currentStep="igt"
      toolName="IGT"
      substepCurrent={currentBlock}
      substepTotal={5}
      substepLabel="Bloco"
      lockTheme
      lockThemeReason="Tema fixado durante o jogo de cartas"
    >
      <div
        onContextMenu={(e) => e.preventDefault()}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.7rem",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          touchAction: "pan-x pan-y",
        }}
      >
        <div className="igt-metrics-compact">
          <div className="igt-metric-box">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
              <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 600 }}>Saldo fictício</span>
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  padding: "0.15rem 0.5rem",
                  borderRadius: "999px",
                  background: netFromStart >= 0 ? "var(--ready-soft)" : "var(--danger-soft)",
                  color: netFromStart >= 0 ? "var(--ready)" : "var(--danger)",
                }}
              >
                {netFromStart >= 0 ? `+ ${fmt(netFromStart)}` : fmt(netFromStart)}
              </span>
            </div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, margin: "0.2rem 0 0.35rem" }}>{fmt(balance)}</div>
            <div style={{ height: "5px", borderRadius: "999px", background: "var(--border)", overflow: "hidden" }}>
              <div
                style={{
                  width: `${balancePct}%`,
                  height: "100%",
                  borderRadius: "999px",
                  background: balance >= IGT_INITIAL_BALANCE ? "var(--ready)" : "var(--danger)",
                  transition: "width 0.25s ease",
                }}
              />
            </div>
          </div>

          <div className="igt-metric-box">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
              <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Bloco {currentBlock} de 5
              </span>
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  padding: "0.15rem 0.5rem",
                  borderRadius: "999px",
                  background: "var(--primary-soft)",
                  color: "var(--primary-strong)",
                }}
              >
                {trials.length} / {IGT_TOTAL_TRIALS}
              </span>
            </div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, margin: "0.2rem 0 0.35rem" }}>{trialInBlock} de 20</div>
            <div style={{ height: "5px", borderRadius: "999px", background: "var(--border)", overflow: "hidden" }}>
              <div
                style={{
                  width: `${blockPct}%`,
                  height: "100%",
                  borderRadius: "999px",
                  background: "var(--primary)",
                  transition: "width 0.25s ease",
                }}
              />
            </div>
          </div>
        </div>

        <div className="table-stage">
          <div className="decks-grid">
            {deckMapping.map((deckId, posIdx) => {
              const isChosen = phase === "feedback" && chosenDeck === deckId;
              const isOther = phase === "feedback" && chosenDeck !== deckId;
              const disabled = phase !== "choosing" || trials.length >= IGT_TOTAL_TRIALS;

              return (
                <div
                  key={`${deckId}-${currentBlock}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "0.35rem",
                    opacity: isOther ? 0.35 : 1,
                    transition: "opacity 0.22s ease",
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => chooseDeck(deckId, e)}
                    data-alvo={`baralho_${posIdx + 1}`}
                    onMouseEnter={() => {
                      if (!disabled) handleHoverEnter(deckId);
                    }}
                    onMouseLeave={() => {
                      if (!disabled) handleHoverExit(deckId);
                    }}
                    disabled={disabled}
                    aria-label={`Baralho ${posIdx + 1}`}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      cursor: disabled ? "default" : "pointer",
                      touchAction: "manipulation",
                      userSelect: "none",
                      WebkitUserSelect: "none",
                      WebkitTapHighlightColor: "transparent",
                    }}
                  >
                    <div
                      className="card-scene igt-entrance-tile"
                      style={{ animationDelay: `${posIdx * 45}ms` }}
                    >
                      <div className={`card-flipper ${isChosen ? "is-flipped" : ""}`}>
                        <div className="card-face">
                          <ClassicRedCardBackSvg />
                        </div>

                        <div className="card-face card-face-front">
                          {/* O resultado só existe na carta escolhida */}
                          {lastTrial && lastTrial.deck_chosen === deckId && (
                            <>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.66rem", fontWeight: 700, color: "#64748b" }}>
                            <span>B{posIdx + 1}</span>
                            <span>#{lastTrial?.trial_number}</span>
                          </div>

                          <div style={{ textAlign: "center" }}>
                            <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#15803d" }}>
                              +{lastTrial?.gain ?? 0}
                            </div>
                            <div
                              style={{
                                marginTop: "0.15rem",
                                fontSize: "0.8rem",
                                fontWeight: 700,
                                color: lastTrial && lastTrial.loss > 0 ? "#b81d24" : "#64748b",
                              }}
                            >
                              {lastTrial && lastTrial.loss > 0 ? `-${lastTrial.loss}` : "R$0"}
                            </div>
                          </div>

                          <div
                            style={{
                              textAlign: "center",
                              fontSize: "0.68rem",
                              fontWeight: 700,
                              padding: "0.18rem 0.25rem",
                              borderRadius: "6px",
                              background:
                                lastTrial && lastTrial.net_gain >= 0
                                  ? "rgba(21, 128, 61, 0.14)"
                                  : "rgba(184, 29, 36, 0.14)",
                              color: lastTrial && lastTrial.net_gain >= 0 ? "#15803d" : "#b81d24",
                            }}
                          >
                            {lastTrial ? fmt(lastTrial.net_gain) : ""}
                          </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>

                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#e2e8f0" }}>
                    Baralho {posIdx + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="igt-feedback-bar">
          {phase === "feedback" && lastTrial ? (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                <span style={{ fontSize: "0.84rem", fontWeight: 700 }}>
                  Baralho {lastTrial.deck_position} · Saldo da jogada: {fmt(lastTrial.net_gain)}
                </span>
                <span
                  style={{
                    padding: "0.28rem 0.72rem",
                    borderRadius: "999px",
                    background: "var(--ready-soft)",
                    color: "var(--ready)",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                  }}
                >
                  + {fmt(lastTrial.gain)}
                </span>
                <span
                  style={{
                    padding: "0.28rem 0.72rem",
                    borderRadius: "999px",
                    background: lastTrial.loss > 0 ? "var(--danger-soft)" : "var(--surface-muted)",
                    color: lastTrial.loss > 0 ? "var(--danger)" : "var(--text-muted)",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                  }}
                >
                  {lastTrial.loss > 0 ? `Taxa - ${fmt(lastTrial.loss)}` : "Sem taxa"}
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => collect(e)}
                data-alvo="coletar"
                className="btn-primary is-ready igt-collect-btn"
              >
                {trials.length >= IGT_TOTAL_TRIALS ? "Finalizar jogo" : "Coletar e continuar"}
              </button>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-muted)", fontWeight: 600 }}>
              Toque em um dos 4 baralhos acima para virar uma carta.
              {typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches && (
                <> No computador, também valem as teclas 1 a 4 e, depois, Enter.</>
              )}
            </p>
          )}
        </div>
      </div>
    </StudyLayout>
  );
}

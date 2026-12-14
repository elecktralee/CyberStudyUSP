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
import { markStepComplete, requireParticipant, STORAGE_KEYS, storage } from "../../utils/storage";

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
}

type Phase = "descanso" | "instructions" | "choosing" | "feedback" | "saving" | "results";

const REWARD_COUNT = 14;

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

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
  const [phase, setPhase] = useState<Phase>("descanso");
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
    const savedTrials = storage.get<Trial[]>(STORAGE_KEYS.IGT_TRIALS) || [];
    const savedPools = storage.get<DeckPools>(STORAGE_KEYS.IGT_DECK_INDEXES);
    const savedBalance = storage.get<number>(STORAGE_KEYS.IGT_BALANCE);
    const savedGroup = storage.get<number>(STORAGE_KEYS.IGT_GROUP) ?? 0;
    setGroup(savedGroup);

    if (savedTrials.length > 0) {
      setTrials(savedTrials);
      setBalance(savedBalance ?? IGT_INITIAL_BALANCE);
      if (savedPools) setPools(savedPools);
      if (savedTrials.length >= IGT_TOTAL_TRIALS) {
        setPhase("results");
      } else {
        setPhase("choosing");
        trialStartTime.current = Date.now();
      }
    }
  }, []);

  const deckMapping = IGT_RANDOMIZATION_GROUPS[group] || IGT_RANDOMIZATION_GROUPS[0];
  const currentBlock = Math.min(5, Math.floor(trials.length / 20) + 1);

  const saveAndCelebrate = async (currentTrials: Trial[], currentBalance: number) => {
    setPhase("saving");
    setApiError("");
    setSavedOffline(false);

    try {
      const id = requireParticipant();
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
          type: "igt",
          payload: { trials: currentTrials, finalBalance: currentBalance },
          savedAt: new Date().toISOString(),
        });
        enqueuePendingSync({ type: "complete", savedAt: new Date().toISOString() });
        markStepComplete("igt");
        setSavedOffline(true);
        setPhase("results");
      } else {
        setApiError("Não foi possível enviar o jogo ao servidor agora. Tente novamente.");
      }
    }
  };

  const collect = () => {
    if (trials.length >= IGT_TOTAL_TRIALS) {
      saveAndCelebrate(trials, balance);
      return;
    }
    setPhase("choosing");
    setChosenDeck(null);
    trialStartTime.current = Date.now();
    hoverEventsRef.current = [];
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== "feedback") return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        collect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, trials.length]);

  const handleChooseDeck = (
    deckId: DeckId,
    posIdx: number,
    event?: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (phase !== "choosing" || trials.length >= IGT_TOTAL_TRIALS) return;

    const responseTime = Date.now() - trialStartTime.current;
    hoverEventsRef.current.forEach((ev) => {
      if (ev.exit_ms === -1) ev.exit_ms = responseTime;
    });
    const hovers = hoverEventsRef.current;
    const hoverSwitches = hovers.filter((ev) => ev.deck !== deckId).length;
    hoverEventsRef.current = [];

    const pe = event?.nativeEvent as Partial<PointerEvent> | undefined;
    const inputType =
      pe?.pointerType ||
      (event?.detail === 0
        ? "keyboard"
        : window.matchMedia("(pointer: coarse)").matches
        ? "touch"
        : "mouse");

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
    };

    const newTrials = [...trials, trial];
    setLastTrial(trial);
    setTrials(newTrials);
    setBalance(newBalance);
    setPools(newPools);
    setChosenDeck(deckId);
    setPhase("feedback");
    storage.set(STORAGE_KEYS.IGT_TRIALS, newTrials);
    storage.set(STORAGE_KEYS.IGT_DECK_INDEXES, newPools);
    storage.set(STORAGE_KEYS.IGT_BALANCE, newBalance);
  };

  if (phase === "descanso") {
    return (
      <StudyLayout currentStep="igt" substepCurrent={1} substepTotal={3} substepLabel="Pausa breve" narrow>
        <div className="study-card" style={{ textAlign: "center", padding: "2rem 1.5rem" }}>
          <span className="stage-pill">Última etapa do estudo</span>
          <h1 style={{ fontSize: "1.55rem", fontWeight: 700, margin: "0.85rem 0 0.5rem" }}>
            Respire um pouco antes do jogo final
          </h1>
          <p style={{ fontSize: "0.94rem", color: "var(--text-muted)", lineHeight: 1.65, maxWidth: "520px", margin: "0 auto 1.4rem" }}>
            Você já concluiu todas as escalas escritas. A próxima etapa é o jogo de cartas (Iowa Gambling Task), que leva cerca de 5 a 10 minutos e não tem resposta certa ou errada.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <button type="button" onClick={() => navigate("/gse")} className="btn-secondary-pill">
              ← Voltar para GSE
            </button>
            <button type="button" onClick={() => setPhase("instructions")} className="btn-primary is-ready">
              Ver instruções do jogo →
            </button>
          </div>
        </div>
      </StudyLayout>
    );
  }

  if (phase === "instructions") {
    return (
      <StudyLayout currentStep="igt" substepCurrent={2} substepTotal={3} substepLabel="Instruções" narrow>
        <div className="study-card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div>
            <span className="stage-pill">Bechara et al. (1994)</span>
            <h1 style={{ fontSize: "1.45rem", fontWeight: 700, margin: "0.65rem 0 0.3rem" }}>
              Iowa Gambling Task (IGT)
            </h1>
            <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", margin: 0 }}>
              Leia as regras abaixo com calma antes de virar a primeira carta.
            </p>
          </div>

          <div
            style={{
              padding: "1.1rem",
              borderRadius: "16px",
              background: "var(--surface-muted)",
              border: "1px solid var(--border)",
              fontSize: "0.9rem",
              lineHeight: 1.65,
              display: "flex",
              flexDirection: "column",
              gap: "0.55rem",
            }}
          >
            <p style={{ margin: 0 }}>
              Nesta tarefa, você escolherá uma carta por vez entre <strong>quatro baralhos</strong> mostrados na mesa.
            </p>
            <p style={{ margin: 0 }}>
              Em cada jogada, você ganha um valor fictício em reais, mas algumas cartas também cobram uma{" "}
              <strong>taxa para o banco</strong>. Após cada escolha, clique em <strong>COLETAR</strong> para avançar.
            </p>
            <p style={{ margin: 0 }}>
              Você começa com saldo fictício de <strong>{fmt(IGT_INITIAL_BALANCE)}</strong> e fará{" "}
              <strong>{IGT_TOTAL_TRIALS} escolhas</strong> no total, em 5 blocos de 20 cartas.
            </p>
          </div>

          <div className="table-stage" style={{ padding: "1.1rem" }}>
            <div className="decks-grid">
              {deckMapping.map((deckId, idx) => (
                <div key={deckId} style={{ textAlign: "center" }}>
                  <div className="card-scene igt-entrance-tile" style={{ animationDelay: `${idx * 75}ms`, maxWidth: "110px" }}>
                    <div className="card-flipper">
                      <div className="card-face">
                        <ClassicRedCardBackSvg />
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: "0.45rem", fontSize: "0.75rem", fontWeight: 700, color: "#cbd5e1" }}>
                    Baralho {idx + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <button type="button" onClick={() => setPhase("descanso")} className="btn-secondary-pill">
              ← Voltar
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase("choosing");
                trialStartTime.current = Date.now();
              }}
              className="btn-primary is-ready"
            >
              Começar tarefa →
            </button>
          </div>
        </div>
      </StudyLayout>
    );
  }

  if (phase === "saving") {
    return (
      <StudyLayout currentStep="igt" narrow lockTheme lockThemeReason="Tema fixado durante o envio">
        <div className="study-card" style={{ textAlign: "center", padding: "2.5rem 1.5rem" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 0.5rem" }}>
            Registrando suas 100 escolhas...
          </h2>
          <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", margin: "0 0 1.25rem" }}>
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
      <StudyLayout currentStep="igt" substepCurrent={3} substepTotal={3} substepLabel="Jogo concluído" narrow>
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

            <h1 style={{ fontSize: "1.65rem", fontWeight: 700, margin: "0 0 0.5rem" }}>
              Tarefa de cartas finalizada!
            </h1>
            <p style={{ fontSize: "0.92rem", color: "#cbd5e1", maxWidth: "480px", margin: "0 auto 1.3rem", lineHeight: 1.6 }}>
              Obrigada por completar os 5 blocos do jogo. Abaixo está o resumo do seu saldo fictício na tarefa.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: "0.75rem",
                maxWidth: "540px",
                margin: "0 auto 1.4rem",
              }}
            >
              <div style={{ padding: "0.85rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Saldo inicial</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: "0.2rem" }}>{fmt(IGT_INITIAL_BALANCE)}</div>
              </div>
              <div style={{ padding: "0.85rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Saldo final fictício</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: "0.2rem" }}>{fmt(balance)}</div>
              </div>
              <div style={{ padding: "0.85rem", borderRadius: "14px", background: "rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: "0.72rem", opacity: 0.75 }}>Variação</div>
                <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: "0.2rem" }}>
                  {netDiff >= 0 ? `+ ${fmt(netDiff)}` : fmt(netDiff)}
                </div>
              </div>
            </div>

            {savedOffline && (
              <div
                style={{
                  maxWidth: "520px",
                  margin: "0 auto 1.2rem",
                  padding: "0.8rem 1rem",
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
              style={{ padding: "0.95rem 1.8rem" }}
            >
              Ir para o encerramento →
            </button>
          </div>
        </div>
      </StudyLayout>
    );
  }

  const netFromStart = balance - IGT_INITIAL_BALANCE;
  const trialInBlock = trials.length === 0 ? 0 : ((trials.length - 1) % 20) + 1;

  return (
    <StudyLayout
      currentStep="igt"
      substepCurrent={currentBlock}
      substepTotal={5}
      substepLabel={`Bloco ${currentBlock}`}
      lockTheme
      lockThemeReason="Tema fixado durante o jogo de cartas"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div className="metrics-grid">
          <div className="metric-card">
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
              Saldo fictício
            </div>
            <div
              style={{
                fontSize: "1.35rem",
                fontWeight: 700,
                marginTop: "0.2rem",
                color: balance >= IGT_INITIAL_BALANCE ? "var(--ready)" : "var(--danger)",
              }}
            >
              {fmt(balance)}
            </div>
          </div>

          <div className="metric-card">
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
              Jogadas
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 700, marginTop: "0.2rem" }}>
              {trials.length} / {IGT_TOTAL_TRIALS}
            </div>
          </div>

          <div className="metric-card">
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
              Bloco atual
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 700, marginTop: "0.2rem" }}>
              {currentBlock} / 5 ({trialInBlock}/20)
            </div>
          </div>

          <div className="metric-card">
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
              Saldo líquido
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 700, marginTop: "0.2rem" }}>
              {netFromStart >= 0 ? `+ ${fmt(netFromStart)}` : fmt(netFromStart)}
            </div>
          </div>
        </div>

        <div className="table-stage">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.86rem", fontWeight: 600, color: "#d1fae5" }}>
              {phase === "choosing"
                ? "Escolha uma carta de um dos quatro baralhos:"
                : "Veja o resultado da carta e clique em COLETAR:"}
            </span>
            <span style={{ fontSize: "0.78rem", color: "#a7f3d0", fontWeight: 600 }}>
              Progresso: {Math.round((trials.length / IGT_TOTAL_TRIALS) * 100)}%
            </span>
          </div>

          <div className="decks-grid">
            {deckMapping.map((deckId, posIdx) => {
              const isChosen = phase === "feedback" && chosenDeck === deckId;
              const isOther = phase === "feedback" && chosenDeck !== deckId;
              const disabled = phase !== "choosing";

              return (
                <div
                  key={`${deckId}-${currentBlock}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "0.55rem",
                    opacity: isOther ? 0.35 : 1,
                    transition: "opacity 0.25s ease",
                  }}
                >
                  <button
                    type="button"
                    onClick={(e) => handleChooseDeck(deckId, posIdx, e)}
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
                    }}
                  >
                    <div
                      className="card-scene igt-entrance-tile"
                      style={{ animationDelay: `${posIdx * 55}ms` }}
                    >
                      <div className={`card-flipper ${isChosen ? "is-flipped" : ""}`}>
                        <div className="card-face">
                          <ClassicRedCardBackSvg />
                        </div>

                        <div className="card-face card-face-front">
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", fontWeight: 700, color: "#64748b" }}>
                            <span>Baralho {posIdx + 1}</span>
                            <span>#{lastTrial?.trial_number}</span>
                          </div>

                          <div style={{ textAlign: "center" }}>
                            <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#15803d" }}>
                              + R$ {lastTrial?.gain ?? 0}
                            </div>
                            <div
                              style={{
                                marginTop: "0.35rem",
                                fontSize: "0.95rem",
                                fontWeight: 700,
                                color: lastTrial && lastTrial.loss > 0 ? "#dc2626" : "#64748b",
                              }}
                            >
                              {lastTrial && lastTrial.loss > 0 ? `- R$ ${lastTrial.loss}` : "Sem taxa"}
                            </div>
                          </div>

                          <div
                            style={{
                              textAlign: "center",
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              padding: "0.3rem 0.45rem",
                              borderRadius: "8px",
                              background:
                                lastTrial && lastTrial.net_gain >= 0
                                  ? "rgba(22, 163, 74, 0.14)"
                                  : "rgba(220, 38, 38, 0.14)",
                              color: lastTrial && lastTrial.net_gain >= 0 ? "#15803d" : "#dc2626",
                            }}
                          >
                            Líquido: {lastTrial ? fmt(lastTrial.net_gain) : ""}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>

                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#e2e8f0" }}>
                    Baralho {posIdx + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {phase === "feedback" && lastTrial && (
          <div className="study-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: "1.25rem", flexWrap: "wrap", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)" }}>Ganho</div>
                <div style={{ fontSize: "1.15rem", fontWeight: 700, color: "var(--ready)" }}>
                  + {fmt(lastTrial.gain)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)" }}>Taxa</div>
                <div
                  style={{
                    fontSize: "1.15rem",
                    fontWeight: 700,
                    color: lastTrial.loss > 0 ? "var(--danger)" : "var(--text-muted)",
                  }}
                >
                  {lastTrial.loss > 0 ? `- ${fmt(lastTrial.loss)}` : "R$ 0,00"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)" }}>Resultado</div>
                <div
                  style={{
                    fontSize: "1.15rem",
                    fontWeight: 700,
                    color: lastTrial.net_gain >= 0 ? "var(--ready)" : "var(--danger)",
                  }}
                >
                  {lastTrial.net_gain >= 0 ? `+ ${fmt(lastTrial.net_gain)}` : fmt(lastTrial.net_gain)}
                </div>
              </div>
            </div>

            <button type="button" onClick={collect} className="btn-primary is-ready" style={{ minWidth: "200px" }}>
              {trials.length >= IGT_TOTAL_TRIALS ? "Finalizar jogo →" : "COLETAR E CONTINUAR →"}
            </button>
          </div>
        )}
      </div>
    </StudyLayout>
  );
}

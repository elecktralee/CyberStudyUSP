import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const app = new Hono();

app.use("*", logger(console.log));
app.use("/*", cors({
  origin: "*",
  allowHeaders: ["Content-Type", "Authorization", "x-admin-token"],
  allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  exposeHeaders: ["Content-Length"],
  maxAge: 600,
}));

// ─── ADMIN AUTH ───────────────────────────────────────────────────────────────
// Usuário e senha vêm obrigatoriamente dos segredos da função
// (Supabase → Edge Functions → Secrets: ADMIN_USERNAME e ADMIN_PASSWORD).
// Sem ambos configurados, nenhum login administrativo é aceito.
const ADMIN_USERNAME = Deno.env.get("ADMIN_USERNAME") || "";
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD") || "";
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let _dbClient: ReturnType<typeof createClient> | null = null;
function getDb() {
  if (_dbClient) return _dbClient;
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !key) return null;
  _dbClient = createClient(url, key);
  return _dbClient;
}

async function safeDualWrite(
  label: string,
  fn: (db: ReturnType<typeof createClient>) => Promise<{ error: { message?: string } | null } | void>
) {
  try {
    const db = getDb();
    if (!db) return;
    const res = await fn(db);
    if (res && "error" in res && res.error) {
      console.error(`[dual-write:${label}]`, res.error.message || res.error);
    }
  } catch (err) {
    console.error(`[dual-write:${label}]`, err);
  }
}

function sanitizeSrc(raw: unknown): string | null {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
  return cleaned || null;
}

const enc = new TextEncoder();
async function hmac(data: string): Promise<string> {
  const keyMaterial = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "") + "|" + ADMIN_PASSWORD;
  const key = await crypto.subtle.importKey("raw", enc.encode(keyMaterial), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// Conta convidada (grupo de pesquisa): existe só enquanto os segredos GUEST_USERNAME e
// GUEST_PASSWORD estiverem cadastrados. Apagar ou trocar a senha derruba o acesso na hora.
const GUEST_USERNAME = Deno.env.get("GUEST_USERNAME") || "";
const GUEST_PASSWORD = Deno.env.get("GUEST_PASSWORD") || "";

async function issueToken(role: "admin" | "guest" = "admin"): Promise<string> {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  if (role === "guest") return `${exp}.${await hmac(`guest|${GUEST_PASSWORD}|${exp}`)}.g`;
  return `${exp}.${await hmac(exp)}`;
}
async function validGuestToken(token: string | undefined): Promise<boolean> {
  if (!token || !GUEST_USERNAME || !GUEST_PASSWORD) return false;
  const [exp, sig, role] = token.split(".");
  if (role !== "g" || !exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(`guest|${GUEST_PASSWORD}|${exp}`));
}
async function validToken(token: string | undefined): Promise<boolean> {
  if (!token || !ADMIN_USERNAME || !ADMIN_PASSWORD) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(exp));
}

// ─── CÓDIGO PESSOAL & RATE LIMIT ─────────────────────────────────────────────
// Base informada pelo participante: 3 letras + dia (2 dígitos) + mês (2 dígitos), ex.: MAR0703.
// O servidor acrescenta sufixo aleatório único de 2 dígitos (ex.: MAR0703-48) e persiste
// apenas o hash SHA-256 de MAR070348 (sem o hífen).
const BASE_CODE_RE = /^[A-Z]{3}(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])$/;
const FULL_CODE_RE = /^[A-Z]{3}(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])\d{2}$/;

function normalizeCode(raw: unknown): string {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function randomTwoDigits(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 100).padStart(2, "0");
}
function getClientIp(c: any): string {
  return c.req.header("x-forwarded-for")?.split(",")[0].trim() ||
    c.req.header("cf-connecting-ip") ||
    c.req.header("x-real-ip") ||
    "unknown";
}
async function checkRateLimit(bucket: string, ip: string, maxHits: number, windowMs: number): Promise<boolean> {
  try {
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    const key = `ratelimit:${bucket}:${ipHash}`;
    const now = Date.now();
    const current = await kv.get(key);
    if (!current || typeof current.resetAt !== "number" || current.resetAt <= now) {
      await kv.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (Number(current.count || 0) >= maxHits) {
      return false;
    }
    await kv.set(key, { count: Number(current.count || 0) + 1, resetAt: current.resetAt });
    return true;
  } catch (err) {
    console.log("Rate limit check error:", err);
    return true;
  }
}
async function clearRateLimit(bucket: string, ip: string): Promise<void> {
  try {
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    await kv.del(`ratelimit:${bucket}:${ipHash}`);
  } catch (err) {
    console.log("Rate limit clear error:", err);
  }
}

async function requireValidParticipant(c: any, id: string, requireConsent = true): Promise<{ participant?: any; error?: Response }> {
  if (!UUID_RE.test(id)) {
    return { error: c.json({ success: false, error: "Identificador de sessão inválido." }, 400) };
  }
  const p = await kv.get(`participant:${id}`);
  if (!p) {
    return { error: c.json({ success: false, error: "Participante não encontrado." }, 404) };
  }
  if (requireConsent && !p.consent_at) {
    return { error: c.json({ success: false, error: "Consentimento obrigatório antes de registrar respostas." }, 403) };
  }
  return { participant: p };
}

function validateScaleResponses(
  raw: unknown,
  count: number,
  minVal: number,
  maxVal: number
): { ok: true; responses: Record<string, number>; total: number } | { ok: false; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Formato de respostas inválido." };
  }
  const src = raw as Record<string, unknown>;
  const clean: Record<string, number> = {};
  let total = 0;
  for (let i = 1; i <= count; i++) {
    const key = `item_${i}`;
    const v = Number(src[key]);
    if (!Number.isInteger(v) || v < minVal || v > maxVal) {
      return { ok: false, message: `Resposta inválida ou ausente em ${key}.` };
    }
    clean[key] = v;
    total += v;
  }
  return { ok: true, responses: clean, total };
}

app.use("/make-server-ba772e44/admin/*", async (c, next) => {
  if (c.req.method === "OPTIONS" || c.req.path === "/make-server-ba772e44/admin/login") return next();
  const token = c.req.header("x-admin-token");
  if (await validGuestToken(token)) {
    // Convidado apenas consulta: não apaga, não busca código e não vê contatos.
    if (c.req.method !== "GET" || c.req.path.endsWith("/admin/contacts") || c.req.path.endsWith("/admin/respostas-livres")) {
      return c.json({ success: false, error: "Este acesso é somente de consulta." }, 403);
    }
    return next();
  }
  if (!(await validToken(token))) {
    return c.json({ success: false, error: "Sessão de administrador inválida ou expirada. Faça login de novo." }, 401);
  }
  return next();
});

app.get("/make-server-ba772e44/health", (c) => c.json({ status: "ok" }));

// Funil: marca a última etapa alcançada e o instante da última atividade (gravado no kv e,
// quando possível, na tabela participantes via dual-write; erros de tabela são silenciosos).
async function touchStage(id: string, p: any, stage: string) {
  const now = new Date().toISOString();
  await kv.set(`participant:${id}`, { ...p, last_stage: stage, last_activity_at: now });
  await safeDualWrite(`stage:${stage}`, (db) =>
    db.from("participantes").update({ last_stage: stage, last_activity_at: now, updated_at: now }).eq("participant_id", id)
  );
}

// ─── STUDY ROUTES ─────────────────────────────────────────────────────────────

app.post("/make-server-ba772e44/study/init", async (c) => {
  try {
    const ip = getClientIp(c);
    if (!(await checkRateLimit("init", ip, 60, 15 * 60 * 1000))) {
      return c.json({ success: false, error: "Muitas sessões iniciadas a partir desta rede. Aguarde alguns minutos." }, 429);
    }

    const participantId = crypto.randomUUID();
    const ua = c.req.header("user-agent") || "";
    const now = new Date().toISOString();

    const isMobile = /Mobile|Android|iPhone/i.test(ua);
    const isTablet = /iPad|Tablet/i.test(ua);
    const deviceType = isTablet ? "tablet" : isMobile ? "mobile" : "desktop";
    const browser = ua.match(/(Chrome|Firefox|Safari|Edge|OPR|Opera)[/\s](\d+)/)?.[1] || "Unknown";
    const os = ua.match(/(Windows NT|Mac OS X|Linux|Android|iOS|iPhone OS)/)?.[1]?.replace("NT", "").replace("OS X", "macOS").replace("iPhone OS", "iOS") || "Unknown";

    // Cidade e estado aproximados a partir do IP; o IP em si não é gravado.
    let geo = { state: null as string | null, city: null as string | null };
    const isPrivateIp = !ip || ip === "unknown" || /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
    if (!isPrivateIp) {
      try {
        const r = await fetch(`https://ipapi.co/${ip}/json/`, { signal: AbortSignal.timeout(3000) });
        if (r.ok) {
          const g = await r.json();
          geo = { state: g.region || null, city: g.city || null };
        }
      } catch (e) { console.log("Geo lookup failed:", e); }
    }

    const body = await c.req.json().catch(() => ({} as Record<string, unknown>));
    const src = sanitizeSrc(body?.src);
    const igtGroup = Math.floor(Math.random() * 4);

    const participant = {
      participant_id: participantId,
      src,
      session_start: now,
      session_end: null,
      duration_minutes: null,
      user_agent: ua,
      device_type: deviceType,
      browser,
      os,
      state: geo.state,
      city: geo.city,
      igt_group: igtGroup,
      status: "in_progress",
      created_at: now,
    };

    await kv.set(`participant:${participantId}`, participant);
    await safeDualWrite("init", (db) =>
      db.from("participantes").upsert({
        participant_id: participantId,
        src,
        igt_group: igtGroup,
        status: "in_progress",
        session_start: now,
        device_type: deviceType,
        browser,
        os,
        state: geo.state,
        city: geo.city,
        user_agent: ua,
        created_at: now,
        updated_at: now,
      }, { onConflict: "participant_id" })
    );
    return c.json({ success: true, participantId, igtGroup, sessionStart: now }, 201);
  } catch (e) {
    console.log("Error /study/init:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/consent/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, false);
    if (check.error) return check.error;
    const p = check.participant;
    if (!p.personal_code_hash) {
      return c.json({ success: false, error: "Defina seu código pessoal antes de registrar o consentimento." }, 400);
    }
    const consentType = "adulto"; // estudo 18+: nao ha fluxo de menor/responsavel
    const consentAt = p.consent_at || new Date().toISOString();
    await kv.set(`participant:${id}`, { ...p, consent_type: consentType, consent_at: consentAt, last_stage: "consent", last_activity_at: consentAt });
    await safeDualWrite("consent", (db) =>
      db.from("participantes").update({
        consent_type: consentType,
        consent_at: consentAt,
        last_stage: "consent",
        last_activity_at: consentAt,
        updated_at: new Date().toISOString(),
      }).eq("participant_id", id)
    );
    return c.json({ success: true });
  } catch (e) {
    console.log("Error /study/consent:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// Grava o código pessoal único com sufixo de 2 dígitos gerado no servidor (ex.: MAR0703-48).
// Apenas o hash SHA-256 é armazenado. Depois do consentimento, não pode ser trocado.
app.post("/make-server-ba772e44/study/code/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, false);
    if (check.error) return check.error;
    const p = check.participant;

    const data = await c.req.json().catch(() => ({} as Record<string, unknown>));
    const normalized = normalizeCode(data?.code);
    const base = BASE_CODE_RE.test(normalized)
      ? normalized
      : FULL_CODE_RE.test(normalized)
        ? normalized.slice(0, 7)
        : "";
    if (!base) {
      return c.json({ success: false, error: "Formato de código inválido. Use 3 letras + dia e mês (ex.: MAR0703)." }, 400);
    }

    if (p.personal_code_hash && p.consent_at) {
      return c.json({ success: false, error: "Este participante já tem um código pessoal definido." }, 409);
    }

    // Cada código tem sua própria chave (code:<hash>): busca direta, sem varrer a tabela.
    let fullCode = "";
    let hash = "";
    for (let attempt = 0; attempt < 50; attempt++) {
      const suffix = randomTwoDigits();
      const candidateHash = await sha256Hex(`${base}${suffix}`);
      if (await kv.insertNew(`code:${candidateHash}`, id)) {
        fullCode = `${base}-${suffix}`;
        hash = candidateHash;
        break;
      }
    }
    if (!fullCode) {
      return c.json({ success: false, error: "Não foi possível gerar um código exclusivo agora. Tente novamente." }, 503);
    }
    if (p.personal_code_hash) await kv.del(`code:${p.personal_code_hash}`);

    const codeSetAt = p.personal_code_set_at || new Date().toISOString();
    await kv.set(`participant:${id}`, {
      ...p,
      personal_code_hash: hash,
      personal_code_set_at: codeSetAt,
    });
    await safeDualWrite("code", (db) =>
      db.from("participantes").update({
        personal_code_hash: hash,
        personal_code_set_at: codeSetAt,
        updated_at: new Date().toISOString(),
      }).eq("participant_id", id)
    );
    return c.json({ success: true, code: fullCode });
  } catch (e) {
    const detail = e instanceof Error ? (e.stack || e.message) : e;
    console.log("Error /study/code:", detail, "| id:", c.req.param("id"));
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// Retomada pelo código pessoal único (ex.: MAR0703-48): limite de tentativas por IP.
app.post("/make-server-ba772e44/study/resume", async (c) => {
  try {
    const ip = getClientIp(c);
    if (!(await checkRateLimit("resume", ip, 25, 15 * 60 * 1000))) {
      return c.json({ success: false, error: "Muitas tentativas de retomada. Aguarde alguns minutos." }, 429);
    }

    const data = await c.req.json().catch(() => ({} as Record<string, unknown>));
    const code = normalizeCode(data?.code);
    if (!FULL_CODE_RE.test(code)) {
      return c.json({ success: false, error: "Formato inválido. Informe o código completo com os 2 números finais (ex.: MAR0703-48)." }, 400);
    }
    const hash = await sha256Hex(code);
    const ownerId = await kv.get(`code:${hash}`);
    const p = ownerId ? await kv.get(`participant:${ownerId}`) : null;
    if (!p || p.personal_code_hash !== hash) {
      return c.json({ success: false, error: "Código não encontrado. Confira as letras, a data e os 2 números finais." }, 404);
    }

    const id = p.participant_id;
    const gad7Rec = await kv.get(`gad7:${id}`);
    const steps = {
      consent: !!p.consent_at,
      socio: !!(await kv.get(`socio:${id}`)),
      css33: !!(await kv.get(`css33:${id}`)),
      gad7: !!gad7Rec,
      gse: !!(await kv.get(`gse:${id}`)),
      igt: !!(await kv.get(`igt_sum:${id}`)),
      completed: p.status === "completed",
    };
    return c.json({
      success: true,
      participantId: id,
      igtGroup: p.igt_group,
      sessionStart: p.session_start,
      needsSupport: gad7Rec ? Number(gad7Rec.total_score ?? 0) >= 10 : false,
      steps,
    });
  } catch (e) {
    console.log("Error /study/resume:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// As 100 jogadas são lidas pelas próprias chaves, sem busca por prefixo.
async function readTrials(id: string): Promise<any[]> {
  const keys = Array.from({ length: 100 }, (_, i) => `igt_trial:${id}:${String(i + 1).padStart(3, "0")}`);
  return (await kv.mget(keys)) as any[];
}

// Estado salvo da sessao atual por participantId (para restauracao ao voltar ou apos timeout)
app.get("/make-server-ba772e44/study/state/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, false);
    if (check.error) return check.error;
    const p = check.participant;

    const [socioRec, css33Rec, gad7Rec, gseRec, igtSumRec] = await Promise.all([
      kv.get(`socio:${id}`),
      kv.get(`css33:${id}`),
      kv.get(`gad7:${id}`),
      kv.get(`gse:${id}`),
      kv.get(`igt_sum:${id}`),
    ]);

    let igtTrials: any[] = [];
    let igtPools: any = null;
    let igtBalance: number | null = null;
    if (igtSumRec) {
      igtTrials = (await readTrials(id)).sort(
        (a, b) => Number(a?.trial_number || 0) - Number(b?.trial_number || 0)
      );
    } else {
      const prog = await kv.get(`igt_prog:${id}`);
      if (Array.isArray(prog?.trials) && prog.trials.length > 0) {
        igtTrials = prog.trials;
        igtPools = prog.pools ?? null;
        igtBalance = typeof prog.balance === "number" ? prog.balance : null;
      } else {
        // Sessões gravadas antes do snapshot: reconstrói a partir das tentativas parciais
        igtTrials = (await readTrials(id)).sort(
          (a, b) => Number(a?.trial_number || 0) - Number(b?.trial_number || 0)
        );
      }
    }

    return c.json({
      success: true,
      participantId: id,
      igtGroup: p.igt_group ?? 0,
      sessionStart: p.session_start,
      status: p.status || "in_progress",
      personalCodeSet: Boolean(p.personal_code_hash),
      needsSupport: gad7Rec ? Number(gad7Rec.total_score ?? 0) >= 10 : false,
      steps: {
        consent: Boolean(p.consent_at),
        socio: Boolean(socioRec),
        css33: Boolean(css33Rec),
        gad7: Boolean(gad7Rec),
        gse: Boolean(gseRec),
        igt: Boolean(igtSumRec),
        completed: p.status === "completed",
      },
      data: {
        socio: socioRec || null,
        css33: css33Rec?.responses || null,
        gad7: gad7Rec?.responses || null,
        gse: gseRec?.responses || null,
        igtSummary: igtSumRec || null,
        igtTrials: igtTrials.length > 0 ? igtTrials : null,
        igtPools,
        igtBalance,
      },
    });
  } catch (e) {
    console.log("Error /study/state:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/sociodemographic/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    // Depois de concluído, as respostas ficam travadas.
    if (check.participant.status === "completed") return c.json({ success: true, ignored: "already_completed" }, 200);

    const data = await c.req.json();
    const ageNum = Number(data.age);
    if (!Number.isInteger(ageNum) || ageNum < 18 || ageNum > 120) {
      return c.json({ success: false, error: "Idade fora da faixa permitida (18 a 120 anos)." }, 400);
    }

    const record = {
      participant_id: id,
      age: String(ageNum),
      gender: data.gender,
      race_color: data.raceColor,
      religion: data.religion,
      education: data.education,
      marital_status: data.maritalStatus,
      monthly_income: data.monthlyIncome,
      internet_hours: data.internetHours,
      chronic_condition: data.chronicCondition,
      psychiatric_diagnosis: data.psychiatricDiagnosis,
      medications: data.medications,
      health_search_frequency: data.healthSearchFrequency,
      health_sources: typeof data.healthSources === "string" ? data.healthSources.slice(0, 500) : "",
      healthcare_access: data.healthcareAccess,
      state_uf: data.stateUF || null,
      fora_faixa_alvo: ageNum > 25,
      created_at: new Date().toISOString(),
    };
    await kv.set(`socio:${id}`, record);
    const condicaoTexto =
      data.chronicCondition === "Sim" && typeof data.chronicConditionText === "string"
        ? data.chronicConditionText.trim().slice(0, 300)
        : "";
    const ocupacaoTexto = typeof data.occupation === "string" ? data.occupation.trim().slice(0, 200) : "";
    const agora = new Date().toISOString();
    const textosLivres: { participant_id: string; campo: string; texto: string; updated_at: string }[] = [];
    if (condicaoTexto) textosLivres.push({ participant_id: id, campo: "condicao_cronica", texto: condicaoTexto, updated_at: agora });
    if (ocupacaoTexto) textosLivres.push({ participant_id: id, campo: "ocupacao", texto: ocupacaoTexto, updated_at: agora });
    await safeDualWrite("respostas-livres", async (db) => {
      if (textosLivres.length) {
        const res = await db.from("respostas_livres").upsert(textosLivres, { onConflict: "participant_id,campo" });
        if (res.error) return res;
      }
      if (data.chronicCondition !== "Sim") {
        return await db.from("respostas_livres").delete().eq("participant_id", id).eq("campo", "condicao_cronica");
      }
    });
    await touchStage(id, check.participant, "sociodemographic");
    await safeDualWrite("sociodemographic", (db) =>
      db.from("participantes").update({
        age: ageNum,
        gender: data.gender ?? null,
        race_color: data.raceColor ?? null,
        religion: data.religion ?? null,
        education: data.education ?? null,
        marital_status: data.maritalStatus ?? null,
        monthly_income: data.monthlyIncome ?? null,
        internet_hours: data.internetHours ?? null,
        chronic_condition: data.chronicCondition ?? null,
        psychiatric_diagnosis: data.psychiatricDiagnosis ?? null,
        medications: data.medications ?? null,
        health_search_frequency: data.healthSearchFrequency ?? null,
        health_sources: typeof data.healthSources === "string" ? data.healthSources.slice(0, 500) : null,
        healthcare_access: data.healthcareAccess ?? null,
        state_uf: data.stateUF || null,
        fora_faixa_alvo: ageNum > 25,
        socio_saved_at: record.created_at,
        updated_at: record.created_at,
      }).eq("participant_id", id)
    );
    return c.json({ success: true }, 201);
  } catch (e) {
    console.log("Error /study/sociodemographic:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/css33/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    // Depois de concluído, as respostas ficam travadas.
    if (check.participant.status === "completed") return c.json({ success: true, ignored: "already_completed" }, 200);

    const data = await c.req.json();
    const validated = validateScaleResponses(data?.responses, 33, 0, 4);
    if (!validated.ok) return c.json({ success: false, error: validated.message }, 400);

    const { responses } = validated;
    // Itens 9, 28 e 33 são invertidos (McElroy & Shevlin, 2014); "responses" guarda a resposta bruta
    const score = (i: number) => {
      const v = responses[`item_${i}`] ?? 0;
      return [9, 28, 33].includes(i) ? 4 - v : v;
    };
    const sub = (items: number[]) => items.reduce((s, i) => s + score(i), 0);
    const total = sub(Array.from({ length: 33 }, (_, i) => i + 1));
    const record = {
      participant_id: id,
      responses,
      total_score: total,
      score_compulsion: sub([3, 6, 8, 12, 14, 17, 24, 25]),
      score_distress: sub([5, 7, 10, 20, 22, 23, 29, 31]),
      score_excess: sub([1, 2, 11, 13, 18, 19, 21, 30]),
      score_reassurance: sub([4, 15, 16, 26, 27, 32]),
      score_distrust: sub([9, 28, 33]),
      created_at: new Date().toISOString(),
    };
    await kv.set(`css33:${id}`, record);
    await touchStage(id, check.participant, "css33");
    await safeDualWrite("css33", (db) =>
      db.from("respostas_escalas").upsert({
        participant_id: id,
        instrumento: "css33",
        responses,
        total_score: total,
        score_compulsion: record.score_compulsion,
        score_distress: record.score_distress,
        score_excess: record.score_excess,
        score_reassurance: record.score_reassurance,
        score_distrust: record.score_distrust,
        created_at: record.created_at,
        updated_at: record.created_at,
      }, { onConflict: "participant_id,instrumento" })
    );
    return c.json({ success: true, total_score: total }, 201);
  } catch (e) {
    console.log("Error /study/css33:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/gad7/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    // Depois de concluído, as respostas ficam travadas.
    if (check.participant.status === "completed") return c.json({ success: true, ignored: "already_completed" }, 200);

    const data = await c.req.json();
    const validated = validateScaleResponses(data?.responses, 7, 0, 3);
    if (!validated.ok) return c.json({ success: false, error: validated.message }, 400);

    const { responses, total } = validated;
    const record = { participant_id: id, responses, total_score: total, created_at: new Date().toISOString() };
    await kv.set(`gad7:${id}`, record);
    await touchStage(id, check.participant, "gad7");
    await safeDualWrite("gad7", (db) =>
      db.from("respostas_escalas").upsert({
        participant_id: id,
        instrumento: "gad7",
        responses,
        total_score: total,
        needs_support: total >= 10,
        created_at: record.created_at,
        updated_at: record.created_at,
      }, { onConflict: "participant_id,instrumento" })
    );
    return c.json({ success: true, total_score: total, needs_support: total >= 10 }, 201);
  } catch (e) {
    console.log("Error /study/gad7:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/gse/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    // Depois de concluído, as respostas ficam travadas.
    if (check.participant.status === "completed") return c.json({ success: true, ignored: "already_completed" }, 200);

    const data = await c.req.json();
    const validated = validateScaleResponses(data?.responses, 10, 1, 4);
    if (!validated.ok) return c.json({ success: false, error: validated.message }, 400);

    const { responses, total } = validated;
    const record = { participant_id: id, responses, total_score: total, created_at: new Date().toISOString() };
    await kv.set(`gse:${id}`, record);
    await touchStage(id, check.participant, "gse");
    await safeDualWrite("gse", (db) =>
      db.from("respostas_escalas").upsert({
        participant_id: id,
        instrumento: "gse",
        responses,
        total_score: total,
        created_at: record.created_at,
        updated_at: record.created_at,
      }, { onConflict: "participant_id,instrumento" })
    );
    return c.json({ success: true, total_score: total }, 201);
  } catch (e) {
    console.log("Error /study/gse:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/igt/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    // Depois de concluído, as respostas ficam travadas.
    if (check.participant.status === "completed") return c.json({ success: true, ignored: "already_completed" }, 200);
    const p = check.participant;

    const data = await c.req.json();
    const trials: any[] = Array.isArray(data.trials) ? data.trials : [];
    if (trials.length !== 100) {
      return c.json({ success: false, error: "O IGT requer exatamente 100 tentativas." }, 400);
    }
    const validDeck = (d: unknown) => d === "A" || d === "B" || d === "C" || d === "D";
    if (!trials.every(t => validDeck(t?.deck_chosen) && Number.isInteger(Number(t?.trial_number)))) {
      return c.json({ success: false, error: "Dados do IGT inválidos." }, 400);
    }

    const numeros = new Set(trials.map(t => Number(t.trial_number)));
    if (numeros.size !== 100 || ![...numeros].every(n => n >= 1 && n <= 100)) {
      return c.json({ success: false, error: "Dados do IGT inválidos." }, 400);
    }

    const finalBalance = Number(data.finalBalance || 0);

    const netBlock = (from: number, to: number) => {
      const block = trials.filter(t => t.trial_number >= from && t.trial_number <= to);
      const adv = block.filter(t => t.deck_chosen === "C" || t.deck_chosen === "D").length;
      const disadv = block.filter(t => t.deck_chosen === "A" || t.deck_chosen === "B").length;
      return adv - disadv;
    };

    const countTotal = (type: "adv" | "disadv") =>
      trials.filter(t => type === "adv"
        ? (t.deck_chosen === "C" || t.deck_chosen === "D")
        : (t.deck_chosen === "A" || t.deck_chosen === "B")
      ).length;

    const summary = {
      participant_id: id,
      total_trials: trials.length,
      final_balance: finalBalance,
      count_advantageous: countTotal("adv"),
      count_disadvantageous: countTotal("disadv"),
      net_total: countTotal("adv") - countTotal("disadv"),
      net1: netBlock(1, 20),
      net2: netBlock(21, 40),
      net3: netBlock(41, 60),
      net4: netBlock(61, 80),
      net5: netBlock(81, 100),
      igt_group: p?.igt_group ?? 0,
      created_at: new Date().toISOString(),
    };

    const now = new Date().toISOString();
    const keys: string[] = [];
    const values: any[] = [];
    for (const trial of trials) {
      const padded = String(trial.trial_number).padStart(3, "0");
      keys.push(`igt_trial:${id}:${padded}`);
      values.push({
        participant_id: id,
        trial_number: trial.trial_number,
        deck_chosen: trial.deck_chosen,
        deck_position: Number.isInteger(Number(trial.deck_position)) ? Number(trial.deck_position) : null,
        gain: trial.gain,
        loss: trial.loss,
        net_gain: trial.net_gain,
        running_total: trial.running_total,
        response_time_ms: trial.response_time_ms || 0,
        mouse_hovers: trial.mouse_hovers ?? [],
        hover_switches: trial.hover_switches ?? 0,
        deck_tap_x: trial.deck_tap_x == null ? null : Math.round(Number(trial.deck_tap_x)),
        deck_tap_y: trial.deck_tap_y == null ? null : Math.round(Number(trial.deck_tap_y)),
        click_x: trial.click_x == null ? null : Math.round(Number(trial.click_x)),
        click_y: trial.click_y == null ? null : Math.round(Number(trial.click_y)),
        screen_taps: Array.isArray(trial.screen_taps) ? trial.screen_taps.slice(0, 200) : [],
        mouse_trail: Array.isArray(trial.mouse_trail) ? trial.mouse_trail.slice(0, 600) : [],
        ...tempoDaJogada(trial),
        advantageous: trial.deck_chosen === "C" || trial.deck_chosen === "D",
        input_type: ["mouse", "touch", "keyboard"].includes(trial.input_type) ? trial.input_type : "unknown",
        session_status: "complete",
        created_at: now,
      });
    }
    await kv.mset(keys, values);
    // O resumo só é gravado depois que as 100 jogadas foram salvas.
    await kv.set(`igt_sum:${id}`, summary);
    await safeDualWrite("igt", (db) =>
      db.from("jogadas_igt").upsert(
        values.map((v) => ({
          participant_id: id,
          trial_number: Number(v.trial_number),
          block_number: Math.ceil(Number(v.trial_number) / 20),
          deck_chosen: v.deck_chosen,
          deck_position: v.deck_position,
          advantageous: Boolean(v.advantageous),
          gain: Number(v.gain || 0),
          loss: Number(v.loss || 0),
          net_gain: Number(v.net_gain || 0),
          running_total: Number(v.running_total || 0),
          response_time_ms: Number(v.response_time_ms || 0),
          mouse_hovers: v.mouse_hovers ?? [],
          hover_switches: Number(v.hover_switches || 0),
          deck_tap_x: v.deck_tap_x ?? null,
          deck_tap_y: v.deck_tap_y ?? null,
          click_x: v.click_x ?? null,
          click_y: v.click_y ?? null,
          screen_taps: v.screen_taps ?? [],
          mouse_trail: v.mouse_trail ?? [],
          input_type: v.input_type,
          igt_group: p?.igt_group ?? 0,
          created_at: now,
        })),
        { onConflict: "participant_id,trial_number" }
      )
    );

    await kv.set(`participant:${id}`, {
      ...p,
      igt_status: "completed",
      igt_trials_saved: 100,
      last_stage: "igt_completed",
      last_activity_at: now,
    });
    await safeDualWrite("igt-complete-flag", (db) =>
      db.from("participantes").update({
        igt_status: "completed",
        igt_trials_saved: 100,
        last_stage: "igt_completed",
        last_activity_at: now,
        updated_at: now,
      }).eq("participant_id", id)
    );

    return c.json({ success: true }, 201);
  } catch (e) {
    console.log("Error /study/igt:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// Progresso parcial do IGT: grava 1..99 tentativas no kv com session_status="partial".
// NÃO entra no igt_sum nem no dual-write de jogadas_igt (tabela de análise fica só com sessões completas).
// Ao completar as 100, /study/igt sobrescreve as mesmas chaves com session_status="complete".
app.post("/make-server-ba772e44/study/igt-progress/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    const p = check.participant;

    if (p.igt_status === "completed" || p.status === "completed") {
      return c.json({ success: true, ignored: "already_completed" });
    }

    const data = await c.req.json().catch(() => ({} as any));
    const trials: any[] = Array.isArray(data?.trials) ? data.trials : [];
    if (trials.length < 1 || trials.length >= 100) {
      return c.json({ success: false, error: "Progresso parcial deve ter entre 1 e 99 tentativas." }, 400);
    }
    const validDeck = (d: unknown) => d === "A" || d === "B" || d === "C" || d === "D";
    if (!trials.every(t => validDeck(t?.deck_chosen) && Number.isInteger(Number(t?.trial_number)))) {
      return c.json({ success: false, error: "Dados do IGT inválidos." }, 400);
    }

    const now = new Date().toISOString();
    const keys: string[] = [];
    const values: any[] = [];
    for (const trial of trials) {
      const padded = String(trial.trial_number).padStart(3, "0");
      keys.push(`igt_trial:${id}:${padded}`);
      values.push({
        participant_id: id,
        trial_number: trial.trial_number,
        deck_chosen: trial.deck_chosen,
        deck_position: Number.isInteger(Number(trial.deck_position)) ? Number(trial.deck_position) : null,
        gain: trial.gain,
        loss: trial.loss,
        net_gain: trial.net_gain,
        running_total: trial.running_total,
        response_time_ms: trial.response_time_ms || 0,
        mouse_hovers: trial.mouse_hovers ?? [],
        hover_switches: trial.hover_switches ?? 0,
        deck_tap_x: trial.deck_tap_x == null ? null : Math.round(Number(trial.deck_tap_x)),
        deck_tap_y: trial.deck_tap_y == null ? null : Math.round(Number(trial.deck_tap_y)),
        click_x: trial.click_x == null ? null : Math.round(Number(trial.click_x)),
        click_y: trial.click_y == null ? null : Math.round(Number(trial.click_y)),
        screen_taps: Array.isArray(trial.screen_taps) ? trial.screen_taps.slice(0, 200) : [],
        mouse_trail: Array.isArray(trial.mouse_trail) ? trial.mouse_trail.slice(0, 600) : [],
        ...tempoDaJogada(trial),
        advantageous: trial.deck_chosen === "C" || trial.deck_chosen === "D",
        input_type: ["mouse", "touch", "keyboard"].includes(trial.input_type) ? trial.input_type : "unknown",
        session_status: "partial",
        created_at: now,
      });
    }
    await kv.mset(keys, values);
    const sorted = [...values].sort((a, b) => Number(a.trial_number) - Number(b.trial_number));
    await kv.set(`igt_prog:${id}`, {
      participant_id: id,
      trials: sorted,
      pools: data?.pools && typeof data.pools === "object" ? data.pools : null,
      balance: Number.isFinite(Number(data?.balance)) ? Number(data.balance) : sorted[sorted.length - 1]?.running_total ?? null,
      updated_at: now,
    });

    const maxTrial = trials.reduce((m, t) => Math.max(m, Number(t.trial_number) || 0), 0);
    const savedCount = Math.max(Number(p.igt_trials_saved || 0), maxTrial);
    await kv.set(`participant:${id}`, {
      ...p,
      igt_status: "in_progress",
      igt_trials_saved: savedCount,
      last_stage: "igt",
      last_activity_at: now,
    });
    await safeDualWrite("igt-progress", (db) =>
      db.from("participantes").update({
        igt_status: "in_progress",
        igt_trials_saved: savedCount,
        last_stage: "igt",
        last_activity_at: now,
        updated_at: now,
      }).eq("participant_id", id)
    );

    return c.json({ success: true, saved: values.length, igt_trials_saved: savedCount }, 201);
  } catch (e) {
    console.log("Error /study/igt-progress:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/complete/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const check = await requireValidParticipant(c, id, true);
    if (check.error) return check.error;
    const p = check.participant;
    if (p.status === "completed") {
      const g = await kv.get(`gad7:${id}`);
      return c.json({ success: true, durationMinutes: p.duration_minutes, needsSupport: g ? Number(g.total_score ?? 0) >= 10 : false });
    }
    const etapas = await Promise.all(["socio", "css33", "gad7", "gse", "igt_sum"].map((k) => kv.get(`${k}:${id}`)));
    if (etapas.some((e) => !e)) {
      return c.json({ success: false, error: "Ainda faltam etapas para concluir o estudo." }, 400);
    }

    const now = new Date().toISOString();
    const duration = (new Date(now).getTime() - new Date(p.session_start).getTime()) / 60000;
    const durationRounded = Math.round(duration * 100) / 100;
    await kv.set(`participant:${id}`, {
      ...p,
      session_end: now,
      status: "completed",
      duration_minutes: durationRounded,
    });
    await safeDualWrite("complete", (db) =>
      db.from("participantes").update({
        session_end: now,
        status: "completed",
        duration_minutes: durationRounded,
        updated_at: now,
      }).eq("participant_id", id)
    );
    const gad7Rec = await kv.get(`gad7:${id}`);
    const needsSupport = gad7Rec ? Number(gad7Rec.total_score ?? 0) >= 10 : false;
    return c.json({ success: true, durationMinutes: duration, needsSupport });
  } catch (e) {
    console.log("Error /study/complete:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.post("/make-server-ba772e44/study/share/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const { error } = await requireValidParticipant(c, id, true);
    if (error) return error;

    const body = await c.req.json().catch(() => ({}));
    const shareType = String(body?.share_type || "").trim();
    if (!["link", "image", "image_download", "link_fallback"].includes(shareType)) {
      return c.json({ success: false, error: "Tipo de compartilhamento inválido." }, 400);
    }

    const prev = ((await kv.get(`share:${id}`)) as Record<string, any> | null) || {};
    const isLink = shareType === "link" || shareType === "link_fallback";
    const isImage = shareType === "image" || shareType === "image_download";
    const now = new Date().toISOString();

    const sharePayload = {
      participant_id: id,
      shared_link: Boolean(prev.shared_link) || isLink,
      shared_image: Boolean(prev.shared_image) || isImage,
      link_count: Number(prev.link_count || 0) + (isLink ? 1 : 0),
      image_count: Number(prev.image_count || 0) + (isImage ? 1 : 0),
      last_type: shareType,
      updated_at: now,
    };

    await kv.set(`share:${id}`, sharePayload);
    await safeDualWrite("share", (db) =>
      db.from("compartilhamentos").upsert(sharePayload, { onConflict: "participant_id" })
    );

    return c.json({ success: true });
  } catch (e) {
    console.log("Error /study/share:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// ─── ADMIN ROUTES ─────────────────────────────────────────────────────────────

app.post("/make-server-ba772e44/admin/login", async (c) => {
  try {
    const ip = getClientIp(c);
    if (!(await checkRateLimit("admin_login", ip, 8, 15 * 60 * 1000))) {
      return c.json({ success: false, error: "Muitas tentativas de login. Aguarde alguns minutos." }, 429);
    }

    const { username, password } = await c.req.json();
    if (GUEST_USERNAME && GUEST_PASSWORD && safeEqual(String(username || ""), GUEST_USERNAME) && safeEqual(String(password || ""), GUEST_PASSWORD)) {
      return c.json({ success: true, token: await issueToken("guest") });
    }
    if (!ADMIN_USERNAME || !ADMIN_PASSWORD || !safeEqual(String(username || ""), ADMIN_USERNAME) || !safeEqual(String(password || ""), ADMIN_PASSWORD)) {
      return c.json({ success: false, error: "Usuário ou senha incorretos." }, 401);
    }
    await clearRateLimit("admin_login", ip);
    const token = await issueToken();
    return c.json({ success: true, token });
  } catch (e) {
    console.log("Error /admin/login:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// Contatos opt-in da tela de conclusão: tabela separada (study_contacts), SEM vínculo
// com respostas/participante. Protegida pelo middleware admin (HMAC) acima;
// a leitura usa service_role somente aqui dentro do servidor.
app.get("/make-server-ba772e44/admin/contacts", async (c) => {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    );
    const PAGE = 1000;
    const rows: any[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("study_contacts")
        .select("id, name, email, summary_optin, future_optin, created_at")
        .order("created_at", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    return c.json(rows);
  } catch (e) {
    console.log("Error GET /admin/contacts:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/respostas-livres", async (c) => {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    );
    const PAGE = 1000;
    const rows: any[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("respostas_livres")
        .select("participant_id, campo, texto, updated_at")
        .order("updated_at", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    return c.json(rows);
  } catch (e) {
    console.log("Error GET /admin/respostas-livres:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/metrics", async (c) => {
  try {
    const participants = await kv.getByPrefix("participant:") as any[];
    const socioList = await kv.getByPrefix("socio:") as any[];
    const shares = await kv.getByPrefix("share:") as any[];
    const total = participants.length;
    const completed = participants.filter(p => p.status === "completed").length;
    const durations = participants.filter(p => p.duration_minutes != null).map(p => p.duration_minutes as number);
    const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const completedIds = new Set(participants.filter(p => p.status === "completed").map(p => p.participant_id));
    const shareByParticipant = new Map<string, any>();
    shares.forEach(s => {
      if (s?.participant_id && completedIds.has(s.participant_id)) {
        shareByParticipant.set(s.participant_id, s);
      }
    });
    const shareRecords = Array.from(shareByParticipant.values());
    const sharedAnyCount = shareRecords.filter(s => s.shared_link || s.shared_image).length;
    const sharedLinkCount = shareRecords.filter(s => s.shared_link).length;
    const sharedImageCount = shareRecords.filter(s => s.shared_image).length;
    const sharedBothCount = shareRecords.filter(s => s.shared_link && s.shared_image).length;
    const totalLinkClicks = shareRecords.reduce((sum, s) => sum + Number(s.link_count || 0), 0);
    const totalImageClicks = shareRecords.reduce((sum, s) => sum + Number(s.image_count || 0), 0);
    const denomCompleted = completed > 0 ? completed : 0;
    const shareStats = {
      sharedAnyCount,
      sharedLinkCount,
      sharedImageCount,
      sharedBothCount,
      totalLinkClicks,
      totalImageClicks,
      pctSharedAnyOverCompleted: denomCompleted > 0 ? Math.round((sharedAnyCount / denomCompleted) * 1000) / 10 : 0,
      pctLinkOverCompleted: denomCompleted > 0 ? Math.round((sharedLinkCount / denomCompleted) * 1000) / 10 : 0,
      pctImageOverCompleted: denomCompleted > 0 ? Math.round((sharedImageCount / denomCompleted) * 1000) / 10 : 0,
      avgLinkPerCompleted: denomCompleted > 0 ? Math.round((totalLinkClicks / denomCompleted) * 100) / 100 : 0,
      avgImagePerCompleted: denomCompleted > 0 ? Math.round((totalImageClicks / denomCompleted) * 100) / 100 : 0,
    };

    const countBy = (arr: any[], key: string) => arr.reduce((acc: Record<string, number>, item) => {
      const val = item[key] || "Desconhecido";
      acc[val] = (acc[val] || 0) + 1;
      return acc;
    }, {});

    const genders = countBy(socioList, "gender");
    const devices = countBy(participants, "device_type");
    const browsers = countBy(participants, "browser");
    const states = countBy(participants, "state");
    const healthcare = countBy(socioList, "healthcare_access");

    const dailyCompletions: Record<string, number> = {};
    participants.forEach(p => {
      if (p.status === "completed" && p.session_end) {
        const day = p.session_end.slice(0, 10);
        dailyCompletions[day] = (dailyCompletions[day] || 0) + 1;
      }
    });

    const channelMap = new Map<string, {
      src: string;
      entradas: number;
      concluidos: number;
      emProgresso: number;
      compartilharam: number;
      sharedLink: number;
      sharedImage: number;
    }>();
    participants.forEach((p) => {
      const ch = sanitizeSrc(p.src) || "direto";
      const cur = channelMap.get(ch) || {
        src: ch,
        entradas: 0,
        concluidos: 0,
        emProgresso: 0,
        compartilharam: 0,
        sharedLink: 0,
        sharedImage: 0,
      };
      cur.entradas += 1;
      if (p.status === "completed") {
        cur.concluidos += 1;
        const sh = shareByParticipant.get(p.participant_id);
        if (sh && (sh.shared_link || sh.shared_image)) cur.compartilharam += 1;
        if (sh?.shared_link) cur.sharedLink += 1;
        if (sh?.shared_image) cur.sharedImage += 1;
      } else {
        cur.emProgresso += 1;
      }
      channelMap.set(ch, cur);
    });
    const channelStats = Array.from(channelMap.values())
      .map((c) => ({
        ...c,
        taxaConclusao: c.entradas > 0 ? Math.round((c.concluidos / c.entradas) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.entradas - a.entradas);

    return c.json({
      total,
      completed,
      inProgress: total - completed,
      completionRate: total > 0 ? Math.round(completed / total * 1000) / 10 : 0,
      avgDuration: Math.round(avgDuration * 100) / 100,
      genders,
      devices,
      browsers,
      states,
      healthcare,
      dailyCompletions,
      shareStats,
      channelStats,
    });
  } catch (e) {
    console.log("Error /admin/metrics:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/participants", async (c) => {
  try {
    const [data, shares] = await Promise.all([
      kv.getByPrefix("participant:") as Promise<any[]>,
      kv.getByPrefix("share:") as Promise<any[]>,
    ]);
    const shareMap = new Map<string, any>();
    shares.forEach((s) => {
      if (s?.participant_id) shareMap.set(s.participant_id, s);
    });
    const enriched = data.map((p) => {
      const s = shareMap.get(p.participant_id);
      return {
        ...p,
        shared_link: Boolean(s?.shared_link),
        shared_image: Boolean(s?.shared_image),
        share_link_count: Number(s?.link_count || 0),
        share_image_count: Number(s?.image_count || 0),
        share_last_at: s?.updated_at || null,
      };
    });
    return c.json(enriched);
  } catch (e) {
    console.log("Error /admin/participants:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

// Exclusão de registros mantida ativa apenas para limpeza de testes na fase piloto.
// Antes de abrir a coleta oficial definitiva, recomenda-se bloquear esta rota (403)
// para preservar integralmente o banco bruto.
app.delete("/make-server-ba772e44/admin/participants/:id", async (c) => {
  try {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) {
      return c.json({ success: false, error: "Identificador inválido." }, 400);
    }

    const removed = await kv.get(`participant:${id}`);
    if (removed?.personal_code_hash) await kv.del(`code:${removed.personal_code_hash}`);

    await Promise.all([
      kv.del(`participant:${id}`),
      kv.del(`socio:${id}`),
      kv.del(`css33:${id}`),
      kv.del(`gad7:${id}`),
      kv.del(`gse:${id}`),
      kv.del(`igt_sum:${id}`),
      kv.del(`share:${id}`),
      kv.del(`igt_prog:${id}`),
      kv.del(`bai:${id}`),
    ]);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""
    );
    const { error: delErr } = await supabase
      .from("kv_store_ba772e44")
      .delete()
      .like("key", `igt_trial:${id}:%`);
    if (delErr) {
      console.log("Error deleting igt_trials for participant:", id, delErr);
      return c.json({ success: false, error: "Erro ao apagar tentativas do IGT." }, 500);
    }

    {
      const { error: condErr } = await supabase.from("respostas_livres").delete().eq("participant_id", id);
      if (condErr) console.log("Error deleting respostas_livres for participant:", id, condErr.message);
    }

    // Apaga também nas tabelas relacionais (a tabela participantes por último).
    for (const table of ["jogadas_igt", "respostas_escalas", "compartilhamentos", "participantes"]) {
      const { error } = await supabase.from(table).delete().eq("participant_id", id);
      if (error) {
        console.log(`Error deleting from ${table} for participant:`, id, error);
        return c.json({ success: false, error: "Erro ao apagar os registros do participante." }, 500);
      }
    }

    return c.json({ success: true });
  } catch (e) {
    console.log("Error DELETE /admin/participants:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/sociodemographic", async (c) => {
  try {
    const data = await kv.getByPrefix("socio:");
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/sociodemographic:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/css33", async (c) => {
  try {
    const data = await kv.getByPrefix("css33:");
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/css33:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/gse", async (c) => {
  try {
    const data = await kv.getByPrefix("gse:");
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/gse:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/gad7", async (c) => {
  try {
    const data = await kv.getByPrefix("gad7:");
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/gad7:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/analytics", async (c) => {
  try {
    const participantList = await kv.getByPrefix("participant:") as any[];
    const socioList  = await kv.getByPrefix("socio:")    as any[];
    const css33List  = await kv.getByPrefix("css33:")    as any[];
    const gad7List   = await kv.getByPrefix("gad7:")     as any[];
    const gseList    = await kv.getByPrefix("gse:")      as any[];
    const igtList    = await kv.getByPrefix("igt_sum:")  as any[];

    const byPid = (list: any[]) =>
      Object.fromEntries(list.map(r => [r.participant_id, r]));
    const socioMap = byPid(socioList);
    const css33Map = byPid(css33List);
    const gad7Map  = byPid(gad7List);
    const gseMap   = byPid(gseList);
    const igtMap   = byPid(igtList);

    const countBy = (arr: any[], key: string) =>
      arr.reduce((acc: Record<string, number>, item) => {
        const val = item[key] || "Desconhecido";
        acc[val] = (acc[val] || 0) + 1;
        return acc;
      }, {});

    const healthSearchFrequency = countBy(socioList, "health_search_frequency");
    const internetHours         = countBy(socioList, "internet_hours");

    const ageGroups: Record<string, number> = {};
    socioList.forEach(s => {
      const age = Number(s.age);
      if (isNaN(age)) return;
      const g = age < 18 ? "<18" : age <= 25 ? "18-25" : age <= 34 ? "26-34"
              : age <= 44 ? "35-44" : age <= 54 ? "45-54" : "55+";
      ageGroups[g] = (ageGroups[g] || 0) + 1;
    });

    const ihOrd: Record<string, number> = {
      "Menos de 1 hora": 0.5, "1-3 horas": 2, "3-6 horas": 4.5,
      "6-9 horas": 7.5, "Mais de 9 horas": 10,
    };
    const hsfOrd: Record<string, number> = {
      "Raramente": 1, "Às vezes": 2, "Frequentemente": 3, "Sempre": 4,
    };

    const allPids = new Set([
      ...participantList.map(p => p.participant_id),
      ...socioList.map(s => s.participant_id),
      ...css33List.map(r => r.participant_id),
      ...gad7List.map(r => r.participant_id),
      ...gseList.map(r => r.participant_id),
      ...igtList.map(r => r.participant_id),
    ]);

    const correlationData = Array.from(allPids).map(pid => {
      const s = socioMap[pid];
      return {
        participant_id: pid,
        age:                    s ? (Number(s.age) || null) : null,
        internet_hours_ord:     s ? (ihOrd[s.internet_hours]           ?? null) : null,
        internet_hours_label:   s ? (s.internet_hours   || null) : null,
        health_search_freq_ord: s ? (hsfOrd[s.health_search_frequency] ?? null) : null,
        health_search_freq_label: s ? (s.health_search_frequency || null) : null,
        gender:         s?.gender         || null,
        education:      s?.education      || null,
        monthly_income: s?.monthly_income || null,
        css33_total:         css33Map[pid] ? Number(css33Map[pid].total_score)          : null,
        css33_compulsion:    css33Map[pid] ? Number(css33Map[pid].score_compulsion)     : null,
        css33_distress:      css33Map[pid] ? Number(css33Map[pid].score_distress)       : null,
        css33_excess:        css33Map[pid] ? Number(css33Map[pid].score_excess)         : null,
        css33_reassurance:   css33Map[pid] ? Number(css33Map[pid].score_reassurance)    : null,
        css33_distrust:      css33Map[pid] ? Number(css33Map[pid].score_distrust)       : null,
        gad7_total:    gad7Map[pid]    ? Number(gad7Map[pid].total_score)    : null,
        gse_total:   gseMap[pid]   ? Number(gseMap[pid].total_score)   : null,
        igt_net:     igtMap[pid]   ? Number(igtMap[pid].net_total)     : null,
        igt_balance: igtMap[pid]   ? Number(igtMap[pid].final_balance) : null,
        igt_net_b1:  igtMap[pid]   ? Number(igtMap[pid].net1)          : null,
        igt_net_b2:  igtMap[pid]   ? Number(igtMap[pid].net2)          : null,
        igt_net_b3:  igtMap[pid]   ? Number(igtMap[pid].net3)          : null,
        igt_net_b4:  igtMap[pid]   ? Number(igtMap[pid].net4)          : null,
        igt_net_b5:  igtMap[pid]   ? Number(igtMap[pid].net5)          : null,
      };
    });

    return c.json({
      healthSearchFrequency,
      internetHours,
      ageGroups,
      correlationData,
      ageGroupOrder:       [...(ageGroups["<18"] ? ["<18"] : []), "18-25", "26-34", "35-44", "45-54", "55+"],
      internetHoursOrder:  ["Menos de 1 hora", "1-3 horas", "3-6 horas", "6-9 horas", "Mais de 9 horas"],
      healthSearchOrder:   ["Raramente", "Às vezes", "Frequentemente", "Sempre"],
    });
  } catch (e) {
    console.log("Error /admin/analytics:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

app.get("/make-server-ba772e44/admin/igt-summary", async (c) => {
  try {
    const data = await kv.getByPrefix("igt_sum:");
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/igt-summary:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

// Busca por código pessoal (só com login do painel): devolve a sessão sem nunca expor o código
app.post("/make-server-ba772e44/admin/find-code", async (c) => {
  try {
    const data = await c.req.json().catch(() => ({} as Record<string, unknown>));
    const code = normalizeCode(data?.code);
    if (!FULL_CODE_RE.test(code)) {
      return c.json({ success: false, error: "Formato inválido. Use o código completo, ex.: MAR0703-48." }, 400);
    }
    const hash = await sha256Hex(code);
    const participants = (await kv.getByPrefix("participant:")) as any[];
    const matches = participants
      .filter((p) => p.personal_code_hash === hash)
      .map((p) => ({
        participant_id: p.participant_id,
        device_type: p.device_type ?? null,
        os: p.os ?? null,
        browser: p.browser ?? null,
        src: p.src ?? null,
        created_at: p.created_at ?? null,
        consent_at: p.consent_at ?? null,
        last_stage: p.last_stage ?? null,
        last_activity_at: p.last_activity_at ?? null,
        status: p.status ?? null,
      }));
    return c.json({ success: true, matches });
  } catch (e) {
    console.log("Error /admin/find-code:", e);
    return c.json({ success: false, error: "Erro interno no servidor." }, 500);
  }
});

// Pausas e retomadas por jogada: horário da escolha e da coleta, tempo com a página escondida
// (tela apagada, troca de app ou de aba) e se a jogada veio logo depois de a pessoa voltar ao jogo.
function numOuNulo(v: unknown, max = 7 * 24 * 3600 * 1000) {
  const n = Number(v);
  return v == null || !Number.isFinite(n) || n < 0 ? null : Math.min(Math.round(n), max);
}
function tempoDaJogada(trial: any) {
  return {
    ts_escolha: numOuNulo(trial.ts_escolha, Number.MAX_SAFE_INTEGER),
    ts_coleta: numOuNulo(trial.ts_coleta, Number.MAX_SAFE_INTEGER),
    oculto_ms: numOuNulo(trial.oculto_ms) ?? 0,
    oculto_resultado_ms: numOuNulo(trial.oculto_resultado_ms) ?? 0,
    retomada: trial.retomada === true,
    retomada_apos_ms: numOuNulo(trial.retomada_apos_ms),
  };
}

app.get("/make-server-ba772e44/admin/igt-trials", async (c) => {
  try {
    const participantId = c.req.query("participant");
    const prefix = participantId ? `igt_trial:${participantId}:` : "igt_trial:";
    const data = await kv.getByPrefix(prefix);
    return c.json(data);
  } catch (e) {
    console.log("Error /admin/igt-trials:", e);
    return c.json({ error: "Erro interno no servidor." }, 500);
  }
});

Deno.serve(app.fetch);

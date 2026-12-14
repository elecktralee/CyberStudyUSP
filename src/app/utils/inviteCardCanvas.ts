export interface InviteCardAsset {
  blob: Blob;
  file: File | null;
}

let cachedAsset: InviteCardAsset | null = null;
let inflightPromise: Promise<InviteCardAsset> | null = null;

async function loadLogoImage(): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch("/assets/logo-psicobiologia.svg");
    if (!res.ok) return null;
    const rawSvg = await res.text();
    const sizedSvg = rawSvg.replace("<svg", '<svg width="260" height="160"');
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      let settled = false;
      const done = (value: HTMLImageElement | null) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sizedSvg)}`;
      window.setTimeout(() => done(null), 1800);
    });
  } catch (err) {
    console.warn("Não foi possível carregar o logo SVG para o card:", err);
    return null;
  }
}

export async function buildInviteCardAsset(): Promise<InviteCardAsset> {
  if (cachedAsset) return cachedAsset;
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    const W = 900;
    const H = 1030;
    const PAD = 56;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D indisponível neste navegador.");
    }

    const rr = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const wrapLines = (text: string, maxW: number) => {
      const words = text.split(" ");
      const lines: string[] = [];
      let cur = "";
      for (let i = 0; i < words.length; i += 1) {
        const test = cur ? `${cur} ${words[i]}` : words[i];
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = words[i];
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    };

    const logoImg = await loadLogoImage();

    ctx.clearRect(0, 0, W, H);
    rr(1, 1, W - 2, H - 2, 36);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Arco decorativo superior direito
    ctx.beginPath();
    ctx.arc(W, 0, 200, 0, Math.PI * 2);
    ctx.fillStyle = "#dcebf5";
    ctx.fill();

    if (logoImg) {
      ctx.drawImage(logoImg, PAD, 48, 180, 111);
    }

    const tx = PAD + 204;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#174a7c";
    ctx.font = "700 30px Lexend, Arial, sans-serif";
    ctx.fillText("Pós-Graduação em Psicobiologia", tx, 84);
    ctx.fillStyle = "#3d5a73";
    ctx.font = "400 24px Lexend, Arial, sans-serif";
    ctx.fillText("FFCLRP · Universidade de São Paulo", tx, 118);

    const selo = "PESQUISA EM ANDAMENTO";
    ctx.font = "700 21px Lexend, Arial, sans-serif";
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "3px";
    const sw = ctx.measureText(selo).width + 44;
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
    rr(PAD, 196, sw, 44, 22);
    ctx.fillStyle = "#f08a1d";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(selo, PAD + sw / 2, 226);

    ctx.textAlign = "left";
    const ty = 308;
    ctx.font = "700 56px Lexend, Arial, sans-serif";
    ctx.fillStyle = "#174a7c";
    ctx.fillText("Você sente algo estranho", PAD, ty);
    ctx.fillText("e a primeira coisa que faz é", PAD, ty + 68);
    ctx.fillStyle = "#2e7fc2";
    ctx.fillText("pesquisar na internet?", PAD, ty + 136);

    const cy = ty + 176;
    rr(PAD, cy, W - PAD * 2, 152, 24);
    ctx.fillStyle = "#174a7c";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "400 31px Lexend, Arial, sans-serif";
    ctx.fillText("É isso que essa pesquisa busca", PAD + 34, cy + 56);
    ctx.fillText("investigar.", PAD + 34, cy + 98);
    ctx.fillStyle = "#cfe0f2";
    ctx.font = "400 25px Lexend, Arial, sans-serif";
    ctx.fillText("Participe de forma anônima e online.", PAD + 34, cy + 132);

    const by = cy + 180;
    rr(PAD, by, W - PAD * 2, 76, 38);
    ctx.fillStyle = "#f08a1d";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 31px Lexend, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Participar da pesquisa", W / 2, by + 50);

    ctx.fillStyle = "#3d5a73";
    ctx.font = "400 25px Lexend, Arial, sans-serif";
    const det = wrapLines("Online · maiores de 18 anos · pelo celular ou computador", W - PAD * 2);
    for (let d = 0; d < det.length; d += 1) {
      ctx.fillText(det[d], W / 2, by + 126 + d * 34);
    }

    const fy = by + 126 + det.length * 34 + 26;
    ctx.strokeStyle = "#dce6ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, fy);
    ctx.lineTo(W - PAD, fy);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#174a7c";
    ctx.font = "700 27px Lexend, Arial, sans-serif";
    ctx.fillText("Érica Silva Mascarenhas", PAD, fy + 44);
    ctx.fillStyle = "#5a7186";
    ctx.font = "400 24px Lexend, Arial, sans-serif";
    ctx.fillText("Orientação: Prof. Dr. José Aparecido da Silva · Mestrado USP", PAD, fy + 80);

    ctx.restore();

    const blob = await new Promise<Blob>((resolve, reject) => {
      if (typeof cv.toBlob !== "function") {
        reject(new Error("Canvas toBlob indisponível"));
        return;
      }
      cv.toBlob((out) => {
        if (!out) {
          reject(new Error("Falha ao gerar PNG"));
          return;
        }
        resolve(out);
      }, "image/png");
    });

    let file: File | null = null;
    if (typeof File === "function") {
      try {
        file = new File([blob], "convite-pesquisa-cibercondria.png", { type: "image/png" });
      } catch (err) {
        console.warn("Construtor File indisponível neste dispositivo:", err);
      }
    }

    const asset: InviteCardAsset = { blob, file };
    cachedAsset = asset;
    return asset;
  })().finally(() => {
    inflightPromise = null;
  });

  return inflightPromise;
}

/* ══════════════════════════════════════════════════════════════════
   USO EN EL META — genera engine/data/uso-meta.json para el deck builder

   E (12-12): «filtrar por cartas más jugadas basándote en % que
   encuentres en internet o en los mazos que ya tienes». Las estadísticas
   públicas de goatformat.com (GFC 13 y 14) son IMÁGENES de 2021: no se
   pueden leer ni están al día. Así que salen de dos fuentes propias:

   · meta   — los 24 mazos meta del simulador (data/mazos.json): en qué
              porcentaje lleva la carta el Main o el Extra, y en cuál el
              Side. Es una lista completa pero pequeña y algo vieja.
   · torneo — los replays de torneo importados (replays/out/): en qué
              porcentaje de jugadores-match de 2025-26 se VIO la carta
              (mano inicial, robos, lo que colocan, activan o invocan).
              Es reciente y real, pero es un SUELO: una carta de una
              copia que no llegó a salir no cuenta.

   La clave es el nombre sin "(GOAT)/(Pre-Errata)" en minúsculas, porque
   los replays traen nombres y las variantes del pool son la misma carta.

   Uso: node uso-meta.mjs   (desde engine/deckbuilder). Sin replays
   (un clon del repo) conserva la columna «torneo» del archivo anterior.
   ══════════════════════════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ENGINE = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const J = f => JSON.parse(readFileSync(path.join(ENGINE, f), "utf-8"));
const SALIDA = path.join(ENGINE, "data/uso-meta.json");

const baseNom = n => String(n||"")
  .replace(/\s*\((GOAT|Pre-errata|Pre-Errata|Anime|Action Field)\)\s*$/i,"").trim().toLowerCase();
const TEXTS = J("data/pool_texts.json");
const nomDe = c => baseNom(TEXTS[c]?.[0]);

/* ── 1 · los mazos meta ── */
const mazos = J("data/mazos.json");
const enMain = new Map(), enSide = new Map();
for(const m of mazos){
  for(const n of new Set([...m.main, ...(m.extra||[])].map(nomDe))) if(n) enMain.set(n, (enMain.get(n)||0)+1);
  for(const n of new Set((m.side||[]).map(nomDe)))                  if(n) enSide.set(n, (enSide.get(n)||0)+1);
}

/* ── 2 · los replays de torneo ── */
let torneo = null, previo = null;
try{ previo = JSON.parse(readFileSync(SALIDA, "utf-8")); }catch(e){}
const R = path.join(ENGINE, "replays/out");
if(existsSync(path.join(R, "turnos.jsonl")) && existsSync(path.join(R, "partidas.jsonl"))){
  const lee = f => readFileSync(path.join(R, f), "utf-8").trim().split("\n").map(l=>JSON.parse(l));
  const partidas = lee("partidas.jsonl"), turnos = lee("turnos.jsonl");
  /* Solo los replays en los que TODOS los duelos son fiables. */
  const malos = new Set(partidas.filter(p => (p.fiabilidad ?? 0) < 0.9).map(p => p.replay));
  const vistas = new Map();                        // "replay|jugador" → Set(nombres)
  const apunta = (rep, j, carta) => {
    if(malos.has(rep) || !carta) return;
    const k = rep+"|"+j; if(!vistas.has(k)) vistas.set(k, new Set());
    vistas.get(k).add(baseNom(carta));
  };
  for(const p of partidas) (p.manos_iniciales||[]).forEach((mano, j) => mano.forEach(c => apunta(p.replay, j, c)));
  /* Lo que es SUYO sin duda: lo que roba, coloca, activa desde su mano o
     su campo, invoca, y lo que saca de su mazo o su Extra. */
  const PROPIAS = new Set(["robar","colocar_monstruo","colocar_mt","invocar","voltear"]);
  for(const t of turnos) for(const a of t.acciones){
    if(PROPIAS.has(a.tipo)
       || (a.tipo === "activar" && a.desde !== "cementerio_rival")
       || (a.tipo === "especial" && /^(mazo|extra|mano)$/.test(a.desde||""))
       || (a.tipo === "a_mano" && a.de === "mazo"))
      apunta(t.replay, a.quien, a.carta);
  }
  const vistasEn = new Map();
  for(const s of vistas.values()) for(const n of s) vistasEn.set(n, (vistasEn.get(n)||0)+1);
  const reps = new Set([...vistas.keys()].map(k => k.split("|")[0]));
  torneo = { n: vistas.size, replays: reps.size, cuenta: vistasEn };
}

/* ── 3 · juntar ── */
const pct = (x, n) => n ? Math.round(1000 * x / n) / 10 : 0;
const nombres = new Set([...enMain.keys(), ...enSide.keys(), ...(torneo ? torneo.cuenta.keys() : [])]);
const uso = {};
for(const n of nombres){
  const t = torneo ? pct(torneo.cuenta.get(n)||0, torneo.n) : (previo?.uso?.[n]?.[2] ?? 0);
  uso[n] = [pct(enMain.get(n)||0, mazos.length), pct(enSide.get(n)||0, mazos.length), t];
}
const out = {
  generado: new Date().toISOString().slice(0,10),
  fuentes: {
    meta: { mazos: mazos.length },
    torneo: torneo ? { jugadores: torneo.n, replays: torneo.replays } : (previo?.fuentes?.torneo ?? null),
  },
  /* nombre → [% Main/Extra en los mazos meta, % Side en los mazos meta, % visto en torneo] */
  uso,
};
writeFileSync(SALIDA, JSON.stringify(out));
const top = Object.entries(uso).sort((a,b)=>(b[1][0]+b[1][2])-(a[1][0]+a[1][2])).slice(0,25);
console.log(`uso-meta.json: ${Object.keys(uso).length} cartas · ${mazos.length} mazos meta · `
  + (torneo ? `${torneo.n} jugadores en ${torneo.replays} replays` : "sin replays (torneo del archivo anterior)"));
for(const [n,[m,s,t]] of top) console.log(`  ${n.padEnd(44)} meta ${String(m).padStart(5)} %  side ${String(s).padStart(5)} %  torneo ${String(t).padStart(5)} %`);

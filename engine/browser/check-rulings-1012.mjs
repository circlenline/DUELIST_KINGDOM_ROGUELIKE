/* ════════════════════════════════════════════════════════════════
   LO QUE LA IA DA POR HECHO DESDE EL 10-12, PREGUNTADO AL MOTOR

   El feedback de E y de Reddit del 10-12 cambió jugadas que dependen
   de cómo resuelve ocgcore. Cada caso lo comprueba aquí, en el motor:

     1. Thousand-Eyes Restrict con un equipo ataca a algo más grande: el
        TER sobrevive, muere el equipo, me como la diferencia y en la Main
        Phase 2 puede absorber al grande (`terRota`).
     2. Book of Moon en respuesta al disparador del contador de Breaker:
        Breaker queda boca abajo y SIN contador (`breakerContador`).
     3. Spirit Reaper en ataque: no muere, pero su dueño se come la
        diferencia (`reaperAtaque`).
     4. Ring of Destruction a MI monstruo con el rival a menos vida que su
        ATK: gano (`ringPropio`).
     5. Su TER va a absorber a mi monstruo y le respondo con Book of Moon:
        no se lleva nada (`terLimpiar`).
   ════════════════════════════════════════════════════════════════ */
import { montar, nombre, X, P, T, L } from "./escenario.mjs";

const R = X.OcgResponseType, IA = X.SelectIdleCMDAction, BA = X.SelectBattleCMDAction;
const pruebas = [];
const comprobar = (t, v, d) => { pruebas.push(!!v); console.log(v ? "  ✓" : "  ✗", t, d ? `— ${d}` : ""); };
const raiz = n => String(n).replace(/\s*\((GOAT|Pre-Errata|Anime)\)\s*$/i, "").trim();
const idx = (lista, nom, jug) => (lista ?? []).findIndex(a => raiz(nombre(a.code)) === nom && (jug == null || a.controller === jug));
const pasarIdle = m => ({ type:R.SELECT_IDLECMD, action: m.to_ep ? IA.TO_EP : IA.TO_BP, index:null });
const pasarBatalla = m => ({ type:R.SELECT_BATTLECMD, action: m.to_m2 ? BA.TO_M2 : BA.TO_EP, index:null });
const activar = (m, nom) => { const i = idx(m.activates, nom); return i < 0 ? null : { type:R.SELECT_IDLECMD, action:IA.SELECT_ACTIVATE, index:i }; };
const elegir = (m, nom, jug) => ({ type:R.SELECT_CARD, indicies:[Math.max(0, idx(m.selects, nom, jug))] });
const noEncadenar = { type:R.SELECT_CHAIN, index:null };
const contadores = (e, j, seq) => {
  const F = X.OcgQueryFlags;
  const c = (e.lib.duelQueryLocation(e.handle, { flags:F.CODE|F.POSITION|F.COUNTERS, controller:j, location:L.MZONE }) ?? [])[seq];
  if(!c) return null;
  const lista = c.counters instanceof Map ? [...c.counters.values()]
              : Array.isArray(c.counters) ? c.counters : Object.values(c.counters ?? {});
  const n = lista.reduce((t, x) => t + (typeof x === "number" ? x : (x?.count ?? x?.[1] ?? 0)), 0);
  return { pos:c.position, contadores:n, raw:JSON.stringify(c.counters, (k, v) => typeof v === "bigint" ? Number(v) : v) };
};

console.log("═══ RULINGS DEL 10-12 EN EL MOTOR ═══\n");

/* 1 · El TER suelta su equipo para coger algo mejor */
{
  const e = await montar(
    { monstruos:[{ carta:"Thousand-Eyes Restrict", pos:P.FACEUP_ATTACK }] },
    { monstruos:[{ carta:"Sangan", pos:P.FACEUP_ATTACK }, { carta:"Luster Dragon", pos:P.FACEUP_ATTACK }] }, { roboInicial:0 });
  let paso = 0, absorbeEnM2 = false, lpAntes = null;
  await e.correr(m => {
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(e.turnPlayer !== 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : null;
    if(m.type === T.SELECT_IDLECMD){
      if(paso === 0){ const r = activar(m, "Thousand-Eyes Restrict"); if(r){ paso = 1; return r; } }
      if(paso === 1 && e.turno === 1) return pasarIdle(m);
      if(paso === 1 && e.turno >= 3 && m.to_bp){ paso = 2; return { type:R.SELECT_IDLECMD, action:IA.TO_BP, index:null }; }
      if(paso === 3){ const r = activar(m, "Thousand-Eyes Restrict"); if(r){ absorbeEnM2 = true; paso = 4; return r; } return "PARAR"; }
      if(paso === 4) return "PARAR";
      return pasarIdle(m);
    }
    if(m.type === T.SELECT_CARD && m.player === 0){
      if(paso === 1) return elegir(m, "Sangan", 1);
      if(paso === 2.5) return elegir(m, "Luster Dragon", 1);
      if(paso === 4) return elegir(m, "Luster Dragon", 1);
    }
    if(m.type === T.SELECT_BATTLECMD && m.player === 0){
      if(paso === 2){ const i = idx(m.attacks, "Thousand-Eyes Restrict"); if(i >= 0){ paso = 2.5; lpAntes = e.lp[0]; return { type:R.SELECT_BATTLECMD, action:BA.SELECT_BATTLE, index:i }; } }
      if(paso === 2.5){ paso = 3; return pasarBatalla(m); }
    }
    return null;
  }, 3000);
  const mio = e.campo(0).map(c => raiz(c.nombre));
  comprobar("el TER atacó a algo más grande y sigue en el campo", mio.includes("Thousand-Eyes Restrict"), `mi campo: ${mio.join(", ")}`);
  comprobar("…murió el equipo (Sangan) en su lugar", e.gy(1).some(c => raiz(c.nombre) === "Sangan"));
  comprobar("…me comí la diferencia (900)", lpAntes != null && lpAntes - e.lp[0] === 900, `LP ${lpAntes} → ${e.lp[0]}`);
  comprobar("…y en la Main Phase 2 absorbe al Luster Dragon", absorbeEnM2 && e.campo(0).some(c => raiz(c.nombre) === "Thousand-Eyes Restrict" && c.atk === 1900),
            `TER: ${e.campo(0).map(c => `${raiz(c.nombre)} ${c.atk}`).join(", ")}`);
}

/* 2 · Book of Moon al contador de Breaker */
{
  const e = await montar(
    { mt:["Book of Moon"], monstruos:[{ carta:"Sangan", pos:P.FACEUP_ATTACK }] },
    { mano:["Breaker the Magical Warrior"] }, { roboInicial:0 });
  let respondi = false, invocado = false;
  await e.correr(m => {
    if(e.turnPlayer === 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : (m.type === T.SELECT_CHAIN ? noEncadenar : null);
    if(m.type === T.SELECT_IDLECMD && m.player === 1){
      const i = idx(m.summons, "Breaker the Magical Warrior");
      if(!invocado && i >= 0){ invocado = true; return { type:R.SELECT_IDLECMD, action:IA.SELECT_SUMMON, index:i }; }
      return "PARAR";
    }
    if(m.type === T.SELECT_CHAIN && m.player === 0 && invocado && !respondi){
      const i = idx(m.selects, "Book of Moon"); if(i >= 0){ respondi = true; return { type:R.SELECT_CHAIN, index:i }; }
    }
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(m.type === T.SELECT_CARD && m.player === 0) return elegir(m, "Breaker the Magical Warrior", 1);
    return null;
  }, 1500);
  const seq = (e.campo(1).findIndex(c => raiz(c.nombre) === "Breaker the Magical Warrior"));
  const b = seq >= 0 ? contadores(e, 1, e.lib.duelQueryLocation(e.handle, { flags:X.OcgQueryFlags.CODE, controller:1, location:L.MZONE }).findIndex(c => c && raiz(nombre(c.code)) === "Breaker the Magical Warrior")) : null;
  comprobar("me llega la ventana con el contador de Breaker en la cadena", respondi);
  comprobar("Breaker queda boca abajo", b && (b.pos & 0x0a), b ? `posición ${b.pos}` : "no está");
  comprobar("…y sin contador", b && b.contadores === 0, b ? JSON.stringify(b.raw) : "");
}

/* 2b · control: sin respuesta, Breaker SÍ tiene su contador (si no, la
   consulta de contadores no diría nada y el caso 2 pasaría solo). */
{
  const e = await montar({}, { mano:["Breaker the Magical Warrior"] }, { roboInicial:0 });
  let invocado = false;
  await e.correr(m => {
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(e.turnPlayer === 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : null;
    if(m.type === T.SELECT_IDLECMD && m.player === 1){
      const i = idx(m.summons, "Breaker the Magical Warrior");
      if(!invocado && i >= 0){ invocado = true; return { type:R.SELECT_IDLECMD, action:IA.SELECT_SUMMON, index:i }; }
      return "PARAR";
    }
    return null;
  }, 800);
  const i = e.lib.duelQueryLocation(e.handle, { flags:X.OcgQueryFlags.CODE, controller:1, location:L.MZONE }).findIndex(c => c && raiz(nombre(c.code)) === "Breaker the Magical Warrior");
  const b = i >= 0 ? contadores(e, 1, i) : null;
  comprobar("control: sin respuesta, Breaker lleva su contador", b && b.contadores === 1, b?.raw);
}

/* 3 · Spirit Reaper en ataque */
{
  const e = await montar(
    { monstruos:[{ carta:"Luster Dragon", pos:P.FACEUP_ATTACK }] },
    { monstruos:[{ carta:"Spirit Reaper", pos:P.FACEUP_ATTACK }] }, { roboInicial:0 });
  let ataque = false;
  await e.correr(m => {
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(e.turnPlayer !== 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : null;
    if(m.type === T.SELECT_IDLECMD) return (e.turno >= 3 && m.to_bp && !ataque) ? { type:R.SELECT_IDLECMD, action:IA.TO_BP, index:null } : (ataque ? "PARAR" : pasarIdle(m));
    if(m.type === T.SELECT_BATTLECMD){
      if(!ataque){ const i = idx(m.attacks, "Luster Dragon"); if(i >= 0){ ataque = true; return { type:R.SELECT_BATTLECMD, action:BA.SELECT_BATTLE, index:i }; } }
      return pasarBatalla(m);
    }
    if(m.type === T.SELECT_CARD && m.player === 0) return elegir(m, "Spirit Reaper", 1);
    return null;
  }, 1500);
  comprobar("Spirit Reaper en ataque no muere", e.campo(1).some(c => raiz(c.nombre) === "Spirit Reaper"));
  comprobar("…pero su dueño se come 1600", e.lp[1] === 8000 - 1600, `LP rival ${e.lp[1]}`);
}

/* 4 · Ring of Destruction a mi propio monstruo para ganar */
{
  const e = await montar(
    { monstruos:[{ carta:"Luster Dragon", pos:P.FACEUP_ATTACK }], mt:["Ring of Destruction"] },
    { monstruos:[{ carta:"Sangan", pos:P.FACEUP_ATTACK }] }, { roboInicial:0, lp:[4000, 1800] });
  await e.correr(m => {
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(e.turnPlayer !== 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : null;
    if(m.type === T.SELECT_IDLECMD) return activar(m, "Ring of Destruction") ?? pasarIdle(m);
    if(m.type === T.SELECT_CARD && m.player === 0) return elegir(m, "Luster Dragon", 0);
    return null;
  }, 800);
  comprobar("Ring a mi Luster Dragon (1900) con él a 1800 y yo a 4000: gano", e.finished && e.ganador === 0, `ganador ${e.ganador}, LP ${e.lp[0]}/${e.lp[1]}`);
}

/* 5 · Su TER va a absorber; Book of Moon en respuesta */
{
  const e = await montar(
    { monstruos:[{ carta:"Luster Dragon", pos:P.FACEUP_ATTACK }], mt:["Book of Moon"] },
    { monstruos:[{ carta:"Thousand-Eyes Restrict", pos:P.FACEUP_ATTACK }] }, { roboInicial:0 });
  let activo = false, respondi = false;
  await e.correr(m => {
    if(e.turnPlayer === 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : (m.type === T.SELECT_CHAIN ? noEncadenar : null);
    if(m.type === T.SELECT_IDLECMD && m.player === 1){
      if(!activo){ const r = activar(m, "Thousand-Eyes Restrict"); if(r){ activo = true; return r; } }
      return "PARAR";
    }
    if(m.type === T.SELECT_CARD && m.player === 1) return elegir(m, "Luster Dragon", 0);
    if(m.type === T.SELECT_CHAIN && m.player === 0 && activo && !respondi){
      const i = idx(m.selects, "Book of Moon"); if(i >= 0){ respondi = true; return { type:R.SELECT_CHAIN, index:i }; }
    }
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(m.type === T.SELECT_CARD && m.player === 0) return elegir(m, "Thousand-Eyes Restrict", 1);
    return null;
  }, 1500);
  comprobar("le respondo al TER con Book of Moon", respondi);
  comprobar("…mi Luster Dragon sigue en mi campo", e.campo(0).some(c => raiz(c.nombre) === "Luster Dragon"), `mi campo: ${e.campo(0).map(c => raiz(c.nombre)).join(", ")}`);
  comprobar("…y su TER queda boca abajo", e.campo(1).some(c => raiz(c.nombre) === "Thousand-Eyes Restrict" && (c.pos & 0x0a)));
}

/* 6 · Skill Drain y el destierro de BLS: el motor lo ofrece, y no hace nada */
{
  const e = await montar(
    { monstruos:[{ carta:"Black Luster Soldier - Envoy of the Beginning", pos:P.FACEUP_ATTACK }] },
    { monstruos:[{ carta:"Airknight Parshath", pos:P.FACEUP_ATTACK }], mt:[{ carta:"Skill Drain", pos:P.FACEUP_ATTACK }] }, { roboInicial:0 });
  let ofrecido = false, hecho = false;
  await e.correr(m => {
    if(m.type === T.SELECT_CHAIN) return noEncadenar;
    if(e.turnPlayer !== 0) return m.type === T.SELECT_IDLECMD ? pasarIdle(m) : null;
    if(m.type === T.SELECT_IDLECMD){
      if(hecho) return "PARAR";
      const r = activar(m, "Black Luster Soldier - Envoy of the Beginning");
      if(r){ ofrecido = true; hecho = true; return r; }
      return "PARAR";
    }
    if(m.type === T.SELECT_CARD && m.player === 0) return elegir(m, "Airknight Parshath", 1);
    return null;
  }, 800);
  comprobar("con Skill Drain boca arriba el motor deja activar el destierro de BLS", ofrecido);
  comprobar("…y no destierra nada", e.campo(1).some(c => raiz(c.nombre) === "Airknight Parshath"), `su campo: ${e.campo(1).map(c => raiz(c.nombre)).join(", ")}`);
}

const ok = pruebas.filter(Boolean).length;
console.log(`\n${ok}/${pruebas.length}`);
process.exit(ok === pruebas.length ? 0 : 1);

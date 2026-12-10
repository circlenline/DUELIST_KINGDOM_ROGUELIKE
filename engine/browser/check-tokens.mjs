/* ════════════════════════════════════════════════════════════════
   LAS FICHAS TIENEN QUE EXISTIR (10-12)

   Reddit: «el efecto de Lekunga no funciona: destierras por el coste y
   nunca sale la ficha». El motor crea una ficha con los datos de SU
   carta (Lekunga Token, 62543394), y esa carta no estaba en la base que
   le damos: las fichas no son del pool. Sin datos, `CreateToken` no crea
   nada, no hay error de Lua y el coste ya está pagado. Lo mismo con
   Ojama Trio y siete cartas más (ver `fichas-subset.mjs`).

   1. Ninguna carta jugable crea una ficha que falte en el subset.
   2. Lekunga, en el motor: dos AGUA desterradas → una Lekunga Token.
   3. Ojama Trio, en el motor: tres fichas en el campo del rival.
   ════════════════════════════════════════════════════════════════ */
import { fichasQueFaltan } from "./fichas-subset.mjs";
import { montar, nombre, X, P, T } from "./escenario.mjs";

const R = X.OcgResponseType, IA = X.SelectIdleCMDAction;
const pruebas = [];
const comprobar = (t, v, d) => { pruebas.push(!!v); console.log(v ? "  ✓" : "  ✗", t, d ? `— ${d}` : ""); };
const raiz = n => String(n).replace(/\s*\((GOAT|Pre-Errata|Anime)\)\s*$/i, "").trim();
const pasar = m => ({ type:R.SELECT_IDLECMD, action: m.to_ep ? IA.TO_EP : IA.TO_BP, index:null });

console.log("═══ FICHAS ═══\n");
{
  const { falta } = fichasQueFaltan();
  comprobar("ninguna carta jugable crea una ficha sin datos", falta.size === 0,
            falta.size ? [...falta.keys()].join(", ") : "");
}

async function activarYContar(lado0, lado1, carta, contarEn){
  const e = await montar(lado0, lado1, { roboInicial:0 });
  let hecho = false;
  await e.correr(m => {
    if(e.turnPlayer !== 0) return m.type === T.SELECT_IDLECMD ? pasar(m) : null;
    if(m.type === T.SELECT_IDLECMD){
      const i = (m.activates ?? []).findIndex(a => raiz(nombre(a.code)) === carta);
      if(!hecho && i >= 0){ hecho = true; return { type:R.SELECT_IDLECMD, action:IA.SELECT_ACTIVATE, index:i }; }
      if(hecho) return "PARAR";
      return pasar(m);
    }
    return null;
  }, 600);
  return { hecho, campo: e.campo(contarEn).map(c => raiz(c.nombre)) };
}

{
  const r = await activarYContar(
    { monstruos:[{ carta:"Lekunga", pos:P.FACEUP_ATTACK }], gy:["Mother Grizzly", "Penguin Soldier"] }, {},
    "Lekunga", 0);
  comprobar("Lekunga se puede activar con dos AGUA en el cementerio", r.hecho);
  comprobar("…y sale la Lekunga Token", r.campo.includes("Lekunga Token"), `mi campo: ${r.campo.join(", ")}`);
}
{
  const r = await activarYContar(
    { mt:["Ojama Trio"] }, {}, "Ojama Trio", 1);
  comprobar("Ojama Trio (trampa ya colocada) se activa", r.hecho);
  comprobar("…y pone tres Ojama Token en el campo del rival",
            r.campo.filter(n => n === "Ojama Token").length === 3, `su campo: ${r.campo.join(", ")}`);
}

const ok = pruebas.filter(Boolean).length;
console.log(`\n${ok}/${pruebas.length}`);
process.exit(ok === pruebas.length ? 0 : 1);

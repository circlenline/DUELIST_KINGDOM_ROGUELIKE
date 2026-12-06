/* GitHub #37: «Ojama Trio no pone las fichas en el campo del rival» y
   «The Eye of Truth / Mind on Air no enseñan la mano». Se pregunta AL
   MOTOR: tres fichas en el lado del rival, y la mano del rival pública
   (`IS_PUBLIC`) con Eye of Truth boca arriba.
   Uso: node check-ojama.mjs */
import { montar, X, L, P, nombre } from "./escenario.mjs";
const MT = X.OcgMessageType, R = X.OcgResponseType, F = X.OcgQueryFlags;
let fallos = 0;
const ok  = t => console.log("  ✓ " + t);
const mal = t => { fallos++; console.log("  ✗ " + t); };

async function activar(carta, desdeMano = false){
  // Las trampas se montan ya colocadas; las mágicas, en la mano.
  const e = await montar(desdeMano ? { mano:[carta] } : { mt:[carta] }, { mano:["Sangan","Sangan"] },
                         { roboInicial:0, tamañoDeck:20, verErrores:true });
  let hecho = false;
  await e.correr(m => {
    if(m.type === MT.SELECT_IDLECMD && m.player === 0){
      if(hecho) return "PARAR";
      const i = (m.activates ?? []).findIndex(a => nombre(a.code) === carta || nombre(a.code).startsWith(carta+" ("));
      if(i < 0) return "PARAR";
      hecho = true;
      return { type:R.SELECT_IDLECMD, action:X.SelectIdleCMDAction.SELECT_ACTIVATE, index:i };
    }
    if(m.type === MT.SELECT_CHAIN) return { type:R.SELECT_CHAIN, index:null };
    return null;
  }, 400);
  return { e, hecho };
}

console.log("\n═══ OJAMA TRIO ═══");
{ const { e, hecho } = await activar("Ojama Trio");
  if(!hecho) mal("Ojama Trio no se ofrece para activar");
  const fichas = e.campo(1).filter(c => /Ojama/.test(c.nombre));
  fichas.length === 3 ? ok("3 fichas Ojama en el campo del rival")
                      : mal(`fichas en el campo del rival: ${fichas.length} · campo: ${JSON.stringify(e.campo(1))}`); }

console.log("\n═══ THE EYE OF TRUTH ═══");
{ const { e, hecho } = await activar("The Eye of Truth");
  if(!hecho) mal("The Eye of Truth no se ofrece para activar");
  const filas = e.lib.duelQueryLocation(e.handle, { flags:F.CODE|F.IS_PUBLIC, controller:1, location:L.HAND }) ?? [];
  const pub = filas.filter(q => q?.isPublic).length;
  pub === filas.length && pub > 0 ? ok(`mano del rival pública (${pub} cartas)`)
                                  : mal(`mano del rival pública: ${pub}/${filas.length}`); }

/* Mismo fallo en otras fichas: el dato de la ficha faltaba en
   cards.subset.json y `CreateToken` reventaba sin avisar. */
console.log("\n═══ STRAY LAMBS ═══");
{ const { e, hecho } = await activar("Stray Lambs", true);
  if(!hecho) mal("Stray Lambs no se ofrece para activar");
  const n = e.campo(0).filter(c => c.nombre === "Lamb Token").length;
  n === 2 ? ok("2 Lamb Token en tu campo") : mal(`Lamb Token: ${n}`); }

console.log(fallos ? `\n  ${fallos} fallo(s)` : "\n  todo bien");
process.exit(fallos ? 1 : 0);

/* ══════════════════════════════════════════════════════════════════
   EL DECK BUILDER DICE BIEN CUÁNTAS COPIAS Y DE QUÉ ATRIBUTO (10-12)

   Reddit: «Sangan y Ring of Destruction no salen como limitadas (Ring
   sale dos veces y no es un arte alternativo), Night Assailant no sale
   como semi, Reinforcement of the Army sale ilimitada», y «si filtras
   por TIERRA salen los de FUEGO y al revés».

   1. Toda carta del pool con límite en la lista oficial lo tiene en el
      deck builder. La función se SACA del HTML construido.
   2. Los atributos: TIERRA es 0x01 y FUEGO 0x04, en el filtro del deck
      builder, en su ficha, y en la ficha y el respaldo del simulador.

   Uso:  node check-limites.mjs
   ══════════════════════════════════════════════════════════════════ */
import { readFileSync } from "node:fs";

const pool    = JSON.parse(readFileSync("../data/goat-pool.json","utf-8")).map(Number);
const cards   = JSON.parse(readFileSync("./out/cards.subset.json","utf-8"));
const limites = JSON.parse(readFileSync("../data/goat-limites.json","utf-8"));
const names   = JSON.parse(readFileSync("./out/names.subset.json","utf-8"));
const dbHtml  = readFileSync("../deckbuilder/deckbuilder.html","utf-8");
const simHtml = readFileSync("./out/goat.html","utf-8");

let fallos = 0;
const ok  = t => console.log("  ✓ " + t);
const mal = (t,d="") => { fallos++; console.log("  ✗ " + t + (d ? "   " + d : "")); };
console.log("\n═══ LÍMITES Y ATRIBUTOS DEL DECK BUILDER ═══\n");

const sacar = (re, que) => { const m = dbHtml.match(re); if(!m){ mal(`encuentro ${que} en deckbuilder.html`); process.exit(1); } return m[0]; };
const base   = sacar(/const base = c => \([^\n]*/, "`base`");
const porBase = sacar(/const LIMITE_POR_BASE = \(\(\)=>\{[\s\S]*?\}\)\(\);/, "`LIMITE_POR_BASE`");
const limiteF = sacar(/const limite = code => [^\n]*/, "`limite`");
const limite = new Function("CARDS", "LIMITES", `${base}\n${porBase}\n${limiteF}\nreturn limite;`)(cards, limites);

const nombre = c => names[c]?.name ?? String(c);
const malos = pool.filter(c => typeof limites[c] === "number" && limite(c) !== limites[c]);
if(malos.length) mal("cada carta limitada del pool tiene su límite", malos.slice(0, 6).map(c => `${nombre(c)}: ${limite(c)} (lista ${limites[c]})`).join(" · "));
else ok(`las ${pool.filter(c => typeof limites[c] === "number" && limites[c] < 3).length} cartas con límite lo enseñan bien`);
for(const [n, esperado] of [["Sangan (GOAT)",1],["Ring of Destruction (Pre-Errata)",1],["Night Assailant (Pre-Errata)",2],["Reinforcement of the Army (GOAT)",2]]){
  const c = pool.find(x => nombre(x) === n);
  if(limite(c) === esperado) ok(`${n}: ${esperado}`); else mal(`${n}: ${esperado}`, `sale ${limite(c)}`);
}

/* Los atributos: en la base, TIERRA = 1 y FUEGO = 4. */
/* Dentro del desplegable de atributo: desde el 12-12 hay más desplegables
   (límite, uso) con un `value="1"` que no es un atributo. */
const selAtr = (dbHtml.match(/<select id="fAtr">([\s\S]*?)<\/select>/) ?? [])[1] ?? "";
const opt = v => (selAtr.match(new RegExp(`<option value="${v}">([^<]+)</option>`)) ?? [])[1];
if(opt(1) === "TIERRA" && opt(4) === "FUEGO") ok("el filtro del deck builder: TIERRA es 1 y FUEGO 4");
else mal("el filtro del deck builder: TIERRA es 1 y FUEGO 4", `1=${opt(1)} 4=${opt(4)}`);
if(/const ATTR=\{1:"TIERRA",2:"AGUA",4:"FUEGO"/.test(dbHtml)) ok("la ficha del deck builder");
else mal("la ficha del deck builder");
if(/ATRIBUTOS=\{"1":"TIERRA","2":"AGUA","4":"FUEGO"/.test(simHtml)) ok("la ficha del simulador");
else mal("la ficha del simulador");
if(/4:\["#6b2f1d","#2a0f08","FUEGO"\][\s\S]{0,80}1:\["#46522c","#181d0e","TIERRA"\]/.test(simHtml)) ok("la carta de respaldo del simulador (sin imagen)");
else mal("la carta de respaldo del simulador (sin imagen)");

console.log(`\n${fallos ? "FALLA: " + fallos : "Todo correcto"}`);
process.exit(fallos ? 1 : 0);

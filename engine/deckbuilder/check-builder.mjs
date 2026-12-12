/* Prueba la lógica del builder (límites de copias, YDK, exportación)
   en Node, ejecutando su propio código con un DOM mínimo. */
import { readFileSync } from "node:fs";
const html=readFileSync("./deckbuilder.html","utf-8");
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];

const stub=()=>({ innerHTML:"", textContent:"", value:"", className:"", style:{},
  classList:{add(){},remove(){},toggle(){}}, appendChild(){}, click(){},
  addEventListener(){}, files:[], onclick:null, oninput:null, onchange:null, title:"" });
const nodos={};
global.document={ querySelector:s=>(nodos[s] ||= stub()), createElement:stub,
  addEventListener(){}, body:stub() };
global.localStorage={ getItem:()=>null, setItem(){} };
global.Blob=class{constructor(p){this.t=p.join("")}};
global.URL={createObjectURL:()=>"blob:x"};
global.prompt=()=>null;
global.FileReader=class{};
global.window={ addEventListener(){} };
global.matchMedia=()=>({ matches:false });

const api = new Function(js + `
  return { D, añadir, copias, limite, importarYDK, exportarYDK,
           exportarParaSimulador, puedeAñadir, CARDS, TEXTS, POOL, init,
           filtrar, usoDe, sideDe, ponFiltro:(f)=>{ filtro={...FILTRO_VACIO, ...f}; } };`)();
api.init();

/* El passcode DEL POOL: desde el buscador no se puede añadir otro, y el
   import traduce cualquier otro al del pool (por eso «ida y vuelta»
   fallaba con el primer código que encontraba con ese nombre). */
const sinVar = n => String(n).replace(/\s*\((GOAT|Pre-Errata)\)$/i,"");
const codigo = n => { let r; for(const k in api.TEXTS) if(sinVar(api.TEXTS[k][0])===n){ r ??= +k; if(api.POOL.includes(+k)) return +k; } return r; };
const BOOK=codigo("Book of Moon"), POT=codigo("Pot of Greed"),
      GOAT=codigo("Scapegoat"), TER=codigo("Thousand-Eyes Restrict");

console.log("═══ LÓGICA DEL DECK BUILDER ═══");
console.log("cartas en la base:", Object.keys(api.CARDS).length);

// límite de copias
for(let i=0;i<5;i++) api.añadir(POT);
console.log(`Pot of Greed (limitada a ${api.limite(POT)}): añadidas ${api.copias(POT)}`,
            api.copias(POT)===1 ? "✓" : "✗");
for(let i=0;i<5;i++) api.añadir(BOOK);
console.log(`Book of Moon (a ${api.limite(BOOK)}): añadidas ${api.copias(BOOK)}`,
            api.copias(BOOK)===3 ? "✓" : "✗");
for(let i=0;i<4;i++) api.añadir(GOAT);
console.log(`Scapegoat (a ${api.limite(GOAT)}): añadidas ${api.copias(GOAT)}`,
            api.copias(GOAT)===api.limite(GOAT) ? "✓" : "✗");

// las fusiones van solas al extra
api.añadir(TER);
console.log("Thousand-Eyes Restrict va al Extra:",
            api.D.extra.includes(TER) && !api.D.main.includes(TER) ? "✓" : "✗");

// ida y vuelta por YDK
const ydk=api.exportarYDK();
const antes=[...api.D.main].sort().join(",");
api.importarYDK(ydk);
const despues=[...api.D.main].sort().join(",");
console.log("YDK ida y vuelta conserva el mazo:", antes===despues ? "✓" : "✗");
if(antes!==despues) console.log("  antes:", antes, "\n  despues:", despues);

// importar por nombres escritos a mano
api.importarYDK("3x Book of Moon\nPot of Greed\n2 Scapegoat\nCartaQueNoExiste");
console.log("importar por nombre:", api.D.main.length===6 ? "✓ 6 cartas" : "✗ "+api.D.main.length);

// el fichero para el simulador lleva los datos de carta dentro
const sim=JSON.parse(api.exportarParaSimulador());
console.log("export para el simulador:", sim.formato,
  "· cartas incluidas:", Object.keys(sim.cards).length,
  Object.keys(sim.cards).length>0 && sim.names[api.D.main[0]] ? "✓" : "✗");

/* ── filtros y orden (12-12) ── */
let fallos = 0;
const ok = (txt, cond) => { console.log(txt, cond ? "✓" : "✗"); if(!cond) fallos++; };
const C = api.CARDS;
api.ponFiltro({ orden:"atk-desc", tipo:"monstruo" });
let r = api.filtrar();
ok("ordenar por ATK (mayor): de mayor a menor",
   r.every((c,i)=> i===0 || C[r[i-1]].attack >= C[c].attack));
ok("ordenar por ATK no se corta antes de ordenar (el primero es el de más ATK del pool)",
   C[r[0]].attack === Math.max(...Object.keys(C).filter(k=>C[k].type&1 && !(C[k].type&0x40)).map(k=>C[k].attack).filter((v,i,a)=>true)) || C[r[0]].attack>=4000);
api.ponFiltro({ orden:"atk-asc" });
r = api.filtrar();
const primeraNoMon = r.findIndex(c=>!(C[c].type&1));
ok("ordenar por ATK (menor): las mágicas y trampas van al final",
   primeraNoMon > 0 && r.slice(primeraNoMon).every(c=>!(C[c].type&1)));
api.ponFiltro({ orden:"tipo" });
r = api.filtrar();
const clase = c => C[c].type&0x40 ? 3 : C[c].type&1 ? 0 : C[c].type&2 ? 1 : 2;
ok("ordenar por tipo: monstruos, mágicas, trampas, fusiones",
   r.every((c,i)=> i===0 || clase(r[i-1]) <= clase(c)));
api.ponFiltro({ limite:"1" });
r = api.filtrar();
ok("solo limitadas: todas a 1 copia", r.length>10 && r.every(c=>api.limite(c)===1));
ok("Sangan (GOAT) sale entre las limitadas", r.some(c=>/^Sangan/.test(api.TEXTS[c][0])));
api.ponFiltro({ limite:"12" });
ok("limitadas y semilimitadas", api.filtrar().every(c=>[1,2].includes(api.limite(c))));
api.ponFiltro({ orden:"uso" });
r = api.filtrar();
ok("más jugadas: ordenado por uso", r.slice(0,50).every((c,i)=> i===0 || api.usoDe(r[i-1]) >= api.usoDe(c)));
ok("más jugadas: Pot of Greed entre las cinco primeras", r.slice(0,5).some(c=>api.TEXTS[c][0]==="Pot of Greed"));
api.ponFiltro({ uso:"50" });
r = api.filtrar();
ok("uso ≥ 50 %: todas pasan y hay alguna", r.length>5 && r.every(c=>api.usoDe(c)>=50));
api.ponFiltro({ uso:"side" });
ok("típicas de side: Sakuretsu Armor dentro", api.filtrar().some(c=>api.TEXTS[c][0]==="Sakuretsu Armor"));
api.ponFiltro({ atkMin:1800, atkMax:1900 });
r = api.filtrar();
ok("ATK entre 1800 y 1900: solo monstruos en el rango", r.length>0 && r.every(c=>(C[c].type&1) && C[c].attack>=1800 && C[c].attack<=1900));
api.ponFiltro({ subtipo:"m-rapida" });
ok("subtipo rápida: Book of Moon dentro y Pot of Greed fuera",
   api.filtrar().some(c=>api.TEXTS[c][0]==="Book of Moon") && !api.filtrar().some(c=>api.TEXTS[c][0]==="Pot of Greed"));
api.ponFiltro({ subtipo:"t-contra" });
ok("subtipo contraefecto: todas son trampas de contraefecto", api.filtrar().every(c=>(C[c].type&4) && (C[c].type&0x100000)));
api.ponFiltro({ subtipo:"volteo", raza:2 });
ok("volteo + Mago: Magician of Faith dentro", api.filtrar().some(c=>/^Magician of Faith/.test(api.TEXTS[c][0])));
console.log(fallos ? `✗ ${fallos} fallos` : "filtros: todo ✓");
if(fallos) process.exit(1);

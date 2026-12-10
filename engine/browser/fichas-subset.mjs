/* fichas-subset.mjs — las FICHAS que crean las cartas del pool, en el subset.

   Reddit (10-12): «el efecto de Lekunga no funciona: destierras por el coste
   y nunca sale la ficha». El script hace `Duel.CreateToken(tp, id+1)` y el
   motor busca los datos de la carta 62543394 —Lekunga Token— en la base que
   le damos (`out/cards.subset.json`). No estaba: el subset se hizo con las
   1.685 cartas del pool y las fichas NO están en el pool (no se meten en un
   mazo). Sin datos, `CreateToken` no crea nada y el coste ya está pagado.
   No da error de Lua, así que `check-lua` no lo veía.

   Pasaba lo mismo con Ojama Trio, Des Dendle, Multiplication of Ants, Stray
   Lambs, Physical Double, Statue of the Wicked, Cobra Jar y Jam Breeding
   Machine. Este script recorre los Lua de TODAS las cartas jugables (pool de
   Goat + Retro Pack 2), saca qué fichas crean (`id+N`, un número o una
   constante `TOKEN_*` de constant.lua) y añade al subset las que falten.
   Es idempotente. `check-tokens.mjs` vigila que no vuelva a faltar ninguna.

   Uso:  node fichas-subset.mjs [--comprobar]   (con --comprobar no escribe) */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "../..");
const S = path.join(RAIZ, "CardScripts-master", "CardScripts-master");
const DATA = path.join(RAIZ, "engine", "data");
const OUT = path.join(AQUI, "out");
const J = f => JSON.parse(readFileSync(f, "utf-8"));

export function fichasQueFaltan(){
  const dirs = readdirSync(S, { withFileTypes:true }).filter(d => d.isDirectory()).map(d => d.name);
  const buscar = code => { for(const d of dirs){ const f = path.join(S, d, `c${code}.lua`); if(existsSync(f)) return f; } return null; };
  const constantes = {};
  for(const f of readdirSync(S).filter(f => f.endsWith(".lua"))){
    for(const m of readFileSync(path.join(S, f), "utf-8").matchAll(/^(TOKEN_\w+)\s*=\s*(\d+)/gm)) constantes[m[1]] = +m[2];
  }
  const jugables = new Set(J(path.join(DATA, "goat-pool.json")).map(Number));
  const rp02 = path.join(DATA, "draft", "rp02.json");
  if(existsSync(rp02)){
    const r = J(rp02);
    for(const c of (r.cartas ?? r)) { const code = c.passcode ?? c.code ?? c.codigo ?? c.id; if(code) jugables.add(+code); }
  }
  const full = J(path.join(DATA, "full_cards.json"));
  const sub = J(path.join(OUT, "cards.subset.json"));
  const falta = new Map();   // ficha → [cartas que la crean]
  for(const c of jugables){
    const f = buscar(c); if(!f) continue;
    const s = readFileSync(f, "utf-8");
    if(!/CreateToken|TOKEN_/.test(s)) continue;
    const exprs = [
      ...[...s.matchAll(/CreateToken\(\s*\w+\s*,\s*([^)]+)\)/g)].map(m => m[1]),
      ...[...s.matchAll(/IsPlayerCanSpecialSummonMonster\(\s*\w+\s*,\s*([^,]+),/g)].map(m => m[1]),
      ...[...s.matchAll(/TOKEN_\w+/g)].map(m => m[0]),
    ];
    for(const x0 of exprs){
      const x = x0.trim();
      /* `TOKEN_OJAMA+i` dentro de un bucle: Ojama Trio crea tres fichas
         con tres códigos seguidos (verde, amarilla, negra). */
      let t = null, m, serie = 1;
      const sin = x.replace(/\s*\+\s*[a-z]$/, "");
      if(sin !== x) serie = 4;
      if((m = sin.match(/^id\s*\+\s*(\d+)$/))) t = c + +m[1];
      else if(/^\d+$/.test(sin)) t = +sin;
      else if(constantes[sin] !== undefined) t = constantes[sin];
      if(t === null) continue;
      for(let k = 0; k < serie; k++){
        const tk = t + k, d = full[String(tk)];
        if(!d || !(d.type & 0x4000)) continue;          // solo fichas
        if(sub[String(tk)]) continue;
        if(!falta.has(tk)) falta.set(tk, new Set());
        falta.get(tk).add(c);
      }
    }
  }
  return { falta, full, sub };
}

if(process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])){
  const { falta, full, sub } = fichasQueFaltan();
  const names = J(path.join(DATA, "names.json"));
  const subN = J(path.join(OUT, "names.subset.json"));
  for(const [t, de] of falta) console.log(`  ${t} ${names[String(t)]?.name ?? "?"} ← ${[...de].join(", ")}`);
  if(process.argv.includes("--comprobar")){ console.log(falta.size ? `FALTAN ${falta.size} fichas` : "fichas: ninguna falta"); process.exit(falta.size ? 1 : 0); }
  for(const t of falta.keys()){
    sub[String(t)] = full[String(t)];
    const n = names[String(t)];
    if(n && !subN[String(t)]) subN[String(t)] = { name:n.name, desc:n.desc };
  }
  writeFileSync(path.join(OUT, "cards.subset.json"), JSON.stringify(sub));
  writeFileSync(path.join(OUT, "names.subset.json"), JSON.stringify(subN));
  console.log(`añadidas ${falta.size} fichas al subset`);
}

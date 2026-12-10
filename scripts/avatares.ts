/**
 * Genera avatares estilo arcilla (clay) en public/avatares/clay-01..12.svg.
 * Figuras de busto con volumen suave (degradados radiales y sombra interna), sin iniciales.
 * Uso: npx tsx scripts/avatares.ts
 */
import fs from "node:fs";
import path from "node:path";

interface Paleta {
  fondo: [string, string];
  piel: [string, string];
  pelo: [string, string];
  ropa: [string, string];
  peinado: "corto" | "largo" | "moño" | "gorro" | "rulos" | "lacio";
}

const P: Paleta[] = [
  { fondo: ["#dbeafe", "#bfdbfe"], piel: ["#f3c9a5", "#d99b72"], pelo: ["#3b2416", "#1f120a"], ropa: ["#3d6bf2", "#1f4fe0"], peinado: "moño" },
  { fondo: ["#e0f2fe", "#bae6fd"], piel: ["#c98a5e", "#9c613a"], pelo: ["#1c1410", "#0b0705"], ropa: ["#14b8a6", "#0f766e"], peinado: "corto" },
  { fondo: ["#ecfeff", "#cffafe"], piel: ["#e8b48c", "#c3825a"], pelo: ["#5a3420", "#3a1f12"], ropa: ["#f59e0b", "#b45309"], peinado: "largo" },
  { fondo: ["#eef2ff", "#c7d2fe"], piel: ["#a8704a", "#7c4c2c"], pelo: ["#141010", "#000000"], ropa: ["#6366f1", "#4338ca"], peinado: "rulos" },
  { fondo: ["#f0fdf4", "#bbf7d0"], piel: ["#f0c19b", "#cf916a"], pelo: ["#f8fafc", "#cbd5e1"], ropa: ["#e2e8f0", "#94a3b8"], peinado: "gorro" },
  { fondo: ["#dbeafe", "#93c5fd"], piel: ["#d9a07a", "#ac7149"], pelo: ["#1f4fe0", "#163bae"], ropa: ["#0b1f3a", "#1e3a5f"], peinado: "corto" },
  { fondo: ["#e0f2fe", "#7dd3fc"], piel: ["#f5d0b0", "#d8a079"], pelo: ["#7c4a26", "#4f2c14"], ropa: ["#0ea5e9", "#0369a1"], peinado: "lacio" },
  { fondo: ["#f1f5f9", "#cbd5e1"], piel: ["#8d5a3a", "#65391f"], pelo: ["#201812", "#0d0906"], ropa: ["#22c55e", "#15803d"], peinado: "moño" },
  { fondo: ["#eff6ff", "#bfdbfe"], piel: ["#e5b088", "#c0825b"], pelo: ["#2b1d14", "#120b06"], ropa: ["#ef4444", "#b91c1c"], peinado: "largo" },
  { fondo: ["#ecfeff", "#a5f3fc"], piel: ["#c58d64", "#996240"], pelo: ["#3f3f46", "#18181b"], ropa: ["#8b5cf6", "#6d28d9"], peinado: "corto" },
  { fondo: ["#f0f9ff", "#bae6fd"], piel: ["#f2c6a0", "#d39c73"], pelo: ["#a16207", "#713f12"], ropa: ["#0f766e", "#134e4a"], peinado: "rulos" },
  { fondo: ["#eef2ff", "#a5b4fc"], piel: ["#b07a52", "#835332"], pelo: ["#0c0a09", "#000000"], ropa: ["#f97316", "#c2410c"], peinado: "lacio" },
];

function peinado(tipo: Paleta["peinado"], id: string): string {
  const f = `url(#pelo-${id})`;
  switch (tipo) {
    case "corto":
      return `<path d="M62 70c0-24 17-38 38-38s38 14 38 38c-6-10-16-15-24-15-8 7-24 9-36 6-7 2-12 5-16 9z" fill="${f}"/>`;
    case "largo":
      return `<path d="M58 78c0-28 18-46 42-46s42 18 42 46v52c-6 4-12 4-16 0V86c-8-12-22-18-26-24-8 10-20 18-30 22v46c-4 4-10 4-12 0z" fill="${f}"/>`;
    case "moño":
      return `<circle cx="100" cy="30" r="16" fill="${f}"/><path d="M62 74c0-24 17-40 38-40s38 16 38 40c-10-12-24-16-38-16s-28 4-38 16z" fill="${f}"/>`;
    case "gorro":
      return `<path d="M60 66c0-26 18-42 40-42s40 16 40 42z" fill="${f}"/><rect x="56" y="60" width="88" height="14" rx="7" fill="${f}"/>`;
    case "rulos":
      return [
        [70, 56], [84, 42], [100, 38], [116, 42], [130, 56], [64, 74], [136, 74],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="${f}"/>`)
        .join("");
    case "lacio":
      return `<path d="M60 80c0-26 18-46 40-46s40 20 40 46v28c-4 3-8 3-10 0V78c-10-6-22-16-30-22-8 10-20 18-30 22v30c-2 3-6 3-10 0z" fill="${f}"/>`;
  }
}

function svg(p: Paleta, n: number): string {
  const id = String(n).padStart(2, "0");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="Avatar de arcilla ${id}">
  <defs>
    <radialGradient id="fondo-${id}" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="${p.fondo[0]}"/><stop offset="1" stop-color="${p.fondo[1]}"/></radialGradient>
    <radialGradient id="piel-${id}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".25" stop-color="${p.piel[0]}"/><stop offset="1" stop-color="${p.piel[1]}"/></radialGradient>
    <radialGradient id="pelo-${id}" cx="35%" cy="25%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".3" stop-color="${p.pelo[0]}"/><stop offset="1" stop-color="${p.pelo[1]}"/></radialGradient>
    <radialGradient id="ropa-${id}" cx="35%" cy="20%" r="90%"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".3" stop-color="${p.ropa[0]}"/><stop offset="1" stop-color="${p.ropa[1]}"/></radialGradient>
    <filter id="sombra-${id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#0b1f3a" flood-opacity=".22"/></filter>
    <clipPath id="marco-${id}"><circle cx="100" cy="100" r="100"/></clipPath>
  </defs>
  <g clip-path="url(#marco-${id})">
    <rect width="200" height="200" fill="url(#fondo-${id})"/>
    <g filter="url(#sombra-${id})">
      <path d="M30 210c0-44 30-70 70-70s70 26 70 70z" fill="url(#ropa-${id})"/>
      <rect x="86" y="118" width="28" height="30" rx="12" fill="url(#piel-${id})"/>
      <ellipse cx="100" cy="86" rx="38" ry="42" fill="url(#piel-${id})"/>
      <ellipse cx="62" cy="90" rx="7" ry="10" fill="url(#piel-${id})"/>
      <ellipse cx="138" cy="90" rx="7" ry="10" fill="url(#piel-${id})"/>
      ${peinado(p.peinado, id)}
    </g>
    <ellipse cx="86" cy="90" rx="4.5" ry="5.5" fill="#1b1410"/>
    <ellipse cx="114" cy="90" rx="4.5" ry="5.5" fill="#1b1410"/>
    <circle cx="87.5" cy="88" r="1.4" fill="#fff"/>
    <circle cx="115.5" cy="88" r="1.4" fill="#fff"/>
    <ellipse cx="78" cy="104" rx="7" ry="4" fill="#e8796a" opacity=".28"/>
    <ellipse cx="122" cy="104" rx="7" ry="4" fill="#e8796a" opacity=".28"/>
    <path d="M90 108q10 9 20 0" stroke="#6b3a2a" stroke-width="3.5" stroke-linecap="round" fill="none"/>
  </g>
</svg>
`;
}

const dir = path.join(process.cwd(), "public", "avatares");
fs.mkdirSync(dir, { recursive: true });
P.forEach((p, i) => fs.writeFileSync(path.join(dir, `clay-${String(i + 1).padStart(2, "0")}.svg`), svg(p, i + 1)));
console.log(`Avatares generados: ${P.length}`);

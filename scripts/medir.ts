/**
 * Mide la velocidad de navegación entre secciones como lo vive el dueño: clic en el menú lateral
 * y cronómetro dentro del navegador.
 *   respuesta  = desde el clic hasta que la pantalla cambia (esqueleto o la sección nueva).
 *   contenido  = hasta ver el título y los datos de la sección (sin esqueleto).
 *   completo   = hasta que no queda ninguna petición de red pendiente.
 * También cuenta idas y vueltas a la base si el servidor corre con SR_MEDIR_SQL=<archivo>.
 *
 * Uso: npx tsx scripts/medir.ts --base http://localhost:3000 --nombre dev [--credenciales CREDENCIALES-TEMPORALES.txt] [--sql .cache/sql.log] [--rondas 3]
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((p) => {
      const [k, ...v] = p.trim().split(" ");
      return [k, v.join(" ")];
    }),
) as Record<string, string>;

const BASE = args.base || "http://localhost:3000";
const NOMBRE = args.nombre || "medicion";
const RONDAS = Number(args.rondas || 3);
const SQL = args.sql ? path.resolve(args.sql) : null;

const SECCIONES = [
  { href: "/costeo", titulo: "Costeo" },
  { href: "/carta", titulo: "Carta" },
  { href: "/insumos", titulo: "Insumos" },
  { href: "/subrecetas", titulo: "Sub-recetas" },
  { href: "/configuracion", titulo: "Configuración" },
  { href: "/inicio", titulo: "Hola" },
];

function credencial(clave: string) {
  const txt = fs.readFileSync(path.resolve(args.credenciales || "CREDENCIALES-TEMPORALES.txt"), "utf8");
  const linea = txt.split(/\r?\n/).find((l) => l.startsWith(clave + " ") || l.startsWith(clave + "\t"))!;
  return {
    correo: /correo:\s*(\S+)/.exec(linea)![1],
    contrasena: /contraseña:\s*(\S+)/.exec(linea)![1],
    pin: /PIN:\s*(\d{4})/.exec(linea)![1],
    nombre: linea.slice(clave.length).trim().split(/\s{2,}/)[0],
  };
}

async function entrar(page: Page) {
  const c = credencial(args.rol || "admin");
  await page.goto(`${BASE}/ingresar`);
  await page.getByLabel("Correo").fill(c.correo);
  await page.getByLabel("Contraseña").fill(c.contrasena);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/quien-eres|restaurantes/, { timeout: 60_000 });
  if (page.url().includes("/restaurantes")) {
    await page.getByRole("button", { name: /Restaurante Demo(?! 2)/ }).first().click();
    await page.waitForURL(/quien-eres/);
  }
  await page.getByRole("button", { name: new RegExp(c.nombre) }).first().click();
  for (const d of c.pin) await page.keyboard.press(d);
  await page.waitForURL(/inicio/, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

function lineasSql(): string[] {
  if (!SQL || !fs.existsSync(SQL)) return [];
  return fs.readFileSync(SQL, "utf8").split("\n").filter(Boolean);
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

async function main() {
  const navegador = await chromium.launch();
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-PE", timezoneId: "America/Lima" });
  const page = await ctx.newPage();
  let enVuelo = 0;
  let ultimaRed = Date.now();
  page.on("request", () => {
    enVuelo++;
    ultimaRed = Date.now();
  });
  const fin = () => {
    enVuelo = Math.max(0, enVuelo - 1);
    ultimaRed = Date.now();
  };
  page.on("requestfinished", fin);
  page.on("requestfailed", fin);

  await entrar(page);
  const resultados: Record<string, { respuesta: number[]; contenido: number[]; completo: number[]; idas: number[]; consultas: number[]; msBase: number[]; carga: number[] }> = {};
  for (const s of SECCIONES) resultados[s.href] = { respuesta: [], contenido: [], completo: [], idas: [], consultas: [], msBase: [], carga: [] };

  for (let r = 0; r < RONDAS; r++) {
    for (const s of SECCIONES) {
      const antes = lineasSql().length;
      const t0 = Date.now();
      // Texto plano: tsx agrega ayudantes (__name) que no existen dentro de la página.
      const t = (await page.evaluate(`(async () => {
          const href = ${JSON.stringify(s.href)}, titulo = ${JSON.stringify(s.titulo)};
          const a = [...document.querySelectorAll('a[href="' + href + '"]')].find((x) => x.offsetParent !== null);
          if (!a) return { respuesta: -1, contenido: -1 };
          const t0 = performance.now();
          a.click();
          let respuesta = -1, contenido = -1;
          await new Promise((res) => {
            function tick() {
              const ahora = performance.now() - t0;
              const esqueleto = document.querySelector("[data-esqueleto]");
              const h1 = (document.querySelector("main h1") || {}).textContent || "";
              const llego = location.pathname === href;
              if (respuesta < 0 && (esqueleto || llego)) respuesta = ahora;
              if (llego && !esqueleto && h1.startsWith(titulo)) { contenido = ahora; if (respuesta < 0) respuesta = ahora; return res(); }
              if (ahora > 30000) return res();
              requestAnimationFrame(tick);
            }
            tick();
          });
          return { respuesta, contenido };
        })()`)) as { respuesta: number; contenido: number };
      // "Completo": 400 ms sin peticiones pendientes.
      while (!(enVuelo === 0 && Date.now() - ultimaRed > 400)) await new Promise((x) => setTimeout(x, 25));
      const completo = Math.max(t.contenido, ultimaRed - t0);
      await new Promise((x) => setTimeout(x, 300));
      const nuevas = lineasSql().slice(antes);
      const tx = nuevas.filter((l) => l.split("\t")[1] === "tx");
      const q = nuevas.filter((l) => l.split("\t")[1] === "q" || l.split("\t")[1] === "q1");
      const msBase = tx.reduce((acc, l) => acc + Number(l.split("\t")[2]), 0);
      const res = resultados[s.href];
      res.respuesta.push(t.respuesta);
      res.contenido.push(t.contenido);
      res.completo.push(completo);
      res.consultas.push(q.length);
      res.idas.push(q.length + tx.length * 2); // cada transacción suma inicio y cierre
      res.msBase.push(msBase);
    }
  }

  // Carga directa (escribir la dirección o recargar): tiempo hasta el primer byte y hasta cargar.
  for (const s of SECCIONES) {
    for (let r = 0; r < 2; r++) {
      await page.goto(`${BASE}${s.href}`, { waitUntil: "load" });
      const nav = await page.evaluate(() => {
        const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        return { ttfb: n.responseStart - n.startTime, carga: n.loadEventEnd - n.startTime };
      });
      resultados[s.href].carga.push(Math.round(nav.carga));
    }
  }

  const tabla = SECCIONES.map((s) => {
    const r = resultados[s.href];
    return {
      seccion: s.titulo,
      respuesta_ms: Math.round(mediana(r.respuesta)),
      contenido_ms: Math.round(mediana(r.contenido)),
      completo_ms: Math.round(mediana(r.completo)),
      carga_directa_ms: Math.round(mediana(r.carga)),
      consultas: mediana(r.consultas),
      idas_a_la_base: mediana(r.idas),
      ms_en_base: Math.round(mediana(r.msBase)),
    };
  });
  console.table(tabla);
  fs.mkdirSync(".cache/medicion", { recursive: true });
  fs.writeFileSync(`.cache/medicion/${NOMBRE}.json`, JSON.stringify({ base: BASE, fecha: new Date().toISOString(), tabla, crudo: resultados }, null, 2));
  await navegador.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

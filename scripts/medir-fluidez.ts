/**
 * Mide la fluidez con CPU 4 veces más lenta (como un celular o una PC modesta):
 *  - fotogramas por segundo al hacer scroll con la rueda del ratón,
 *  - tareas largas (más de 50 ms) durante el scroll,
 *  - INP: la peor demora entre un toque/tecla y la siguiente pintada,
 *  - cuántos elementos usan backdrop-filter (vidrio con desenfoque) en la pantalla.
 * Uso: npx tsx scripts/medir-fluidez.ts --base http://localhost:3000 --credenciales .cache/peor-caso-credenciales.txt --nombre antes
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
const NOMBRE = args.nombre || "fluidez";

function credencial(clave: string) {
  const txt = fs.readFileSync(path.resolve(args.credenciales || ".cache/peor-caso-credenciales.txt"), "utf8");
  const linea = txt.split(/\r?\n/).find((l) => l.startsWith(clave + " ") || l.startsWith(clave + "\t"))!;
  return {
    correo: /correo:\s*(\S+)/.exec(linea)![1],
    contrasena: /contraseña:\s*(\S+)/.exec(linea)![1],
    pin: /PIN:\s*(\d{4})/.exec(linea)![1],
    nombre: linea.slice(clave.length).trim().split(/\s{2,}/)[0],
  };
}

async function entrar(page: Page) {
  const c = credencial("admin");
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
}

// Texto plano para evaluate (tsx agrega __name a funciones internas).
const OBSERVADORES = `(() => {
  window.__largas = []; window.__eventos = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__largas.push(e.duration); }).observe({ type: "longtask", buffered: false });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__eventos.push({ n: e.name, d: e.duration }); }).observe({ type: "event", durationThreshold: 16, buffered: false });
  return true;
})()`;

const CONTAR_VIDRIO = `(() => {
  let n = 0, sombras = 0;
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    if (s.backdropFilter && s.backdropFilter !== "none") n++;
    if (s.boxShadow && s.boxShadow !== "none" && /\\d{2,}px/.test(s.boxShadow)) sombras++;
  }
  return { vidrio: n, sombrasGrandes: sombras, elementos: document.querySelectorAll("body *").length };
})()`;

const INICIAR_FPS = `(() => {
  window.__cuadros = []; window.__midiendo = true;
  let previo = performance.now();
  function f(t) { window.__cuadros.push(t - previo); previo = t; if (window.__midiendo) requestAnimationFrame(f); }
  requestAnimationFrame(f);
  return true;
})()`;

const LEER_FPS = `(() => {
  window.__midiendo = false;
  const c = window.__cuadros.slice(1);
  const total = c.reduce((a, b) => a + b, 0);
  const s = [...c].sort((a, b) => a - b);
  return { fps: c.length / (total / 1000), peorCuadro: s[s.length - 1] || 0, p95: s[Math.floor(s.length * 0.95)] || 0, cuadrosLentos: c.filter((x) => x > 25).length, cuadros: c.length };
})()`;

async function medirPantalla(page: Page, ruta: string, interaccion: (p: Page) => Promise<void>) {
  await page.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" });
  // --css "<reglas>": para experimentos (ej.: apagar el desenfoque y ver cuánto cambia).
  if (args.css) await page.addStyleTag({ content: args.css });
  await page.waitForTimeout(800);
  const vidrio = await page.evaluate(CONTAR_VIDRIO);
  await page.evaluate(OBSERVADORES);
  // Scroll con rueda: 40 pasos de 100 px cada 40 ms, bajando y luego subiendo.
  await page.mouse.move(900, 500);
  await page.evaluate(INICIAR_FPS);
  // --perfil 1: perfil de CPU del scroll (funciones que más tiempo toman), para buscar la causa de cuadros lentos.
  const cdpPerfil = args.perfil ? await page.context().newCDPSession(page) : null;
  if (cdpPerfil) {
    await cdpPerfil.send("Profiler.enable");
    await cdpPerfil.send("Profiler.start");
  }
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(40);
  }
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(300);
  if (cdpPerfil) {
    const { profile } = (await cdpPerfil.send("Profiler.stop")) as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[]; samples: number[]; timeDeltas: number[] } };
    const propio = new Map<number, number>();
    profile.samples.forEach((id, i) => propio.set(id, (propio.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
    const porFuncion = new Map<string, number>();
    for (const n of profile.nodes) {
      const k = `${n.callFrame.functionName || "(anónima)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber}`;
      porFuncion.set(k, (porFuncion.get(k) ?? 0) + (propio.get(n.id) ?? 0) / 1000);
    }
    console.log(`Perfil ${ruta}:`);
    console.table([...porFuncion.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([f, ms]) => ({ f: f.slice(0, 90), ms: Math.round(ms) })));
  }
  const fps =(await page.evaluate(LEER_FPS)) as Record<string, number>;
  const largasScroll = (await page.evaluate("window.__largas.splice(0)")) as number[];
  await page.evaluate("window.scrollTo(0, 0)");
  await interaccion(page);
  await page.waitForTimeout(600);
  const eventos = (await page.evaluate("window.__eventos")) as { n: string; d: number }[];
  const largasInter = (await page.evaluate("window.__largas")) as number[];
  return {
    ruta,
    fps: Math.round(fps.fps),
    peor_cuadro_ms: Math.round(fps.peorCuadro),
    cuadros_lentos: fps.cuadrosLentos,
    tareas_largas_scroll: largasScroll.length,
    tarea_mas_larga_scroll_ms: Math.round(Math.max(0, ...largasScroll)),
    inp_ms: Math.round(Math.max(0, ...eventos.map((e) => e.d))),
    tareas_largas_interaccion: largasInter.length,
    ...(vidrio as object),
  };
}

async function main() {
  // --gpu 1: usa la tarjeta de video real (como un navegador normal) en vez del dibujo por software del modo sin ventana.
  const navegador = await chromium.launch(args.gpu ? { args: ["--use-angle=d3d11", "--enable-gpu-rasterization", "--ignore-gpu-blocklist", "--enable-zero-copy"] } : {});
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-PE", timezoneId: "America/Lima" });
  const page = await ctx.newPage();
  await entrar(page);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(args.cpu || 4) });

  const filas = [];
  filas.push(
    await medirPantalla(page, "/costeo", async (p) => {
      await p.locator("#f-cat").focus();
      await p.keyboard.press("ArrowDown");
      await p.getByText("Solo en rojo").click();
      await p.getByText("Solo en rojo").click();
    }),
  );
  filas.push(
    await medirPantalla(page, "/insumos", async (p) => {
      await p.locator("#f-q").click();
      await p.keyboard.type("pollo", { delay: 60 });
      await p.getByText("Ver desactivados").click();
    }),
  );
  filas.push(
    await medirPantalla(page, "/carta", async (p) => {
      const b = p.locator("main input, main button").first();
      await b.click().catch(() => {});
    }),
  );
  console.table(filas);
  fs.mkdirSync(".cache/medicion", { recursive: true });
  fs.writeFileSync(`.cache/medicion/fluidez-${NOMBRE}.json`, JSON.stringify(filas, null, 2));
  await navegador.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

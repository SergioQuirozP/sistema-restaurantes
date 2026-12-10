"use client";

import { useRef, useState, useTransition } from "react";
import { confirmarImportacion, previsualizarImportacion } from "@/app/acciones/importar";
import type { ResultadoImportacion } from "@/lib/excel/importar";
import { Aviso, Boton, Tarjeta, cx } from "@/components/ui";

const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function textoError(e: { hoja: string; fila: number | null; mensaje: string }) {
  return e.fila ? `Hoja ${e.hoja}, fila ${e.fila}: ${e.mensaje}` : `${e.hoja}: ${e.mensaje}`;
}

export function Importador() {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [pendiente, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);

  function enviar(guardar: boolean) {
    if (!archivo) return;
    const datos = new FormData();
    datos.set("archivo", archivo);
    iniciar(async () => {
      setResultado(await (guardar ? confirmarImportacion(datos) : previsualizarImportacion(datos)));
    });
  }

  const ok = resultado?.ok ? resultado : null;
  const cambios = ok ? Object.values(ok.resumen).reduce((s, r) => s + r.creados + r.actualizados, 0) : 0;

  return (
    <div className="flex flex-col gap-6">
      <Tarjeta>
        <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
          02
        </p>
        <h2 className="mt-1 text-[22px] font-bold">Sube tu archivo</h2>
        <p className="mt-1 text-tinta-2">Primero lo revisamos fila por fila. No se guarda nada hasta que lo confirmes.</p>
        <label
          htmlFor="archivo"
          className={cx(
            "presionable mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-[24px] border-2 border-dashed px-5 py-6 text-center",
            archivo ? "border-luvio bg-luvio-suave/60" : "border-luvio/30 bg-white/60 hover:bg-white",
          )}
        >
          <span className="text-[18px] font-semibold [overflow-wrap:anywhere]">{archivo ? archivo.name : "Elige el archivo .xlsx"}</span>
          <span className="text-[15px] text-tinta-2">{archivo ? `${(archivo.size / 1024).toFixed(0)} KB · toca para cambiarlo` : "La plantilla de Luvio con tus datos"}</span>
        </label>
        <input
          ref={entrada}
          id="archivo"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => {
            setArchivo(e.target.files?.[0] ?? null);
            setResultado(null);
          }}
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <Boton onClick={() => enviar(false)} disabled={!archivo || pendiente}>
            {pendiente && !ok ? "Revisando…" : "Revisar archivo"}
          </Boton>
        </div>
      </Tarjeta>

      {resultado && !resultado.ok && (
        <Tarjeta>
          <h2 className="text-[22px] font-bold text-mal">
            Encontramos {resultado.errores.length} {resultado.errores.length === 1 ? "error" : "errores"}. No se guardó nada.
          </h2>
          <p className="mt-1 text-tinta-2">Corrígelos en tu Excel y vuelve a subirlo. Están todos juntos para que los arregles de una vez.</p>
          <ol className="mt-4 flex flex-col gap-2" aria-label="Errores del archivo">
            {resultado.errores.map((e, i) => (
              <li key={i} className="rounded-[18px] bg-mal-suave/60 px-4 py-3 text-[16px] [overflow-wrap:anywhere]">
                {textoError(e)}
              </li>
            ))}
          </ol>
        </Tarjeta>
      )}

      {ok && (
        <Tarjeta>
          <p className="num text-[40px] leading-none font-bold text-luvio/25" aria-hidden>
            03
          </p>
          <h2 className="mt-1 text-[22px] font-bold">{ok.guardado ? "Listo, ya está guardado" : "Revisa antes de guardar"}</h2>
          <p className="mt-1 text-tinta-2">
            {cambios === 0
              ? "El archivo es igual a lo que ya tienes: no hay nada que cambiar."
              : ok.guardado
                ? "Los cambios quedaron en la bitácora como importación de Excel."
                : "Así quedaría tu carta. Si algo no cuadra, corrige el Excel y vuelve a subirlo."}
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {Object.entries(ok.resumen).map(([k, r]) => (
              <li key={k} className="num rounded-full bg-white/80 px-4 py-2 text-[15px]">
                <strong>{k}</strong>: {r.creados > 0 && `${r.creados} nuevos`}
                {r.creados > 0 && (r.actualizados > 0 || r.iguales > 0) && " · "}
                {r.actualizados > 0 && `${r.actualizados} con cambios`}
                {r.actualizados > 0 && r.iguales > 0 && " · "}
                {r.iguales > 0 && `${r.iguales} iguales`}
              </li>
            ))}
          </ul>

          {ok.vista.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-[20px] bg-white/70">
              <table className="tabla w-full min-w-[620px]">
                <caption className="sr-only">Costo y food cost de cada producto</caption>
                <thead>
                  <tr>
                    <th scope="col">Producto</th>
                    <th scope="col" className="text-right">
                      Costo
                    </th>
                    <th scope="col" className="text-right">
                      Precio
                    </th>
                    <th scope="col" className="text-right">
                      Food cost más alto
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ok.vista.map((v) => (
                    <tr key={v.producto}>
                      <td className="[overflow-wrap:anywhere]">
                        <span className="font-semibold">{v.producto}</span>
                        {v.nuevo && <span className="ml-2 rounded-full bg-luvio-suave px-2 py-0.5 text-[13px] font-semibold text-luvio">Nuevo</span>}
                      </td>
                      <td className="num text-right">{soles(v.costo)}</td>
                      <td className="num text-right">
                        {v.precio_min === null ? <span className="text-atento">Sin precio</span> : v.precio_min === v.precio_max ? soles(v.precio_min) : `${soles(v.precio_min)} a ${soles(v.precio_max!)}`}
                      </td>
                      <td className={cx("num text-right font-semibold", v.food_cost_max === null ? "text-tinta-3" : v.sobre_umbral ? "text-mal" : v.food_cost_max > ok.umbral - 5 ? "text-atento" : "text-bien")}>
                        {v.food_cost_max === null ? "—" : `${v.food_cost_max.toFixed(1)} %`}
                        {v.sobre_umbral && <span className="block text-[13px] font-normal">pasa tu límite de {ok.umbral} %</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!ok.guardado && cambios > 0 && (
            <div className="mt-5 flex flex-wrap gap-3">
              <Boton onClick={() => enviar(true)} disabled={pendiente}>
                {pendiente ? "Guardando…" : "Confirmar y guardar"}
              </Boton>
              <Boton
                variante="fantasma"
                onClick={() => {
                  setArchivo(null);
                  setResultado(null);
                  if (entrada.current) entrada.current.value = "";
                }}
              >
                Cancelar
              </Boton>
            </div>
          )}
          {ok.guardado && cambios > 0 && (
            <div className="mt-4">
              <Aviso tono="bien">Importación guardada. Revisa el resultado en Costeo.</Aviso>
            </div>
          )}
        </Tarjeta>
      )}
    </div>
  );
}

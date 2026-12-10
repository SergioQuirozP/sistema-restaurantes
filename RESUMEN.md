# Resumen

Sistema para restaurantes de Luvio Studio. Prompt 1: base, usuarios y configuración (Bloque A), carta y costeo (Bloque B).

## Cómo correrlo en esta PC

Todo vive en `D:\LUVIO\sistema-restaurantes`. Node y git portátiles están en `.tools` (no se instaló nada en C:).

```powershell
. D:\LUVIO\sistema-restaurantes\.tools\env.ps1
npm run db:reset    # base local desde cero + datos de ejemplo
npm run dev         # http://localhost:3000
npm test            # pruebas unitarias y de base de datos
```

Las claves de los usuarios de ejemplo quedan en `CREDENCIALES-TEMPORALES.txt` (no se sube al repositorio).

## Arquitectura

- Next.js (App Router) + TypeScript estricto + Tailwind.
- La base se accede solo desde el servidor. En local usa PGlite (Postgres embebido en `.data/pglite`); en la nube usa Supabase por `DATABASE_URL`.
- Cada consulta corre con el rol `authenticated` y el usuario en `request.jwt.claims`, igual que la API de Supabase: las políticas RLS son la barrera real.
- Los cálculos de costeo existen en SQL (`v_costeo`) y en TypeScript (`lib/calculos/costeo.ts`); las pruebas verifican que den lo mismo en todos los productos y canales.

## Pantallas

- **Ingreso y PIN:** correo y contraseña una vez por equipo; luego cada persona entra con su PIN en "¿Quién eres?".
- **Inicio:** resumen según el rol.
- **Costeo** (admin y soporte): ganancia y food cost por plato y canal, con semáforo, filtros y desglose de costo.
- **Carta:** categorías, productos, receta con costo en vivo, combos, extras y precios por canal. Cajero y mozo solo ven precios y marcan agotados.
- **Insumos, Sub-recetas y Proveedores:** lo que se compra, cuánto rinde y cuánto cuesta cada gramo, con historial.
- **Importar Excel:** plantilla, revisión fila por fila, vista previa con costo y exportación en el mismo formato.
- **Configuración y Bitácora:** datos del restaurante, canales, impuestos, umbrales, usuarios; y quién cambió qué.

## Comandos útiles

```powershell
npm run fixtures                     # regenera fixtures/carta-correcta.xlsx y carta-con-errores.xlsx
npx playwright test                  # pruebas de punta a punta (con npm run dev corriendo)
npx tsx scripts/peor-caso.ts         # base aparte con datos extremos en .cache/pglite-peor
npx tsx scripts/recorrer.ts --rol admin --rutas /costeo   # capturas en 1440, 1024 y 390
```

## Estado

- Bloque 1: hecho (estructura, migraciones, datos de ejemplo, pruebas de base).
- Bloque 2: hecho (ingreso, PIN, roles, configuración, autorización del admin, bitácora).
- Bloque 3: hecho (insumos, proveedores, sub-recetas, carta, costeo, importación y exportación Excel).
- Bloque 4: hecho (44 pruebas unitarias y 16 de punta a punta en verde, capturas en `docs/capturas`, auditoría en AUDITORIA.md).
- Bloque 5: Supabase listo (proyecto "luvio-restaurantes" en luviostudio-org, São Paulo, con migraciones y datos de ejemplo). Código en GitHub (repositorio privado SergioQuirozP/sistema-restaurantes). Versión de prueba en Vercel: https://sistema-restaurantes-silk.vercel.app (equipo LUVIO, plan Hobby).

## Publicar una nueva versión en Vercel

- Las claves viven solo en Vercel (Production y Preview). `DATABASE_URL` usa el pooler en modo transacción (puerto 6543).
- El plan Hobby bloquea despliegues cuyo autor de commit no es el dueño de la cuenta de Vercel. Por eso se publica desde una copia limpia sin `.git`: `git archive` a `D:\LUVIO\.deploy-sistema-restaurantes`, copiar `.vercel` y correr `npx vercel deploy --prod --scope luvio3` ahí.

## Local o nube

- Con `.env.local` presente, `npm run dev` usa Supabase. Sus usuarios de ejemplo están en `CREDENCIALES-TEMPORALES-NUBE.txt` (no se sube).
- Para trabajar y correr las pruebas con la base local, renombra `.env.local` a `.env.local.off` y reinicia `npm run dev`. Las pruebas usan `CREDENCIALES-TEMPORALES.txt`.
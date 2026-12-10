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

## Estado

- Bloque 1: hecho (estructura, migraciones, datos de ejemplo, pruebas de base).
- Bloque 2 y 3: en curso.

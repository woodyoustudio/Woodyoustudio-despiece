# Despiece · Woodyou Studio

App web (PWA) de despiece de tableros. Vite + TypeScript + Preact + Supabase.

## Probar en local
    npm install
    cp .env.example .env.local
    npm run dev      # http://localhost:5173 (y la IP de red para el móvil)

## Estructura
- `src/lib/store.ts`: único sitio que habla con la base de datos (aquí se conectará el CRM).
- `src/lib/` (futuro): `calc.ts` (cálculos), `optimizer.ts` (optimización de cortes).
- `src/views/`: pantallas.

Base de datos: tablas `despiece_*` en Supabase con RLS (cada usuario solo ve lo suyo).

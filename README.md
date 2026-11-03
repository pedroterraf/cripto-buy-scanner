# Zonas de compra

App Next.js. Spot Binance USDT contra zonas del semanal 2026–2029. El gráfico trae compras, invalidación, TPs y SMA 50/200 (cruce dorado / de la muerte como confirmación).

Tres pestañas: **Zonas** (escáner), **Proyectos** (fundamentos) y **Liquidez** (dólar y balance de la Fed).

No es asesoramiento financiero.

## Local

```bash
npm install
cp .env.example .env.local   # y completá FRED_API_KEY
npm run dev
```

## FRED_API_KEY

La pestaña Liquidez lee series de la Fed desde FRED. La key es gratuita:

1. Crear cuenta en https://fredaccount.stlouisfed.org/
2. Entrar a https://fredaccount.stlouisfed.org/apikeys
3. "Request API Key", describir la app en una línea y confirmar.
4. Copiar la cadena de 32 caracteres a `FRED_API_KEY` en `.env.local`.

La key se usa **solo en el servidor** (`app/api/liquidez/route.ts`); nunca se manda al navegador. En Vercel se carga en Settings → Environment Variables con el mismo nombre.

Sin la key la app sigue andando: la pestaña Liquidez muestra las tarjetas como "sin datos" salvo stablecoins, que no necesita key.

## Fuentes de la pestaña Liquidez

| Dato | Fuente | Unidad original |
| --- | --- | --- |
| Balance de la Fed | FRED `WALCL` | millones de USD |
| Tesoro en la Fed (TGA) | FRED `WTREGEN` | millones de USD |
| Repos reversos | FRED `RRPONTSYD` | miles de millones de USD |
| Reservas bancarias | FRED `WRESBAL` | millones de USD |
| M2 | FRED `M2SL` | miles de millones de USD |
| Spread high yield | FRED `BAMLH0A0HYM2` | % |
| SOFR / IORB / fondos federales | FRED `SOFR`, `IORB`, `DFF` | % |
| Índice del dólar | FRED `DTWEXBGS` | índice |
| Oferta de stablecoins | DefiLlama (sin key) | USD |
| BTC semanal | Binance (mismo cliente que Zonas) | USDT |

Todo se normaliza a **miles de millones de USD** antes de calcular. Liquidez neta = `WALCL/1000 − WTREGEN/1000 − RRPONTSYD`, alineada al miércoles de cada semana. Hoy tiene que dar del orden de 5 a 6 billones de USD: positiva y menor que el balance total.

Los umbrales del semáforo, los del aviso y el calendario del FOMC están en `lib/liquidity-config.ts`.

## Avisos

La Fed publica el balance los jueves. Cuando llega un reporte nuevo, la app avisa sola
con una barra arriba de todo **en cualquier pestaña** (no hay que entrar a Liquidez) y un
punto dorado sobre la pestaña. Avisa cuando:

- cambia el régimen del semáforo,
- se enciende el estrés de mercado,
- llega un reporte con la liquidez neta moviéndose más de 100 mil M en la semana, o el
  balance de la Fed más de 50 mil M, aunque el semáforo no se mueva.

El aviso se ata a la fecha del dato, no al reloj: cada reporte avisa a lo sumo una vez y
recargar la app no lo repite. Lo visto se guarda en `localStorage` (`liq-alert-seen`).

Desde la sección Agenda se pueden activar notificaciones del navegador. Funcionan con la
app abierta, incluso en otra solapa; no hay push con la app cerrada, para eso haría falta
un service worker con VAPID y un backend donde guardar las suscripciones.

## UI check

```bash
npm run check:ui
```

## Deploy

Vercel: framework Next. Root `.`. Cargar `FRED_API_KEY` en Environment Variables.

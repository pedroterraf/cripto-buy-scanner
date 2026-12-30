# Zonas de compra

App Next.js. Spot Binance USDT contra zonas del semanal 2026–2029. El gráfico trae compras, invalidación, TPs y SMA 50/200 (cruce dorado / de la muerte como confirmación).

Cuatro pestañas: **Zonas** (escáner), **Proyectos** (fundamentos), **Liquidez** (dólar y balance de la Fed) y **Crash** (cuándo podría explotar la bolsa).

La sección **Acciones** (`/acciones`) va aparte: tiene su layout, sus datos y sus pestañas (**Acciones**, **Macro**, **Índices**, **Fed**, **Liquidez** y **Crash**).

No es asesoramiento financiero.

## Local

```bash
npm install
cp .env.example .env.local   # y completá FRED_API_KEY
npm run dev
```

## FRED_API_KEY

Las pestañas Liquidez, Crash, Fed y Macro leen series desde FRED. La key es gratuita:

1. Crear cuenta en https://fredaccount.stlouisfed.org/
2. Entrar a https://fredaccount.stlouisfed.org/apikeys
3. "Request API Key", describir la app en una línea y confirmar.
4. Copiar la cadena de 32 caracteres a `FRED_API_KEY` en `.env.local`.

La key se usa **solo en el servidor** (`app/api/liquidez/route.ts`, `app/api/crash/route.ts`, `app/api/fed/route.ts`); nunca se manda al navegador. En Vercel se carga en Settings → Environment Variables con el mismo nombre.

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

## Pestaña Crash

Toma las señales de "Los bonos avisan, las empresas siguen ganando" y las recalcula con cada escaneo (igual que Liquidez: `/api/crash`, FRED cacheado 6 h).

**Predicción principal:** cuando el spread *bono corporativo 10a − Tesoro 2a* (`HQMCB10YR − GS2`) pasa de subir a bajar, el crash llega en promedio **18 meses** después (rango **12–24**). El giro se detecta solo: promedio móvil de 3 meses, techo de los últimos 36 meses, y el fin de la meseta es el último mes a menos de 0,1 pp del techo. La fecha que se muestra es el primer mes de los últimos 4 de la meseta + 18.

| Dato | Fuente |
| --- | --- |
| Tasa AAA | FRED `DAAA` (Moody's Aaa diaria) |
| Deuda / valor en bolsa | FRED `BCNSDODNS / NCBEILQ027S` (Fed Z.1) |
| Deuda / beneficios | FRED `BCNSDODNS / CP` |
| Beneficios a/a | FRED `CP` |
| Spread corp. 10a − Tesoro 2a | FRED `HQMCB10YR − GS2` |
| S&P 500 | FRED `SP500` (solo los últimos 10 años) |
| Fed bajando tasas | FRED `DFF` |
| Bonos de hyperscalers | **carga manual** en `lib/crash-config.ts` (no hay serie pública) |

También se recalculan solos el arranque de la divergencia (tasa ↑ con bolsa ↑: mínimo mensual de la tasa AAA de los últimos 24 meses), la correlación spread → beneficios para adelantos de 0 a 12 trimestres y los valores de cada ratio antes de 2000, 2008 y 2022. Umbrales, rezagos y crashes pasados están en `lib/crash-config.ts`.

## Sección Acciones

La nota de cada empresa sale de los 6 fundamentales de los videos; aparte muestra 10 criterios extra (8 de calidad, 2 de precio) y la distancia al máximo histórico. No necesita key, salvo la tasa del Tesoro (`FRED_API_KEY`); sin ella ese criterio queda sin dato.

| Dato | Fuente | Caché |
| --- | --- | --- |
| Precio | Yahoo Finance (API no oficial) | 1 min |
| Velas, splits y máximo histórico | Yahoo Finance | 1 h |
| Balances | SEC, XBRL company facts; si no responde, copia de la SEC más el último trimestre de Yahoo | 12 h / 3 h |
| Buscador por ticker o nombre | Yahoo Finance | memoria |
| Instituciones y deuda/patrimonio | Finviz (ficha pública) | 1 día; copia en `lib/data/finviz.json` si no responde |
| Dividendos y rubro | Yahoo Finance | 1 h / memoria |
| Ganancia, dividendos y recompras de 12 meses | Yahoo Finance | 3 h |
| Qué hace la empresa | `lib/stocks-about.ts`, a mano; si no está en la lista, Finviz en inglés | 1 día |
| Tesoro a 10 años | FRED `DGS10` | 6 h |

- Los 6 fundamentales (grupo `clase` en `CRITERIA`): capitalización ≥ US$ 32 mil M, deuda/patrimonio ≤ 0,6, instituciones ≥ 60%, y ventas, ganancia neta y caja en alza. 6 de 6 es excelente; 5 de 6, buena.
- "En alza" es más que hace 5 años (o el año más viejo que haya, 3 como mínimo) y más que el promedio de los 3 cierres previos (`lib/stocks-trend.ts`).
- La lista salió de evaluar todo el S&P 500 y el S&P 400 el 28/12/2026 y las extranjeras grandes el 29/12/2026, más otras conocidas. "Compra hasta" es el valor estimado menos 25%.
- La ficha muestra rubro, qué hace, cómo suele irle en una recesión y qué hace con lo que gana (`/api/acciones/TICKER/perfil`, `lib/stocks-profile.ts`). Lo de la recesión es una clasificación propia por rubro (`lib/stocks-sectors.ts`), acompañada de cuánto cayó la acción en 2008 y 2020. Al sumar una acción a la lista hay que describirla en `lib/stocks-about.ts`: si falta, no compila.
- La lista, los umbrales y los supuestos del valor estimado están en `lib/stocks-config.ts`; la elección de la fuente de balances, en `lib/sec.ts` (SEC: `lib/sec-facts.ts`; Yahoo: `lib/yahoo-facts.ts`); las cuentas, en `lib/stocks.ts`.
- Los balances son de los últimos 12 meses y solo se leen de 10-K y 10-Q. Un dato que falta queda "sin dato": no suma ni resta.
- Cualquier acción de EE.UU. se abre en `/acciones/TICKER`, también las extranjeras que cotizan ahí (20-F). ETFs no. Las que solo están en Yahoo traen 4 años de historia, así que algunos extras quedan sin dato; si esos criterios podrían cambiar el veredicto, dice "Datos insuficientes". La cantidad de acciones de esas empresas sale de Finviz (capitalización ÷ precio), porque Yahoo cuenta las locales. Los montos en otra moneda se pasan a dólares con el cambio del mes de cada balance.
- **En Vercel** la SEC rechaza los pedidos (403). Ahí se usa la copia de `lib/data/sec-facts.json` (922 empresas: S&P 500, S&P 400 y otras conocidas) y, cuando sale un trimestre nuevo, se le suma el de Yahoo. Si las dos fuentes no miden igual los años que comparten, queda la copia de la SEC. La ficha muestra la fecha y la fuente del balance.
- `npm run update:facts` renueva las copias de la lista; con `-- --todas`, las de todas las empresas. Alcanza con correrlo una vez por año o al sumar una acción a la lista.
- La SEC pide que los servidores se identifiquen con un contacto: se puede cargar en `SEC_USER_AGENT` (por ejemplo `nombre-app contacto@dominio.com`). Sin probar si eso alcanza para Vercel.
- La primera carga baja varios MB por empresa y tarda cerca de un minuto; después sale de la caché.

## Índices y Fed (dentro de Acciones)

`/acciones/indices` dice si conviene entrar, en qué índice y por qué. Lista, umbrales y textos en `lib/indices-config.ts`; cuentas en `lib/indices.ts`; contexto y regla en `lib/market-context.ts`.

- Precio e historia: Yahoo. Donde el índice tiene más historia que el ETF (S&P 500, Nasdaq 100, Dow, Russell) las estadísticas usan el índice.
- **Muy buen momento**: índice firme, 20% o más bajo su máximo. **Buen momento**: sobre su promedio de 40 semanas con el contexto no adverso. **De a poco**: el resto de los firmes. **Solo como complemento**: subió a 12 meses menos de 70% de las veces, o tiene menos de 15 años de historia.
- El contexto son 7 señales de Liquidez, Crash y Fed. Puede bajar la nota, nunca subirla.
- La regla es fija a propósito: el 29/12/2026 se probó una nota calculada con la historia de cada índice, usando solo lo que se sabía en cada momento, y no separó los buenos momentos de los malos. Tampoco sirvió elegir el índice más caído.

`/acciones/fed` (`/api/fed`, `lib/fed.ts`, `lib/fed-config.ts`) usa FRED: `DFEDTARU`, `DFEDTARL`, `DGS2`, `DGS10`, `T10Y3M`, `PCEPILFE`, `CPIAUCSL`, `UNRATE`, `SAHMREALTIME`, `NFCI`, `NCBEILQ027S` y `GDP`. Liquidez y Crash son las mismas pantallas de cripto; Liquidez se compara con el S&P 500 y no muestra stablecoins.

## Macro (dentro de Acciones)

`/acciones/macro` (`/api/macro`, `lib/macro.ts`, textos y umbrales en `lib/macro-config.ts`) dice en qué etapa está la economía, si la bolsa está cara y qué hacer: **acumular fuerte**, **comprar normal**, **de a poco** o **esperar una corrección**.

- Etapa: regla de Sahm (`SAHMREALTIME`) y curva 10 años − 3 meses (`GS10`, `TB3MS`). **Expansión madura** es expansión con inflación núcleo de 3% o más y la Fed subiendo; solo describe, no cambia la indicación: al medirla (30/12/2026) salieron 3 momentos previos y casi todas las semanas eran de 1987–1989.
- Precio: percentil histórico promedio de `NCBEILQ027S / GDP` y `NCBEILQ027S / NFCPATAX`, llevados al precio de hoy con el S&P 500.
- Las estadísticas de cada indicación están fijas en `ACTIONS`: se midieron el 30/12/2026 con el S&P 500 desde 1970, usando los balances con 6 meses de demora. Si cambia un umbral hay que volver a medirlas.
- El freno por contexto adverso no entró en esa medición.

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

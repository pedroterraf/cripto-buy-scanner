import type { StarCount } from "@/lib/types";

export interface TokenDossier {
  ticker: string;
  name: string;
  stars: StarCount;
  business: string;
  capture: string;
  supply: string;
  verdict: string;
}

export const DOSSIER_AS_OF = "octubre 2026";

export const TOKEN_DOSSIERS: TokenDossier[] = [
  {
    ticker: "AAVE",
    name: "Aave",
    stars: 5,
    business:
      "El marketplace de crédito DeFi. Los usuarios depositan y piden prestado; el protocolo cobra un spread. Es una empresa on-chain: hay ingresos, tesorería y gobernanza. V4 está en mainnet.",
    capture:
      "Los fees de borrowing llegan al protocolo. Desde 2025 hay buybacks de AAVE; en 2026 el presupuesto anual se recortó de ~50 M USD a ~30 M para preservar caja, pero el token sigue siendo el activo que recicla el superávit. Eso es captura real, no un logo.",
    supply:
      "Suministro acotado. El riesgo no es una lluvia de unlocks: es que el volumen de préstamos (y por tanto el buyback) caiga en bear.",
    verdict:
      "El núcleo del book. Se compra en zona porque el negocio ya existe, no porque DeFi 'vuelva'. Si el semanal invalida, se corta.",
  },
  {
    ticker: "UNI",
    name: "Uniswap",
    stars: 5,
    business:
      "El DEX de Ethereum. El flujo es el volumen spot. La pregunta nunca fue si Uniswap factura: fue si UNI cobraba.",
    capture:
      "UNIfication / protocol fees: una fracción de las fees de pools pasa al protocolo (TokenJar / quema). En 2026 esa tubería ya movió decenas de millones. Sigue siendo una fracción chica del fee total de LPs, pero el switch dejó de ser un mito.",
    supply:
      "Máximo 1 B. El drag no es vesting de VCs a esta altura; es si gobernanza vuelve a apagar el take-rate.",
    verdict:
      "Misma liga que AAVE: producto dominante + captura encendida. El TP1 (ATH previo) es donde se saca costo; el resto es ciclo.",
  },
  {
    ticker: "LINK",
    name: "Chainlink",
    stars: 5,
    business:
      "Oráculos, CCIP y servicios que bancos y DeFi ya pagan. SWIFT, Euroclear, Aave y otros lo usan en producción. No es una L1 con partnerships: es infraestructura que factura fees.",
    capture:
      "Staking y Payment Abstraction empujan fees hacia una reserva de LINK. La captura al holder no es 1:1 con el revenue de nodos, pero hay demanda estructural de token para seguridad y settlement. CCIP es el brazo que crece.",
    supply:
      "1 B máximo. Circulante alto. El techo de este ciclo es adopción + narrativa de oráculo institucional, no un unlock cliff.",
    verdict:
      "El 5★ más defendible. No entrar en 11,55: la zona está escrita (11,0–11,3 / add 9,5–10,3).",
  },
  {
    ticker: "HYPE",
    name: "Hyperliquid",
    stars: 5,
    business:
      "El DEX de perps on-chain con matching nativo. El flujo es volumen; las fees son de verdad. Compite con Binance en el mismo oficio, no con un L2 de logos.",
    capture:
      "El ~99% de las fees de perps/spot (salvo builder/unit) va al Assistance Fund y compra HYPE. Eso ya está vivo: no es un switch a votar. El riesgo es que el volumen caiga, no que el token no cobre.",
    supply:
      "Máximo 1 B. Circulante ~22% (~222 M). El 6 oct 2026 salen ~9,92 M de core contributors. El ATH 97,96 (23 sep 2026) fue ~22 B de cap con float chico; si el circulante va a 40%, ese mismo cap es ~55, no 98. TP1 98 asume que el float no explota. No perseguir 86.",
    verdict:
      "5★ de caja, precio de euforia. Compra 45–50 / add 28–32. INV 24. Size grande solo en zona.",
  },
  {
    ticker: "SKY",
    name: "Sky",
    stars: 5,
    business:
      "Maker rebranded. El producto es USDS (ex DAI): stablecoin overcollateralized que factura stability fees. Sky es la gobernanza de esa máquina de surplus.",
    capture:
      "Stage 2 (ago 2026): 22,5% del surplus compra SKY para staking, 5% buy-and-burn, el resto a reservas/USDS. El token ya recicla caja. El ritmo de buyback sube cuando el Solvency Reserve llegue a 150 M; hasta entonces parte se retiene.",
    supply:
      "Máximo ~23,46 B. Casi fully circ (~99%). 1 MKR = 24.000 SKY. Sin cliff de VC. ATH 0,101 (dic 2024) ≈ 2,4 B. TP1 es ese precio.",
    verdict:
      "5★ fully circ, no barato. Compra 0,042–0,048 / add 0,036–0,038. INV 0,033. Spot ~0,07 es esperar.",
  },
  {
    ticker: "ADA",
    name: "Cardano",
    stars: 4,
    business:
      "L1 con comunidad y ciclo propio. El negocio on-chain (DeFi, stablecoins, RWA) es menor que el de Ethereum. El token es beta de L1 en euforia, no un equity.",
    capture:
      "Fees de red en ADA. No hay buyback. La tesis es market-cap de L1 en bull, con techo de cap: TP1 a 2,00 (no el ATH 3,09) porque 3,09 era ~116 B.",
    supply:
      "Máximo ~45 B. Emisión restante suave vs. los unlocks de L2s nuevas. El riesgo es narrativa, no una fecha de cliff.",
    verdict:
      "Ciclo L1 clásico. Se respeta el techo de cap. 4★ porque el producto existe y el supply es predecible; no es 5★ porque ADA no cobra como AAVE.",
  },
  {
    ticker: "AVAX",
    name: "Avalanche",
    stars: 4,
    business:
      "L1 de subnets / L1s de empresas y DeFi. El uso real oscila; el token es el gas y el staking de la red primaria.",
    capture:
      "Fees quemadas / staking. En euforia de L1 el market cap se va lejos (TP3 220 ≈ 97 B). Eso es el escenario de manía, no el caso base.",
    supply:
      "Emisión de staking. No hay un unlock de team el martes, pero hay inflación de validadores. El piso del plan (5,68 / INV 5,5) es semanal.",
    verdict:
      "Beta de L1 con convexidad si el ciclo es agresivo. Starter 7,0–7,5; no perseguir. 4★: red real, captura mediocre, upside de ciclo alto.",
  },
  {
    ticker: "TAO",
    name: "Bittensor",
    stars: 4,
    business:
      "Mercado de inteligencia: subnets compiten por emisiones de TAO. El primer halving ya ocurrió (~10,5 M emitidos); el siguiente cerca de 15,75 M. Emisión actual ~0,5 TAO/bloque.",
    capture:
      "TAO es el colateral y el premio. Las subnets maduras pueden reciclar TAO comprando su propio alpha. Eso es mecánica interna, no un P&L de clientes Fortune 500. FDV del plan ~2× el cap circulante: ya está caro vs. float.",
    supply:
      "Máximo 21 M, estilo Bitcoin. Halvings. El float todavía sube. El riesgo es que las subnets no generen demanda externa y TAO sea solo un juego de emisiones.",
    verdict:
      "Apuesta de ciclo a AI on-chain con supply tipo BTC. 4★ por diseño monetario y narrativa; se entra solo en 180–200.",
  },
  {
    ticker: "HBAR",
    name: "Hedera",
    stars: 4,
    business:
      "Hashgraph con Hedera Council (Google, IBM, Boeing, Accenture y bancos, entre otros). Fees en USD, convertidas a HBAR. Eso enamora a empresas: costo predecible.",
    capture:
      "Las fees van a nodos del Council y tesorería, no a un burn ni a un dividendo del holder. El Council valida la red; no obliga a que HBAR se escasifique. Se puede adoptar sin que el token pague.",
    supply:
      "Máximo fijo 50 B (no se cambia sin unanimidad del Council). La tesorería libera circulante según política; el camino 25 B → 40 B+ es el drag. No es un cliff de VC: es goteo de tesorería.",
    verdict:
      "Instituciones de verdad, captura de token débil. 4★, no 5★. Se compra el descuento a la red, no el logo de Google.",
  },
  {
    ticker: "ONDO",
    name: "Ondo",
    stars: 3,
    business:
      "RWA / tesorerías tokenizadas. El producto institucional es el fondo, no necesariamente ONDO.",
    capture:
      "ONDO es gobernanza y alineación. El AUM puede crecer mientras el token diluye. Eso es el gap clásico RWA.",
    supply:
      "Máximo 10 B. Circulante ~48,7% (≈4,87 B). El próximo cliff gordo es el 18 ene 2027: ~1,7 B (ecosistema + protocol development + private sales), ~17% del supply total. Enero 2028 y 2029 siguen.",
    verdict:
      "3★: el sector es el trade de este ciclo; el token entra después del cliff o en add, no en euforia pre-unlock. TP1 1,05 ≈ ATH de cap (~5,2 B), no el 2,14. INV 0,20.",
  },
  {
    ticker: "JUP",
    name: "Jupiter",
    stars: 3,
    business:
      "El aggregator de Solana. El flujo es routing y perps. El producto se usa; el token era una máquina de airdrops.",
    capture:
      "Staking / ASR. En feb 2026 el DAO aprobó Net-Zero Emissions: se postergó Jupuary (700 M JUP a un multisig comunitario) y se pausaron emisiones del team. Eso mejora el supply near-term; no convierte a JUP en un fee-switch tipo UNI.",
    supply:
      "Máximo 7 B. Circulante ~mitad. El 700 M de Jupuary queda congelado hasta otro voto. Reservas estratégicas siguen siendo un TBD.",
    verdict:
      "3★ mejorado por net-zero, no por magia de ingresos. TP1 1,20 ≈ ATH de cap (~4,2 B); 2,00 fue wick de listing. Zonas 0,20–0,22 / add 0,16–0,17. INV 0,135.",
  },
  {
    ticker: "RAY",
    name: "Raydium",
    stars: 3,
    business:
      "AMM flagship de Solana. El volumen sigue a SOL y a memes. Fees de swap son el negocio.",
    capture:
      "Buybacks / staking de RAY existen en el diseño. No es AAVE, pero tampoco es un ticker vacío.",
    supply:
      "Máximo 555 M; mint authority off. Vesting de team/seed terminó feb 2024. Queda reserva de mining (~1,9 M RAY/año). Circulante de mercado ~mitad del max: el resto está en reservas, no en un cliff semanal.",
    verdict:
      "3★: DEX de L1 ganadora, supply ya viejo. 70% en 1,10–1,25. La nota 4,5 B → 9,5 B es el cap en TPs, no un unlock.",
  },
  {
    ticker: "LINEA",
    name: "Linea",
    stars: 3,
    business:
      "zkEVM de Consensys (MetaMask). Gas se paga en ETH, no en LINEA. LINEA no tiene gobernanza. El ledger de SWIFT con bancos (Citi y otros, piloto jul–dic 2026) usa arquitectura derivada de Linea en red permissioned: no es que los bancos paguen gas en LINEAUSDT.",
    capture:
      "Docs oficiales: 20% del surplus de fees se quema en ETH; 80% se cambia a LINEA y se quema en L1. Eso es captura potencial si hay surplus después de costos de L1. Hoy el token es overhand de ecosistema, no un equity.",
    supply:
      "Génesis 72.009.990.000. ~34% circulante. Consensys 15% locked 5 años. El 75% del Ecosystem Fund veste ~10 años (más pesado al inicio). El unlock de sep 2026 fue a Consortium (Ignition / long-term), no a holders retail.",
    verdict:
      "3★: ambición (Consensys + SWIFT) y burn dual; no hay fecha en la que los bancos paguen el token. Escalera 24/32/24 y 20% de reserva bajo 0,002070. No perseguir > 0,00287.",
  },
  {
    ticker: "AR",
    name: "Arweave",
    stars: 3,
    business:
      "Almacenamiento permanente (blockweave) y cómputo AO. Se paga el dato una vez; el endowment cubre a los mineros en el tiempo. El producto existe; el uso (writes, AO) es lo que mueve la tesis, no un partnership de un día.",
    capture:
      "AR se gasta para guardar y parte queda encerrado en el endowment. No hay fee-switch ni buyback tipo UNI. La captura es demanda de storage + lock, no un P&L al holder.",
    supply:
      "Máximo 66 M. Circulante ~65,65 M (~99,5%). Casi no queda emisión. El drag no es un cliff de VC: es si el storage no escala. ATH 91 era ~6 B de cap; TP3 180 ≈ 12 B sobre 66 M.",
    verdict:
      "3★: supply limpio, captura de uso. Starter 2,55; el size grande es 1,70 / 1,49. INV 1,40. No perseguir el 2,59.",
  },
  {
    ticker: "ARB",
    name: "Arbitrum",
    stars: 2,
    business:
      "L2 de Ethereum con TVL y orbit chains. El token es gobernanza. El gas es ETH.",
    capture:
      "ARB no cobra el sequencer. Es voto + incentivos. El L2 puede ganar y ARB no.",
    supply:
      "10 B. Team e investors terminan vesting mar 2027. El cofundador aclaró (sep 2026) que lo locked de team/investors es ~7,7% del supply; la tesorería del DAO (~2,84 B) no es locked al estilo VC: sale con voto. Unlock mensual típico ~1,4% del supply hasta esa fecha.",
    verdict:
      "2★: L2 real, token de gobernanza con unlocks hasta 2027. TP1 0,75 ≈ ATH de cap (~5 B) sobre ~6,7 B circ, no el 2,39. 70% en 0,09–0,11. INV 0,07.",
  },
  {
    ticker: "ENA",
    name: "Ethena",
    stars: 2,
    business:
      "USDe: dólar sintético con basis/hedge. El producto factura cuando hay funding y AUM. El riesgo es el mecanismo (exchange, funding negativo, custodia).",
    capture:
      "Hay propuesta de fee switch / buybacks si USDe llega a umbrales (el primero citado: 7,5 B). Hasta que eso esté on-chain y el AUM lo justifique, ENA es un claim sobre un stablecoin cíclico.",
    supply:
      "15 B máximo. Circulante ~9,8 B (~65%). Team veste hasta ~mar 2028. En 2026 rearmaron investors: buyout de sellers + unlock concentrado hacia el 5 oct 2026 (fin del goteo mensual de VCs; un tramo puede ser muy grande). Dilución a 15 B sigue siendo el techo.",
    verdict:
      "2★: producto con revenue, token con 15 B y eventos de supply. TP1 0,55 es techo de cap, no el 1,52 (eso es TP3). Starter 0,138–0,145; el size grande es add/pánico. INV 0,065.",
  },
  {
    ticker: "ASTER",
    name: "Aster",
    stars: 2,
    business:
      "DEX de perps. 99% de las fees diarias compran ASTER para stakers (veASTER). Por cada buyback se quema el mismo monto de reserva (prioridad: team) hasta supply 3 B.",
    capture:
      "El buyback va a stakers, no a un holder spot pasivo. Quienes no stakean no cobran el 99%. El burn reduce reserva, no necesariamente el float de inmediato.",
    supply:
      "Confirmado el 1 sep 2026 por Aster: el cliff del team (400 M ASTER, 5% del max, 10 M/mes) se atrasó 12 meses, de 17 sep 2026 a 17 sep 2027. El team sigue 0% unlocked. Eso alivia 2026–27, no cancela el resto: airdrop 53,5% gotea ~80 meses; ecosystem pasó a emisiones de staking; tesorería 7% locked. La liquidez de listing (4,5%) ya salió en el TGE.",
    verdict:
      "El atraso del team es real y es bueno para el overhang de 2026. Sigue 2★: perp token, airdrop largo, captura vía stake. Zonas 0,585–0,62 / 0,507 / 0,403. INV 0,39.",
  },
  {
    ticker: "RON",
    name: "Ronin",
    stars: 2,
    business:
      "L1 de juegos (Sky Mavis / Axie). El uso sigue a un vertical: si el gamefi no es el tema del bull, RON no es AVAX.",
    capture:
      "Gas y staking. Sky Mavis tiene el 30%. No hay fee-switch tipo UNI.",
    supply:
      "Máximo 1 B a lo largo de ~108 meses desde 2022. Rewards 25%, community 30%, Sky Mavis 30%, ecosystem 15%. El circulante reportado se alineó al whitepaper (re-lock 2025). Sigue diluyendo hacia 1 B. ATH de precio 4,45 (mar 2024) fue ~1,35 B de cap con ~300 M circ, no 3,4 B. No hay quema: el base fee va a tesorería. No perseguir > 0,063.",
    verdict:
      "2★: supply path a 1 B y negocio de games. Spot del bull 1,70 / 2,55 / 4,45 (cap viejo / 1,5× / precio ATH). Compra 0,049–0,056 (32%) / add 0,046–0,047 (48%) y 20% de reserva bajo 0,0460. INV 0,044.",
  },
  {
    ticker: "APT",
    name: "Aptos",
    stars: 3,
    business:
      "L1 Move (ex Diem). El producto es la red; Microsoft/Google Cloud son infra, no un P&L de APT.",
    capture:
      "Fees de gas en APT. No hay fee-switch. La tesis es beta de L1 en bull, con unlocks de core/investors todavía vivos.",
    supply:
      "Máximo 2,1 B. Circulante ~871 M. El 11 oct 2026 sale otro tramo (~11 M). El ATH 19,92 (ene 2023) fue ~2,3–2,6 B de cap con float chico; TP1 3,20 reimprime ese cap. 8,00 ≈ el cap del rally 2024, no 19,92.",
    verdict:
      "3★: L1 real, dilución. 70% en 0,51–0,55. INV 0,48. No perseguir 0,80.",
  },
  {
    ticker: "LDO",
    name: "Lido",
    stars: 3,
    business:
      "El staking líquido de Ethereum. stETH es el producto; TVL de decenas de B. Lido factura. LDO no es AAVE.",
    capture:
      "Fee de protocolo 10% sobre rewards, partido ~5% nodos / ~5% DAO (take efectivo ~6% en H1 2026). NEST compra LDO solo si el revenue anualizado supera 40 M; hoy está debajo, así que el buyback automático está pausado. No es UNI.",
    supply:
      "Máximo 1 B. Circulante ~83%. Vesting viejo ya salió. El ATH de precio 7,30 / 18,62 fue float chico en 2021; el ciclo 2024 fue ~4 USD con ~890 M. TP1 4,00 = ese cap / circ de ahora. 7,30 es euforia.",
    verdict:
      "3★: negocio enorme, captura floja. Compra 0,28–0,32 / add 0,24–0,26. INV 0,22. Spot ~0,47 es esperar, no cazar.",
  },
  {
    ticker: "PENDLE",
    name: "Pendle",
    stars: 3,
    business:
      "El mercado de yield: parte un activo en principal (PT) y yield (YT). RWA y tasas on-chain pasan por acá. El producto existe; no es un L2 de logos.",
    capture:
      "Hasta el 80% de las fees compra PENDLE para sPENDLE (stake, 14 días de salida). Eso está vivo. No es 5★: el bag spot no cobra (igual que ASTER veASTER), el supply no tiene techo duro y siguen las emisiones a LPs. AAVE/UNI/HYPE reciclan caja al token sin que tengas que lockear. Acá el P&L es cíclico (puntos, airdrops, tasas) y el minteo pelea contra el buyback.",
    supply:
      "Total listado ~282 M; Gecko marca máximo ∞ por emisiones. Circulante ~173 M, casi el mismo float que el ATH 7,50 (abr 2024, cap ~1,2 B). Vesting de team/investors ya salió. TP1 7,50 reimprime ese cap. No perseguir 2,34.",
    verdict:
      "3★: captura de staker, no de holder. Compra 1,05–1,20 / add 0,95–1,00. INV 0,90. Spot ~2,34 es esperar.",
  },
  {
    ticker: "CRV",
    name: "Curve",
    stars: 3,
    business:
      "El stableswap de Ethereum. El flujo es volume entre pares pegados. Curve factura. CRV diluye.",
    capture:
      "veCRV (lock 1 sem–4 años) cobra ~50% de las fees. Spot CRV no. La captura es real y está encendida; el precio es un chorro de emisiones a LPs (~16% menos cada agosto, camino a 3,03 B en ~200 años).",
    supply:
      "Máximo ~3,03 B. Circulante ~1,55 B. Vesting viejo ya salió. El ATH 15,37 (2020) fue float chico; ATH de cap ~2,6 B. TP1 1,70 = ese cap / circ de ahora. 15 no es un TP.",
    verdict:
      "3★: caja a veCRV, infla eterna. Compra 0,18–0,22 / add 0,17–0,175. INV 0,16. Spot ~0,38 es esperar.",
  },
  {
    ticker: "RENDER",
    name: "Render",
    stars: 3,
    business:
      "Red de GPU (ex RNDR). Artistas y jobs de AI pagan cómputo; nodos alquilan placas. El producto es Octane / jobs on-chain, no un L1.",
    capture:
      "Burn-Mint Equilibrium: el 5% de cada job va a fee; el fiat/RENDER neto del trabajo se convierte a RENDER y se quema. Eso está vivo y el spot se beneficia del burn. No es 5★: las emisiones a nodos y Foundation (RNP-001/003/018) pelean contra la quema. Si no hay jobs, solo hay minteo.",
    supply:
      "Máximo ~644 M. Circulante ~519 M (~80%). El ATH 13,53 (mar 2024) fue con menos float; cap de entonces ~5,1 B. TP1 9,80 = ese cap / circ de ahora. 13,53 no es el primer corte.",
    verdict:
      "3★: GPU real, BME con infla de nodos. Compra 1,45–1,60 / add 1,20–1,30. INV 1,10. Spot ~1,71 es esperar un tramo.",
  },
  {
    ticker: "NEAR",
    name: "NEAR",
    stars: 4,
    business:
      "L1 shardeada. Intents / chain abstraction y narrativa AI. El uso existe; el TVL DeFi es chico vs el cap.",
    capture:
      "70% de las fees de red se queman; 30% rebate al contrato. Emisión de staking ~2,5%/año (antes 5%). Las fees quemadas son irrelevantes vs el cap (~cientos de k al mes contra ~6 B). No hay fee-switch. Es ADA/AVAX: beta de L1.",
    supply:
      "Máximo ∞. Circulante ~1,31 B. El vesting de génesis terminó oct 2025. El ATH 20,44 (ene 2022) fue float chico (~13 B de cap). TP1 10,00 reimprime ese cap. El piso 2026 fue ~0,96; el rally a 5,89 no es zona.",
    verdict:
      "4★: L1 seria, infla neta. Compra 2,20–2,50 / add 1,00–1,20. INV 0,90. Spot ~4,60 es esperar.",
  },
];

export function dossierByTicker(ticker: string): TokenDossier | undefined {
  return TOKEN_DOSSIERS.find((item) => item.ticker === ticker);
}

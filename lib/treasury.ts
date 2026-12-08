// Solo servidor. Flujo de caja del Tesoro por subastas: cuánto efectivo saca del
// mercado (vende más deuda de la que vence) o devuelve (vence más de la que vende).

import {
  LIQUIDITY_REVALIDATE_SECONDS,
  TREASURY_ANNOUNCED_URL,
  TREASURY_AUCTIONS_URL,
  TREASURY_HISTORY_START,
  TREASURY_WEEKS,
} from "@/lib/liquidity-config";
import type { TreasuryDay, TreasuryFlow, TreasuryWeek } from "@/lib/types";

const DAY_MS = 86_400_000;

/** Una subasta ya normalizada, de cualquiera de las dos fuentes. */
interface Auction {
  cusip: string;
  /** Letras (Bill) o bonos/notas (todo lo demás). */
  group: "bills" | "coupons";
  /** Día en que se liquida: el efectivo se mueve ese día. */
  issueDate: string;
  /** Monto ofrecido al público, en miles de millones (SOMA va aparte). */
  offeringB: number;
  /** Día del vencimiento que esta subasta refinancia. */
  maturingDate: string;
  /** Lo que vence ese día de ese tipo en manos privadas, en miles de millones. */
  maturingPrivateB: number;
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function isoDay(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 10) return null;
  const day = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function groupOf(type: unknown): Auction["group"] {
  return type === "Bill" ? "bills" : "coupons";
}

/** Fiscal Data (Tesoro): historia larga, pero llega con ~1 mes de atraso. */
async function fetchHistory(): Promise<Auction[]> {
  const url =
    TREASURY_AUCTIONS_URL +
    "?fields=cusip,security_type,issue_date,offering_amt,mat_date,est_pub_held_mat_by_type_amt" +
    "&filter=issue_date:gte:" +
    TREASURY_HISTORY_START +
    "&sort=issue_date&page%5Bsize%5D=10000";
  const response = await fetch(url, { next: { revalidate: LIQUIDITY_REVALIDATE_SECONDS } });
  if (!response.ok) throw new Error("Fiscal Data " + response.status);
  const body = (await response.json()) as { data?: Record<string, unknown>[] };
  const out: Auction[] = [];
  for (const row of body.data ?? []) {
    const issueDate = isoDay(row.issue_date);
    const maturingDate = isoDay(row.mat_date);
    if (!issueDate || !maturingDate) continue;
    out.push({
      cusip: String(row.cusip),
      group: groupOf(row.security_type),
      issueDate,
      offeringB: toNumber(row.offering_amt) / 1e9,
      maturingDate,
      maturingPrivateB: toNumber(row.est_pub_held_mat_by_type_amt) / 1e9,
    });
  }
  return out;
}

/**
 * La respuesta de TreasuryDirect pasa los 2 MB que acepta la caché de datos de
 * Next: se guarda ya procesada (unos pocos KB) en memoria del servidor.
 */
let announcedCache: { at: number; auctions: Auction[] } | null = null;

/**
 * TreasuryDirect: los ~6 meses recientes y lo ya anunciado que todavía no se
 * liquidó (la previsión de los próximos días).
 */
async function fetchAnnounced(): Promise<Auction[]> {
  const fresh = LIQUIDITY_REVALIDATE_SECONDS * 1000;
  if (announcedCache && Date.now() - announcedCache.at < fresh) {
    return announcedCache.auctions;
  }
  const response = await fetch(TREASURY_ANNOUNCED_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("TreasuryDirect " + response.status);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) throw new Error("TreasuryDirect: formato inesperado");
  const out: Auction[] = [];
  for (const row of body as Record<string, unknown>[]) {
    const issueDate = isoDay(row.issueDate);
    const maturingDate = isoDay(row.maturingDate);
    if (!issueDate || !maturingDate) continue;
    out.push({
      cusip: String(row.cusip),
      group: groupOf(row.securityType),
      issueDate,
      offeringB: toNumber(row.offeringAmount) / 1e9,
      maturingDate,
      maturingPrivateB: toNumber(row.privateHoldings) / 1e9,
    });
  }
  announcedCache = { at: Date.now(), auctions: out };
  return out;
}

/** Lunes de la semana de `iso`. */
function weekOf(iso: string): string {
  const ms = Date.parse(iso + "T00:00:00Z");
  const weekday = new Date(ms).getUTCDay();
  const back = (weekday + 6) % 7;
  return new Date(ms - back * DAY_MS).toISOString().slice(0, 10);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Neto por día de liquidación, positivo cuando el Tesoro devuelve dólares.
 * Cada subasta trae lo que vence en manos privadas ese día para su tipo
 * (letras o cupones); varias subastas repiten el mismo dato, así que se cuenta
 * una sola vez por día de vencimiento y tipo.
 */
export function buildTreasuryDays(auctions: Auction[], today: string): TreasuryDay[] {
  const days = new Map<string, { bills: number; coupons: number }>();
  const counted = new Set<string>();
  for (const auction of auctions) {
    const day = days.get(auction.issueDate) ?? { bills: 0, coupons: 0 };
    day[auction.group] -= auction.offeringB;
    const key = auction.maturingDate + "|" + auction.group;
    if (!counted.has(key)) {
      counted.add(key);
      day[auction.group] += auction.maturingPrivateB;
    }
    days.set(auction.issueDate, day);
  }
  return [...days]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({
      date,
      bills: round1(value.bills),
      coupons: round1(value.coupons),
      net: round1(value.bills + value.coupons),
      forecast: date > today,
    }));
}

function buildWeeks(days: TreasuryDay[]): TreasuryWeek[] {
  const weeks = new Map<string, TreasuryWeek>();
  for (const day of days) {
    const key = weekOf(day.date);
    const week =
      weeks.get(key) ?? { week: key, bills: 0, coupons: 0, net: 0, forecast: false };
    week.bills = round1(week.bills + day.bills);
    week.coupons = round1(week.coupons + day.coupons);
    week.net = round1(week.net + day.net);
    week.forecast = week.forecast || day.forecast;
    weeks.set(key, week);
  }
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week));
}

function sum(days: TreasuryDay[]): number {
  return round1(days.reduce((total, day) => total + day.net, 0));
}

function empty(error: string): TreasuryFlow {
  return {
    upcoming: [],
    upcomingNet: null,
    last4wNet: null,
    weeks: [],
    forecastUntil: null,
    error,
  };
}

/** Nunca tira: si falla vuelve vacío con su error. */
export async function fetchTreasuryFlow(): Promise<TreasuryFlow> {
  const [history, announced] = await Promise.allSettled([fetchHistory(), fetchAnnounced()]);

  if (announced.status === "rejected") {
    const reason = announced.reason instanceof Error ? announced.reason.message : "red";
    return empty("No pude leer las subastas anunciadas (" + reason + ").");
  }

  // TreasuryDirect manda para lo reciente; Fiscal Data completa lo anterior.
  const recent = announced.value;
  const recentStart = recent.reduce(
    (min, auction) => (auction.issueDate < min ? auction.issueDate : min),
    "9999-12-31",
  );
  const older =
    history.status === "fulfilled"
      ? history.value.filter((auction) => auction.issueDate < recentStart)
      : [];

  const today = new Date().toISOString().slice(0, 10);
  const days = buildTreasuryDays([...older, ...recent], today);
  const upcoming = days.filter((day) => day.date >= today);
  const past = days.filter((day) => day.date < today);
  const fourWeeksAgo = new Date(Date.parse(today + "T00:00:00Z") - 28 * DAY_MS)
    .toISOString()
    .slice(0, 10);

  return {
    upcoming,
    upcomingNet: upcoming.length ? sum(upcoming) : null,
    last4wNet: sum(past.filter((day) => day.date >= fourWeeksAgo)),
    weeks: buildWeeks(days).slice(-TREASURY_WEEKS),
    forecastUntil: upcoming.length ? upcoming[upcoming.length - 1].date : null,
    error:
      history.status === "rejected"
        ? "Historia parcial: Fiscal Data no respondió."
        : null,
  };
}

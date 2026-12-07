import { isSkyNetCourier, SKYNET_TRACKING_URL_TEMPLATE } from '../../../../shared/skyNetTracking';
import { isDtdcCourier, DTDC_TRACKING_URL_TEMPLATE } from '../../../../shared/dtdcTracking';

export type CourierDocument = {
  CourierId?: number | string | null;
  Courier?: string | null;
  Description?: string | null;
  Track?: string | null;
  Mode?: number | string | null;
  Status?: number | string | null;
};

export type CourierTrackingKind = 'template' | 'resolver' | 'link' | 'unsupported';

export type OtherCourierEntry = {
  id: string;
  courierId: string;
  name: string;
  description: string;
  kind: CourierTrackingKind;
  trackUrl: string;
  requiresAwb: boolean;
  resolvedByFrontline: boolean;
  awb: string;
};

export const TIRUPATHI_RESOLVER_PATH = '/api/tracking/shree-tirupati?awb=<AWB>';

/**
 * Courier brands that Frontline operates itself. They are tracked on /track,
 * not on the "Other Courier Tracking" page.
 */
const FRONTLINE_COURIER_IDS = new Set([
  5, 35, 64, 69, 84, 85, 202, 203, 204, 205, 314, 338, 387, 388,
]);

const FRONTLINE_NAME_PATTERN =
  /\b(?:frontline|front\s+line|fcc)\b|canada\s+duty\s+free|usa\s+duty\s+free/i;

const TIRUPATHI_HOST = 'shreetirupaticourier.net';

/**
 * A small known-good list used only when the live courier directory cannot be
 * loaded. It keeps the page useful during an admin API outage.
 */
export const FALLBACK_COURIERS: CourierDocument[] = [
  {
    CourierId: 'shree-tirupati',
    Courier: 'Shree Tirupati Courier',
    Track: 'http://www.shreetirupaticourier.net/',
    Mode: 4,
  },
  {
    CourierId: 'skynet',
    Courier: 'SkyNet Worldwide Express',
    Track: 'https://www.skynetww.com/',
    Mode: 2,
  },
  {
    CourierId: 'dtdc',
    Courier: 'DTDC',
    Track: DTDC_TRACKING_URL_TEMPLATE,
    Mode: 2,
  },
];

function getHostname(track: string): string | null {
  const value = track.trim();

  if (!value) {
    return null;
  }

  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isFrontlineCourier(courier: CourierDocument | null | undefined): boolean {
  if (!courier) {
    return false;
  }

  if (FRONTLINE_COURIER_IDS.has(Number(courier.CourierId))) {
    return true;
  }

  const name = typeof courier.Courier === 'string' ? courier.Courier : '';
  return FRONTLINE_NAME_PATTERN.test(name);
}

export function isTirupathiCourier(courier: CourierDocument | null | undefined): boolean {
  if (!courier) {
    return false;
  }

  const name = typeof courier.Courier === 'string' ? courier.Courier : '';

  if (/shree\s*tirupat|tirupathi|tirupati/i.test(name)) {
    return true;
  }

  const track = typeof courier.Track === 'string' ? courier.Track.trim() : '';
  const host = getHostname(track);

  return !!host && (host === TIRUPATHI_HOST || host.endsWith(`.${TIRUPATHI_HOST}`));
}

export function normalizeTrackUrl(track: string): string {
  const value = track.trim();

  if (!value) {
    return '';
  }

  if (value.startsWith('/') || /^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

function getTrackingKind(trackUrl: string): CourierTrackingKind {
  if (trackUrl.startsWith('/api/tracking/')) {
    return 'resolver';
  }

  if (trackUrl.includes('<AWB>')) {
    return 'template';
  }

  if (/<[^>]+>/.test(trackUrl)) {
    return 'unsupported';
  }

  return 'link';
}

/**
 * Turns one courier row from the admin API into a page entry.
 *
 * - Frontline-owned couriers are skipped.
 * - Shree Tirupati uses the admin API resolver (the courier has no usable
 *   direct link).
 * - SkyNet uses its public `?awb=` tracking page.
 * - Other couriers use the configured `Track` value when it is usable.
 */
export function toOtherCourierEntry(
  courier: CourierDocument | null | undefined
): OtherCourierEntry | null {
  if (!courier || isFrontlineCourier(courier)) {
    return null;
  }

  const name = typeof courier.Courier === 'string' ? courier.Courier.trim() : '';
  const rawTrack = typeof courier.Track === 'string' ? courier.Track.trim() : '';

  if (!name || !rawTrack) {
    return null;
  }

  let trackUrl = normalizeTrackUrl(rawTrack);
  let kind = getTrackingKind(trackUrl);

  if (isTirupathiCourier(courier)) {
    trackUrl = TIRUPATHI_RESOLVER_PATH;
    kind = 'resolver';
  } else if (isSkyNetCourier(courier)) {
    trackUrl = SKYNET_TRACKING_URL_TEMPLATE;
    kind = 'template';
  } else if (isDtdcCourier(courier)) {
    trackUrl = DTDC_TRACKING_URL_TEMPLATE;
    kind = 'template';
  }

  if (kind === 'unsupported') {
    return null;
  }

  return {
    id: `${courier.CourierId ?? name}-${trackUrl}`,
    courierId: String(courier.CourierId ?? ''),
    name,
    description: typeof courier.Description === 'string' ? courier.Description.trim() : '',
    kind,
    trackUrl,
    requiresAwb: kind === 'template' || kind === 'resolver',
    resolvedByFrontline: kind === 'resolver',
    awb: '',
  };
}

export function getOtherCourierEntries(
  couriers: CourierDocument[] | null | undefined
): OtherCourierEntry[] {
  if (!couriers) {
    return [];
  }

  const seen = new Set<string>();
  const entries: OtherCourierEntry[] = [];

  for (const courier of couriers) {
    const entry = toOtherCourierEntry(courier);

    if (!entry) {
      continue;
    }

    const key = `${entry.name.toLowerCase()}|${entry.trackUrl}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    entries.push(entry);
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * Builds the external tracking URL for an entry.
 *
 * Resolver entries are relative paths on the admin API, so the caller supplies
 * the admin API origin. Template entries substitute the entered AWB. Static
 * links are returned unchanged. Missing AWB or admin origin returns an empty
 * string so the UI can avoid opening a broken URL.
 */
export function buildOtherCourierTrackUrl(
  entry: Pick<OtherCourierEntry, 'kind' | 'trackUrl'>,
  awb: string,
  adminApiUrl?: string | null
): string {
  if (entry.kind === 'link') {
    return entry.trackUrl;
  }

  if (entry.kind === 'unsupported') {
    return '';
  }

  const value = awb.trim();

  if (!value) {
    return '';
  }

  const encoded = encodeURIComponent(value);
  const resolved = entry.trackUrl.split('<AWB>').join(encoded);

  if (entry.kind === 'resolver') {
    const origin = adminApiUrl?.trim().replace(/\/+$/, '') ?? '';

    if (!origin) {
      return '';
    }

    return resolved.startsWith('/') ? `${origin}${resolved}` : resolved;
  }

  return resolved;
}

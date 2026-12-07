/**
 * DTDC exposes a public tracking page that accepts the consignment number as
 * an `awb` query parameter. The legacy tracking host
 * (`tracking.dtdc.com/ctbs-tracking/...`) no longer resolves, so every DTDC
 * row is rewritten to the current public page.
 *
 * Courier rows store the courier's AWB in `referenceNumber`, which is why the
 * public booking response uses `link` mode for this courier.
 */
export const DTDC_TRACKING_URL_TEMPLATE =
  'https://www.dtdc.com/track-your-shipment/?awb=<AWB>';

export const DTDC_COURIER_NAME = 'DTDC';

/**
 * Legacy courier ids used by bookings whose courier document was removed from
 * the live directory. Keep this list in sync with the DTDC entries in the
 * data-migration courier list.
 */
export const DTDC_COURIER_IDS = new Set([1, 41, 42, 43, 44, 45, 155]);

const DTDC_HOSTS = ['dtdc.com', 'tracking.dtdc.com'];

type DtdcCourierLike = {
  CourierId?: number | string | null;
  Courier?: string | null;
  Track?: string | null;
};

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

/**
 * Detects DTDC courier rows by legacy id, by name, or by a DTDC tracking host.
 * The name check is intentional: it also catches live rows such as
 * "DTDC PTP 16.00" that use the current public URL.
 */
export function isDtdcCourier(courier: DtdcCourierLike | null | undefined): boolean {
  if (!courier) {
    return false;
  }

  const courierId = Number(courier.CourierId);

  if (Number.isFinite(courierId) && DTDC_COURIER_IDS.has(courierId)) {
    return true;
  }

  const name = typeof courier.Courier === 'string' ? courier.Courier : '';

  if (/\bdtdc\b/i.test(name)) {
    return true;
  }

  const track = typeof courier.Track === 'string' ? courier.Track.trim() : '';
  const host = getHostname(track);

  return !!host && DTDC_HOSTS.some(dtdcHost => host === dtdcHost || host.endsWith(`.${dtdcHost}`));
}

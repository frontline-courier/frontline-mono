/**
 * SkyNet Worldwide Express exposes a public tracking page that accepts the
 * AWB as an `awb` query parameter. The template is published by SkyNet's own
 * tracking page, so no server-side resolver is needed.
 *
 * Courier rows store the reference number (the courier's AWB) in
 * `referenceNumber`, which is why the public booking response uses `link`
 * mode for this courier.
 */
export const SKYNET_TRACKING_URL_TEMPLATE =
  'https://www.skynetww.com/in-en/tracking?awb=<AWB>';

const SKYNET_HOSTS = ['skynetworldwide.com', 'skynetindia.com', 'skynetww.com'];

type SkyNetCourierLike = {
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
 * Detects SkyNet courier rows even when the stored link still points at the
 * old SkyNet homepage. Rows named "SKYNET" that point at Skyex are left alone,
 * because those legacy rows use a different carrier.
 */
export function isSkyNetCourier(courier: SkyNetCourierLike | null | undefined): boolean {
  if (!courier) {
    return false;
  }

  const name = typeof courier.Courier === 'string' ? courier.Courier : '';
  const track = typeof courier.Track === 'string' ? courier.Track.trim() : '';
  const nameMatches = /\bsky\s*net\b/i.test(name);

  if (!track) {
    return nameMatches;
  }

  const host = getHostname(track);

  if (!host) {
    return nameMatches;
  }

  const hostMatches = SKYNET_HOSTS.some(
    skynetHost => host === skynetHost || host.endsWith(`.${skynetHost}`)
  );

  if (hostMatches) {
    return true;
  }

  // Legacy rows named "SKYNET" can point at Skyex or another carrier. Do not
  // rewrite links that clearly belong to a different host.
  return false;
}

# DTDC Tracking Integration

## Summary

DTDC publishes a public tracking page that accepts the consignment number as an
`awb` query parameter:

```
https://www.dtdc.com/track-your-shipment/?awb=<AWB>
```

The legacy template used by older booking rows,
`https://tracking.dtdc.com/ctbs-tracking/customerInterface.tr?...`, no longer
resolves because `tracking.dtdc.com` does not answer DNS. This integration
rewrites every DTDC row to the current public page and normalizes public
booking responses to `link` mode.

DTDC is the highest-volume non-Frontline courier in the retained booking export
(2022–2023), with about 1,800 bookings across `DTDC Normal`, `DTDC Priority`,
and `DTDC Express`. Many of those rows reference courier ids that were later
removed from the live courier directory, so their tracking link was empty.

This is the third non-Frontline courier integration, after
[Shree Tirupati](./shree-tirupati-tracking.md) and
[SkyNet](./skynet-tracking.md).

## Chosen approach: direct tracking URL template

**Flow**

1. A courier row is recognized as DTDC by legacy courier id, by name, or by a
   DTDC tracking host.
2. `/api/bookings/find` returns:
   - `courierTrack`: `https://www.dtdc.com/track-your-shipment/?awb=<AWB>`
   - `courierMode`: `link`
   - `courierName`: the courier document name, or `DTDC` when the courier
     document no longer exists.
3. The public tracking page replaces `<AWB>` with the booking's
   `referenceNumber` and opens the DTDC tracking page.
4. The Other Courier Tracking page shows DTDC with an AWB input that builds the
   same URL, and the offline fallback list includes DTDC.

`link` mode is intentional: for partner couriers, the courier's own AWB is
stored in `referenceNumber`, while `awbNumber` is Frontline's POD.

### Why not a resolver?

| Approach | Pros | Cons |
| --- | --- | --- |
| **Direct URL template (chosen)** | No server route, no cache, works from the browser, easy to verify | Depends on DTDC keeping the `awb` query parameter |
| Server-side resolver | Insulates the client from URL changes | Unnecessary network hop and cache for a public, parameterized page |
| Scraping the tracking page | Full control of the result UI | Fragile, slow, and duplicates DTDC's own page |

## Detection

`src/shared/dtdcTracking.ts` owns the detection and the URL template so the
admin app and the Angular client cannot drift.

A row is DTDC when:

- the courier id is one of the legacy DTDC ids (`1`, `41`, `42`, `43`, `44`,
  `45`, `155`),
- the name matches `\bDTDC\b`, or
- the stored `Track` host is `dtdc.com` or `tracking.dtdc.com`.

Rows named `Smartr` that point at `www.dtdc.in` are left unchanged. They belong
to a separate service and do not use the DTDC tracking page.

## Data model and UI integration

The public booking response (`/api/bookings/find`) now normalizes this courier:

- `courierTrack`: `https://www.dtdc.com/track-your-shipment/?awb=<AWB>`
- `courierMode`: `link`

Bookings whose courier document was deleted still resolve, because
`toPublicBooking` falls back to the booking's `courier` id when no courier
document is found. No database migration is required.

The Angular client adds DTDC to `src/client/src/app/utils/other-couriers.ts`:

- The DTDC override replaces dead legacy links with the current template.
- The offline fallback list includes DTDC next to Shree Tirupati and SkyNet.

## Testing

```bash
# Shared detection helper
./src/admin/node_modules/.bin/tsx --test src/shared/dtdcTracking.test.ts

# Admin resolver and public booking normalization
cd src/admin && ./node_modules/.bin/tsx --test tests/*.test.ts

# Client URL builder and page data model
cd src/client && ./node_modules/.bin/tsx --test src/app/utils/*.test.ts
```

The admin tests cover DTDC detection, the template override, and the legacy
booking fallback when the courier document is missing. The client tests cover
the template URL, AWB encoding, and the offline fallback entry.

## Verification

- `GET https://www.dtdc.com/track-your-shipment/?awb=1234567890` returns `200`
  and the DTDC tracking application loads. The number is a placeholder, not a
  real shipment.
- The old host `tracking.dtdc.com` does not resolve, which confirms that the
  previous template was dead.
- Validate the first real DTDC booking after deploy by checking that
  `/api/bookings/find?id=<reference>&track=2` returns `courierMode: "link"` and
  that the generated URL opens the DTDC result page.

## Deployment

Follow the existing tracking deployment flow in
[`shree-tirupati-tracking-deployment.md`](./shree-tirupati-tracking-deployment.md):

- Admin changes deploy with Vercel on merge to `main`.
- Client changes deploy to Firebase Hosting from `src/client`
  (`npm run build --configuration=production && firebase deploy --only hosting:frontline-client`).
- Smoke-test the new page, the nav link, the Shree Tirupati resolver, the
  SkyNet URL, and a DTDC booking on the preview before production.

## Limits and follow-ups

- If DTDC changes or removes the `awb` query parameter, replace this direct
  template with a resolver route under `/api/tracking/dtdc`.
- Legacy DTDC ids are handled in the response layer only. New bookings should
  use a live DTDC courier row so the courier directory stays consistent.
- The next unconnected courier by booking volume is `PROFESSIONAL Normal`
  (about 1,300 rows), followed by `Xpressbees - Normal`.

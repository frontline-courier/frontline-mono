# SkyNet Worldwide Express Tracking Integration

## Summary

SkyNet Worldwide Express publishes a public tracking page that accepts the AWB
as an `awb` query parameter:

```
https://www.skynetww.com/in-en/tracking?awb=<AWB>
```

The template is published by SkyNet's own tracking page, so this courier needs
no server-side resolver. The integration rewrites legacy SkyNet courier rows to
the template and normalizes public booking responses to `link` mode.

This is the second non-Frontline courier integration, after
[Shree Tirupati](./shree-tirupati-tracking.md). It was selected as the
highest-volume unconnected courier in the available MongoDB booking export
(2020–2023), tied with ST Courier. SkyNet was chosen because it supports a
direct AWB URL, while ST Courier requires a session-bound form replay.

## Chosen approach: direct tracking URL template

**Flow**

1. The courier row in MongoDB is recognized as SkyNet by name or by a legacy
   SkyNet host (`skynetworldwide.com`, `skynetindia.com`, `skynetww.com`).
2. `/api/bookings/find` returns:
   - `courierTrack`: `https://www.skynetww.com/in-en/tracking?awb=<AWB>`
   - `courierMode`: `link`
3. The public tracking page replaces `<AWB>` with the booking's
   `referenceNumber` and opens the SkyNet tracking page.
4. The Other Courier Tracking page shows SkyNet with an AWB input that builds
   the same URL.

`link` mode is intentional: for partner couriers, the courier's own AWB is
stored in `referenceNumber`, while `awbNumber` is Frontline's POD.

### Why not a resolver?

| Approach | Pros | Cons |
| --- | --- | --- |
| **Direct URL template (chosen)** | No server route, no cache, works from the browser, easy to verify | Depends on SkyNet keeping the `awb` query parameter |
| Server-side resolver | Insulates the client from URL changes | Unnecessary network hop and cache for a public, parameterized page |
| Scraping the tracking page | Full control of the result UI | Fragile, slow, and duplicates SkyNet's own page |

## Detection

`src/shared/skyNetTracking.ts` owns the detection and the URL template so the
admin app and the Angular client cannot drift.

A row is SkyNet when:

- the name matches `SkyNet` / `SKYNET`, or
- the stored `Track` host is a SkyNet host.

Rows named `SKYNET` that point at `skyexpressinternational.com` are left
unchanged. Those legacy rows belong to Skyex, not SkyNet.

## Data model and UI integration

The public booking response (`/api/bookings/find`) now normalizes this courier:

- `courierTrack`: `https://www.skynetww.com/in-en/tracking?awb=<AWB>`
- `courierMode`: `link`

No database migration is required. Existing rows keep their old homepage link
and are corrected in the response layer.

The Angular client adds:

- `src/client/src/app/utils/other-couriers.ts` — filters Frontline-owned
  couriers, applies the SkyNet and Shree Tirupati overrides, and builds tracking
  URLs.
- `src/client/src/app/pages/other-courier-tracking/` — the public
  "Other Courier Tracking" page.
- A route at `/other-courier-tracking`, linked from the main navigation, the
  footer, and the `/track` page.

The page loads the live courier directory from the admin API
(`GET /api/couriers`), so newly connected couriers appear without a client
deploy. If the directory is unavailable, it falls back to the core resolver
list (Shree Tirupati and SkyNet) and shows a retry action.

## Testing

```bash
# Shared detection helper
./src/admin/node_modules/.bin/tsx --test src/shared/skyNetTracking.test.ts

# Admin resolver and public booking normalization
cd src/admin && ./node_modules/.bin/tsx --test tests/*.test.ts

# Client URL builder and page data model
cd src/client && ./node_modules/.bin/tsx --test src/app/utils/*.test.ts
```

The admin tests cover the SkyNet template override, the safe handling of
legacy Skyex rows, and the existing Shree Tirupati resolver. The client tests
cover Frontline filtering, Shree Tirupati resolver URLs, SkyNet templates,
static links, missing AWBs, and duplicate rows.

## Verification

- `GET https://www.skynetww.com/in-en/tracking?awb=1234567890` returns `200`
  and the SkyNet tracking application loads. The number is a placeholder, not
  a real shipment.
- No known-good SkyNet AWB was available in the repository or the retained
  booking data. Validate the first real SkyNet booking after deploy by checking
  that `/api/bookings/find` returns `courierMode: "link"` and that the
  generated URL opens the SkyNet result page.

## Deployment

Follow the existing tracking deployment flow in
[`shree-tirupati-tracking-deployment.md`](./shree-tirupati-tracking-deployment.md):

- Admin changes deploy with Vercel on merge to `main`.
- Client changes deploy to Firebase Hosting from `src/client`
  (`npm run build --configuration=production && firebase deploy --only hosting:frontline-client`).
- Smoke-test the new page, the nav link, the Shree Tirupati resolver, and the
  SkyNet URL on the preview before production.

## Limits and follow-ups

- If SkyNet changes or removes the `awb` query parameter, replace this direct
  template with a resolver route under `/api/tracking/skynet`.
- The Other Courier Tracking page currently excludes configured links that use
  unsupported placeholders (for example `<AWM>`). Those rows need a data fix or
  a dedicated integration before they can be listed.
- The next unconnected courier after this integration was DTDC, which has since
  been connected in [`dtdc-tracking.md`](./dtdc-tracking.md). The next remaining
  unconnected courier by booking volume is `PROFESSIONAL Normal`, followed by
  `Xpressbees - Normal`.

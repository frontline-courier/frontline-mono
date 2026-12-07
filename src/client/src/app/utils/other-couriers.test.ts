import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildOtherCourierTrackUrl,
  FALLBACK_COURIERS,
  getOtherCourierEntries,
  isFrontlineCourier,
  isTirupathiCourier,
  normalizeTrackUrl,
  toOtherCourierEntry,
} from './other-couriers';

test('excludes Frontline-owned couriers from the other-courier list', () => {
  assert.equal(isFrontlineCourier({ CourierId: 5, Courier: 'FRONTLINE Normal' }), true);
  assert.equal(isFrontlineCourier({ CourierId: 314, Courier: 'FCC Normal Saver' }), true);
  assert.equal(isFrontlineCourier({ CourierId: 202, Courier: 'Canada Duty Free - Normal' }), true);
  assert.equal(isFrontlineCourier({ CourierId: 204, Courier: 'USA Duty Free - Normal' }), true);
  assert.equal(isFrontlineCourier({ CourierId: 2, Courier: 'FEDEX Express' }), false);
});

test('skips couriers with no tracking configuration', () => {
  assert.equal(toOtherCourierEntry({ CourierId: 340, Courier: 'DLY / XB / TCP', Track: '' }), null);
  assert.equal(toOtherCourierEntry({ CourierId: 5, Courier: 'FRONTLINE Normal', Track: '' }), null);
  assert.equal(toOtherCourierEntry(null), null);
});

test('normalizes missing URL schemes', () => {
  assert.equal(normalizeTrackUrl('www.gati.com'), 'https://www.gati.com');
  assert.equal(
    normalizeTrackUrl(' https://courier.example/track '),
    'https://courier.example/track'
  );
  assert.equal(
    normalizeTrackUrl('/api/tracking/shree-tirupati?awb=<AWB>'),
    '/api/tracking/shree-tirupati?awb=<AWB>'
  );
});

test('routes Shree Tirupati through the admin resolver', () => {
  const entry = toOtherCourierEntry({
    CourierId: 266,
    Courier: 'TCP - Normal Tirupathi',
    Track: 'http://www.shreetirupaticourier.net/Frm_DocTrack.aspx?docno=<AWB>',
    Mode: 4,
  });

  assert.ok(entry);
  assert.equal(entry?.kind, 'resolver');
  assert.equal(entry?.trackUrl, '/api/tracking/shree-tirupati?awb=<AWB>');
  assert.equal(entry?.requiresAwb, true);
  assert.equal(entry?.resolvedByFrontline, true);
  assert.equal(isTirupathiCourier({ Courier: 'SHREE TIRUPATHI Normal' }), true);

  const url = buildOtherCourierTrackUrl(entry!, '123456', 'https://next.frontlinecourier.com/');
  assert.equal(url, 'https://next.frontlinecourier.com/api/tracking/shree-tirupati?awb=123456');
});

test('routes SkyNet through its direct AWB tracking page', () => {
  const entry = toOtherCourierEntry({
    CourierId: 111,
    Courier: 'SkyNet Normal',
    Track: 'http://skynetindia.com/',
    Mode: null,
  });

  assert.ok(entry);
  assert.equal(entry?.kind, 'template');
  assert.equal(entry?.trackUrl, 'https://www.skynetww.com/in-en/tracking?awb=<AWB>');
  assert.equal(entry?.requiresAwb, true);

  const url = buildOtherCourierTrackUrl(entry!, ' S1234567890 ');
  assert.equal(url, 'https://www.skynetww.com/in-en/tracking?awb=S1234567890');
});

test('routes DTDC through the current public tracking page', () => {
  const entry = toOtherCourierEntry({
    CourierId: 1,
    Courier: 'DTDC Normal',
    Track: 'https://tracking.dtdc.com/ctbs-tracking/customerInterface.tr?cnNo=<AWB>',
    Mode: 2,
  });

  assert.ok(entry);
  assert.equal(entry?.kind, 'template');
  assert.equal(entry?.trackUrl, 'https://www.dtdc.com/track-your-shipment/?awb=<AWB>');
  assert.equal(entry?.requiresAwb, true);

  const url = buildOtherCourierTrackUrl(entry!, ' D123456789 ');
  assert.equal(url, 'https://www.dtdc.com/track-your-shipment/?awb=D123456789');
});

test('keeps legacy SKYNET rows that point at Skyex on their configured link', () => {
  const entry = toOtherCourierEntry({
    CourierId: 237,
    Courier: 'SKYNET Normal saver',
    Track: 'https://www.skyexpressinternational.com/Home/Tracking',
    Mode: 0,
  });

  assert.ok(entry);
  assert.equal(entry?.kind, 'link');
  assert.equal(entry?.trackUrl, 'https://www.skyexpressinternational.com/Home/Tracking');
});

test('leaves static links unchanged and requires no AWB', () => {
  const entry = toOtherCourierEntry({
    CourierId: 201,
    Courier: 'DP World',
    Track: 'https://www.logistics.dpworld.com/tracking/in/express',
  });

  assert.ok(entry);
  assert.equal(entry?.kind, 'link');
  assert.equal(entry?.requiresAwb, false);
  assert.equal(buildOtherCourierTrackUrl(entry!, ''), entry?.trackUrl);
});

test('requires an AWB for template entries and encodes it', () => {
  const entry = toOtherCourierEntry({
    CourierId: 2,
    Courier: 'FEDEX Express',
    Track: 'https://www.fedex.com/wtrk/track/?trknbr=<AWB>',
  });

  assert.ok(entry);
  assert.equal(buildOtherCourierTrackUrl(entry!, ''), '');
  assert.equal(
    buildOtherCourierTrackUrl(entry!, 'A&B 1'),
    'https://www.fedex.com/wtrk/track/?trknbr=A%26B%201'
  );
});

test('resolver entries need the admin API origin', () => {
  const entry = toOtherCourierEntry({
    CourierId: 266,
    Courier: 'TCP - Normal Tirupathi',
    Track: 'http://www.shreetirupaticourier.net/Frm_DocTrack.aspx?docno=<AWB>',
  });

  assert.ok(entry);
  assert.equal(buildOtherCourierTrackUrl(entry!, '123456'), '');
  assert.equal(buildOtherCourierTrackUrl(entry!, '123456', '   '), '');
});

test('excludes links with unsupported placeholders instead of rendering them', () => {
  assert.equal(
    toOtherCourierEntry({
      CourierId: 386,
      Courier: 'SMC - Normal',
      Track: 'https://shreemaruti.com/track-shipment/?consignment_no=<AWM>',
    }),
    null
  );
});

test('deduplicates repeated rows and sorts by courier name', () => {
  const entries = getOtherCourierEntries([
    { CourierId: 2, Courier: 'FEDEX Express', Track: 'https://www.fedex.com/track/<AWB>' },
    { CourierId: 20, Courier: 'FEDEX Express', Track: 'https://www.fedex.com/track/<AWB>' },
    { CourierId: 73, Courier: 'UPS Express', Track: 'https://www.ups.com/track?trackNums=<AWB>' },
  ]);

  assert.equal(entries.length, 2);
  assert.equal(entries[0].name, 'FEDEX Express');
  assert.equal(entries[1].name, 'UPS Express');
});

test('the outage fallback still provides the connected resolvers', () => {
  const entries = getOtherCourierEntries(FALLBACK_COURIERS);

  assert.equal(entries.length, 3);
  assert.equal(
    entries.some(entry => entry.kind === 'resolver'),
    true
  );
  assert.equal(
    entries.some(entry => entry.trackUrl === 'https://www.skynetww.com/in-en/tracking?awb=<AWB>'),
    true
  );
  assert.equal(
    entries.some(entry => entry.trackUrl === 'https://www.dtdc.com/track-your-shipment/?awb=<AWB>'),
    true
  );
});

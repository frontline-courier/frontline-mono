import assert from 'node:assert/strict';
import test from 'node:test';

import { DTDC_TRACKING_URL_TEMPLATE, isDtdcCourier } from './dtdcTracking.ts';

test('detects DTDC rows by name, legacy ids, and tracking hosts', () => {
  assert.equal(
    isDtdcCourier({ CourierId: 1, Courier: 'DTDC Normal', Track: '' }),
    true
  );
  assert.equal(
    isDtdcCourier({ CourierId: 44, Courier: 'DTDC PTP 16.00', Track: 'https://www.dtdc.com/' }),
    true
  );
  assert.equal(
    isDtdcCourier({
      CourierId: 999,
      Courier: 'Legacy courier',
      Track: 'https://tracking.dtdc.com/ctbs-tracking/customerInterface.tr?cnNo=123',
    }),
    true
  );
});

test('does not rewrite couriers that only share a DTDC-owned domain', () => {
  assert.equal(
    isDtdcCourier({ CourierId: 163, Courier: 'Smartr Normal', Track: 'www.dtdc.in' }),
    false
  );
  assert.equal(
    isDtdcCourier({ CourierId: 2, Courier: 'FEDEX Express', Track: 'https://www.fedex.com/' }),
    false
  );
  assert.equal(isDtdcCourier(null), false);
});

test('publishes the current direct tracking URL template', () => {
  assert.equal(
    DTDC_TRACKING_URL_TEMPLATE,
    'https://www.dtdc.com/track-your-shipment/?awb=<AWB>'
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';

import { isSkyNetCourier, SKYNET_TRACKING_URL_TEMPLATE } from './skyNetTracking.ts';

test('detects SkyNet rows by name and legacy SkyNet hosts', () => {
  assert.equal(
    isSkyNetCourier({ CourierId: 111, Courier: 'SkyNet Normal', Track: 'http://skynetindia.com/' }),
    true
  );
  assert.equal(
    isSkyNetCourier({
      CourierId: 75,
      Courier: 'SkyNet - Economy',
      Track: 'https://www.skynetworldwide.com/',
    }),
    true
  );
  assert.equal(
    isSkyNetCourier({ CourierId: 112, Courier: 'SkyNet Priority', Track: '' }),
    true
  );
});

test('does not rewrite legacy SKYNET rows that point at a different carrier', () => {
  assert.equal(
    isSkyNetCourier({
      CourierId: 237,
      Courier: 'SKYNET Normal saver',
      Track: 'https://www.skyexpressinternational.com/Home/Tracking',
    }),
    false
  );
  assert.equal(
    isSkyNetCourier({
      CourierId: 10,
      Courier: 'Network Express',
      Track: 'https://www.networkcourier.com.sg/3DWEBSITE/index.aspx',
    }),
    false
  );
  assert.equal(isSkyNetCourier(null), false);
});

test('publishes a direct tracking URL template for SkyNet', () => {
  assert.equal(
    SKYNET_TRACKING_URL_TEMPLATE,
    'https://www.skynetww.com/in-en/tracking?awb=<AWB>'
  );
});

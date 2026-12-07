import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PUBLIC_BOOKING_FIELDS,
  getCourierModeDisplay,
  getPublicCourierTracking,
  toPublicBooking,
} from '../helpers/publicBooking';

const fullBooking = () => ({
  _id: 'booking-id',
  awbNumber: 'AWB123',
  referenceNumber: 'REF123',
  bookedDate: '2026-05-23T10:00:00.000Z',
  origin: 'Chennai',
  destination: 'Delhi',
  doxType: 1,
  shipmentMode: 2,
  transportMode: 1,
  shipmentStatus: 'In Transit',
  receivedPerson: 'Receiver',
  receivedPersonRelation: 'Friend',
  deliveryOfficeAddress: 'Office',
  remarks: 'Handle with care',
  delivery: [{ statusId: 'In Transit', statusDate: '2026-05-24T10:00:00.000Z' }],
  courier: 7,
  // Sensitive/private fields that must never be exposed publicly:
  bookingAmount: 1000,
  dueAmount: 500,
  creditStatus: 'Pending - Partial',
  creditNotes: 'private note',
  paymentMode: 'Credit',
  internalRemarks: 'internal only',
  bookedBy: 'Admin',
  branch: 'FCC1',
  createdBy: 'admin@example.com',
  updatedBy: 'admin@example.com',
  additionalContacts: '9999999999',
  shipperName: 'Shipper',
  receiverName: 'Receiver Name',
});

test('returns only allowlisted public fields', () => {
  const publicBooking = toPublicBooking(fullBooking()) as Record<string, unknown>;

  for (const field of PUBLIC_BOOKING_FIELDS) {
    if (fullBooking()[field as keyof ReturnType<typeof fullBooking>] !== undefined) {
      assert.ok(field in publicBooking, `expected public response to include ${field}`);
    }
  }

  for (const privateField of [
    'bookingAmount',
    'dueAmount',
    'creditStatus',
    'creditNotes',
    'paymentMode',
    'internalRemarks',
    'bookedBy',
    'branch',
    'createdBy',
    'updatedBy',
    'additionalContacts',
    'shipperName',
    'receiverName',
    'courier',
  ]) {
    assert.ok(!(privateField in publicBooking), `did not expect ${privateField} in public response`);
  }
});

test('keeps the full delivery timeline', () => {
  const publicBooking = toPublicBooking(fullBooking()) as Record<string, unknown>;

  assert.deepEqual(publicBooking.delivery, fullBooking().delivery);
});

test('enriches with courier details without exposing the courier document', () => {
  const publicBooking = toPublicBooking(fullBooking(), {
    _id: 'courier-id',
    CourierId: 7,
    Courier: 'Test Courier',
    Track: 'https://courier.example/track/<AWB>',
    Mode: 2,
  }) as Record<string, unknown>;

  assert.equal(publicBooking.courierName, 'Test Courier');
  assert.equal(publicBooking.courierTrack, 'https://courier.example/track/<AWB>');
  assert.equal(publicBooking.courierMode, 'link');
  assert.ok(!('courier' in publicBooking), 'did not expect the courier document in the response');
});

test('returns null for a missing booking', () => {
  assert.equal(toPublicBooking(null), null);
  assert.equal(toPublicBooking(undefined), null);
});

test('maps courier modes consistently', () => {
  assert.equal(getCourierModeDisplay(2), 'link');
  assert.equal(getCourierModeDisplay(3), 'api');
  assert.equal(getCourierModeDisplay(4), 'resolver');
  assert.equal(getCourierModeDisplay(1), 'internal');
  assert.equal(getCourierModeDisplay('2'), 'link');
  assert.equal(getCourierModeDisplay(null), 'internal');
  assert.equal(getCourierModeDisplay(undefined), 'internal');
});

test('routes Shree Tirupati through the admin resolver even with the legacy link', () => {
  const tracking = getPublicCourierTracking({
    CourierId: 62,
    Courier: 'SHREE TIRUPATHI Normal',
    Track: 'http://www.shreetirupaticourier.net/Frm_DocTrack.aspx?docno=<AWB>',
    Mode: 2,
  });

  assert.equal(tracking.courierTrack, '/api/tracking/shree-tirupati?awb=<AWB>');
  assert.equal(tracking.courierMode, 'resolver');
});

test('keeps regular courier tracking configuration unchanged', () => {
  const tracking = getPublicCourierTracking({
    CourierId: 2,
    Courier: 'FEDEX Express',
    Track: 'https://www.fedex.com/wtrk/track/?trknbr=<AWB>',
    Mode: 2,
  });

  assert.equal(tracking.courierTrack, 'https://www.fedex.com/wtrk/track/?trknbr=<AWB>');
  assert.equal(tracking.courierMode, 'link');
});

test('routes DTDC through the current public tracking URL', () => {
  const tracking = getPublicCourierTracking({
    CourierId: 1,
    Courier: 'DTDC Normal',
    Track: 'https://tracking.dtdc.com/ctbs-tracking/customerInterface.tr?cnNo=<AWB>',
    Mode: 2,
  });

  assert.equal(
    tracking.courierTrack,
    'https://www.dtdc.com/track-your-shipment/?awb=<AWB>',
  );
  assert.equal(tracking.courierMode, 'link');
});

test('enriches a DTDC booking whose courier document is missing', () => {
  const publicBooking = toPublicBooking(
    { ...fullBooking(), courier: 1 },
    null,
  ) as Record<string, unknown>;

  assert.equal(publicBooking.courierName, 'DTDC');
  assert.equal(
    publicBooking.courierTrack,
    'https://www.dtdc.com/track-your-shipment/?awb=<AWB>',
  );
  assert.equal(publicBooking.courierMode, 'link');
});

test('enriches a Shree Tirupati booking with a resolver link', () => {
  const publicBooking = toPublicBooking(
    { ...fullBooking(), courier: 62 },
    {
      CourierId: 62,
      Courier: 'SHREE TIRUPATHI Normal',
      Track: 'http://www.shreetirupaticourier.net/Frm_DocTrack.aspx?docno=<AWB>',
      Mode: 2,
    },
  ) as Record<string, unknown>;

  assert.equal(publicBooking.courierTrack, '/api/tracking/shree-tirupati?awb=<AWB>');
  assert.equal(publicBooking.courierMode, 'resolver');
});

test('routes SkyNet through the direct tracking URL template', () => {
  const tracking = getPublicCourierTracking({
    CourierId: 111,
    Courier: 'SkyNet Normal',
    Track: 'http://skynetindia.com/',
    Mode: null,
  });

  assert.equal(
    tracking.courierTrack,
    'https://www.skynetww.com/in-en/tracking?awb=<AWB>',
  );
  assert.equal(tracking.courierMode, 'link');
});

test('enriches a SkyNet booking with the link-mode tracking template', () => {
  const publicBooking = toPublicBooking(
    { ...fullBooking(), courier: 111 },
    {
      CourierId: 111,
      Courier: 'SkyNet Normal',
      Track: 'http://skynetindia.com/',
      Mode: null,
    },
  ) as Record<string, unknown>;

  assert.equal(
    publicBooking.courierTrack,
    'https://www.skynetww.com/in-en/tracking?awb=<AWB>',
  );
  assert.equal(publicBooking.courierMode, 'link');
});

test('leaves legacy SKYNET rows that point at Skyex unchanged', () => {
  const tracking = getPublicCourierTracking({
    CourierId: 237,
    Courier: 'SKYNET Normal saver',
    Track: 'https://www.skyexpressinternational.com/Home/Tracking',
    Mode: 0,
  });

  assert.equal(tracking.courierTrack, 'https://www.skyexpressinternational.com/Home/Tracking');
  assert.equal(tracking.courierMode, 'internal');
});

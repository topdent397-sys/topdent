const test = require('node:test');
const assert = require('node:assert/strict');
const { formatNumber, mapboxLocationDetails } = require('../src/domain.cjs');

test('formats monetary and quantity values with Latin digits', () => {
  const formatted = formatNumber(296610.25);
  assert.equal(formatted, '296,610.25');
  assert.doesNotMatch(formatted, /[٠-٩۰-۹]/);
});

test('extracts Syrian province and neighborhood from Mapbox context', () => {
  const details = mapboxLocationDetails({
    place_name: 'حيّ المثال، حماة، سوريا',
    place_type: ['address'],
    context: [
      { id: 'neighborhood.42', text: 'حيّ المثال' },
      { id: 'place.21', text: 'حماة' },
      { id: 'region.7', text: 'حماة' },
      { id: 'country.1', text: 'سوريا' }
    ]
  }, 35.1318, 36.7578);

  assert.deepEqual(details, {
    address: 'حيّ المثال، حماة، سوريا',
    province: 'حماة',
    area: 'حيّ المثال'
  });
});

test('uses a place feature as the administrative fallback and preserves coordinates without geocoder context', () => {
  assert.deepEqual(mapboxLocationDetails({ place_type: ['place'], text: 'حمص' }, 34.7324, 36.7137), {
    address: '34.732400, 36.713700',
    province: 'حمص',
    area: null
  });
  assert.deepEqual(mapboxLocationDetails(null, 33.5138, 36.2765), {
    address: '33.513800, 36.276500',
    province: null,
    area: null
  });
});

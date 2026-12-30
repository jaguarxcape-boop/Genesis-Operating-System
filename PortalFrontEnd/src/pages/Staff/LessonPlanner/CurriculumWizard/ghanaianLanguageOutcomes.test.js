import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getOutcomeLanguageConfig,
  getOutcomePlaceholder,
  insertActionVerb,
} from './actionVerbs.js';
import { deduplicatePerformanceIndicators } from '../performanceIndicatorDedupe.js';
import { suggestPerformanceIndicatorFixClient } from './reviewErrorMapper.js';

test('getOutcomeLanguageConfig resolves Asante Twi, Akuapem Twi, and Fante with BGL chars', () => {
  const asante = getOutcomeLanguageConfig('Ghanaian Language', 'Asante Twi');
  assert.equal(asante.variant, 'Asante Twi');
  assert.deepEqual(asante.bglChars, ['ɛ', 'Ɛ', 'ɔ', 'Ɔ']);
  assert.ok(asante.verbGroups.length === 6);

  const akuapem = getOutcomeLanguageConfig('Ghanaian Language', 'Akuapem Twi');
  assert.equal(akuapem.starterFrame, 'Asuafo no betumi');

  const fante = getOutcomeLanguageConfig('Ghanaian Language', 'Fante');
  assert.equal(fante.starterFrame, 'Esuafo no botum');

  assert.equal(getOutcomeLanguageConfig('Science', 'Asante Twi'), null);
});

test('insertActionVerb preserves any dialect learner opening and inserts pure Twi verb', () => {
  const fresh = insertActionVerb('', 'akyerɛkyerɛ mu', {
    subject: 'Ghanaian Language',
    languageVariant: 'Asante Twi',
  });
  assert.equal(fresh.value, 'Asuafoɔ no bɛtumi akyerɛkyerɛ mu ');

  const keptTeacherOpening = insertActionVerb('Asuafo no betumi abɔ din nnwom ahorow', 'akyerɛkyerɛ mu', {
    subject: 'Ghanaian Language',
    languageVariant: 'Asante Twi',
  });
  assert.equal(keptTeacherOpening.value, 'Asuafo no betumi akyerɛkyerɛ mu nnwom ahorow');

  const english = insertActionVerb('', 'describe', { subject: 'Science' });
  assert.equal(english.value, 'Learners can describe ');
});

test('getOutcomePlaceholder returns localized placeholder for Ghanaian Language', () => {
  assert.match(getOutcomePlaceholder('Ghanaian Language', 'Asante Twi'), /Asuafo/);
  assert.equal(getOutcomePlaceholder('Mathematics', ''), 'Learners can...');
});

test('deduplicatePerformanceIndicators preserves distinct Twi indicators with BGL Unicode', () => {
  const first = 'Asuafo no betumi akyerɛ mfaso a mmofra da nnwom wɔ ma abofra no.';
  const second = 'Asuafo no betumi akyerɛ mfaso a mmofra da nnwom wɔ ma ɛna no.';
  const { indicators, removed } = deduplicatePerformanceIndicators([first, second]);
  assert.deepEqual(indicators, [first, second]);
  assert.equal(removed.length, 0);
});

test('suggestPerformanceIndicatorFixClient does not force Learners can onto Twi outcomes', () => {
  assert.equal(
    suggestPerformanceIndicatorFixClient(
      'Asuafo no betumi akyer3 mfaso a mmofra da nnwom wɔ ma abofra no.',
      { subject: 'Ghanaian Language', languageVariant: 'Asante Twi' },
    ),
    'Asuafo no betumi akyerɛ mfaso a mmofra da nnwom wɔ ma abofra no.',
  );
  assert.equal(
    suggestPerformanceIndicatorFixClient(
      'Asuafo no betumi ato mmofra da nnwom wɔ nnyigyei a ɛfata so.',
      { subject: 'Ghanaian Language', languageVariant: 'Asante Twi' },
    ),
    '',
  );
});

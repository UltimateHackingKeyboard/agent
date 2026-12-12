import { describe, it } from 'node:test';

import { KeyLanguage } from '../models/key-language.js';
import { getKeyidLabel } from './keyid-language-labels.js';

describe('getKeyidLabel', () => {
    it('shows US legends for punctuation abbreviations', ({ assert }) => {
        assert.equal(getKeyidLabel('semicolonAndColon', KeyLanguage.Us), '; :');
        assert.equal(getKeyidLabel(';', KeyLanguage.Us), ';');
        assert.equal(getKeyidLabel('1', KeyLanguage.Us), '1 !');
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.Us), 'ISO');
    });

    it('shows German legends for language-sensitive keys', ({ assert }) => {
        assert.equal(getKeyidLabel('semicolonAndColon', KeyLanguage.German), 'Ö');
        assert.equal(getKeyidLabel(';', KeyLanguage.German), 'Ö');
        assert.equal(getKeyidLabel('1', KeyLanguage.German), '1 !');
        assert.equal(getKeyidLabel('9', KeyLanguage.German), '9 )');
        assert.equal(getKeyidLabel('-', KeyLanguage.German), 'ß ?');
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.German), '< >');
    });

    it('shows uppercase legend for letters in every language', ({ assert }) => {
        assert.equal(getKeyidLabel('a', KeyLanguage.Us), 'A');
        assert.equal(getKeyidLabel('a', KeyLanguage.German), 'A');
        assert.equal(getKeyidLabel('z', KeyLanguage.German), 'Y');
        assert.equal(getKeyidLabel('y', KeyLanguage.German), 'Z');
    });

    it('applies UK and Nordic overrides', ({ assert }) => {
        assert.equal(getKeyidLabel('3', KeyLanguage.Uk), '3 £');
        assert.equal(getKeyidLabel('4', KeyLanguage.Nordic), '4 ¤');
        assert.equal(getKeyidLabel('semicolonAndColon', KeyLanguage.Nordic), 'Ö Ø');
    });

    it('falls back to the abbreviation for keys without a legend mapping', ({ assert }) => {
        assert.equal(getKeyidLabel('enter', KeyLanguage.German), 'enter');
        assert.equal(getKeyidLabel('f1', KeyLanguage.German), 'f1');
        assert.equal(getKeyidLabel('leftShift', KeyLanguage.German), 'leftShift');
        assert.equal(getKeyidLabel('leftModule.key1', KeyLanguage.German), 'leftModule.key1');
    });

    it('defaults to US when no language is given', ({ assert }) => {
        assert.equal(getKeyidLabel('semicolonAndColon'), '; :');
    });
});
import { describe, it } from 'node:test';

import { KeyLanguage } from '../models/key-language.js';
import { getKeyidLabel } from './keyid-language-labels.js';

describe('getKeyidLabel', () => {
    it('shows US legends for punctuation abbreviations', ({ assert }) => {
        assert.equal(getKeyidLabel('semicolonAndColon', KeyLanguage.Us), '; :');
        assert.equal(getKeyidLabel(';', KeyLanguage.Us), ';');
        assert.equal(getKeyidLabel('1', KeyLanguage.Us), '1 !');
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

    it('shows language-independent display labels for keys without a legend', ({ assert }) => {
        assert.equal(getKeyidLabel('enter', KeyLanguage.German), 'Enter');
        assert.equal(getKeyidLabel('f1', KeyLanguage.German), 'F1');
        assert.equal(getKeyidLabel('leftShift', KeyLanguage.German), 'Left Shift');
        assert.equal(getKeyidLabel('upArrow', KeyLanguage.Nordic), 'Up Arrow');
        assert.equal(getKeyidLabel('print', KeyLanguage.Us), 'Print Screen SysRq');
    });

    it('shows the ISO key legend for each language', ({ assert }) => {
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.Us), 'ISO |');
        // The UK keycap prints a broken bar (¦); the key still produces '|'.
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.Uk), '\\ ¦');
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.German), '< >');
        assert.equal(getKeyidLabel('isoKey', KeyLanguage.Nordic), '< >');
    });

    // Agent stores the hardware key id 14 for the key at the ANSI-backslash
    // position: several macro commands reject the '|' abbreviation on current
    // firmware. The label follows the physical key's legend: scancode 49 on
    // ANSI (US), 50 on ISO layouts.
    it('shows the ANSI-backslash position key legend for each language', ({ assert }) => {
        assert.equal(getKeyidLabel('14', KeyLanguage.Us), '\\ |');
        assert.equal(getKeyidLabel('14', KeyLanguage.Uk), '# ~');
        assert.equal(getKeyidLabel('14', KeyLanguage.German), "# '");
        assert.equal(getKeyidLabel('14', KeyLanguage.Nordic), "* '");
    });

    it('labels alias spellings with the canonical display label', ({ assert }) => {
        assert.equal(getKeyidLabel('leftControl', KeyLanguage.German), 'Left Ctrl');
        assert.equal(getKeyidLabel('rightControl', KeyLanguage.German), 'Right Ctrl');
        // '|' normalizes to the hardware key id 14, so both spellings label alike.
        assert.equal(getKeyidLabel('|', KeyLanguage.Us), '\\ |');
    });

    it('falls back to the abbreviation for keys without a display label or legend', ({ assert }) => {
        assert.equal(getKeyidLabel('leftModule.key1', KeyLanguage.German), 'leftModule.key1');
        assert.equal(getKeyidLabel('notAKey', KeyLanguage.Us), 'notAKey');
    });

    it('defaults to US when no language is given', ({ assert }) => {
        assert.equal(getKeyidLabel('semicolonAndColon'), '; :');
    });
});
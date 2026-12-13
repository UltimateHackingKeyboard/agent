import { describe, it } from 'node:test';

import { KeyLanguage } from '../../models/key-language.js';
import {
    formatScancodeDropdownText,
    getBasicScancodeTexts,
    getScancodesForKeyLanguage
} from './scancode-labels.js';

describe('scancode-labels', () => {
    it('returns US labels by default', ({ assert }) => {
        assert.deepStrictEqual(getBasicScancodeTexts(51), [';', ':']);
        assert.deepStrictEqual(getBasicScancodeTexts(28, KeyLanguage.Us), ['Y']);
    });

    it('applies German QWERTZ and umlaut overrides', ({ assert }) => {
        assert.deepStrictEqual(getBasicScancodeTexts(28, KeyLanguage.German), ['Z']);
        assert.deepStrictEqual(getBasicScancodeTexts(29, KeyLanguage.German), ['Y']);
        assert.deepStrictEqual(getBasicScancodeTexts(51, KeyLanguage.German), ['Ö']);
        assert.deepStrictEqual(getBasicScancodeTexts(52, KeyLanguage.German), ['Ä']);
        assert.deepStrictEqual(getBasicScancodeTexts(47, KeyLanguage.German), ['Ü']);
        assert.deepStrictEqual(getBasicScancodeTexts(45, KeyLanguage.German), ['ß', '?']);
    });

    it('applies UK punctuation overrides', ({ assert }) => {
        assert.deepStrictEqual(getBasicScancodeTexts(31, KeyLanguage.Uk), ['2', '"']);
        assert.deepStrictEqual(getBasicScancodeTexts(32, KeyLanguage.Uk), ['3', '£']);
        assert.deepStrictEqual(getBasicScancodeTexts(52, KeyLanguage.Uk), ['\'', '@']);
        assert.deepStrictEqual(getBasicScancodeTexts(50, KeyLanguage.Uk), ['#', '~']);
        // The UK keycap prints a broken bar (¦); the key still produces '|'.
        assert.deepStrictEqual(getBasicScancodeTexts(100, KeyLanguage.Uk), ['\\', '¦']);
    });

    it('applies Nordic letter and punctuation overrides', ({ assert }) => {
        assert.deepStrictEqual(getBasicScancodeTexts(47, KeyLanguage.Nordic), ['Å']);
        assert.deepStrictEqual(getBasicScancodeTexts(51, KeyLanguage.Nordic), ['Ö', 'Ø']);
        assert.deepStrictEqual(getBasicScancodeTexts(52, KeyLanguage.Nordic), ['Ä', 'Æ']);
        assert.deepStrictEqual(getBasicScancodeTexts(53, KeyLanguage.Nordic), ['§', '½']);
    });

    it('formats dropdown text without icon tokens', ({ assert }) => {
        assert.strictEqual(formatScancodeDropdownText(['Np 2', 'icon-kbd__mod--arrow-down']), 'Np 2');
        assert.strictEqual(formatScancodeDropdownText(['Ö', 'Ø']), 'Ö Ø');
    });

    it('localizes scancode dropdown groups for German', ({ assert }) => {
        const groups = getScancodesForKeyLanguage(KeyLanguage.German);
        const letterGroup = groups.find(group => group.text === 'Letter');
        const punctuationGroup = groups.find(group => group.text === 'Punctuation');

        // Letters are alphabetical by legend: QWERTZ swaps the Y/Z legends of
        // scancodes 28/29, and the umlaut keys join them as a tail.
        assert.deepStrictEqual(letterGroup?.children.map(child => child.id + '=' + child.text), [
            '4=A', '5=B', '6=C', '7=D', '8=E', '9=F', '10=G', '11=H', '12=I', '13=J',
            '14=K', '15=L', '16=M', '17=N', '18=O', '19=P', '20=Q', '21=R', '22=S', '23=T',
            '24=U', '25=V', '26=W', '27=X', '29=Y', '28=Z', '52=Ä', '51=Ö', '47=Ü'
        ]);
        assert.deepStrictEqual(punctuationGroup?.children.map(child => child.id), [
            '53', '45', '46', '48', '49', '50', '54', '55', '56', '100'
        ]);
    });

    it('moves the ISO keys from the Letter group into Punctuation for US', ({ assert }) => {
        const groups = getScancodesForKeyLanguage(KeyLanguage.Us);
        const letterGroup = groups.find(group => group.text === 'Letter');
        const punctuationGroup = groups.find(group => group.text === 'Punctuation');

        assert.deepStrictEqual(letterGroup?.children.map(child => child.id + '=' + child.text), [
            '4=A', '5=B', '6=C', '7=D', '8=E', '9=F', '10=G', '11=H', '12=I', '13=J',
            '14=K', '15=L', '16=M', '17=N', '18=O', '19=P', '20=Q', '21=R', '22=S', '23=T',
            '24=U', '25=V', '26=W', '27=X', '28=Y', '29=Z'
        ]);
        // The ISO variant of the backslash-position key sits next to the ANSI
        // one (49), and the extra ISO key closes the group. Grave leads the
        // group (US-physical order, matching the keyid dropdown), not its HID
        // scancode slot between ' and ,.
        assert.deepStrictEqual(
            punctuationGroup?.children
                .filter(child => child.id === '49' || child.id === '50' || child.id === '100')
                .map(child => child.id + '=' + child.text),
            ['49=\\ |', '50=ISO #', '100=ISO |']
        );
        assert.deepStrictEqual(punctuationGroup?.children.map(child => child.id), [
            '53', '45', '46', '47', '48', '49', '50', '51', '52', '54', '55', '56', '100'
        ]);
    });

    it('moves diacritic letter keys into the Letter group for Nordic', ({ assert }) => {
        const groups = getScancodesForKeyLanguage(KeyLanguage.Nordic);
        const letterGroup = groups.find(group => group.text === 'Letter');
        const punctuationGroup = groups.find(group => group.text === 'Punctuation');

        assert.deepStrictEqual(letterGroup?.children.slice(-3).map(child => child.text), ['Å', 'Ä Æ', 'Ö Ø']);
        assert.deepStrictEqual(punctuationGroup?.children.map(child => child.id), [
            '53', '45', '46', '48', '49', '50', '54', '55', '56', '100'
        ]);
    });

    it('labels the UK ISO key with the broken bar keycap legend', ({ assert }) => {
        const groups = getScancodesForKeyLanguage(KeyLanguage.Uk);
        const letterGroup = groups.find(group => group.text === 'Letter');
        const punctuationGroup = groups.find(group => group.text === 'Punctuation');

        assert.strictEqual(letterGroup?.children.length, 26);
        assert.deepStrictEqual(
            punctuationGroup?.children
                .filter(child => child.id === '49' || child.id === '100')
                .map(child => child.text),
            ['\\ |', '\\ ¦']
        );
    });

    it('keeps media labels unchanged for non-US languages', ({ assert }) => {
        const groups = getScancodesForKeyLanguage(KeyLanguage.Nordic);
        const mediaGroup = groups.find(group => group.text === 'Media');
        const mute = mediaGroup?.children.find(child => child.id === '127');

        assert.strictEqual(mute?.text, 'Mute');
    });
});

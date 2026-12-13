import { describe, it } from 'node:test';

import { KeyLanguage } from '../models/key-language.js';
import { getKeyidDropdownOptions, KeyidDropdownOption } from './keyid-dropdown-options.js';

function optionsForGroup(language: KeyLanguage, group: string): KeyidDropdownOption[] {
    return getKeyidDropdownOptions(language).filter(option => option.group === group);
}

function idsForGroup(language: KeyLanguage, group: string): string[] {
    return optionsForGroup(language, group).map(option => option.id);
}

describe('getKeyidDropdownOptions', () => {
    it('lists the groups in display order', ({ assert }) => {
        const groups = [...new Set(getKeyidDropdownOptions(KeyLanguage.Us).map(option => option.group))];
        assert.deepEqual(groups, [
            'Letter', 'Number', 'Punctuation', 'Whitespace',
            'Miscellaneous', 'Function', 'Navigation', 'Modifiers', 'Module keys',
        ]);
    });

    it('has 105 options in every language', ({ assert }) => {
        for (const language of [KeyLanguage.Us, KeyLanguage.Uk, KeyLanguage.German, KeyLanguage.Nordic]) {
            assert.equal(getKeyidDropdownOptions(language).length, 105);
        }
    });

    it('drops the single-character punctuation duplicates', ({ assert }) => {
        const ids = getKeyidDropdownOptions(KeyLanguage.Us).map(option => option.id);
        for (const duplicate of ["'", ',', '-', '.', '/', ';', '=', '`', '[', ']']) {
            assert.ok(!ids.includes(duplicate), `${duplicate} should not be an option`);
        }
    });

    it('sorts letters alphabetically by their displayed legend', ({ assert }) => {
        const usLetters = optionsForGroup(KeyLanguage.Us, 'Letter');
        assert.equal(usLetters.length, 26);
        assert.deepEqual(usLetters.map(option => option.text),
            ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
                'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z']);

        // German swaps the y and z keycaps, so the id order differs from the legend order
        const germanLetters = optionsForGroup(KeyLanguage.German, 'Letter');
        const lastTwo = germanLetters.slice(24, 26);
        assert.deepEqual(lastTwo.map(option => option.id), ['z', 'y']);
        assert.deepEqual(lastTwo.map(option => option.text), ['Y', 'Z']);
    });

    it('lists US punctuation in physical order ending with the ISO key', ({ assert }) => {
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Punctuation'), [
            'graveAccentAndTilde', 'minusAndUnderscore', 'equalAndPlus',
            'openingBracketAndOpeningBrace', 'closingBracketAndClosingBrace',
            // The ANSI-backslash position key is stored as its hardware key id:
            // several macro commands reject the '|' abbreviation on current
            // firmware (keyid_parser.c: {"|", 14}).
            '14',
            'semicolonAndColon', 'apostropheAndQuote',
            'commaAndLessThanSign', 'dotAndGreaterThanSign', 'slashAndQuestionMark', 'isoKey',
        ]);

        const usPunctuation = optionsForGroup(KeyLanguage.Us, 'Punctuation');
        assert.equal(usPunctuation.find(option => option.id === '14')?.text, '\\ |');
        assert.equal(
            optionsForGroup(KeyLanguage.German, 'Punctuation').find(option => option.id === '14')?.text,
            "# '");
    });

    it('moves the German letter keys from Punctuation to the end of Letter', ({ assert }) => {
        const germanLetters = optionsForGroup(KeyLanguage.German, 'Letter');
        assert.equal(germanLetters.length, 29);
        assert.deepEqual(germanLetters.slice(26).map(option => option.id),
            ['apostropheAndQuote', 'semicolonAndColon', 'openingBracketAndOpeningBrace']);
        assert.deepEqual(germanLetters.slice(26).map(option => option.text), ['Ä', 'Ö', 'Ü']);

        const punctuation = idsForGroup(KeyLanguage.German, 'Punctuation');
        assert.equal(punctuation.length, 9);
        for (const moved of ['apostropheAndQuote', 'semicolonAndColon', 'openingBracketAndOpeningBrace']) {
            assert.ok(!punctuation.includes(moved), `${moved} should have left Punctuation`);
        }

        const germanPunctuation = optionsForGroup(KeyLanguage.German, 'Punctuation');
        assert.equal(germanPunctuation.find(option => option.id === 'minusAndUnderscore')?.text, 'ß ?');
        assert.equal(germanPunctuation.find(option => option.id === 'isoKey')?.text, '< >');
    });

    it('moves the Nordic letter keys from Punctuation to the end of Letter', ({ assert }) => {
        const nordicLetters = optionsForGroup(KeyLanguage.Nordic, 'Letter');
        assert.equal(nordicLetters.length, 29);
        assert.deepEqual(nordicLetters.slice(26).map(option => option.id),
            ['openingBracketAndOpeningBrace', 'apostropheAndQuote', 'semicolonAndColon']);
        assert.deepEqual(nordicLetters.slice(26).map(option => option.text), ['Å', 'Ä Æ', 'Ö Ø']);

        assert.equal(idsForGroup(KeyLanguage.Nordic, 'Punctuation').length, 9);
    });

    it('groups the remaining keys', ({ assert }) => {
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Whitespace'), ['enter', 'leftSpace', 'rightSpace', 'tab']);
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Miscellaneous'),
            ['escape', 'backspace', 'capsLock', 'scrollLock', 'print', 'pause']);
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Function'),
            ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12']);
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Navigation'), [
            'upArrow', 'downArrow', 'leftArrow', 'rightArrow',
            'previous', 'next', 'home', 'end', 'pageUp', 'pageDown', 'insert', 'delete',
        ]);
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Modifiers'), [
            'leftAlt', 'leftCtrl', 'leftFn', 'leftFn2', 'leftMod', 'leftMouse', 'leftShift', 'leftSuper',
            'rightAlt', 'rightCtrl', 'rightFn', 'rightFn2', 'rightMod', 'rightShift', 'rightSuper',
        ]);
        assert.deepEqual(idsForGroup(KeyLanguage.Us, 'Module keys'), [
            'leftModule.key1', 'leftModule.key2', 'leftModule.key3',
            'leftModule.leftButton', 'leftModule.middleButton', 'leftModule.rightButton',
            'rightModule.leftButton', 'rightModule.rightButton',
        ]);
    });

    it('labels modifier, function, and navigation keys human-readably', ({ assert }) => {
        const labels = (group: string): string[] =>
            optionsForGroup(KeyLanguage.Us, group).map(option => option.text);
        assert.equal(labels('Whitespace')[0], 'Enter');
        assert.equal(labels('Miscellaneous')[0], 'Escape');
        assert.equal(labels('Function')[0], 'F1');
        assert.equal(labels('Navigation')[0], 'Up Arrow');
        assert.equal(labels('Modifiers')[0], 'Left Alt');
        assert.equal(labels('Module keys')[0], 'leftModule.key1');
    });
});
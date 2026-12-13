import { describe, it } from 'node:test';

import SCANCODES from '../config-serializer/config-items/scancodes.js';
import { KeyModifiers } from '../config-serializer/config-items/key-modifiers.js';
import {
    deserializeScancodePart,
    getScancodeOptionCharacterString,
    getScancodeOptionFirmwareString,
    isModmaskOnlyShortcut,
    MODMASK_LETTER_BY_MODIFIER,
    parseModmask,
    splitShortcut,
} from './scancode-shortcut-conversion.js';

interface OptionIdentity {
    id: string;
    code: number;
    type: string;
    text: string;
}

function collectOptions(): OptionIdentity[] {
    const options: OptionIdentity[] = [];
    for (const group of SCANCODES) {
        for (const child of group.children) {
            options.push({
                id: child.id,
                code: child.additional?.scancode ?? Number.parseInt(child.id, 10),
                type: child.additional?.type ?? 'basic',
                text: child.text,
            });
        }
    }

    return options;
}

describe('getScancodeOptionFirmwareString', () => {
    it('serializes letters as lowercase characters', ({ assert }) => {
        const options = collectOptions();
        const a = options.find(option => option.id === '4');
        const z = options.find(option => option.id === '29');

        assert.strictEqual(getScancodeOptionFirmwareString(a), 'a');
        assert.strictEqual(getScancodeOptionFirmwareString(z), 'z');
    });

    it('serializes letters as characters, uppercased when shifted', ({ assert }) => {
        assert.strictEqual(getScancodeOptionCharacterString({ id: '4', code: 4, type: 'basic' }), 'a');
        assert.strictEqual(getScancodeOptionCharacterString({ id: '29', code: 29, type: 'basic' }), 'z');
        assert.strictEqual(getScancodeOptionCharacterString({ id: '4', code: 4, type: 'basic', shift: true }), 'A');
        assert.strictEqual(getScancodeOptionCharacterString({ id: '29', code: 29, type: 'basic', shift: true }), 'Z');
        // Non-letter options return null so callers use the abbreviation form
        assert.strictEqual(getScancodeOptionCharacterString({ id: '40', code: 40, type: 'basic' }), null);
    });

    it('serializes numbers and punctuation as their unshifted character', ({ assert }) => {
        const options = collectOptions();

        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '39')), '0');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '30')), '1');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '45')), '-');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '49')), '\\');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '50')), 'nonUsHashmarkAndTilde');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '100')), 'nonUsBackslashAndPipe');
    });

    it('serializes named keys to their SCANCODE_ABBREV', ({ assert }) => {
        const options = collectOptions();

        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '40')), 'enter');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '41')), 'escape');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '44')), 'space');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '70')), 'printScreen');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '75')), 'pageUp');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '80')), 'leftArrow');
    });

    it('serializes the Menu option to application because its id is 101', ({ assert }) => {
        const options = collectOptions();
        const menu = options.find(option => option.id === '101');

        // The pop-up's Menu option has HID code 101, which is the firmware's
        // APPLICATION key; the firmware's 'menu' abbreviation is code 118.
        assert.strictEqual(getScancodeOptionFirmwareString(menu), 'application');
    });

    it('serializes numpad, function, international, media and system options', ({ assert }) => {
        const options = collectOptions();

        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '58')), 'f1');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '115')), 'f24');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '88')), 'keypadEnter');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '98')), 'keypad0AndInsert');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '99')), 'keypadDotAndDelete');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '235')), 'international1');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '245')), 'lang2');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '127')), 'mediaVolumeMute');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '133')), 'mediaPlayPause');
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '139')), 'systemPowerDown');
    });

    it('returns null for media options without a firmware abbreviation', ({ assert }) => {
        const options = collectOptions();

        // Play (176), Pause (177), Eject (184), History Back/Forward (548/549),
        // brightness (111/112) and app launchers (394/402) have no SCANCODE_ABBREV.
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '134')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '135')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '137')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '145')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '146')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '147')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '148')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '143')), null);
        assert.strictEqual(getScancodeOptionFirmwareString(options.find(option => option.id === '144')), null);
    });
});

describe('deserializeScancodePart', () => {
    it('deserializes canonical firmware strings', ({ assert }) => {
        const options = collectOptions();

        assert.deepStrictEqual(deserializeScancodePart('enter', options), { optionId: '40', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('escape', options), { optionId: '41', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('a', options), { optionId: '4', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('z', options), { optionId: '29', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('0', options), { optionId: '39', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('mediaVolumeUp', options), { optionId: '128', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('systemSleep', options), { optionId: '140', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('application', options), { optionId: '101', shift: false });
    });

    it('deserializes legacy pop-up labels case-insensitively', ({ assert }) => {
        const options = collectOptions();

        // Earlier Agent versions stored the pop-up text verbatim
        assert.deepStrictEqual(deserializeScancodePart('Enter', options), { optionId: '40', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('A', options), { optionId: '4', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('Z', options), { optionId: '29', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('0 )', options), { optionId: '39', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('- _', options), { optionId: '45', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('Print Screen SysRq', options), { optionId: '70', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('Left Arrow', options), { optionId: '80', shift: false });
    });

    it('treats shifted characters as base option plus Shift', ({ assert }) => {
        const options = collectOptions();

        assert.deepStrictEqual(deserializeScancodePart('!', options), { optionId: '30', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('@', options), { optionId: '31', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('~', options), { optionId: '53', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('?', options), { optionId: '56', shift: true });
        assert.deepStrictEqual(deserializeScancodePart('_', options), { optionId: '45', shift: true });
    });

    it('returns empty option id for unrecognized values', ({ assert }) => {
        const options = collectOptions();

        assert.deepStrictEqual(deserializeScancodePart('', options), { optionId: '', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('unknownKey', options), { optionId: '', shift: false });
        assert.deepStrictEqual(deserializeScancodePart('€', options), { optionId: '', shift: false });
    });
});

describe('splitShortcut', () => {
    it('splits the MODMASK-SCANCODE dash form at the first dash', ({ assert }) => {
        assert.deepStrictEqual(splitShortcut('LS-x'), { modmask: 'LS', scancodePart: 'x' });
        assert.deepStrictEqual(splitShortcut('LSLC-enter'), { modmask: 'LSLC', scancodePart: 'enter' });
    });

    it('recognizes dashless MODMASK-only shortcuts', ({ assert }) => {
        assert.deepStrictEqual(splitShortcut('LA'), { modmask: 'LA', scancodePart: '' });
        assert.deepStrictEqual(splitShortcut('LSLC'), { modmask: 'LSLC', scancodePart: '' });
        assert.deepStrictEqual(splitShortcut('RS'), { modmask: 'RS', scancodePart: '' });
    });

    it('treats other dashless values as scancode parts', ({ assert }) => {
        assert.deepStrictEqual(splitShortcut('enter'), { modmask: '', scancodePart: 'enter' });
        // legacy shifted character: must not be mistaken for a MODMASK
        assert.deepStrictEqual(splitShortcut('A'), { modmask: '', scancodePart: 'A' });
        assert.deepStrictEqual(splitShortcut('x'), { modmask: '', scancodePart: 'x' });
    });

    it('does not treat malformed modmasks as MODMASK-only', ({ assert }) => {
        // A token needs a hand prefix and a modifier letter; 'L' alone and
        // 'LLS' are not canonical MODMASK forms.
        assert.deepStrictEqual(splitShortcut('L'), { modmask: '', scancodePart: 'L' });
        assert.deepStrictEqual(splitShortcut('LLS'), { modmask: '', scancodePart: 'LLS' });
        assert.deepStrictEqual(splitShortcut(''), { modmask: '', scancodePart: '' });
    });

    it('round-trips a modifier-only macro argument', ({ assert }) => {
        const options = collectOptions();
        const { modmask, scancodePart } = splitShortcut('LSLC');

        assert.deepStrictEqual([...parseModmask(modmask)], [KeyModifiers.leftShift, KeyModifiers.leftCtrl]);
        assert.deepStrictEqual(deserializeScancodePart(scancodePart, options), { optionId: '', shift: false });
    });
});

describe('isModmaskOnlyShortcut', () => {
    it('accepts canonical hand-prefixed token sequences', ({ assert }) => {
        assert.strictEqual(isModmaskOnlyShortcut('LA'), true);
        assert.strictEqual(isModmaskOnlyShortcut('LSLC'), true);
        assert.strictEqual(isModmaskOnlyShortcut('RSRG'), true);
    });

    it('rejects bare letters, lowercase and mixed values', ({ assert }) => {
        // bare uppercase letters are legacy shifted characters ('A' = Shift+A)
        assert.strictEqual(isModmaskOnlyShortcut('A'), false);
        assert.strictEqual(isModmaskOnlyShortcut('S'), false);
        assert.strictEqual(isModmaskOnlyShortcut('la'), false);
        assert.strictEqual(isModmaskOnlyShortcut('enter'), false);
        assert.strictEqual(isModmaskOnlyShortcut('LS-x'), false);
    });
});

describe('MODMASK_LETTER_BY_MODIFIER', () => {
    it('covers all eight modifiers with canonical two-character tokens', ({ assert }) => {
        assert.deepStrictEqual(Object.keys(MODMASK_LETTER_BY_MODIFIER).length, 8);
        assert.strictEqual(MODMASK_LETTER_BY_MODIFIER[KeyModifiers.leftShift], 'LS');
        assert.strictEqual(MODMASK_LETTER_BY_MODIFIER[KeyModifiers.leftCtrl], 'LC');
        assert.strictEqual(MODMASK_LETTER_BY_MODIFIER[KeyModifiers.rightShift], 'RS');
        assert.strictEqual(MODMASK_LETTER_BY_MODIFIER[KeyModifiers.rightCtrl], 'RC');
    });
});

describe('parseModmask', () => {
    it('parses the canonical two-character tokens', ({ assert }) => {
        assert.deepStrictEqual([...parseModmask('LSLC')], [KeyModifiers.leftShift, KeyModifiers.leftCtrl]);
        assert.deepStrictEqual([...parseModmask('LSRC')], [KeyModifiers.leftShift, KeyModifiers.rightCtrl]);
        assert.deepStrictEqual([...parseModmask('RS')], [KeyModifiers.rightShift]);
        assert.deepStrictEqual([...parseModmask('LC')], [KeyModifiers.leftCtrl]);
    });

    it('parses the shorthand single-letter form as left-hand modifiers', ({ assert }) => {
        assert.deepStrictEqual([...parseModmask('SC')], [KeyModifiers.leftShift, KeyModifiers.leftCtrl]);
        assert.deepStrictEqual([...parseModmask('S')], [KeyModifiers.leftShift]);
    });

    it('returns an empty set for an empty or modifier-less string', ({ assert }) => {
        assert.strictEqual(parseModmask('').size, 0);
    });

    it('ignores mod-type and sub-action prefixes', ({ assert }) => {
        // 's' (sticky), 'i' (input), 'o' (output), 'p'/'r'/'t' sub-actions are
        // not modeled by the pop-up's modifier buttons.
        assert.deepStrictEqual([...parseModmask('sLS')], [KeyModifiers.leftShift]);
        assert.deepStrictEqual([...parseModmask('LSp')], [KeyModifiers.leftShift]);
    });
});
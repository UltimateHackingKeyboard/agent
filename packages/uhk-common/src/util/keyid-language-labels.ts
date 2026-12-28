import { KeyLanguage } from '../models/key-language.js';
import { getCanonicalKeyidAbbreviation } from './macro-arg-value-abbreviations.js';
import {
    getBasicScancodeTexts,
    formatScancodeDropdownText,
} from '../config-serializer/config-items/scancode-labels.js';

/**
 * Keyid abbreviations are named after US physical key positions, so the stored
 * value is language-stable. Only the dropdown label changes with the Key
 * language setting. Letters and digits are derived from the scancode legend
 * tables; the remaining language-sensitive keys are listed explicitly.
 */

/** Keyid abbreviation → US HID scancode of the physical key it names. */
const KEYID_SCANCODE_BY_ABBREVIATION: Readonly<Record<string, number>> = {
    a: 4,
    b: 5,
    c: 6,
    d: 7,
    e: 8,
    f: 9,
    g: 10,
    h: 11,
    i: 12,
    j: 13,
    k: 14,
    l: 15,
    m: 16,
    n: 17,
    o: 18,
    p: 19,
    q: 20,
    r: 21,
    s: 22,
    t: 23,
    u: 24,
    v: 25,
    w: 26,
    x: 27,
    y: 28,
    z: 29,
    '0': 39,
    '1': 30,
    '2': 31,
    '3': 32,
    '4': 33,
    '5': 34,
    '6': 35,
    '7': 36,
    '8': 37,
    '9': 38,
    '-': 45,
    '=': 46,
    '[': 47,
    ']': 48,
    ';': 51,
    '\'': 52,
    '`': 53,
    ',': 54,
    '.': 55,
    '/': 56,
    apostropheAndQuote: 52,
    isoKey: 100,
    semicolonAndColon: 51,
    slashAndQuestionMark: 56,
    minusAndUnderscore: 45,
    equalAndPlus: 46,
    openingBracketAndOpeningBrace: 47,
    closingBracketAndClosingBrace: 48,
    commaAndLessThanSign: 54,
    dotAndGreaterThanSign: 55,
    graveAccentAndTilde: 53,
};

/**
 * Abbreviations whose US legend differs from the keycap wording used in the
 * scancode dropdown (e.g. the single-character abbreviations show the symbol
 * alone, while the scancode table shows both legends).
 */
const KEYID_US_LABEL_BY_ABBREVIATION: Readonly<Record<string, string>> = {
    '-': '-',
    '=': '=',
    '[': '[',
    ']': ']',
    ';': ';',
    '\'': '\'',
    '`': '`',
    ',': ',',
    '.': '.',
    '/': '/',
    // The scancode table's US wording for the ISO key ('ISO key |') is longer
    // than the scancode dropdown's ('ISO |'); align the keyid label with it.
    isoKey: 'ISO |',
};

/**
 * Human-readable labels for keys that carry no US keycap legend of their own
 * (editing, navigation, function, and modifier keys). Unlike the legend-derived
 * labels, these are language-independent.
 */
const KEYID_DISPLAY_LABEL_BY_ABBREVIATION: Readonly<Record<string, string>> = {
    backspace: 'Backspace',
    capsLock: 'Caps Lock',
    enter: 'Enter',
    escape: 'Escape',
    tab: 'Tab',
    print: 'Print Screen SysRq',
    scrollLock: 'Scroll Lock',
    pause: 'Pause',
    insert: 'Insert',
    delete: 'Delete',
    home: 'Home',
    pageUp: 'Page Up',
    end: 'End',
    pageDown: 'Page Down',
    previous: 'Previous',
    next: 'Next',
    upArrow: 'Up Arrow',
    downArrow: 'Down Arrow',
    leftArrow: 'Left Arrow',
    rightArrow: 'Right Arrow',
    f1: 'F1',
    f2: 'F2',
    f3: 'F3',
    f4: 'F4',
    f5: 'F5',
    f6: 'F6',
    f7: 'F7',
    f8: 'F8',
    f9: 'F9',
    f10: 'F10',
    f11: 'F11',
    f12: 'F12',
    leftAlt: 'Left Alt',
    leftCtrl: 'Left Ctrl',
    leftFn: 'Left Fn',
    leftFn2: 'Left Fn2',
    leftMod: 'Left Mod',
    leftMouse: 'Left Mouse',
    leftShift: 'Left Shift',
    leftSpace: 'Left Space',
    leftSuper: 'Left Super',
    rightAlt: 'Right Alt',
    rightCtrl: 'Right Ctrl',
    rightFn: 'Right Fn',
    rightFn2: 'Right Fn2',
    rightMod: 'Right Mod',
    rightShift: 'Right Shift',
    rightSpace: 'Right Space',
    rightSuper: 'Right Super',
};

/**
 * Scancode of the physical key a keyid abbreviation names. The hardware key id
 * 14 names the key at the ANSI-backslash position, which sends scancode 49
 * ('\\ |') on ANSI (US) hardware and scancode 50 ('# ~', '# '', '* '') on ISO
 * layouts. Agent stores the raw key id because several macro commands reject
 * the '|' abbreviation on current firmware (keyid_parser.c: {"|", 14}); a
 * future 'backslashAndPipe' firmware release may replace it.
 */
function getAbbreviationScancode(abbrev: string, language: KeyLanguage): number | undefined {
    if (abbrev === '14') {
        return language === KeyLanguage.Us ? 49 : 50;
    }
    return KEYID_SCANCODE_BY_ABBREVIATION[abbrev];
}

/**
 * Returns the keyid dropdown label for the given language. Keys without a
 * keycap legend get their language-independent display label; the remaining
 * labels follow the keycap legends (unshifted + shifted, letters uppercase)
 * of the physical key the abbreviation names. Unknown abbreviations fall back
 * to themselves.
 */
export function getKeyidLabel(abbrev: string, language: KeyLanguage = KeyLanguage.Us): string {
    const canonicalAbbrev = getCanonicalKeyidAbbreviation(abbrev);
    const displayLabel = KEYID_DISPLAY_LABEL_BY_ABBREVIATION[canonicalAbbrev];
    if (displayLabel) {
        return displayLabel;
    }

    const scancode = getAbbreviationScancode(canonicalAbbrev, language);
    if (scancode == null) {
        return canonicalAbbrev;
    }

    const texts = getBasicScancodeTexts(scancode, language);
    if (!texts) {
        return canonicalAbbrev;
    }

    if (language === KeyLanguage.Us) {
        return KEYID_US_LABEL_BY_ABBREVIATION[canonicalAbbrev] ?? formatScancodeDropdownText(texts);
    }

    // Letters show only the uppercase legend on keycaps.
    if (/^[a-z]$/.test(canonicalAbbrev)) {
        return texts[0].toUpperCase();
    }

    return formatScancodeDropdownText(texts);
}
import { KeyLanguage } from '../models/key-language.js';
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
    isoKey: 'ISO',
};

/**
 * Returns the keyid dropdown label for the given language. The label follows
 * the keycap legends (unshifted + shifted, letters uppercase) of the physical
 * key the abbreviation names. Unknown abbreviations fall back to themselves.
 */
export function getKeyidLabel(abbrev: string, language: KeyLanguage = KeyLanguage.Us): string {
    const scancode = KEYID_SCANCODE_BY_ABBREVIATION[abbrev];
    if (scancode == null) {
        return abbrev;
    }

    const texts = getBasicScancodeTexts(scancode, language);
    if (!texts) {
        return abbrev;
    }

    if (language === KeyLanguage.Us) {
        return KEYID_US_LABEL_BY_ABBREVIATION[abbrev] ?? formatScancodeDropdownText(texts);
    }

    // Letters show only the uppercase legend on keycaps.
    if (/^[a-z]$/.test(abbrev)) {
        return texts[0].toUpperCase();
    }

    return formatScancodeDropdownText(texts);
}
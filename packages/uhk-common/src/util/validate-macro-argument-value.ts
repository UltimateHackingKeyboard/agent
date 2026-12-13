import { KEYID_ABBREVIATIONS, SCANCODE_ABBREVIATIONS } from './macro-arg-value-abbreviations.js';
import { isModmaskOnlyShortcut, FIRMWARE_SHORTCUT_CHARACTERS } from './scancode-shortcut-conversion.js';

/**
 * MODMASK letters from the reference manual grammar:
 *   MODMASK = [MODMASK]+ | [L|R]{S|C|A|G} | {p|r|h|t} | {s|i|o}
 * L/R select the hand; S/C/A/G are shift/ctrl/alt/gui; s/i/o are sticky/input/output
 * composition modes; p/r/h/t are press/release/hold/tap sub-actions.
 */
const MODMASK_LETTERS = new Set(['L', 'R', 'S', 'C', 'A', 'G', 'p', 'r', 'h', 't', 's', 'i', 'o']);

/**
 * Validates a macro argument value against the declared macroArg type.
 *
 * The rules mirror what the firmware accepts when it consumes the value
 * (right/src/macros/vars.c) and the grammar in the firmware's
 * doc-dev/reference-manual.md:
 * - int: non-negative integer (the firmware consumes digits only)
 * - float: digits with an optional fractional part
 * - bool: 'true' or 'false' only
 * - keyid: a KEYID_ABBREV abbreviation or an integer
 * - scancode/moddedscancode/shortcut: a shortcut string (MODMASK-SCANCODE,
 *   SCANCODE abbreviation, or a single en-US character)
 * - string/any: anything is allowed
 */
export function validateMacroArgumentValue(value: string, type: string): boolean {
    switch (type) {
        case 'int':
            return /^\d+$/.test(value);
        case 'float':
            // The firmware accepts '1.' too: digits before the dot are required,
            // digits after it are optional.
            return /^\d+(\.\d*)?$/.test(value);
        case 'bool':
            return value === 'true' || value === 'false';
        case 'keyid':
            return KEYID_ABBREVIATIONS.has(value) || /^\d+$/.test(value);
        case 'scancode':
        case 'moddedscancode':
        case 'shortcut':
            return isValidShortcut(value);
        default:
            // 'string', 'any', and unknown types accept anything
            return true;
    }
}

/**
 * Checks a shortcut string per the reference manual grammar:
 *   SHORTCUT = MODMASK-SCANCODE | SCANCODE | MODMASK
 *   SCANCODE = <en-US character> | SCANCODE_ABBREV
 */
export function isValidShortcut(value: string): boolean {
    if (!value) {
        return false;
    }

    const dashIndex = value.indexOf('-');
    if (dashIndex === -1) {
        // SHORTCUT = SCANCODE | MODMASK: a bare scancode or a modifier-only
        // modmask (e.g. 'LA' for holding Left Alt). Bare uppercase letters are
        // not MODMASKs, so legacy shifted characters ('A' = Shift+A) stay
        // scancode interpretations.
        return isValidScancode(value) || isModmaskOnlyShortcut(value);
    }

    // MODMASK-SCANCODE: the part before '-' must be valid modmask letters
    const modmask = value.slice(0, dashIndex);
    const scancode = value.slice(dashIndex + 1);

    return modmask.length > 0
        && [...modmask].every(char => MODMASK_LETTERS.has(char))
        && isValidScancode(scancode);
}

function isValidScancode(value: string): boolean {
    // The firmware's parseAbbrev() accepts a single character only when it is
    // one CharacterToScancode() recognizes (lowercase); anything longer must
    // be a SCANCODE_ABBREV member. Uppercase letters are accepted as shifted
    // characters too: the firmware expands 'A' to scancode A + LeftShift.
    return (value.length === 1
                && (FIRMWARE_SHORTCUT_CHARACTERS.has(value) || /^[A-Z]$/.test(value)))
        || SCANCODE_ABBREVIATIONS.has(value);
}
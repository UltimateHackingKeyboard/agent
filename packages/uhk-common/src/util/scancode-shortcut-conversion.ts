import { KeyModifiers } from '../config-serializer/config-items/key-modifiers.js';

/**
 * Conversion between the scancode pop-up's dropdown options and the SHORTCUT
 * strings the firmware accepts in macro arguments.
 *
 * The firmware grammar (doc-dev/reference-manual.md) defines SCANCODE as
 * <en-US character> | SCANCODE_ABBREV, where the character form is en-US and
 * lowercase (letters are 'a'-'z', 'Escape' must be spelled 'escape'), while
 * the pop-up shows labels like 'A', 'Enter' or '0 )'. This module provides the
 * mapping in both directions.
 *
 * Serialization is keyed by the dropdown option id (unique), because some
 * options' effective HID codes collide with other options' codes (e.g. the
 * brightness options use codes 111/112, which are F21/F22). Deserialization
 * resolves firmware strings to HID codes and then to the first option with
 * that code.
 */

export interface ScancodeOptionIdentity {
    /** Dropdown option id (unique per option). */
    id: string;
    /** Effective HID scancode code (additional.scancode ?? parseInt(id)). */
    code: number;
    /** Option type ('basic', 'media' or 'system'). */
    type: string;
    /** Whether the Shift modifier is checked (letters serialize as A-Z). */
    shift?: boolean;
}

export interface DeserializedShortcutScancode {
    /** Dropdown option id to select, or '' when no option matches. */
    optionId: string;
    /**
     * True when the stored character is the shifted variant (e.g. 'A' or '!'),
     * which the firmware expands to the base scancode plus LeftShift.
     */
    shift: boolean;
}

/**
 * Characters the firmware's CharacterToScancode() accepts, mapped to their
 * base HID scancode. Ported from right/src/macros/shortcut_parser.c.
 */
const CHARACTER_TO_SCANCODE: Readonly<Record<string, number>> = {
    'a': 0x04, 'b': 0x05, 'c': 0x06, 'd': 0x07, 'e': 0x08, 'f': 0x09, 'g': 0x0A,
    'h': 0x0B, 'i': 0x0C, 'j': 0x0D, 'k': 0x0E, 'l': 0x0F, 'm': 0x10, 'n': 0x11,
    'o': 0x12, 'p': 0x13, 'q': 0x14, 'r': 0x15, 's': 0x16, 't': 0x17, 'u': 0x18,
    'v': 0x19, 'w': 0x1A, 'x': 0x1B, 'y': 0x1C, 'z': 0x1D,
    '1': 0x1E, '2': 0x1F, '3': 0x20, '4': 0x21, '5': 0x22, '6': 0x23, '7': 0x24,
    '8': 0x25, '9': 0x26, '0': 0x27,
    '!': 0x1E, '@': 0x1F, '#': 0x20, '$': 0x21, '%': 0x22, '^': 0x23, '&': 0x24,
    '*': 0x25, '(': 0x26, ')': 0x27,
    '`': 0x35, '~': 0x35,
    '[': 0x2F, '{': 0x2F,
    ']': 0x30, '}': 0x30,
    ';': 0x33, ':': 0x33,
    '\'': 0x34, '"': 0x34,
    '+': 0x2E, '=': 0x2E,
    '\\': 0x31, '|': 0x31,
    '.': 0x37, '>': 0x37,
    ',': 0x36, '<': 0x36,
    '/': 0x38, '?': 0x38,
    '-': 0x2D, '_': 0x2D,
    '\n': 0x28,
    ' ': 0x2C,
};

/**
 * Characters the firmware's CharacterToShift() treats as shifted, meaning the
 * firmware applies LeftShift on top of the base scancode. Uppercase letters
 * are handled separately (see deserializeScancodePart).
 */
const SHIFT_CHARACTERS: ReadonlySet<string> = new Set([
    ')', '!', '@', '#', '$', '%', '^', '&', '*', '(', '~', '{', '}', ':', '"',
    '+', '|', '>', '<', '?', '_',
]);

/**
 * Dropdown option id → canonical firmware string for serialization. Only
 * options that have a firmware representation are listed; media options
 * without a SCANCODE_ABBREV (Play, Pause, Eject, History, brightness, app
 * launchers) are intentionally absent.
 */
const FIRMWARE_STRING_BY_OPTION_ID: Record<string, string> = {
    // Letters: the firmware character form is lowercase
    '4': 'a', '5': 'b', '6': 'c', '7': 'd', '8': 'e', '9': 'f', '10': 'g',
    '11': 'h', '12': 'i', '13': 'j', '14': 'k', '15': 'l', '16': 'm',
    '17': 'n', '18': 'o', '19': 'p', '20': 'q', '21': 'r', '22': 's',
    '23': 't', '24': 'u', '25': 'v', '26': 'w', '27': 'x', '28': 'y', '29': 'z',
    // Numbers: unshifted character form
    '30': '1', '31': '2', '32': '3', '33': '4', '34': '5', '35': '6',
    '36': '7', '37': '8', '38': '9', '39': '0',
    // Punctuation: unshifted character form
    '45': '-', '46': '=', '47': '[', '48': ']', '49': '\\',
    '50': 'nonUsHashmarkAndTilde', '51': ';', '52': '\'', '53': '`',
    '54': ',', '55': '.', '56': '/', '100': 'nonUsBackslashAndPipe',
    // Whitespace and misc keys use their SCANCODE_ABBREV
    '40': 'enter', '41': 'escape', '42': 'backspace', '43': 'tab', '44': 'space',
    '57': 'capsLock', '70': 'printScreen', '71': 'scrollLock', '72': 'pause',
    '73': 'insert', '74': 'home', '75': 'pageUp', '76': 'delete',
    '77': 'end', '78': 'pageDown',
    // NOTE: the pop-up's Menu option has id 101, which is the firmware's
    // APPLICATION key; the firmware's 'menu' abbreviation is scancode 118.
    // We map to 'application' so the stored value matches what the key sends.
    '101': 'application',
    // Arrows
    '79': 'rightArrow', '80': 'leftArrow', '81': 'downArrow', '82': 'upArrow',
    // Numpad
    '83': 'numLock', '84': 'keypadSlash', '85': 'keypadAsterisk',
    '86': 'keypadMinus', '87': 'keypadPlus', '88': 'keypadEnter',
    '89': 'keypad1AndEnd', '90': 'keypad2AndDownArrow', '91': 'keypad3AndPageDown',
    '92': 'keypad4AndLeftArrow', '93': 'keypad5', '94': 'keypad6AndRightArrow',
    '95': 'keypad7AndHome', '96': 'keypad8AndUpArrow', '97': 'keypad9AndPageUp',
    '98': 'keypad0AndInsert', '99': 'keypadDotAndDelete',
    // International
    '235': 'international1', '236': 'international2', '237': 'international3',
    '238': 'international4', '239': 'international5', '244': 'lang1', '245': 'lang2',
    // Media options that have a firmware abbreviation
    '130': 'mediaNext', '131': 'mediaPrevious', '136': 'mediaStop',
    '133': 'mediaPlayPause', '127': 'mediaVolumeMute', '128': 'mediaVolumeUp',
    '129': 'mediaVolumeDown',
    // System options
    '139': 'systemPowerDown', '140': 'systemSleep', '141': 'systemWakeUp',
};

// Function keys are generated to keep the table and its reverse in sync.
// F1-F12 are option ids 58-69; F13-F24 are option ids 104-115.
for (let i = 1; i <= 12; i++) {
    FIRMWARE_STRING_BY_OPTION_ID[String(57 + i)] = `f${i}`;
}

for (let i = 1; i <= 12; i++) {
    FIRMWARE_STRING_BY_OPTION_ID[String(103 + i)] = `f${12 + i}`;
}

/**
 * Option id → effective HID scancode code, for the deserialization reverse
 * map. Basic options use their id as the code; media/system options override
 * it through `additional.scancode` in scancodes.ts.
 */
const OPTION_ID_TO_CODE: Readonly<Record<string, number>> = {
    '127': 226, '128': 233, '129': 234, '130': 181, '131': 182, '133': 205,
    '136': 183, '139': 129, '140': 130, '141': 131,
    '235': 135, '236': 136, '237': 137, '238': 138, '239': 139,
    '244': 144, '245': 145,
};

/**
 * Canonical firmware string → HID scancode code, for deserialization.
 * Built from the serialization table so the two directions cannot drift.
 */
const CODE_BY_FIRMWARE_STRING: Readonly<Map<string, number>> = buildReverse();

function buildReverse(): Map<string, number> {
    const reverse = new Map<string, number>();
    for (const [optionId, firmwareString] of Object.entries(FIRMWARE_STRING_BY_OPTION_ID)) {
        const code = OPTION_ID_TO_CODE[optionId] ?? Number.parseInt(optionId, 10);
        reverse.set(firmwareString, code);
    }

    return reverse;
}

/**
 * Serializes a dropdown option to the firmware string for a scancode-type
 * macro argument. Returns null when the option has no firmware representation
 * (media options without a SCANCODE_ABBREV).
 */
export function getScancodeOptionFirmwareString(option: ScancodeOptionIdentity): string | null {
    return FIRMWARE_STRING_BY_OPTION_ID[option.id] ?? null;
}

/**
 * Serializes a letter dropdown option to the character form the firmware
 * accepts: lowercase when unshifted, uppercase when shifted (the firmware
 * expands 'A' to scancode A + LeftShift). Returns null for non-letter options
 * so callers fall back to the modmask-abbreviation form.
 */
export function getScancodeOptionCharacterString(option: ScancodeOptionIdentity): string | null {
    const letterIndex = Number.parseInt(option.id, 10) - 4;
    if (letterIndex < 0 || letterIndex > 25) {
        return null;
    }

    const letter = String.fromCharCode('a'.charCodeAt(0) + letterIndex);
    return option.shift ? letter.toUpperCase() : letter;
}

/**
 * The single characters the firmware accepts in the SCANCODE production,
 * ported from CharacterToScancode(). Used for shortcut validation.
 */
export const FIRMWARE_SHORTCUT_CHARACTERS: ReadonlySet<string> = new Set(Object.keys(CHARACTER_TO_SCANCODE));

/**
 * Deserializes the scancode part of a shortcut string to a dropdown option id.
 *
 * Accepts canonical firmware strings ('enter', 'a', 'escape') and legacy
 * values written by earlier Agent versions: pop-up labels ('Enter', 'A',
 * '0 )', 'Print Screen SysRq'), uppercase letters, and shifted characters
 * ('!', 'A'). Shifted characters resolve to the base option and report
 * shift = true so the caller can check the Shift modifier.
 */
export function deserializeScancodePart(scancodePart: string, options: ReadonlyArray<{ id: string; code: number; type: string; text: string }>): DeserializedShortcutScancode {
    if (!scancodePart) {
        return { optionId: '', shift: false };
    }

    // 1. Canonical firmware string
    const code = CODE_BY_FIRMWARE_STRING.get(scancodePart);
    if (code !== undefined) {
        return { optionId: findOptionIdByCode(options, code), shift: false };
    }

    // 2. Shifted character: the firmware expands it to base scancode + LeftShift.
    //    Uppercase letters are shifted too (CharacterToShift returns true for 'A'-'Z').
    if (scancodePart.length === 1) {
        if (SHIFT_CHARACTERS.has(scancodePart)) {
            const charCode = CHARACTER_TO_SCANCODE[scancodePart.toLowerCase()];
            return { optionId: findOptionIdByCode(options, charCode), shift: true };
        }

        if (scancodePart >= 'A' && scancodePart <= 'Z') {
            return { optionId: findOptionIdByCode(options, 0x04 + scancodePart.charCodeAt(0) - 0x41), shift: true };
        }

        // 3. Unshifted single character the firmware accepts
        const charCode = CHARACTER_TO_SCANCODE[scancodePart];
        if (charCode !== undefined) {
            return { optionId: findOptionIdByCode(options, charCode), shift: false };
        }
    }

    // 4. Legacy pop-up label or label-like value: match by option text,
    //    tolerating case differences ('Enter' vs 'enter').
    const normalized = scancodePart.toLowerCase();
    const labelMatch = options.find(option => option.text.toLowerCase() === normalized);
    if (labelMatch) {
        return { optionId: labelMatch.id, shift: false };
    }

    return { optionId: '', shift: false };
}

/**
 * Matches a dashless MODMASK-only shortcut: one or more canonical
 * two-character [L|R]{S|C|A|G} tokens, e.g. 'LA' or 'LSLC'. This is the form
 * Agent serializes for modifier-only macro arguments (see
 * MODMASK_LETTER_BY_MODIFIER). Bare modifier letters without a hand prefix are
 * deliberately not matched, so legacy shifted-character values ('A' =
 * Shift+A) keep their scancode interpretation, mirroring the firmware's parse
 * order (SCANCODE before MODMASK).
 */
const MODMASK_ONLY_PATTERN = /^(?:[LR][SCAG])+$/;

/**
 * True when the value is a dashless MODMASK-only shortcut per the reference
 * manual grammar (SHORTCUT = MODMASK-SCANCODE | SCANCODE | MODMASK), e.g. 'LA'
 * for holding Left Alt without a scancode.
 */
export function isModmaskOnlyShortcut(value: string): boolean {
    return MODMASK_ONLY_PATTERN.test(value);
}

export interface ShortcutParts {
    /** Modmask letters before the first dash; '' when the value has no modmask. */
    modmask: string;
    /** Scancode part after the dash, or the whole dashless value when it is not a MODMASK. */
    scancodePart: string;
}

/**
 * Splits a SHORTCUT string into its modmask and scancode parts for
 * deserialization. Dashless MODMASK-only values ('LA', 'LSLC') put the whole
 * value into modmask; every other dashless value is treated as a scancode
 * part.
 */
export function splitShortcut(value: string): ShortcutParts {
    const dashIndex = value.indexOf('-');
    if (dashIndex !== -1) {
        return {
            modmask: value.slice(0, dashIndex),
            scancodePart: value.slice(dashIndex + 1),
        };
    }

    if (isModmaskOnlyShortcut(value)) {
        return { modmask: value, scancodePart: '' };
    }

    return { modmask: '', scancodePart: value };
}

/**
 * MODMASK tokens for the modifier buttons, per the reference manual grammar
 * (MODMASK = [MODMASK]+ | [L|R]{S|C|A|G}). Each modifier is the canonical
 * two-character token ([L|R] hand prefix + modifier letter), so LeftShift is
 * 'LS' and RightCtrl is 'RC'. Kept here so serialization and deserialization
 * share one table.
 */
export const MODMASK_LETTER_BY_MODIFIER: Readonly<Record<number, string>> = {
    [KeyModifiers.leftShift]: 'LS',
    [KeyModifiers.leftCtrl]: 'LC',
    [KeyModifiers.leftAlt]: 'LA',
    [KeyModifiers.leftGui]: 'LG',
    [KeyModifiers.rightShift]: 'RS',
    [KeyModifiers.rightCtrl]: 'RC',
    [KeyModifiers.rightAlt]: 'RA',
    [KeyModifiers.rightGui]: 'RG',
};

function findOptionIdByCode(options: ReadonlyArray<{ id: string; code: number; type: string; text: string }>, code: number): string {
    return options.find(option => option.code === code)?.id ?? '';
}

/**
 * Parses a MODMASK string into the set of checked modifier values, mirroring
 * the firmware's parseMods() state machine (right/src/macros/shortcut_parser.c).
 *
 * 'L'/'R' set the hand for the next modifier letter; 'S'/'C'/'A'/'G' apply that
 * modifier and reset the hand to left. This accepts both the canonical
 * two-character tokens ('LSLC') and the shorthand single-letter form ('SC'),
 * as well as the sticky/input/output ('s'/'i'/'o') and sub-action ('p'/'r'/'t')
 * prefixes, which are ignored here because the pop-up only models the eight
 * Shift/Ctrl/Alt/Gui modifiers.
 */
export function parseModmask(modmask: string): Set<number> {
    const modifiers = new Set<number>();
    let left = true;

    for (const char of modmask) {
        switch (char) {
            case 'L':
                left = true;
                break;
            case 'R':
                left = false;
                break;
            case 'S':
                modifiers.add(left ? KeyModifiers.leftShift : KeyModifiers.rightShift);
                left = true;
                break;
            case 'C':
                modifiers.add(left ? KeyModifiers.leftCtrl : KeyModifiers.rightCtrl);
                left = true;
                break;
            case 'A':
                modifiers.add(left ? KeyModifiers.leftAlt : KeyModifiers.rightAlt);
                left = true;
                break;
            case 'W':
            case 'G':
                modifiers.add(left ? KeyModifiers.leftGui : KeyModifiers.rightGui);
                left = true;
                break;
            default:
                // 's'/'i'/'o' (mod type) and 'p'/'r'/'t' (sub-action) are not
                // modeled by the pop-up's modifier buttons; ignore them.
                break;
        }
    }

    return modifiers;
}
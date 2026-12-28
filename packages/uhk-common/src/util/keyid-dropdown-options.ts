import { KeyLanguage } from '../models/key-language.js';
import { getKeyidLabel } from './keyid-language-labels.js';

/**
 * Grouped and ordered keyid dropdown options for the macro-argument pop-up.
 *
 * The order follows how users recognize keys — by their keycap legends — not
 * the firmware grammar's listing order. Stored values stay the firmware keyid
 * abbreviations (language-stable); only the labels and the Letter/Punctuation
 * placement of the language's letter keys follow the Key language setting.
 */

export interface KeyidDropdownOption {
    group: string;
    id: string;
    text: string;
}

const LETTER_ABBREVIATIONS: readonly string[] = [
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
    'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
];

const NUMBER_ABBREVIATIONS: readonly string[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * US keyboard physical position, left to right, top row first; the ISO key goes last.
 *
 * Invariant: this sequence equals the scancode dropdown's Punctuation order
 * (scancodes.ts / getScancodesForKeyLanguage) minus the single scancode that has
 * no native key on the current language's hardware. Scancodes 49 ('\\ |') and
 * 50 ('# ~'-family) are the ANSI/ISO pair of the row-end key (hardware key id 14):
 * on US the key produces 49, so 'ISO #' (50) is the excess entry; on
 * UK/German/Nordic the key produces 50, so '\\ |' (49) is. Keep both lists
 * aligned when reordering either one.
 */
const PUNCTUATION_ABBREVIATIONS: readonly string[] = [
    'graveAccentAndTilde',
    'minusAndUnderscore',
    'equalAndPlus',
    'openingBracketAndOpeningBrace',
    'closingBracketAndClosingBrace',
    // Hardware key id of the key at the ANSI-backslash position ('\\ |' on US,
    // '# ~' on UK, ...). keyid_parser.c maps '|' to key id 14, but several
    // macro commands reject that abbreviation on current firmware, so the raw
    // id is the only portable stored value; a future 'backslashAndPipe'
    // firmware release may replace it.
    '14',
    'semicolonAndColon',
    'apostropheAndQuote',
    'commaAndLessThanSign',
    'dotAndGreaterThanSign',
    'slashAndQuestionMark',
    'isoKey',
];

const WHITESPACE_ABBREVIATIONS: readonly string[] = ['enter', 'leftSpace', 'rightSpace', 'tab'];

const MISCELLANEOUS_ABBREVIATIONS: readonly string[] = [
    'escape', 'backspace', 'capsLock', 'scrollLock', 'print', 'pause',
];

const FUNCTION_ABBREVIATIONS: readonly string[] = [
    'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
];

const NAVIGATION_ABBREVIATIONS: readonly string[] = [
    'upArrow', 'downArrow', 'leftArrow', 'rightArrow',
    'previous', 'next',
    'home', 'end', 'pageUp', 'pageDown',
    'insert', 'delete',
];

/** Left side first, alphabetical within each side. The space keys are in the Whitespace group. */
const MODIFIER_ABBREVIATIONS: readonly string[] = [
    'leftAlt', 'leftCtrl', 'leftFn', 'leftFn2', 'leftMod', 'leftMouse', 'leftShift', 'leftSuper',
    'rightAlt', 'rightCtrl', 'rightFn', 'rightFn2', 'rightMod', 'rightShift', 'rightSuper',
];

/** Left module first, alphabetical within each prefix. */
const MODULE_KEY_ABBREVIATIONS: readonly string[] = [
    'leftModule.key1', 'leftModule.key2', 'leftModule.key3',
    'leftModule.leftButton', 'leftModule.middleButton', 'leftModule.rightButton',
    'rightModule.leftButton', 'rightModule.rightButton',
];

/**
 * Punctuation keys whose keycap legend is a letter in German and Nordic. In
 * those languages they join the Letter group (appended at the end, in the
 * listed order) and leave the Punctuation group.
 */
const LETTER_KEY_ABBREVIATIONS_BY_LANGUAGE: Readonly<Partial<Record<KeyLanguage, readonly string[]>>> = {
    // Ä ('), Ö (;), Ü ([)
    [KeyLanguage.German]: ['apostropheAndQuote', 'semicolonAndColon', 'openingBracketAndOpeningBrace'],
    // Å ([), Ä Æ ('), Ö Ø (;)
    [KeyLanguage.Nordic]: ['openingBracketAndOpeningBrace', 'apostropheAndQuote', 'semicolonAndColon'],
};

/**
 * Builds the grouped, ordered keyid dropdown options for the given language.
 * Letters are sorted alphabetically by their displayed legend (so the list
 * reads naturally in every language); the other groups keep a fixed order.
 */
export function getKeyidDropdownOptions(keyLanguage: KeyLanguage = KeyLanguage.Us): KeyidDropdownOption[] {
    const letterKeys = LETTER_KEY_ABBREVIATIONS_BY_LANGUAGE[keyLanguage] ?? [];
    const letterKeySet = new Set(letterKeys);

    const letters = [...LETTER_ABBREVIATIONS].sort(
        (a, b) => getKeyidLabel(a, keyLanguage).localeCompare(getKeyidLabel(b, keyLanguage))
    );

    const options: KeyidDropdownOption[] = [];

    const addGroup = (group: string, abbreviations: readonly string[]): void => {
        for (const abbrev of abbreviations) {
            options.push({ group, id: abbrev, text: getKeyidLabel(abbrev, keyLanguage) });
        }
    };

    addGroup('Letter', [...letters, ...letterKeys]);
    addGroup('Number', NUMBER_ABBREVIATIONS);
    addGroup('Punctuation', PUNCTUATION_ABBREVIATIONS.filter(abbrev => !letterKeySet.has(abbrev)));
    addGroup('Whitespace', WHITESPACE_ABBREVIATIONS);
    addGroup('Miscellaneous', MISCELLANEOUS_ABBREVIATIONS);
    addGroup('Function', FUNCTION_ABBREVIATIONS);
    addGroup('Navigation', NAVIGATION_ABBREVIATIONS);
    addGroup('Modifiers', MODIFIER_ABBREVIATIONS);
    addGroup('Module keys', MODULE_KEY_ABBREVIATIONS);

    return options;
}
import { describe, it } from 'node:test';

import { validateMacroArgumentValue } from './validate-macro-argument-value.js';

describe('validateMacroArgumentValue', () => {
    it('accepts non-negative integers for int', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('0', 'int'), true);
        assert.strictEqual(validateMacroArgumentValue('42', 'int'), true);
        assert.strictEqual(validateMacroArgumentValue('-1', 'int'), false);
        assert.strictEqual(validateMacroArgumentValue('42+3', 'int'), false);
        assert.strictEqual(validateMacroArgumentValue('3.5', 'int'), false);
        assert.strictEqual(validateMacroArgumentValue('', 'int'), false);
    });

    it('accepts decimal numbers for float', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('3.14', 'float'), true);
        assert.strictEqual(validateMacroArgumentValue('42', 'float'), true);
        assert.strictEqual(validateMacroArgumentValue('.5', 'float'), false);
        assert.strictEqual(validateMacroArgumentValue('-1.5', 'float'), false);
        assert.strictEqual(validateMacroArgumentValue('abc', 'float'), false);
    });

    it('accepts only true/false for bool', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('true', 'bool'), true);
        assert.strictEqual(validateMacroArgumentValue('false', 'bool'), true);
        assert.strictEqual(validateMacroArgumentValue('1', 'bool'), false);
        assert.strictEqual(validateMacroArgumentValue('0', 'bool'), false);
        assert.strictEqual(validateMacroArgumentValue('True', 'bool'), false);
        assert.strictEqual(validateMacroArgumentValue('trueish', 'bool'), false);
    });

    it('accepts key id abbreviations and integers for keyid', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('a', 'keyid'), true);
        assert.strictEqual(validateMacroArgumentValue('leftModule.key1', 'keyid'), true);
        assert.strictEqual(validateMacroArgumentValue('42', 'keyid'), true);
        // 'enter' is not a KEYID_ABBREV, but the firmware falls back to consuming
        // it as an integer, which fails; so it must be reported invalid.
        assert.strictEqual(validateMacroArgumentValue('volumeUp', 'keyid'), false);
        assert.strictEqual(validateMacroArgumentValue('', 'keyid'), false);
    });

    it('accepts shortcut strings for scancode types', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('a', 'scancode'), true);
        assert.strictEqual(validateMacroArgumentValue('enter', 'scancode'), true);
        assert.strictEqual(validateMacroArgumentValue('LS-x', 'scancode'), true);
        assert.strictEqual(validateMacroArgumentValue('LC-c', 'moddedscancode'), true);
        assert.strictEqual(validateMacroArgumentValue('CS-u 1 f 9', 'shortcut'), false);
        assert.strictEqual(validateMacroArgumentValue('-', 'scancode'), false);
        assert.strictEqual(validateMacroArgumentValue('LS-', 'scancode'), false);
        assert.strictEqual(validateMacroArgumentValue('LS-unknownKey', 'scancode'), false);
        assert.strictEqual(validateMacroArgumentValue('mouseBtnLeft', 'scancode'), true);
    });

    it('accepts anything for string and any', ({ assert }) => {
        assert.strictEqual(validateMacroArgumentValue('TST', 'string'), true);
        assert.strictEqual(validateMacroArgumentValue('', 'string'), true);
        assert.strictEqual(validateMacroArgumentValue('42+3', 'any'), true);
        assert.strictEqual(validateMacroArgumentValue('', 'any'), true);
    });
});
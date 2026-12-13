import { describe, it } from 'node:test';

import { CommandMacroAction } from '../config-serializer/config-items/macro-action/command-macro-action.js';
import { Macro } from '../config-serializer/config-items/macro.js';
import { parseMacroArgumentDeclarations } from './parse-macro-argument-declarations.js';

function createMacro(command: string): Macro {
    const macro = new Macro();
    const commandAction = new CommandMacroAction();
    commandAction.command = command;
    macro.macroActions = [commandAction];

    return macro;
}

describe('parseMacroArgumentDeclarations', () => {
    it('parses the argtest macro declarations', ({ assert }) => {
        const macro = createMacro(
            'macroArg test8:any An arbitrary string\n' +
            'macroArg intvalue:int My parameter\n' +
            'macroArg nothing:any Enter a scancode\n' +
            'macroArg justanything:string This can be anything\n' +
            'macroArg f: float "A floating point value"\n' +
            'setVar x $macroArg.intvalue\n' +
            'setVar y "a string"'
        );

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'test8', type: 'any', description: 'An arbitrary string' },
            { name: 'intvalue', type: 'int', description: 'My parameter' },
            { name: 'nothing', type: 'any', description: 'Enter a scancode' },
            { name: 'justanything', type: 'string', description: 'This can be anything' },
            { name: 'f', type: 'float', description: 'A floating point value' }
        ]);
    });

    it('defaults the type to any when omitted', ({ assert }) => {
        const macro = createMacro('macroArg foo A description');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'any', description: 'A description' }
        ]);
    });

    it('accepts no space after the colon', ({ assert }) => {
        const macro = createMacro('macroArg foo:int My parameter');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'int', description: 'My parameter' }
        ]);
    });

    it('handles double quoted descriptions', ({ assert }) => {
        const macro = createMacro('macroArg foo:int "A quoted description"');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'int', description: 'A quoted description' }
        ]);
    });

    it('handles single quoted descriptions', ({ assert }) => {
        const macro = createMacro("macroArg foo:int 'A quoted description'");

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'int', description: 'A quoted description' }
        ]);
    });

    it('handles empty descriptions', ({ assert }) => {
        const macro = createMacro('macroArg foo:int');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'int', description: '' }
        ]);
    });

    it('stops at the first non-declaration line', ({ assert }) => {
        const macro = createMacro(
            'macroArg foo:int First\n' +
            'setVar x 1\n' +
            'macroArg bar:int Not parsed'
        );

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), [
            { name: 'foo', type: 'int', description: 'First' }
        ]);
    });

    it('returns an empty array when there are no declarations', ({ assert }) => {
        const macro = createMacro('setVar x 1');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), []);
    });

    it('ignores lines that only start with the keyword', ({ assert }) => {
        const macro = createMacro('macroArgFoo:int Not a declaration');

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), []);
    });

    it('handles comments before declarations', ({ assert }) => {
        const macro = createMacro(
            '// comment\n' +
            'macroArg foo:int First\n'
        );

        assert.deepStrictEqual(parseMacroArgumentDeclarations(macro), []);
    });
});
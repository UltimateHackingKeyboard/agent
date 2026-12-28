import { CommandMacroAction } from '../config-serializer/config-items/macro-action/command-macro-action.js';
import { Macro } from '../config-serializer/config-items/macro.js';

export interface MacroArgumentDeclaration {
    name: string;
    type: string;
    description: string;
}

const MACRO_ARG_KEYWORD = 'macroArg';
const KNOWN_TYPES = ['int', 'float', 'bool', 'string', 'keyid', 'scancode', 'moddedscancode', 'shortcut', 'any'];

/**
 * Parses the `macroArg` declarations at the beginning of a macro's command text.
 *
 * Declaration format: `macroArg <name>[:<type>] <description>`
 * - The type is optional; when omitted it is 'any'.
 * - The description may be enclosed in single or double quotes (then it ends
 *   at the matching quote), otherwise it is the rest of the line.
 *
 * Parsing stops at the first line that is not a `macroArg` declaration,
 * mirroring the firmware requirement that declarations come first.
 */
export function parseMacroArgumentDeclarations(macro: Macro): MacroArgumentDeclaration[] {
    const declarations: MacroArgumentDeclaration[] = [];

    for (const macroAction of macro.macroActions) {
        if (!(macroAction instanceof CommandMacroAction)) {
            break;
        }

        for (const line of macroAction.command.split('\n')) {
            const declaration = parseMacroArgLine(line);
            if (!declaration) {
                return declarations;
            }

            declarations.push(declaration);
        }
    }

    return declarations;
}

function parseMacroArgLine(line: string): MacroArgumentDeclaration | null {
    const trimmed = line.trim();
    if (!trimmed.startsWith(MACRO_ARG_KEYWORD)) {
        return null;
    }

    let rest = trimmed.slice(MACRO_ARG_KEYWORD.length);
    if (!/^\s/.test(rest)) {
        // e.g. 'macroArgFoo' is not a declaration
        return null;
    }

    rest = rest.trimStart();

    const nameMatch = /^[A-Za-z0-9_]+/.exec(rest);
    if (!nameMatch) {
        return null;
    }

    const name = nameMatch[0];
    rest = rest.slice(name.length);

    let type = 'any';
    if (rest.startsWith(':')) {
        // Allow an optional space after the colon; the type ends at the
        // first non-letter character (the firmware consumes it as a token).
        const typeMatch = /^:\s*([A-Za-z]+)/.exec(rest);
        const matchedType = typeMatch ? typeMatch[1].toLowerCase() : '';

        if (KNOWN_TYPES.includes(matchedType)) {
            type = matchedType;
            rest = rest.slice(typeMatch[0].length).trimStart();
        } else {
            // Unrecognized type; keep it as part of the description.
            rest = ':' + rest;
        }
    }

    return { name, type, description: parseDescription(rest) };
}

function parseDescription(rest: string): string {
    const quote = rest.charAt(0);

    if (quote === '"' || quote === '\'') {
        const closingIndex = rest.indexOf(quote, 1);
        if (closingIndex !== -1) {
            return rest.slice(1, closingIndex);
        }
    }

    return rest.trim();
}
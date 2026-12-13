import {
    ChangeDetectorRef,
    ChangeDetectionStrategy,
    Component,
    EventEmitter,
    Input,
    OnChanges,
    OnDestroy,
    OnInit,
    Output,
    SimpleChanges,
    inject,
} from '@angular/core';
import { faCirclePlus, faCircleMinus, faPlus, faUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import {
    copyRgbColor,
    deserializeScancodePart,
    getScancodeOptionCharacterString,
    getScancodeOptionFirmwareString,
    getScancodesForKeyLanguage,
    KeyAction,
    KeyLanguage,
    KeyModifiers,
    Keymap,
    Macro,
    MacroArgumentAction,
    MacroArgumentDeclaration,
    MODMASK_LETTER_BY_MODIFIER,
    parseMacroArgumentDeclarations,
    parseModmask,
    PlayMacroAction,
    validateMacroArgumentValue,
    KEYID_ABBREVIATIONS,
    getCanonicalKeyidAbbreviation,
    getKeyidDropdownOptions,
    splitShortcut,
} from 'uhk-common';

import { Tab } from '../tab';
import { faBracketsWithDots } from '../../../../custom-fa-icons/index';
import { MapperService } from '../../../../services/mapper.service';
import { KeyModifierModel } from '../../../../models/key-modifier-model';
import { AppState, getKeyLanguage, getMacros } from '../../../../store';
import { SelectedKeyModel } from '../../../../models';
import { RemapInfo } from '../../../../models/remap-info';
import { SelectOptionData } from '../../../../models/select-option-data';
import { ScancodeSelectOption, NONE_SCANCODE_OPTION } from '../keypress/scancode-select';

@Component({
    selector: 'macro-tab',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false,
    templateUrl: './macro-tab.component.html',
    styleUrls: ['./macro-tab.component.scss']
})
export class MacroTabComponent extends Tab implements OnInit, OnChanges, OnDestroy {
    @Input() currentKeymap: Keymap;
    @Input() defaultKeyAction: KeyAction;
    @Input() macroPlaybackSupported: boolean;
    @Input() remapInfo: RemapInfo;
    @Input() selectedKey: SelectedKeyModel;

    @Output() assignNewMacro = new EventEmitter();
    @Output() navigateToMacro = new EventEmitter();

    faBracketsWithDots = faBracketsWithDots;
    faCirclePlus = faCirclePlus;
    faCircleMinus = faCircleMinus;
    faPlus = faPlus;
    faUpRightFromSquare = faUpRightFromSquare;
    macros: Macro[];
    macroOptions: Array<SelectOptionData>;
    playMacroAction: PlayMacroAction;
    selectedMacroIndex: number;
    showMacroArguments = false;
    showMacroArgumentsTooltip: string;
    macroArgumentDeclarations: MacroArgumentDeclaration[] = [];

    boolArgumentOptions: Array<SelectOptionData>;
    keyidArgumentOptions: ScancodeSelectOption[];
    scanCodeOptions: Array<ScancodeSelectOption>;
    scancodeSelectedIds: string[] = [];
    argumentModifierModels: KeyModifierModel[][] = [];

    private readonly cdRef = inject(ChangeDetectorRef);
    private readonly store = inject<Store<AppState>>(Store);
    private readonly mapper = inject(MapperService);
    private readonly subscriptions = new Subscription();

    constructor() {
        super();
        this.macroOptions = [];
        this.selectedMacroIndex = 0;
        this.boolArgumentOptions = [
            { id: 'true', text: 'true' },
            { id: 'false', text: 'false' },
        ];
        this.buildKeyidOptions(KeyLanguage.Us);
        this.buildScanCodeOptions(KeyLanguage.Us);
        this.subscriptions.add(this.store.select(getMacros)
            .subscribe((macros: Macro[]) => this.macros = macros));
        this.subscriptions.add(this.store.select(getKeyLanguage)
            .subscribe(keyLanguage => {
                this.buildScanCodeOptions(keyLanguage);
                this.buildKeyidOptions(keyLanguage);
                this.cdRef.markForCheck();
            }));
    }

    ngOnInit() {
        this.macroOptions = this.macros.map(function (macro: Macro, index: number): SelectOptionData {
            return {
                id: index.toString(),
                text: macro.name
            };
        });
    }

    ngOnChanges(changes: SimpleChanges) {
        if (changes.defaultKeyAction) {
            this.fromKeyAction(this.defaultKeyAction);
            this.validAction.emit(true);
        }
    }

    onChange(id: string) {
        this.selectedMacroIndex = +id;
        this.applyMacroArgumentDeclarations();
    }

    keyActionValid(): boolean {
        return this.selectedMacroIndex >= 0;
    }

    fromKeyAction(keyAction: KeyAction): boolean {
        if (!(keyAction instanceof PlayMacroAction)) {
            this.playMacroAction = new PlayMacroAction();
            this.macroArgumentDeclarations = [];
            this.calculateMacroArgumentsTooltip();
            return false;
        }
        this.playMacroAction = new PlayMacroAction(keyAction);
        this.selectedMacroIndex = this.macros.findIndex(macro => this.playMacroAction.macroId === macro.id);

        this.applyMacroArgumentDeclarations();

        return true;
    }

    toKeyAction(): PlayMacroAction {
        if (!this.keyActionValid()) {
            throw new Error('KeyAction is not valid. No selected macro!');
        }

        const keymapAction = new PlayMacroAction();
        keymapAction.macroArguments = this.playMacroAction.macroArguments;
        copyRgbColor(this.playMacroAction, keymapAction);
        keymapAction.macroId = this.macros[this.selectedMacroIndex].id;
        return keymapAction;
    }

    ngOnDestroy() {
        this.subscriptions.unsubscribe();
    }

    addNewMacroArgument(): void {
        const macroArgument = new MacroArgumentAction();
        macroArgument.value = '';
        this.playMacroAction.macroArguments.push(macroArgument);
    }

    removeMacroArgument(index: number): void {
        this.playMacroAction.macroArguments = this.playMacroAction.macroArguments.filter((arg: MacroArgumentAction, idx: number) => idx != index);
        if (this.playMacroAction.macroArguments.length === 0) {
            this.showMacroArguments = false;
            this.calculateMacroArgumentsTooltip();
        }
    }

    toggleMacroArguments() {
        this.showMacroArguments = !this.showMacroArguments;
        this.calculateMacroArgumentsTooltip();

        if (this.showMacroArguments && this.playMacroAction.macroArguments.length === 0) {
            this.addNewMacroArgument();
        }
    }

    get hasMacroArgumentDeclarations(): boolean {
        return this.macroArgumentDeclarations.length > 0;
    }

    getMacroArgumentLabel(index: number): string {
        const declaration = this.macroArgumentDeclarations[index];

        return declaration?.description || `$macroArg.${index + 1}`;
    }

    getMacroArgumentTooltip(index: number): string {
        const declaration = this.macroArgumentDeclarations[index];

        return declaration ? `${declaration.name} (${declaration.type})` : null;
    }

    trackByMacroArgumentsFn(index: number): string {
        return index.toString();
    }

    onMacroArgumentChange(value: string, index: number): void {
        const macroArgument = new MacroArgumentAction(this.playMacroAction.macroArguments[index]);
        macroArgument.value = value;
        this.playMacroAction.macroArguments[index] = macroArgument;
    }

    isMacroArgumentValid(index: number): boolean {
        const declaration = this.macroArgumentDeclarations[index];
        if (!declaration) {
            return true;
        }

        return validateMacroArgumentValue(this.playMacroAction.macroArguments[index]?.value ?? '', declaration.type);
    }

    getMacroArgumentType(index: number): string {
        return this.macroArgumentDeclarations[index]?.type ?? '';
    }

    isScancodeArgument(index: number): boolean {
        const type = this.getMacroArgumentType(index);
        return type === 'scancode' || type === 'moddedscancode' || type === 'shortcut';
    }

    getScancodeSelectedId(index: number): string {
        return this.scancodeSelectedIds[index] ?? '';
    }

    /**
     * Normalizes the stored keyid to the canonical abbreviation the dropdown
     * options use, so alias spellings ('leftControl') highlight the canonical
     * option ('Left Ctrl'). Selecting an option always stores the canonical form.
     */
    getKeyidSelectedId(index: number): string {
        const value = this.playMacroAction.macroArguments[index]?.value ?? '';
        return getCanonicalKeyidAbbreviation(value);
    }

    getScancodeModifiers(index: number): KeyModifierModel[] {
        return this.argumentModifierModels[index] ?? [];
    }

    onScancodeChange(index: number, id: string): void {
        this.scancodeSelectedIds[index] = id;
        this.serializeScancodeArgument(index);
        this.cdRef.markForCheck();
    }

    toggleScancodeModifier(index: number, modifier: KeyModifierModel): void {
        modifier.checked = !modifier.checked;
        this.serializeScancodeArgument(index);
        this.cdRef.markForCheck();
    }

    modifiersTrackBy(index: number, modifier: KeyModifierModel): string {
        return `${modifier.value}${modifier.checked}`;
    }

    addKeyidTag = (term: string): ScancodeSelectOption | false => {
        // Alias spellings normalize to the canonical abbreviation. Raw integer
        // key ids and firmware abbreviations are valid too, so accept any typed entry.
        const canonicalTerm = getCanonicalKeyidAbbreviation(term);
        if (!KEYID_ABBREVIATIONS.has(canonicalTerm) && !/^\d+$/.test(canonicalTerm)) {
            return false;
        }
        const existingOption = this.keyidArgumentOptions.find(option => option.id === canonicalTerm);
        return { id: canonicalTerm, text: existingOption ? existingOption.text : canonicalTerm };
    };

    getKeyidAddTagText = (term: string): string => {
        const normalizedTerm = term.trim();
        if (!KEYID_ABBREVIATIONS.has(normalizedTerm) && !/^\d+$/.test(normalizedTerm)) {
            return '';
        }

        const idExists = this.keyidArgumentOptions.some(option => option.id === normalizedTerm);
        if (idExists) {
            return '';
        }

        return /^\d+$/.test(normalizedTerm) ? `Key ID: ${normalizedTerm}` : normalizedTerm;
    };

    // Search matches both the displayed legend and the stored firmware abbreviation,
    // so abbreviations stay findable when the label follows the Key language setting.
    searchKeyidOption = (term: string, item: ScancodeSelectOption): boolean => {
        const needle = term.toLowerCase();
        return item.text.toLowerCase().includes(needle) || item.id.toLowerCase().includes(needle);
    };

    private applyMacroArgumentDeclarations(): void {
        const macro = this.macros[this.selectedMacroIndex];
        this.macroArgumentDeclarations = macro ? parseMacroArgumentDeclarations(macro) : [];

        if (this.hasMacroArgumentDeclarations) {
            this.resizeMacroArguments(this.macroArgumentDeclarations.length);
            this.showMacroArguments = true;
        }

        this.buildArgumentUiState();
        this.calculateMacroArgumentsTooltip();
    }

    private resizeMacroArguments(count: number): void {
        const existingArguments = this.playMacroAction.macroArguments;
        const resizedArguments: MacroArgumentAction[] = [];

        for (let i = 0; i < count; i++) {
            const macroArgument = new MacroArgumentAction();
            macroArgument.value = existingArguments[i]?.value ?? '';
            resizedArguments.push(macroArgument);
        }

        this.playMacroAction.macroArguments = resizedArguments;
    }

    private calculateMacroArgumentsTooltip(): void {
        this.showMacroArgumentsTooltip = this.showMacroArguments ? null : 'Add macro argument';
        this.cdRef.detectChanges();
    }

    /**
     * Builds per-argument UI state for scancode-type arguments: modifier button
     * groups and the selected scancode option, deserialized from the argument's
     * shortcut value string (e.g. 'LS-x').
     */
    private buildArgumentUiState(): void {
        this.argumentModifierModels = [];
        this.scancodeSelectedIds = [];

        this.macroArgumentDeclarations.forEach((declaration, index) => {
            if (this.isScancodeArgument(index)) {
                this.argumentModifierModels[index] = this.mapper.getLeftKeyModifiers()
                    .concat(this.mapper.getRightKeyModifiers());
                this.deserializeScancodeArgument(index);
            }
        });
    }

    private deserializeScancodeArgument(index: number): void {
        const value = this.playMacroAction.macroArguments[index]?.value ?? '';
        // SHORTCUT = MODMASK-SCANCODE | SCANCODE | MODMASK: modifier-only
        // arguments are stored as a dashless modmask ('LA', 'LSLC').
        const { modmask, scancodePart } = splitShortcut(value);

        const { optionId, shift } = deserializeScancodePart(scancodePart, this.scanCodeOptions.map(option => ({
            id: option.id,
            code: this.getOptionScancodeCode(option),
            type: option.additional?.type ?? 'basic',
            text: option.text,
        })));

        const checkedModifiers = parseModmask(modmask);
        this.argumentModifierModels[index].forEach(modifier => {
            modifier.checked = checkedModifiers.has(modifier.value)
                || (shift && modifier.value === KeyModifiers.leftShift);
        });

        if (optionId) {
            this.scancodeSelectedIds[index] = optionId;
        } else if (scancodePart) {
            // Unrecognized scancode part: keep displaying the raw stored value.
            this.scancodeSelectedIds[index] = '';
        } else {
            // Modifier-only shortcut ('LA') or empty value: no scancode selected.
            this.scancodeSelectedIds[index] = NONE_SCANCODE_OPTION.id;
        }
    }

    private serializeScancodeArgument(index: number): void {
        const modifiers = this.argumentModifierModels[index] ?? [];
        const modmask = this.modifiersToModmask(modifiers);
        const isLeftShiftOnly = modifiers.filter(modifier => modifier.checked).length === 1
            && modifiers.some(modifier => modifier.checked && modifier.value === KeyModifiers.leftShift);
        const option = this.scanCodeOptions.find(o => o.id === this.scancodeSelectedIds[index]);
        const identity = option
            ? {
                id: option.id,
                code: this.getOptionScancodeCode(option),
                type: option.additional?.type ?? 'basic',
                shift: isLeftShiftOnly,
            }
            : null;
        // A letter with LeftShift alone serializes as the uppercase character
        // ('A'), since the firmware expands it to scancode A + LeftShift. Any
        // other modifier combination keeps the modmask form with the lowercase
        // character ('LSLC-x', 'RS-x'), because only LeftShift maps to case.
        const characterString = identity ? getScancodeOptionCharacterString(identity) : null;
        if (isLeftShiftOnly && characterString) {
            this.onMacroArgumentChange(characterString, index);
            return;
        }

        const scancodePart = identity
            ? characterString ?? getScancodeOptionFirmwareString(identity) ?? ''
            : '';

        const value = modmask && scancodePart ? `${modmask}-${scancodePart}` : modmask || scancodePart;
        this.onMacroArgumentChange(value, index);
    }

    /** Resolves the effective HID scancode code of a dropdown option the same way the keypress tab does. */
    private getOptionScancodeCode(option: ScancodeSelectOption): number {
        return option.additional?.scancode ?? Number.parseInt(option.id, 10);
    }

    /**
     * Serializes checked modifier models to MODMASK letters per the reference
     * manual grammar: [L|R]{S|C|A|G}. Left-hand modifiers come first.
     */
    private modifiersToModmask(modifiers: KeyModifierModel[]): string {
        let modmask = '';
        for (const modifier of modifiers) {
            if (modifier.checked) {
                modmask += MODMASK_LETTER_BY_MODIFIER[modifier.value];
            }
        }

        return modmask;
    }

    /**
     * Builds the grouped, ordered keyid dropdown options. The stored value stays the firmware
     * abbreviation (language-stable); only the label and the Letter/Punctuation placement of
     * the language's letter keys follow the Key language setting.
     */
    private buildKeyidOptions(keyLanguage: KeyLanguage): void {
        this.keyidArgumentOptions = getKeyidDropdownOptions(keyLanguage).map(option => ({
            id: option.id,
            text: option.text,
            group: option.group,
        }));
    }

    private buildScanCodeOptions(keyLanguage: KeyLanguage): void {
        // The 'None' option (scancode 0) allows modifier-only shortcuts, like
        // in the keypress tab.
        this.scanCodeOptions = [NONE_SCANCODE_OPTION];
        getScancodesForKeyLanguage(keyLanguage).forEach(group => {
            group.children.forEach(child => {
                this.scanCodeOptions.push({
                    id: child.id,
                    text: child.text,
                    group: group.text,
                    additional: {
                        type: 'basic',
                        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
                        scancode: Number.parseInt(child.id, 10),
                        ...child.additional
                    }
                });
            });
        });
    }
}

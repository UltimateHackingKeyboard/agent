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
    getScancodesForKeyLanguage,
    KeyAction,
    KeyLanguage,
    KeyModifiers,
    Keymap,
    Macro,
    MacroArgumentAction,
    MacroArgumentDeclaration,
    parseMacroArgumentDeclarations,
    PlayMacroAction,
    validateMacroArgumentValue,
    KEYID_ABBREVIATIONS,
} from 'uhk-common';

import { Tab } from '../tab';
import { faBracketsWithDots } from '../../../../custom-fa-icons/index';
import { MapperService } from '../../../../services/mapper.service';
import { KeyModifierModel } from '../../../../models/key-modifier-model';
import { AppState, getKeyLanguage, getMacros } from '../../../../store';
import { SelectedKeyModel } from '../../../../models';
import { RemapInfo } from '../../../../models/remap-info';
import { SelectOptionData } from '../../../../models/select-option-data';
import { ScancodeSelectOption } from '../keypress/scancode-select';

const MODMASK_LETTER_BY_MODIFIER: Record<number, string> = {
    [KeyModifiers.leftShift]: 'S',
    [KeyModifiers.leftCtrl]: 'C',
    [KeyModifiers.leftAlt]: 'A',
    [KeyModifiers.leftGui]: 'G',
    [KeyModifiers.rightShift]: 'RS',
    [KeyModifiers.rightCtrl]: 'RC',
    [KeyModifiers.rightAlt]: 'RA',
    [KeyModifiers.rightGui]: 'RG',
};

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
    keyidArgumentOptions: Array<SelectOptionData>;
    scanCodeOptions: Array<ScancodeSelectOption>;
    scancodeSelectedIds: string[] = [];
    argumentModifierModels: KeyModifierModel[][] = [];

    private readonly cdRef = inject(ChangeDetectorRef);
    private readonly store = inject<Store<AppState>>(Store);
    private readonly mapper = inject(MapperService);
    private readonly subscriptions = new Subscription();

    constructor() {
        super();
        this.subscriptions.add(this.store.select(getMacros)
            .subscribe((macros: Macro[]) => this.macros = macros));
        this.subscriptions.add(this.store.select(getKeyLanguage)
            .subscribe(keyLanguage => {
                this.buildScanCodeOptions(keyLanguage);
                this.cdRef.markForCheck();
            }));
        this.macroOptions = [];
        this.selectedMacroIndex = 0;
        this.boolArgumentOptions = [
            { id: 'true', text: 'true' },
            { id: 'false', text: 'false' },
        ];
        this.keyidArgumentOptions = [...KEYID_ABBREVIATIONS].map(abbrev => ({
            id: abbrev,
            text: abbrev
        }));
        this.buildScanCodeOptions(KeyLanguage.Us);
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

    addKeyidTag = (term: string): string | false => {
        // Raw integer key ids are valid too, so accept any typed entry
        return KEYID_ABBREVIATIONS.has(term) || /^\d+$/.test(term) ? term : false;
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
        const dashIndex = value.indexOf('-');
        const modmask = dashIndex === -1 ? '' : value.slice(0, dashIndex);
        const scancodePart = dashIndex === -1 ? value : value.slice(dashIndex + 1);

        this.argumentModifierModels[index].forEach(modifier => {
            modifier.checked = this.hasModmaskLetter(modmask, modifier.value);
        });

        this.scancodeSelectedIds[index] = this.findScancodeOptionId(scancodePart);
    }

    private hasModmaskLetter(modmask: string, modifierValue: KeyModifiers): boolean {
        const isRightHand = modifierValue >= KeyModifiers.rightCtrl;
        const letter = MODMASK_LETTER_BY_MODIFIER[modifierValue];

        return isRightHand ? modmask.includes('R' + letter) : modmask.includes(letter);
    }

    private findScancodeOptionId(scancodePart: string): string {
        if (!scancodePart) {
            return '';
        }

        return this.scanCodeOptions.find(option => option.text === scancodePart)?.id ?? '';
    }

    private serializeScancodeArgument(index: number): void {
        const modmask = this.modifiersToModmask(this.argumentModifierModels[index] ?? []);
        const scancodePart = this.scancodeSelectedIds[index]
            ? this.scanCodeOptions.find(option => option.id === this.scancodeSelectedIds[index])?.text ?? ''
            : '';

        const value = modmask && scancodePart ? `${modmask}-${scancodePart}` : modmask || scancodePart;
        this.onMacroArgumentChange(value, index);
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

    private buildScanCodeOptions(keyLanguage: KeyLanguage): void {
        this.scanCodeOptions = [];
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

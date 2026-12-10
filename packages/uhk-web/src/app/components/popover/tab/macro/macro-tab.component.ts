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
import { copyRgbColor, KeyAction, Keymap, Macro, MacroArgumentAction, MacroArgumentDeclaration, parseMacroArgumentDeclarations, PlayMacroAction } from 'uhk-common';

import { Tab } from '../tab';
import { faBracketsWithDots } from '../../../../custom-fa-icons/index';

import { AppState, getMacros } from '../../../../store';
import { SelectedKeyModel } from '../../../../models';
import { RemapInfo } from '../../../../models/remap-info';
import { SelectOptionData } from '../../../../models/select-option-data';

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

    private readonly cdRef = inject(ChangeDetectorRef);
    private readonly store = inject<Store<AppState>>(Store);
    private subscription: Subscription;

    constructor() {
        super();
        this.subscription = this.store.select(getMacros)
            .subscribe((macros: Macro[]) => this.macros = macros);
        this.macroOptions = [];
        this.selectedMacroIndex = 0;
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
        this.subscription.unsubscribe();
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

    private applyMacroArgumentDeclarations(): void {
        const macro = this.macros[this.selectedMacroIndex];
        this.macroArgumentDeclarations = macro ? parseMacroArgumentDeclarations(macro) : [];

        if (this.hasMacroArgumentDeclarations) {
            this.resizeMacroArguments(this.macroArgumentDeclarations.length);
            this.showMacroArguments = true;
        }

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
}

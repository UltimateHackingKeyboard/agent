import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import {
    BacklightingMode,
    getDefaultHalvesInfo,
    getFirmwareLayerDisplayName,
    HalvesInfo,
    IpcEvents,
    KeyboardLayout,
    Keymap,
    Layer,
    layerNumberToLayerName,
    LayerOsdKeyNote,
    LayerOsdSvgReply,
    LayerOsdSvgRequest,
    LogService,
} from 'uhk-common';

import { IpcCommonRenderer } from '../../services/ipc-common-renderer';
import { KeyboardSvgExportService } from '../../services/keyboard-svg-export.service';
import {
    AppState,
    backlightingMode,
    getActiveKeymapIndex,
    getHalvesInfo,
    getKeyboardLayout,
    getKeymaps,
    getSelectedKeymap,
} from '../../store';

@Component({
    selector: 'layer-osd-renderer',
    standalone: false,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <svg-keyboard
            *ngIf="layer"
            [backlightingMode]="backlightingMode"
            [capturingEnabled]="false"
            [disableAnimations]="true"
            [embedded]="true"
            [halvesInfo]="halvesInfo"
            [keyboardLayout]="keyboardLayout"
            [moduleConfig]="layer.modules"
            [selected]="false"
            [showModuleNav]="false"
            [showNoteNumbers]="true"
            [uhkThemeColors]="layer.uhkThemeColors"
        ></svg-keyboard>
    `,
    styles: [`
        :host {
            position: fixed;
            top: 0;
            left: -10000px;
            width: 1000px;
            height: 500px;
            pointer-events: none;
        }
    `]
})
export class LayerOsdRendererComponent implements OnDestroy {
    backlightingMode: BacklightingMode;
    halvesInfo: HalvesInfo = getDefaultHalvesInfo();
    keyboardLayout = KeyboardLayout.ANSI;
    layer: Layer;

    private activeKeymapIndex: number;
    private keymaps: Keymap[] = [];
    private selectedKeymap: Keymap;
    private requestChain: Promise<void> = Promise.resolve();
    private readonly cdRef = inject(ChangeDetectorRef);
    private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly ipcRenderer = inject(IpcCommonRenderer);
    private readonly keyboardSvgExportService = inject(KeyboardSvgExportService);
    private readonly logService = inject(LogService);
    private readonly store = inject<Store<AppState>>(Store);
    private readonly subscriptions = new Subscription();

    constructor() {
        this.subscriptions.add(this.store.select(getKeymaps).subscribe(keymaps => this.keymaps = keymaps ?? []));
        this.subscriptions.add(this.store.select(getActiveKeymapIndex).subscribe(index => this.activeKeymapIndex = index));
        this.subscriptions.add(this.store.select(getSelectedKeymap).subscribe(keymap => this.selectedKeymap = keymap));
        this.subscriptions.add(this.store.select(getHalvesInfo).subscribe(halvesInfo => this.halvesInfo = halvesInfo));
        this.subscriptions.add(this.store.select(getKeyboardLayout).subscribe(layout => this.keyboardLayout = layout));
        this.subscriptions.add(this.store.select(backlightingMode).subscribe(mode => this.backlightingMode = mode));

        this.ipcRenderer.on(IpcEvents.layerOsd.requestLayerSvg, (_event: unknown, request: LayerOsdSvgRequest) => {
            this.handleRequest(request);
        });
    }

    ngOnDestroy(): void {
        this.subscriptions.unsubscribe();
    }

    private handleRequest(request: LayerOsdSvgRequest): void {
        this.requestChain = this.requestChain
            .then(() => this.renderLayerSvg(request))
            .catch(error => {
                this.logService.error('[LayerOsdRendererComponent] Failed to render layer SVG', error);
            });
    }

    private async renderLayerSvg(request: LayerOsdSvgRequest): Promise<void> {
        const keymap = this.resolveActiveKeymap();
        const layerName = layerNumberToLayerName(request.layerNumber);
        const layer = layerName === undefined
            ? undefined
            : keymap?.layers.find(item => item.id === layerName);

        this.layer = layer;
        this.cdRef.detectChanges();
        await Promise.resolve();

        const svgElement = this.elementRef.nativeElement.querySelector('svg-keyboard > svg') as SVGElement | null;
        let svg: string;

        if (layer && svgElement) {
            try {
                svg = await this.keyboardSvgExportService.getSvgStringFromElement(svgElement);
            } catch (error) {
                this.logService.error('[LayerOsdRendererComponent] Failed to export layer SVG', error);
            }
        }

        const reply: LayerOsdSvgReply = {
            requestId: request.requestId,
            layerNumber: request.layerNumber,
            layerName: getFirmwareLayerDisplayName(request.layerNumber),
            keymapName: keymap?.name ?? '',
            svg,
            keyNotes: layer ? this.buildKeyNotes(layer) : [],
        };

        this.ipcRenderer.send(IpcEvents.layerOsd.layerSvgReply, reply);
    }

    private buildKeyNotes(layer: Layer): LayerOsdKeyNote[] {
        const notes: LayerOsdKeyNote[] = [];
        const modules = [...(layer.modules ?? [])].sort((a, b) => a.id - b.id);

        for (const moduleConfig of modules) {
            moduleConfig.keyActions?.forEach(keyAction => {
                const note = keyAction?.label?.trim();
                if (!note) {
                    return;
                }

                notes.push({
                    index: notes.length + 1,
                    note,
                });
            });
        }

        return notes;
    }

    private resolveActiveKeymap(): Keymap | undefined {
        if (this.activeKeymapIndex !== undefined && this.keymaps[this.activeKeymapIndex]) {
            return this.keymaps[this.activeKeymapIndex];
        }

        if (this.selectedKeymap) {
            return this.selectedKeymap;
        }

        return this.keymaps.find(keymap => keymap.isDefault) ?? this.keymaps[0];
    }
}

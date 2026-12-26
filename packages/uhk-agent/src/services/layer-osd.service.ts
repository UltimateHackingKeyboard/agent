import { BrowserWindow, ipcMain, screen } from 'electron';
import * as path from 'path';
import {
    clampLayerOsdHoldTime,
    DEFAULT_LAYER_OSD_APPEARANCE,
    DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER,
    DEFAULT_LAYER_OSD_ENABLED,
    DEFAULT_LAYER_OSD_HOLD_TIME_MS,
    getFirmwareLayerDisplayName,
    IpcEvents,
    isDeviceProtocolSupportLayerOsd,
    LayerOsdAppearance,
    LayerOsdBaseLayerModifier,
    LayerOsdEditorInitPayload,
    LayerOsdShowPayload,
    LayerOsdSvgReply,
    LayerOsdSvgRequest,
    LogService,
    normalizeLayerOsdAppearance,
    normalizeLayerOsdBaseLayerModifier,
    resolveLayerOsdLayer,
} from 'uhk-common';
import { DeviceState } from 'uhk-usb';
import { getApplicationSettings } from '../util';

const EDITOR_PERSIST_DEBOUNCE_MS = 150;
const OSD_FADE_DURATION_MS = 120;

interface LayerOsdSettings {
    enabled: boolean;
    holdTime: number;
    baseLayerModifier: LayerOsdBaseLayerModifier;
    animationEnabled: boolean;
}

export class LayerOsdService {
    private osdWindow: BrowserWindow | null = null;
    private osdWindowLoaded = false;
    private pendingShowPayload: LayerOsdShowPayload | null = null;
    private editorWindow: BrowserWindow | null = null;
    private editorLoaded = false;
    private editorPreviewPayload: LayerOsdShowPayload | undefined;
    private editorPreviewRequest: { requestId: number; layerNumber: number } | undefined;
    private editorPersistTimer: NodeJS.Timeout | null = null;
    private osdHideTimer: NodeJS.Timeout | null = null;
    private lastLayerNumber: number | undefined;
    private lastPreviewPayload: LayerOsdShowPayload | undefined;
    private appearance: LayerOsdAppearance = { ...DEFAULT_LAYER_OSD_APPEARANCE };
    private settings: LayerOsdSettings = {
        enabled: DEFAULT_LAYER_OSD_ENABLED,
        holdTime: DEFAULT_LAYER_OSD_HOLD_TIME_MS,
        baseLayerModifier: DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER,
        animationEnabled: true,
    };
    private candidateLayerNumber: number | undefined;
    private shownLayerNumber: number | undefined;
    private hideTimer: NodeJS.Timeout | null = null;
    private requestCounter = 0;
    private pendingRequest: { requestId: number; layerNumber: number } | undefined;
    private destroyed = false;

    private readonly handleLayerSvgReply = (_event: Electron.IpcMainEvent, args: unknown): void => {
        const reply = (Array.isArray(args) ? args[0] : args) as LayerOsdSvgReply;

        if (!reply) {
            return;
        }

        if (this.editorPreviewRequest && reply.requestId === this.editorPreviewRequest.requestId) {
            this.editorPreviewRequest = undefined;
            const payload = this.createShowPayload(reply);
            this.editorPreviewPayload = payload;
            this.lastPreviewPayload = payload;

            if (this.editorWindow && !this.editorWindow.isDestroyed() && this.editorLoaded) {
                this.editorWindow.webContents.send(IpcEvents.layerOsd.editorPreview, payload);
            }
            return;
        }

        if (!this.pendingRequest
            || reply.requestId !== this.pendingRequest.requestId
            || reply.layerNumber !== this.candidateLayerNumber) {
            return;
        }

        this.pendingRequest = undefined;
        this.shownLayerNumber = reply.layerNumber;
        const payload = this.createShowPayload(reply);
        this.lastLayerNumber = reply.layerNumber;
        this.lastPreviewPayload = payload;

        this.logService.misc('[LayerOsdService] Showing layer OSD', payload.layerNumber, payload.layerName);
        this.showLayer(payload);
    };

    private readonly handleOpenEditor = (): void => {
        this.openEditor();
    };

    private readonly handleEditorAppearanceChanged = (_event: Electron.IpcMainEvent, args: unknown): void => {
        const value = (Array.isArray(args) ? args[0] : args) as Partial<LayerOsdAppearance>;
        this.appearance = normalizeLayerOsdAppearance(value);
        this.scheduleEditorPersist();
    };

    private readonly handleEditorClose = (): void => {
        this.closeEditor();
    };

    constructor(private logService: LogService, private win: Electron.BrowserWindow) {
        ipcMain.on(IpcEvents.layerOsd.layerSvgReply, this.handleLayerSvgReply);
        ipcMain.on(IpcEvents.layerOsd.openEditor, this.handleOpenEditor);
        ipcMain.on(IpcEvents.layerOsd.editorAppearanceChanged, this.handleEditorAppearanceChanged);
        ipcMain.on(IpcEvents.layerOsd.editorClose, this.handleEditorClose);
        void this.refreshSettings();
    }

    public async refreshSettings(): Promise<void> {
        try {
            const settings = await getApplicationSettings();
            this.settings = {
                enabled: settings.layerOsdEnabled ?? DEFAULT_LAYER_OSD_ENABLED,
                holdTime: clampLayerOsdHoldTime(settings.layerOsdHoldTime),
                baseLayerModifier: normalizeLayerOsdBaseLayerModifier(settings.layerOsdBaseLayerModifier),
                animationEnabled: settings.animationEnabled ?? true,
            };

            if (!this.editorWindow || this.editorWindow.isDestroyed()) {
                this.appearance = normalizeLayerOsdAppearance(settings.layerOsdAppearance);
            }

            if (!this.settings.enabled) {
                this.reset();
            }
        } catch (error) {
            this.logService.error('[LayerOsdService] Failed to load settings', error);
        }
    }

    public update(deviceState: DeviceState | undefined, deviceProtocolVersion: string | undefined): void {
        if (this.destroyed) {
            return;
        }

        if (this.editorWindow && !this.editorWindow.isDestroyed()) {
            return;
        }

        if (!this.settings.enabled
            || !deviceState
            || !isDeviceProtocolSupportLayerOsd(deviceProtocolVersion)) {
            this.reset();
            return;
        }

        const targetLayerNumber = resolveLayerOsdLayer({
            activeLayerNumber: deviceState.activeLayerNumber,
            activeLayerHeld: deviceState.activeLayerHeld,
            pressedKeyCount: deviceState.pressedKeyCount,
            heldModifierMask: deviceState.heldModifierMask,
            otherInputDuringHold: deviceState.otherInputDuringHold,
            pendingDualRoleLayerNumber: deviceState.pendingDualRoleLayerNumber,
            baseLayerModifier: this.settings.baseLayerModifier,
        });

        if (targetLayerNumber === undefined) {
            this.reset();
            return;
        }

        if (targetLayerNumber === this.candidateLayerNumber) {
            return;
        }

        this.reset();
        this.candidateLayerNumber = targetLayerNumber;
        this.hideTimer = setTimeout(() => {
            this.hideTimer = null;
            this.requestLayerSvg(targetLayerNumber);
        }, this.settings.holdTime);
    }

    public reset(): void {
        if (this.hideTimer) {
            clearTimeout(this.hideTimer);
            this.hideTimer = null;
        }

        this.candidateLayerNumber = undefined;
        this.pendingRequest = undefined;
        this.pendingShowPayload = null;

        if (this.shownLayerNumber !== undefined) {
            this.shownLayerNumber = undefined;
            this.hideLayerWindow();
        }
    }

    public destroy(): void {
        this.destroyed = true;
        this.reset();
        if (this.editorPersistTimer) {
            clearTimeout(this.editorPersistTimer);
            this.editorPersistTimer = null;
        }
        this.clearOsdHideTimer();
        ipcMain.removeListener(IpcEvents.layerOsd.layerSvgReply, this.handleLayerSvgReply);
        ipcMain.removeListener(IpcEvents.layerOsd.openEditor, this.handleOpenEditor);
        ipcMain.removeListener(IpcEvents.layerOsd.editorAppearanceChanged, this.handleEditorAppearanceChanged);
        ipcMain.removeListener(IpcEvents.layerOsd.editorClose, this.handleEditorClose);

        if (this.editorWindow && !this.editorWindow.isDestroyed()) {
            this.editorWindow.destroy();
        }
        this.editorWindow = null;
        this.editorLoaded = false;

        if (this.osdWindow && !this.osdWindow.isDestroyed()) {
            this.osdWindow.destroy();
        }

        this.osdWindow = null;
        this.osdWindowLoaded = false;
        this.pendingShowPayload = null;
    }

    private openEditor(): void {
        if (this.editorWindow && !this.editorWindow.isDestroyed()) {
            this.editorWindow.focus();
            return;
        }

        this.reset();

        const display = this.getEditorDisplay();
        const bounds = display.bounds;
        this.editorPreviewPayload = undefined;

        const editorWindow = new BrowserWindow({
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            show: false,
            frame: false,
            transparent: true,
            backgroundColor: '#00000000',
            resizable: false,
            movable: false,
            minimizable: false,
            maximizable: false,
            fullscreenable: false,
            skipTaskbar: true,
            focusable: true,
            hasShadow: false,
            alwaysOnTop: true,
            title: 'UHK Layer OSD Editor',
            webPreferences: {
                contextIsolation: false,
                spellcheck: false,
                preload: path.join(import.meta.dirname, 'layer-osd-preload.js'),
                backgroundThrottling: false,
            },
        });

        this.editorWindow = editorWindow;
        this.editorLoaded = false;

        if (process.platform === 'darwin') {
            editorWindow.setAlwaysOnTop(true, 'screen-saver');
            editorWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        } else {
            editorWindow.setAlwaysOnTop(true);
            if (process.platform !== 'win32') {
                editorWindow.setVisibleOnAllWorkspaces(true);
            }
        }

        editorWindow.webContents.on('did-finish-load', () => {
            if (!this.editorWindow || this.editorWindow.isDestroyed()) {
                return;
            }

            this.editorLoaded = true;
            const layerNumber = this.lastLayerNumber ?? 1;
            const preview = this.lastPreviewPayload ?? {
                layerNumber,
                layerName: getFirmwareLayerDisplayName(layerNumber),
                keymapName: '',
                keyNotes: [],
            };
            const initPayload: LayerOsdEditorInitPayload = {
                appearance: { ...this.appearance },
                preview,
            };

            this.editorWindow.webContents.send(IpcEvents.layerOsd.editorInit, initPayload);
            this.requestEditorPreview(layerNumber);
            this.editorWindow.show();
            this.editorWindow.focus();
        });

        editorWindow.on('closed', () => {
            this.editorWindow = null;
            this.editorLoaded = false;
            this.editorPreviewRequest = undefined;
            this.editorPreviewPayload = undefined;
            this.flushEditorPersist();
        });

        void editorWindow.loadFile(path.join(import.meta.dirname, 'layer-osd-editor.html'));
    }

    private closeEditor(): void {
        this.flushEditorPersist();
        if (this.editorWindow && !this.editorWindow.isDestroyed()) {
            this.editorWindow.close();
        }
    }

    private getEditorDisplay(): Electron.Display {
        if (this.win && !this.win.isDestroyed()) {
            return screen.getDisplayMatching(this.win.getBounds());
        }

        return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    }

    private requestEditorPreview(layerNumber: number): void {
        if (!this.win || this.win.isDestroyed()) {
            return;
        }

        const request: LayerOsdSvgRequest = {
            requestId: ++this.requestCounter,
            layerNumber,
        };

        this.editorPreviewRequest = request;
        this.win.webContents.send(IpcEvents.layerOsd.requestLayerSvg, request);
    }

    private scheduleEditorPersist(): void {
        if (this.editorPersistTimer) {
            clearTimeout(this.editorPersistTimer);
        }

        this.editorPersistTimer = setTimeout(() => {
            this.editorPersistTimer = null;
            this.persistAppearanceToRenderer();
        }, EDITOR_PERSIST_DEBOUNCE_MS);
    }

    private flushEditorPersist(): void {
        if (this.editorPersistTimer) {
            clearTimeout(this.editorPersistTimer);
            this.editorPersistTimer = null;
        }

        this.persistAppearanceToRenderer();
    }

    private persistAppearanceToRenderer(): void {
        if (!this.win || this.win.isDestroyed()) {
            return;
        }

        this.win.webContents.send(IpcEvents.layerOsd.applyAppearance, { ...this.appearance });
    }

    private createShowPayload(reply: LayerOsdSvgReply): LayerOsdShowPayload {
        return {
            layerNumber: reply.layerNumber,
            layerName: reply.layerName || getFirmwareLayerDisplayName(reply.layerNumber),
            keymapName: reply.keymapName || '',
            svg: reply.svg,
            keyNotes: reply.keyNotes ?? [],
            appearance: { ...this.appearance },
        };
    }

    private requestLayerSvg(layerNumber: number): void {
        if (this.candidateLayerNumber !== layerNumber || !this.win || this.win.isDestroyed()) {
            return;
        }

        const request: LayerOsdSvgRequest = {
            requestId: ++this.requestCounter,
            layerNumber,
        };

        this.pendingRequest = request;
        this.win.webContents.send(IpcEvents.layerOsd.requestLayerSvg, request);
    }

    private ensureOsdWindow(): void {
        if (this.osdWindow && !this.osdWindow.isDestroyed()) {
            return;
        }

        this.osdWindowLoaded = false;
        this.osdWindow = new BrowserWindow({
            width: this.appearance.width,
            height: this.appearance.height,
            show: false,
            frame: false,
            transparent: true,
            backgroundColor: '#00000000',
            resizable: false,
            movable: false,
            minimizable: false,
            maximizable: false,
            fullscreenable: false,
            skipTaskbar: true,
            focusable: false,
            hasShadow: false,
            alwaysOnTop: true,
            title: 'UHK Layer OSD',
            webPreferences: {
                contextIsolation: false,
                spellcheck: false,
                preload: path.join(import.meta.dirname, 'layer-osd-preload.js'),
                backgroundThrottling: false,
            },
        });

        this.osdWindow.setIgnoreMouseEvents(true, { forward: false });
        if (process.platform === 'darwin') {
            this.osdWindow.setAlwaysOnTop(true, 'screen-saver');
            this.osdWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        } else {
            this.osdWindow.setAlwaysOnTop(true);
            if (process.platform !== 'win32') {
                this.osdWindow.setVisibleOnAllWorkspaces(true);
            }
        }

        this.osdWindow.webContents.on('did-finish-load', () => {
            if (!this.osdWindow || this.osdWindow.isDestroyed()) {
                return;
            }

            this.osdWindowLoaded = true;
            this.flushPendingShow();
        });

        this.osdWindow.on('closed', () => {
            this.osdWindow = null;
            this.osdWindowLoaded = false;
            this.pendingShowPayload = null;
        });

        void this.osdWindow.loadFile(path.join(import.meta.dirname, 'layer-osd.html'));
    }

    private showLayer(payload: LayerOsdShowPayload): void {
        payload.appearance = { ...this.appearance };
        this.pendingShowPayload = payload;
        this.ensureOsdWindow();

        if (this.osdWindowLoaded) {
            this.flushPendingShow();
        }
    }

    private flushPendingShow(): void {
        if (!this.osdWindow
            || this.osdWindow.isDestroyed()
            || !this.osdWindowLoaded
            || !this.pendingShowPayload) {
            return;
        }

        const payload = this.pendingShowPayload;
        payload.appearance = { ...this.appearance };
        payload.animationsEnabled = this.settings.animationEnabled;
        this.pendingShowPayload = null;
        this.clearOsdHideTimer();
        this.positionOsdWindow(this.osdWindow);
        this.osdWindow.webContents.send(IpcEvents.layerOsd.showLayer, payload);
        if (!this.osdWindow.isVisible()) {
            this.osdWindow.showInactive();
        }
    }

    private hideLayerWindow(): void {
        if (!this.osdWindow || this.osdWindow.isDestroyed()) {
            return;
        }

        if (this.osdWindowLoaded) {
            this.osdWindow.webContents.send(IpcEvents.layerOsd.hideLayer, this.settings.animationEnabled);
        }
        if (!this.settings.animationEnabled) {
            this.clearOsdHideTimer();
            if (this.osdWindow.isVisible()) {
                this.osdWindow.hide();
            }
            return;
        }

        this.clearOsdHideTimer();
        this.osdHideTimer = setTimeout(() => {
            this.osdHideTimer = null;
            if (this.shownLayerNumber === undefined
                && this.osdWindow
                && !this.osdWindow.isDestroyed()
                && this.osdWindow.isVisible()) {
                this.osdWindow.hide();
            }
        }, OSD_FADE_DURATION_MS);
    }

    private clearOsdHideTimer(): void {
        if (this.osdHideTimer) {
            clearTimeout(this.osdHideTimer);
            this.osdHideTimer = null;
        }
    }

    private positionOsdWindow(osdWindow: BrowserWindow): void {
        const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
        const bounds = display.bounds;
        const width = Math.min(this.appearance.width, bounds.width);
        const height = Math.min(this.appearance.height, bounds.height);
        const x = Math.round(bounds.x + (bounds.width - width) * this.appearance.positionX);
        const y = Math.round(bounds.y + (bounds.height - height) * this.appearance.positionY);

        osdWindow.setBounds({ x, y, width, height });
    }
}

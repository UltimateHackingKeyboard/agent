import { LayerName } from '../config-serializer/config-items/layer-name.js';
import { LayerOsdAppearance } from '../models/layer-osd.js';
import { LayerOsdBaseLayerModifier } from '../models/layer-osd-base-layer-modifier.js';
import {
    DEFAULT_LAYER_OSD_APPEARANCE,
    DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER,
    DEFAULT_LAYER_OSD_HOLD_TIME_MS,
    MAX_LAYER_OSD_HEIGHT,
    MAX_LAYER_OSD_HOLD_TIME_MS,
    MAX_LAYER_OSD_OPACITY,
    MAX_LAYER_OSD_WIDTH,
    MIN_LAYER_OSD_BACKGROUND_OPACITY,
    MIN_LAYER_OSD_CONTENT_OPACITY,
    MIN_LAYER_OSD_HEIGHT,
    MIN_LAYER_OSD_HOLD_TIME_MS,
    MIN_LAYER_OSD_WIDTH,
} from './constants.js';

const FIRMWARE_LAYER_NUMBER_BASE = 0;
const FIRMWARE_LAYER_NUMBER_MOD = 1;
const FIRMWARE_LAYER_NUMBER_GUI = 11;

const HID_MODIFIER_LEFT_CTRL = 1 << 0;
const HID_MODIFIER_LEFT_SHIFT = 1 << 1;
const HID_MODIFIER_LEFT_ALT = 1 << 2;
const HID_MODIFIER_LEFT_GUI = 1 << 3;
const HID_MODIFIER_RIGHT_CTRL = 1 << 4;
const HID_MODIFIER_RIGHT_SHIFT = 1 << 5;
const HID_MODIFIER_RIGHT_ALT = 1 << 6;
const HID_MODIFIER_RIGHT_GUI = 1 << 7;

const LAYER_DISPLAY_NAMES: Record<number, string> = {
    [LayerName.base]: 'Base',
    [LayerName.mod]: 'Mod',
    [LayerName.fn]: 'Fn',
    [LayerName.mouse]: 'Mouse',
    [LayerName.fn2]: 'Fn2',
    [LayerName.fn3]: 'Fn3',
    [LayerName.fn4]: 'Fn4',
    [LayerName.fn5]: 'Fn5',
    [LayerName.shift]: 'Shift',
    [LayerName.control]: 'Ctrl',
    [LayerName.alt]: 'Alt',
    [LayerName.super]: 'Super',
};

export interface LayerOsdLayerState {
    activeLayerNumber: number;
    activeLayerHeld: boolean;
    pressedKeyCount: number;
    heldModifierMask: number;
    otherInputDuringHold: boolean;
    pendingDualRoleLayerNumber: number;
    baseLayerModifier: LayerOsdBaseLayerModifier;
}

export function clampLayerOsdHoldTime(value?: number): number {
    if (!Number.isFinite(value)) {
        return DEFAULT_LAYER_OSD_HOLD_TIME_MS;
    }

    return Math.min(Math.max(Math.round(value), MIN_LAYER_OSD_HOLD_TIME_MS), MAX_LAYER_OSD_HOLD_TIME_MS);
}

export function normalizeLayerOsdAppearance(
    value?: Partial<LayerOsdAppearance> & { opacity?: number }
): LayerOsdAppearance {
    const legacyOpacity = Number.isFinite(value?.opacity) ? value.opacity : undefined;
    const backgroundOpacity = finiteOrDefault(value?.backgroundOpacity, legacyOpacity ?? DEFAULT_LAYER_OSD_APPEARANCE.backgroundOpacity);
    const contentOpacity = finiteOrDefault(value?.contentOpacity, legacyOpacity ?? DEFAULT_LAYER_OSD_APPEARANCE.contentOpacity);
    const width = finiteOrDefault(value?.width, DEFAULT_LAYER_OSD_APPEARANCE.width);
    const height = finiteOrDefault(value?.height, DEFAULT_LAYER_OSD_APPEARANCE.height);
    const positionX = finiteOrDefault(value?.positionX, DEFAULT_LAYER_OSD_APPEARANCE.positionX);
    const positionY = finiteOrDefault(value?.positionY, DEFAULT_LAYER_OSD_APPEARANCE.positionY);

    return {
        backgroundOpacity: round(clamp(backgroundOpacity, MIN_LAYER_OSD_BACKGROUND_OPACITY, MAX_LAYER_OSD_OPACITY), 100),
        contentOpacity: round(clamp(contentOpacity, MIN_LAYER_OSD_CONTENT_OPACITY, MAX_LAYER_OSD_OPACITY), 100),
        width: Math.round(clamp(width, MIN_LAYER_OSD_WIDTH, MAX_LAYER_OSD_WIDTH)),
        height: Math.round(clamp(height, MIN_LAYER_OSD_HEIGHT, MAX_LAYER_OSD_HEIGHT)),
        positionX: round(clamp(positionX, 0, 1), 1000),
        positionY: round(clamp(positionY, 0, 1), 1000),
    };
}

function finiteOrDefault(value: number | undefined, defaultValue: number): number {
    return Number.isFinite(value) ? value : defaultValue;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function round(value: number, factor: number): number {
    return Math.round(value * factor) / factor;
}

export function isLayerOsdBaseLayerModifier(value: unknown): value is LayerOsdBaseLayerModifier {
    return Object.values(LayerOsdBaseLayerModifier).includes(value as LayerOsdBaseLayerModifier);
}

export function normalizeLayerOsdBaseLayerModifier(value: unknown): LayerOsdBaseLayerModifier {
    return isLayerOsdBaseLayerModifier(value)
        ? value
        : DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER;
}

export function getLayerOsdBaseLayerModifierMask(modifier: LayerOsdBaseLayerModifier): number {
    switch (modifier) {
        case LayerOsdBaseLayerModifier.Shift:
            return HID_MODIFIER_LEFT_SHIFT | HID_MODIFIER_RIGHT_SHIFT;
        case LayerOsdBaseLayerModifier.Control:
            return HID_MODIFIER_LEFT_CTRL | HID_MODIFIER_RIGHT_CTRL;
        case LayerOsdBaseLayerModifier.Alt:
            return HID_MODIFIER_LEFT_ALT | HID_MODIFIER_RIGHT_ALT;
        case LayerOsdBaseLayerModifier.Super:
            return HID_MODIFIER_LEFT_GUI | HID_MODIFIER_RIGHT_GUI;
    }
}

export function layerNumberToLayerName(layerNumber: number): LayerName | undefined {
    if (layerNumber === FIRMWARE_LAYER_NUMBER_BASE) {
        return LayerName.base;
    }

    if (!Number.isInteger(layerNumber)
        || layerNumber < FIRMWARE_LAYER_NUMBER_MOD
        || layerNumber > FIRMWARE_LAYER_NUMBER_GUI) {
        return undefined;
    }

    return (layerNumber - 1) as LayerName;
}

export function layerNameToLayerNumber(layerName: LayerName): number | undefined {
    if (layerName === LayerName.base) {
        return FIRMWARE_LAYER_NUMBER_BASE;
    }

    if (layerName < LayerName.mod || layerName > LayerName.super) {
        return undefined;
    }

    return layerName + 1;
}

export function getLayerDisplayName(layerName: LayerName): string {
    return LAYER_DISPLAY_NAMES[layerName] ?? '';
}

export function getFirmwareLayerDisplayName(layerNumber: number): string {
    const layerName = layerNumberToLayerName(layerNumber);

    return layerName === undefined ? '' : getLayerDisplayName(layerName);
}

export function resolveLayerOsdLayer(state: LayerOsdLayerState): number | undefined {
    if (state.pressedKeyCount !== 1 || state.otherInputDuringHold) {
        return undefined;
    }

    if (state.activeLayerHeld) {
        return state.activeLayerNumber;
    }

    if (state.pendingDualRoleLayerNumber > 0) {
        return state.pendingDualRoleLayerNumber;
    }

    const baseModifierMask = getLayerOsdBaseLayerModifierMask(state.baseLayerModifier);
    if (state.activeLayerNumber === FIRMWARE_LAYER_NUMBER_BASE
        && (state.heldModifierMask & baseModifierMask) !== 0) {
        return FIRMWARE_LAYER_NUMBER_BASE;
    }

    return undefined;
}

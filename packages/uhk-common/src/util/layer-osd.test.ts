import { describe, it } from 'node:test';

import { LayerName } from '../config-serializer/config-items/layer-name.js';
import { LayerOsdBaseLayerModifier } from '../models/layer-osd-base-layer-modifier.js';
import {
    DEFAULT_LAYER_OSD_APPEARANCE,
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
import {
    clampLayerOsdHoldTime,
    getFirmwareLayerDisplayName,
    getLayerOsdBaseLayerModifierMask,
    layerNameToLayerNumber,
    layerNumberToLayerName,
    normalizeLayerOsdAppearance,
    normalizeLayerOsdBaseLayerModifier,
    resolveLayerOsdLayer,
} from './layer-osd.js';
import { isDeviceProtocolSupportLayerOsd } from './is-device-protocol-support-layer-osd.js';

describe('layer OSD helpers', () => {
    it('clamps the OSD hold time', ({assert}) => {
        assert.equal(clampLayerOsdHoldTime(undefined), DEFAULT_LAYER_OSD_HOLD_TIME_MS);
        assert.equal(clampLayerOsdHoldTime(Number.NaN), DEFAULT_LAYER_OSD_HOLD_TIME_MS);
        assert.equal(clampLayerOsdHoldTime(1), MIN_LAYER_OSD_HOLD_TIME_MS);
        assert.equal(clampLayerOsdHoldTime(999999), MAX_LAYER_OSD_HOLD_TIME_MS);
        assert.equal(clampLayerOsdHoldTime(1500.4), 1500);
    });

    it('normalizes the OSD appearance', ({assert}) => {
        assert.deepEqual(normalizeLayerOsdAppearance(undefined), DEFAULT_LAYER_OSD_APPEARANCE);
        assert.deepEqual(normalizeLayerOsdAppearance({
            backgroundOpacity: 5,
            contentOpacity: 0,
            width: 10,
            height: 99999,
            positionX: -1,
            positionY: 2,
        }), {
            backgroundOpacity: MAX_LAYER_OSD_OPACITY,
            contentOpacity: MIN_LAYER_OSD_CONTENT_OPACITY,
            width: MIN_LAYER_OSD_WIDTH,
            height: MAX_LAYER_OSD_HEIGHT,
            positionX: 0,
            positionY: 1,
        });
        assert.deepEqual(normalizeLayerOsdAppearance({
            backgroundOpacity: -1,
            contentOpacity: 2,
            width: 10000,
            height: 1,
            positionX: 0.123456,
            positionY: 0.5,
        }), {
            backgroundOpacity: MIN_LAYER_OSD_BACKGROUND_OPACITY,
            contentOpacity: MAX_LAYER_OSD_OPACITY,
            width: MAX_LAYER_OSD_WIDTH,
            height: MIN_LAYER_OSD_HEIGHT,
            positionX: 0.123,
            positionY: 0.5,
        });
    });

    it('maps the legacy single opacity to both opacities', ({assert}) => {
        assert.deepEqual(normalizeLayerOsdAppearance({ opacity: 0.5 }), {
            ...DEFAULT_LAYER_OSD_APPEARANCE,
            backgroundOpacity: 0.5,
            contentOpacity: 0.5,
        });
    });

    it('normalizes the base layer trigger modifier', ({assert}) => {
        assert.equal(normalizeLayerOsdBaseLayerModifier('alt'), LayerOsdBaseLayerModifier.Alt);
        assert.equal(normalizeLayerOsdBaseLayerModifier('invalid'), LayerOsdBaseLayerModifier.Shift);
        assert.equal(normalizeLayerOsdBaseLayerModifier(undefined), LayerOsdBaseLayerModifier.Shift);
    });

    it('maps firmware layer numbers to layer names and back', ({assert}) => {
        const layers: Array<[number, LayerName, string]> = [
            [0, LayerName.base, 'Base'],
            [1, LayerName.mod, 'Mod'],
            [2, LayerName.fn, 'Fn'],
            [3, LayerName.mouse, 'Mouse'],
            [4, LayerName.fn2, 'Fn2'],
            [5, LayerName.fn3, 'Fn3'],
            [6, LayerName.fn4, 'Fn4'],
            [7, LayerName.fn5, 'Fn5'],
            [8, LayerName.shift, 'Shift'],
            [9, LayerName.control, 'Ctrl'],
            [10, LayerName.alt, 'Alt'],
            [11, LayerName.super, 'Super'],
        ];

        for (const [number, layerName, displayName] of layers) {
            assert.equal(layerNumberToLayerName(number), layerName);
            assert.equal(layerNameToLayerNumber(layerName), number);
            assert.equal(getFirmwareLayerDisplayName(number), displayName);
        }

        assert.equal(layerNumberToLayerName(12), undefined);
        assert.equal(layerNumberToLayerName(-1), undefined);
    });

    it('resolves the held layer only when a single key is pressed and no extra key was pressed', ({assert}) => {
        assert.equal(resolveLayerOsdLayer({
            activeLayerNumber: 2,
            activeLayerHeld: true,
            pressedKeyCount: 1,
            heldModifierMask: 0,
            otherInputDuringHold: false,
            pendingDualRoleLayerNumber: 0,
            baseLayerModifier: LayerOsdBaseLayerModifier.Shift,
        }), 2);

        assert.equal(resolveLayerOsdLayer({
            activeLayerNumber: 2,
            activeLayerHeld: true,
            pressedKeyCount: 1,
            heldModifierMask: 0,
            otherInputDuringHold: true,
            pendingDualRoleLayerNumber: 0,
            baseLayerModifier: LayerOsdBaseLayerModifier.Shift,
        }), undefined);

        assert.equal(resolveLayerOsdLayer({
            activeLayerNumber: 2,
            activeLayerHeld: true,
            pressedKeyCount: 2,
            heldModifierMask: 0,
            otherInputDuringHold: false,
            pendingDualRoleLayerNumber: 0,
            baseLayerModifier: LayerOsdBaseLayerModifier.Shift,
        }), undefined);
    });

    it('resolves the pending layer of a held dual-role key', ({assert}) => {
        assert.equal(resolveLayerOsdLayer({
            activeLayerNumber: 0,
            activeLayerHeld: false,
            pressedKeyCount: 1,
            heldModifierMask: 0,
            otherInputDuringHold: false,
            pendingDualRoleLayerNumber: 3,
            baseLayerModifier: LayerOsdBaseLayerModifier.Shift,
        }), 3);

        assert.equal(resolveLayerOsdLayer({
            activeLayerNumber: 0,
            activeLayerHeld: false,
            pressedKeyCount: 1,
            heldModifierMask: 0,
            otherInputDuringHold: true,
            pendingDualRoleLayerNumber: 3,
            baseLayerModifier: LayerOsdBaseLayerModifier.Shift,
        }), undefined);
    });

    it('resolves the base layer for the configured modifier hold', ({assert}) => {
        const state = {
            activeLayerNumber: 0,
            activeLayerHeld: false,
            pressedKeyCount: 1,
            heldModifierMask: getLayerOsdBaseLayerModifierMask(LayerOsdBaseLayerModifier.Control),
            otherInputDuringHold: false,
            pendingDualRoleLayerNumber: 0,
            baseLayerModifier: LayerOsdBaseLayerModifier.Control,
        };

        assert.equal(resolveLayerOsdLayer(state), 0);
        assert.equal(resolveLayerOsdLayer({
            ...state,
            baseLayerModifier: LayerOsdBaseLayerModifier.Alt,
        }), undefined);
    });

    it('gates the feature on device protocol 4.23.0', ({assert}) => {
        assert.equal(isDeviceProtocolSupportLayerOsd('4.22.0'), false);
        assert.equal(isDeviceProtocolSupportLayerOsd(undefined), false);
        assert.equal(isDeviceProtocolSupportLayerOsd('4.23.0'), true);
        assert.equal(isDeviceProtocolSupportLayerOsd('4.24.0'), true);
    });
});

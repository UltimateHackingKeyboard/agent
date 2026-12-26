import { LayerOsdAppearance } from '../models/layer-osd.js';
import { LayerOsdBaseLayerModifier } from '../models/layer-osd-base-layer-modifier.js';

export const AGENT_GITHUB_URL = 'https://github.com/UltimateHackingKeyboard/agent';
export const AGENT_CONTRIBUTORS_GITHUB_PAGE_URL = 'https://github.com/UltimateHackingKeyboard/agent/graphs/contributors';
export const AGENT_CONTRIBUTORS_GITHUB_API_URL = 'https://api.github.com/repos/UltimateHackingKeyboard/agent/contributors';
export const MAX_ALLOWED_MACROS = 255;
export const MAX_ALLOWED_MACROS_TOOLTIP = `No more than ${MAX_ALLOWED_MACROS} macros are supported.`;

export const DEFAULT_DEVICE_NAME = 'My UHK';

export const UHK_EEPROM_SIZE = 32768;
export const ERR_UPDATER_INVALID_SIGNATURE = 'ERR_UPDATER_INVALID_SIGNATURE';

/**
 * Time in milliseconds that the UHK bootloader waits for the mcumgr firmware update to start.
 * Agent sends this value to the device when it reenumerates it into bootloader mode, and also
 * uses it as the time budget to open the bootloader serial port.
 */
export const DEFAULT_BOOTLOADER_TIMEOUT_MS = 5000;
/**
 * Lower bound of the configurable bootloader timeout. A shorter timeout is not enough for the
 * bootloader to be detected on the slower hosts.
 */
export const MIN_BOOTLOADER_TIMEOUT_MS = 1000;
/**
 * Upper bound of the configurable bootloader timeout.
 */
export const MAX_BOOTLOADER_TIMEOUT_MS = 60000;

export const DEFAULT_LAYER_OSD_ENABLED = false;
export const DEFAULT_LAYER_OSD_HOLD_TIME_MS = 2000;
export const MIN_LAYER_OSD_HOLD_TIME_MS = 100;
export const MAX_LAYER_OSD_HOLD_TIME_MS = 10000;
export const DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER = LayerOsdBaseLayerModifier.Shift;
export const DEFAULT_LAYER_OSD_APPEARANCE: LayerOsdAppearance = Object.freeze({
    backgroundOpacity: 0.92,
    contentOpacity: 1,
    width: 780,
    height: 460,
    positionX: 0.5,
    positionY: 0.9,
});
export const MIN_LAYER_OSD_BACKGROUND_OPACITY = 0;
export const MIN_LAYER_OSD_CONTENT_OPACITY = 0.1;
export const MAX_LAYER_OSD_OPACITY = 1;
export const MIN_LAYER_OSD_WIDTH = 320;
export const MAX_LAYER_OSD_WIDTH = 2000;
export const MIN_LAYER_OSD_HEIGHT = 200;
export const MAX_LAYER_OSD_HEIGHT = 1200;

import { KeyLanguage } from './key-language.js';
import { LayerOsdAppearance } from './layer-osd.js';
import { LayerOsdBaseLayerModifier } from './layer-osd-base-layer-modifier.js';
import { MacroGroupingSettings } from './macro-grouping-settings.js';
import { RgbColorInterface } from './rgb-color-interface.js';

export enum AppTheme {
    System = 'system',
    Light = 'light',
    Dark = 'dark'
}

export interface ApplicationSettings {
    checkForUpdateOnStartUp: boolean;
    /**
     * Application main error panel height in percent.
     */
    errorPanelHeight?: number;
    everAttemptedSavingToKeyboard: boolean;
    animationEnabled?: boolean;
    appTheme?: AppTheme;
    /**
     * Scancode-to-symbol mapping used for keymap labels and scancode dropdowns.
     * Agent-only setting; not part of the UHK user configuration.
     */
    keyLanguage?: KeyLanguage;
    backlightingColorPalette?: Array<RgbColorInterface>
    /**
     * If true, the keyboard halves are joined together in the UI independently of the actual keyboard state.
     * If extra module is connected then ignore this setting.
     */
    keyboardHalvesAlwaysJoined?: boolean;
    /**
     * If true, minimizing the Agent window hides it to the system tray instead of the taskbar.
     */
    minimizeToTray?: boolean;
    /**
     * Smart Macro panel width in percent;
     */
    smartMacroPanelWidth?: number;
    /**
     * If true, the Advanced settings menu is shown on Agent startup.
     */
    alwaysEnableAdvancedMode?: boolean;
    /**
     * Sidebar macro grouping preferences.
     */
    macroGrouping?: Partial<MacroGroupingSettings>;
    /**
     * Absolute path of a configuration file in a folder that is synced between computers
     * (for example Dropbox, Google Drive, or a network share). When set, Agent exports the
     * current configuration there and can offer to apply changes made on the other computer.
     */
    sharedConfigurationFilePath?: string;
    /**
     * If true, Agent watches the shared configuration file and prompts to apply it when it
     * changes on the other computer. Requires sharedConfigurationFilePath to be set.
     */
    detectSharedConfigurationChanges?: boolean;
    /**
     * Time in milliseconds that the bootloader waits for the firmware update to start.
     * Hosts that are slow to expose the bootloader serial port may need a higher value.
     * When unset then DEFAULT_BOOTLOADER_TIMEOUT_MS is used.
     */
    bootloaderTimeout?: number;
    /**
     * If true, holding a layer switcher or modifier key alone shows an on-screen display
     * with the relevant layer after the configured delay.
     */
    layerOsdEnabled?: boolean;
    /**
     * Time in milliseconds a layer or modifier key must be held alone before the layer OSD appears.
     * When unset then DEFAULT_LAYER_OSD_HOLD_TIME_MS is used.
     */
    layerOsdHoldTime?: number;
    /**
     * Modifier key whose hold alone triggers showing the base layer.
     */
    layerOsdBaseLayerModifier?: LayerOsdBaseLayerModifier;
    /**
     * Opacity, size, and position of the layer OSD.
     */
    layerOsdAppearance?: Partial<LayerOsdAppearance> & { opacity?: number };
}

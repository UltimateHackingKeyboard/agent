import { ROUTER_NAVIGATION, RouterNavigationAction } from '@ngrx/router-store';
import {
    AppTheme,
    clampLayerOsdHoldTime,
    CommandLineArgs,
    DEFAULT_KEY_LANGUAGE,
    DEFAULT_LAYER_OSD_APPEARANCE,
    DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER,
    DEFAULT_LAYER_OSD_ENABLED,
    DEFAULT_LAYER_OSD_HOLD_TIME_MS,
    DEFAULT_MACRO_GROUPING_SETTINGS,
    disableAgentUpgradeProtection,
    HardwareConfiguration,
    KeyboardLayout,
    KeyLanguage,
    LayerOsdAppearance,
    LayerOsdBaseLayerModifier,
    MacroGroupingSettings,
    Notification,
    normalizeLayerOsdBaseLayerModifier,
    normalizeLayerOsdAppearance,
    NotificationType,
    runInElectron,
    SharedConfigApplyData,
    UserConfiguration,
} from 'uhk-common';

import { normalizeMacroGroupingSettings } from '../../util/group-macros-by-name';

import * as App from '../actions/app';
import { ActionTypes as UserConfigActionTypes, SaveUserConfigSuccessAction } from '../actions/user-config';
import { ActionTypes as DeviceActionTypes, ConnectionStateChangedAction } from '../actions/device';

const DEFAULT_ERROR_PANEL_HEIGHT = 10;

export interface State {
    appTheme: AppTheme;
    keyLanguage: KeyLanguage;
    animationEnabled: boolean;
    layerOsdEnabled: boolean;
    layerOsdHoldTime: number;
    layerOsdBaseLayerModifier: LayerOsdBaseLayerModifier;
    layerOsdAppearance: LayerOsdAppearance;
    minimizeToTray: boolean;
    errorPanelHeight: number;
    isRunningOnWayland: boolean;
    isFlatpak: boolean;
    started: boolean;
    commandLineArgs: CommandLineArgs;
    undoableNotification?: Notification;
    navigationCountAfterNotification: number;
    prevUserConfig?: UserConfiguration;
    runningInElectron: boolean;
    configLoading: boolean;
    configurationLoadingProgress: number;
    hardwareConfig?: HardwareConfiguration;
    privilegeWhatWillThisDoClicked: boolean;
    permissionError?: unknown;
    platform?: string;
    osVersion?: string;
    keypressCapturing: boolean;
    everAttemptedSavingToKeyboard: boolean;
    macroGrouping: MacroGroupingSettings;
    udevFileContent: string;
    sharedConfigurationFilePath?: string;
    detectSharedConfigurationChanges: boolean;
    sharedConfigChange?: SharedConfigApplyData;
}

export const initialState: State = {
    appTheme: AppTheme.System,
    keyLanguage: DEFAULT_KEY_LANGUAGE,
    animationEnabled: true,
    layerOsdEnabled: DEFAULT_LAYER_OSD_ENABLED,
    layerOsdHoldTime: DEFAULT_LAYER_OSD_HOLD_TIME_MS,
    layerOsdBaseLayerModifier: DEFAULT_LAYER_OSD_BASE_LAYER_MODIFIER,
    layerOsdAppearance: { ...DEFAULT_LAYER_OSD_APPEARANCE },
    minimizeToTray: false,
    errorPanelHeight: DEFAULT_ERROR_PANEL_HEIGHT,
    isRunningOnWayland: false,
    isFlatpak: false,
    started: false,
    commandLineArgs: {},
    navigationCountAfterNotification: 0,
    runningInElectron: runInElectron(),
    configLoading: true,
    configurationLoadingProgress: 0,
    privilegeWhatWillThisDoClicked: false,
    keypressCapturing: false,
    everAttemptedSavingToKeyboard: false,
    macroGrouping: DEFAULT_MACRO_GROUPING_SETTINGS,
    udevFileContent: '',
    detectSharedConfigurationChanges: false
};

export function reducer(
    state = initialState,
    action: App.Actions | RouterNavigationAction | SaveUserConfigSuccessAction | ConnectionStateChangedAction): State {
    switch (action.type) {
        case App.ActionTypes.AppStarted: {
            return {
                ...state,
                started: true
            };
        }

        case App.ActionTypes.ApplyAppStartInfo: {
            const payload = (action as App.ApplyAppStartInfoAction).payload;

            return {
                ...state,
                commandLineArgs: payload.commandLineArgs,
                isRunningOnWayland: payload.isRunningOnWayland,
                isFlatpak: payload.isFlatpak,
                platform: payload.platform,
                osVersion: payload.osVersion,
                udevFileContent: payload.udevFileContent
            };
        }

        case App.ActionTypes.AppShowNotification: {
            const currentAction = <App.ShowNotificationAction>action;
            if (currentAction.payload.type !== NotificationType.Undoable) {
                return state;
            }
            return {
                ...state,
                undoableNotification: currentAction.payload,
                navigationCountAfterNotification: 0
            };
        }

        case App.ActionTypes.ErrorPanelSizeChanged: {
            return {
                ...state,
                errorPanelHeight: (action as App.ErrorPanelSizeChangedAction).payload
            };
        }

        // Required to dismiss the undoNotification dialog, when user navigate in the app.
        // When deleted a keymap or macro the app automaticaly navigate to other keymap, or macro, so
        // so we have to count the navigations and when reach the 2nd then remove the dialog.
        case ROUTER_NAVIGATION: {
            const newState = { ...state };
            newState.navigationCountAfterNotification++;

            if (newState.navigationCountAfterNotification > 1) {
                newState.undoableNotification = null;
            }

            return newState;
        }

        case App.ActionTypes.UndoLastSuccess:
        case App.ActionTypes.DismissUndoNotification: {
            return {
                ...state,
                undoableNotification: null
            };
        }

        case UserConfigActionTypes.LoadUserConfigSuccess:
        case UserConfigActionTypes.SaveUserConfigSuccess: {
            return {
                ...state,
                prevUserConfig: (action as SaveUserConfigSuccessAction).payload,
                configLoading: false
            };
        }

        case UserConfigActionTypes.LoadConfigFromDevice:
        case UserConfigActionTypes.LoadUserConfig: {
            return {
                ...state,
                configLoading: true,
                configurationLoadingProgress: 0
            };
        }

        case App.ActionTypes.ConfigurationLoadingProgressChanged: {
            const progress = (action as App.ConfigurationLoadingProgressChangedAction).payload;

            return {
                ...state,
                configurationLoadingProgress: progress
            };
        }

        case App.ActionTypes.LoadHardwareConfigurationSuccess:
            return {
                ...state,
                hardwareConfig: (action as App.LoadHardwareConfigurationSuccessAction).payload
            };

        case DeviceActionTypes.ConnectionStateChanged: {
            const connectionState = (action as ConnectionStateChangedAction).payload;

            if (connectionState && connectionState.connectedDevice) {
                return state;
            }

            return {
                ...state,
                hardwareConfig: null,
                configurationLoadingProgress: 0
            };
        }

        case App.ActionTypes.PrivilegeWhatWillThisDo:
            return {
                ...state,
                privilegeWhatWillThisDoClicked: true
            };

        case App.ActionTypes.SetupPermissionError:
            return {
                ...state,
                permissionError: (action as App.SetupPermissionErrorAction).payload
            };

        case DeviceActionTypes.SetPrivilegeOnLinux:
            return {
                ...state,
                permissionError: null
            };

        case App.ActionTypes.StartKeypressCapturing:
            return {
                ...state,
                keypressCapturing: true
            };

        case App.ActionTypes.StopKeypressCapturing:
            return {
                ...state,
                keypressCapturing: false
            };

        case App.ActionTypes.LoadApplicationSettingsSuccess: {
            const settings = (action as App.LoadApplicationSettingsSuccessAction).payload;

            return {
                ...state,
                errorPanelHeight: settings.errorPanelHeight || DEFAULT_ERROR_PANEL_HEIGHT,
                everAttemptedSavingToKeyboard: settings.everAttemptedSavingToKeyboard,
                animationEnabled: settings.animationEnabled,
                layerOsdEnabled: settings.layerOsdEnabled ?? DEFAULT_LAYER_OSD_ENABLED,
                layerOsdHoldTime: clampLayerOsdHoldTime(settings.layerOsdHoldTime),
                layerOsdBaseLayerModifier: normalizeLayerOsdBaseLayerModifier(settings.layerOsdBaseLayerModifier),
                layerOsdAppearance: normalizeLayerOsdAppearance(settings.layerOsdAppearance),
                appTheme: settings.appTheme || AppTheme.System,
                keyLanguage: settings.keyLanguage || DEFAULT_KEY_LANGUAGE,
                macroGrouping: normalizeMacroGroupingSettings(settings.macroGrouping),
                minimizeToTray: settings.minimizeToTray ?? false,
                sharedConfigurationFilePath: settings.sharedConfigurationFilePath,
                detectSharedConfigurationChanges: !!settings.sharedConfigurationFilePath
                    && !!settings.detectSharedConfigurationChanges,
            };
        }

        case DeviceActionTypes.SaveConfiguration:
            return {
                ...state,
                everAttemptedSavingToKeyboard: true
            };

        case App.ActionTypes.ToggleAnimationEnabled:
            return {
                ...state,
                animationEnabled: (action as App.ToggleAnimationEnabledAction).payload
            };

        case App.ActionTypes.ToggleLayerOsdEnabled:
            return {
                ...state,
                layerOsdEnabled: (action as App.ToggleLayerOsdEnabledAction).payload
            };

        case App.ActionTypes.SetLayerOsdHoldTime:
            return {
                ...state,
                layerOsdHoldTime: clampLayerOsdHoldTime((action as App.SetLayerOsdHoldTimeAction).payload)
            };

        case App.ActionTypes.SetLayerOsdBaseLayerModifier:
            return {
                ...state,
                layerOsdBaseLayerModifier: normalizeLayerOsdBaseLayerModifier((action as App.SetLayerOsdBaseLayerModifierAction).payload)
            };

        case App.ActionTypes.SetLayerOsdAppearance:
            return {
                ...state,
                layerOsdAppearance: normalizeLayerOsdAppearance({
                    ...state.layerOsdAppearance,
                    ...(action as App.SetLayerOsdAppearanceAction).payload,
                })
            };

        case App.ActionTypes.SetMacroGroupingSettings:
            return {
                ...state,
                macroGrouping: normalizeMacroGroupingSettings({
                    ...state.macroGrouping,
                    ...(action as App.SetMacroGroupingSettingsAction).payload
                })
            };

        case App.ActionTypes.ToggleMinimizeToTray:
            return {
                ...state,
                minimizeToTray: (action as App.ToggleMinimizeToTrayAction).payload
            };

        case App.ActionTypes.SetAppTheme:
            return {
                ...state,
                appTheme: (action as App.SetAppThemeAction).payload
            };

        case App.ActionTypes.SetKeyLanguage:
            return {
                ...state,
                keyLanguage: (action as App.SetKeyLanguageAction).payload
            };

        case App.ActionTypes.SetSharedConfigurationFilePath: {
            const filePath = (action as App.SetSharedConfigurationFilePathAction).payload;

            return {
                ...state,
                sharedConfigurationFilePath: filePath,
                detectSharedConfigurationChanges: filePath ? state.detectSharedConfigurationChanges : false
            };
        }

        case App.ActionTypes.SetDetectSharedConfigurationChanges:
            return {
                ...state,
                detectSharedConfigurationChanges: !!state.sharedConfigurationFilePath
                    && (action as App.SetDetectSharedConfigurationChangesAction).payload
            };

        case App.ActionTypes.SharedConfigChangeDetected:
            return {
                ...state,
                sharedConfigChange: (action as App.SharedConfigChangeDetectedAction).payload
            };

        case App.ActionTypes.DismissSharedConfigChange:
            return {
                ...state,
                sharedConfigChange: undefined
            };

        default:
            return state;
    }
}

export const disableUpdateAgentProtection = (state: State) => disableAgentUpgradeProtection(state.commandLineArgs);
export const getErrorPanelHeight = (state: State) => state.errorPanelHeight;
export const getUndoableNotification = (state: State) => state.undoableNotification;
export const getPrevUserConfiguration = (state: State) => state.prevUserConfig;
export const runningInElectron = (state: State) => state.runningInElectron;

export const getKeyboardLayout = (state: State): KeyboardLayout => {
    if (state.hardwareConfig && state.hardwareConfig.isIso) {
        return KeyboardLayout.ISO;
    }

    return KeyboardLayout.ANSI;
};
export const deviceConfigurationLoaded = (state: State) => !state.runningInElectron ? true : !!state.hardwareConfig;
export const getConfigurationLoadingProgress = (state: State): number => state.configurationLoadingProgress;

export const runningOnNotSupportedWindows = (state: State): boolean => {
    if (!state.osVersion || state.platform !== 'win32') {
        return false;
    }

    const version = state.osVersion.split('.');
    const osMajor = +version[0];
    const osMinor = +version[1];

    return osMajor < 6 || (osMajor === 6 && osMinor < 2);
};

export const keypressCapturing = (state: State): boolean => state.keypressCapturing;
export const getEverAttemptedSavingToKeyboard = (state: State): boolean => state.everAttemptedSavingToKeyboard;
export const getUdevFileContent = (state: State): string => state.udevFileContent;
export const getAnimationEnabled = (state: State): boolean => state.animationEnabled;
export const getLayerOsdEnabled = (state: State): boolean => state.layerOsdEnabled;
export const getLayerOsdHoldTime = (state: State): number => state.layerOsdHoldTime;
export const getLayerOsdBaseLayerModifier = (state: State): LayerOsdBaseLayerModifier => state.layerOsdBaseLayerModifier;
export const getLayerOsdAppearance = (state: State): LayerOsdAppearance => state.layerOsdAppearance;
export const getMacroGroupingSettings = (state: State): MacroGroupingSettings => state.macroGrouping;
export const getMinimizeToTray = (state: State): boolean => state.minimizeToTray;
export const getAppTheme = (state: State): AppTheme => state.appTheme;
export const getKeyLanguage = (state: State): KeyLanguage => state.keyLanguage;
export const getSharedConfigurationFilePath = (state: State): string | undefined => state.sharedConfigurationFilePath;
export const getDetectSharedConfigurationChanges = (state: State): boolean => state.detectSharedConfigurationChanges;
export const getSharedConfigChange = (state: State): SharedConfigApplyData | undefined => state.sharedConfigChange;
export const getHardwareConfiguration = (state: State): HardwareConfiguration => state.hardwareConfig;
export const getPlatform = (state: State): string => state.platform;
export const isColorPickerEyeDropperEnabled = (state: State): boolean => !state.isRunningOnWayland;

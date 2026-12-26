export class App {
    public static readonly appStarted = 'app-started';
    public static readonly getAppStartInfo = 'app-get-start-info';
    public static readonly getAppStartInfoReply = 'app-get-start-info-reply';
    public static readonly exit = 'app-exit';
    public static readonly openConfigFolder = 'open-config-folder';
    public static readonly getAgentDataFolder = 'app-get-agent-data-folder';
    public static readonly openUrl = 'open-url';
    public static readonly getConfig = 'app-get-config';
    public static readonly minimizeToTrayChanged = 'app-minimize-to-tray-changed';
    public static readonly minimizeToTrayDisabledOnLinux = 'app-minimize-to-tray-disabled-on-linux';
    public static readonly setConfig = 'app-set-config';
}

export class AutoUpdate {
    public static readonly checkingForUpdate = 'checking-for-update';
    public static readonly updateAvailable = 'update-available';
    public static readonly updateNotAvailable = 'update-not-available';
    public static readonly autoUpdateError = 'auto-update-error';
    public static readonly autoUpdateDownloaded = 'update-downloaded';
    public static readonly autoUpdateDownloadProgress = 'auto-update-download-progress';
    public static readonly updateAndRestart = 'update-and-restart';
    public static readonly downloadUpdate = 'download-update';
    public static readonly checkForUpdate = 'check-for-update';
    public static readonly checkForUpdateNotAvailable = 'check-for-update-not-available';
}

export class Device {
    public static readonly areBleAddressesPaired = 'device-are-ble-addresses-paired';
    public static readonly areBleAddressesPairedReply = 'device-are-ble-addresses-paired-reply';
    public static readonly changeKeyboardLayout = 'device-change-keyboard-layout';
    public static readonly changeKeyboardLayoutReply = 'device-change-keyboard-layout-reply';
    public static readonly deleteUserConfigHistory = 'device-delete-user-config-history';
    public static readonly deleteUserConfigHistoryReply = 'device-delete-user-config-history-reply';
    public static readonly dongleVersionInfoLoaded = 'device-dongle-version-info-loaded';
    public static readonly eraseBleSettings = 'device-erase-ble-settings';
    public static readonly eraseBleSettingsReply = 'device-erase-ble-settings-reply';
    public static readonly execShellCommandOnDongle = 'device-exec-shell-command-on-dongle';
    public static readonly execShellCommandOnLeftHalf = 'device-exec-shell-command-on-left-half';
    public static readonly execShellCommandOnRightHalf = 'device-exec-shell-command-on-right-half';
    public static readonly hardwareModulesLoaded = 'device-hardware-modules-loaded';
    public static readonly isDongleZephyrLoggingEnabled = 'device-is-dongle-zephyr-logging-enabled';
    public static readonly isDongleZephyrLoggingEnabledReply = 'device-is-dongle-zephyr-logging-enabled-reply';
    public static readonly isLeftHalfZephyrLoggingEnabled = 'device-is-left-half-zephyr-logging-enabled';
    public static readonly isLeftHalfZephyrLoggingEnabledReply = 'device-is-left-half-zephyr-logging-enabled-reply';
    public static readonly isRightHalfZephyrLoggingEnabled = 'device-is-right-half-zephyr-logging-enabled';
    public static readonly isRightHalfZephyrLoggingEnabledReply = 'device-is-right-half-zephyr-logging-enabled-reply';
    public static readonly setPrivilegeOnLinux = 'set-privilege-on-linux';
    public static readonly setPrivilegeOnLinuxReply = 'set-privilege-on-linux-reply';
    public static readonly deviceConnectionStateChanged = 'device-connection-state-changed';
    public static readonly saveUserConfiguration = 'device-save-user-configuration';
    public static readonly saveUserConfigurationProgress = 'device-save-user-configuration-progress';
    public static readonly saveUserConfigurationReply = 'device-save-user-configuration-reply';
    public static readonly loadConfigurations = 'device-load-configuration';
    public static readonly loadConfigurationProgress = 'device-load-configuration-progress';
    public static readonly loadConfigurationReply = 'device-load-configuration-reply';
    public static readonly updateFirmware = 'device-update-firmware';
    public static readonly updateFirmwareJson = 'device-update-firmware-json';
    public static readonly updateFirmwareReply = 'device-update-firmware-reply';
    public static readonly firmwareUpgradeConnectPrompt = 'device-firmware-upgrade-connect-prompt';
    public static readonly moduleFirmwareUpgradeProgress = 'device-module-firmware-upgrade-progress';
    public static readonly moduleFirmwareUpgradeSkip = 'device-module-firmware-upgrade-skip';
    public static readonly moduleFirmwareUpgrading = 'device-module-firmware-upgrading';
    public static readonly startConnectionPoller = 'device-start-connection-poller';
    public static readonly recoveryDevice = 'device-recovery';
    public static readonly recoveryDeviceReply = 'device-recovery-reply';
    public static readonly recoveryModule = 'device-module';
    public static readonly recoveryModuleReply = 'device-module-reply';
    public static readonly enableUsbStackTest = 'enable-usb-stack-test';
    public static readonly readConfigSizes = 'device-read-config-sizes';
    public static readonly readConfigSizesReply = 'device-read-config-sizes-reply';
    public static readonly loadUserConfigHistory = 'device-load-user-config-history';
    public static readonly loadUserConfigHistoryReply = 'device-load-user-config-history-reply';
    public static readonly getUserConfigFromHistory = 'device-get-user-config-from-history';
    public static readonly getUserConfigFromHistoryReply = 'device-get-user-config-from-history-reply';
    public static readonly statusBufferChanged = 'device-status-buffer-changed';
    public static readonly toggleI2cDebugging = 'device-toggle-i2c-debugging';
    public static readonly toggleDongleZephyrLogging = 'device-toggle-dongle-zephyr-logging';
    public static readonly toggleLeftHalfZephyrLogging = 'device-toggle-left-half-zephyr-logging';
    public static readonly toggleRightHalfZephyrLogging = 'device-toggle-right-half-zephyr-logging';
    public static readonly deleteHostConnection = 'device-delete-host-connection';
    public static readonly deleteHostConnectionSuccess = 'device-delete-host-connection-success';
    public static readonly deleteHostConnectionFailed = 'device-delete-host-connection-failed';
    public static readonly startDonglePairing = 'device-start-dongle-pairing';
    public static readonly donglePairingSuccess = 'device-dongle-pairing-success';
    public static readonly donglePairingFailed = 'device-dongle-pairing-failed';
    public static readonly startLeftHalfPairing = 'device-start-left-half-pairing';
    public static readonly leftHalfPairingSuccess = 'device-left-half-pairing-success';
    public static readonly leftHalfPairingFailed = 'device-left-half-pairing-failed';
    public static readonly i2cWatchdogCounterChanged = 'device-i2c-watchdog-counter-changed';
    public static readonly zephyrLog = 'device-zephyr-log';
}

export class SmartMacroDoc {
    public static readonly downloadDocumentation = 'smart-macro-doc-service-download-documentation';
    public static readonly downloadDocumentationReply = 'smart-macro-doc-service-download-documentation-reply';
    public static readonly referenceManualReply = 'smart-macro-doc-service-reference-manual-reply';
    public static readonly serviceListening = 'smart-macro-doc-service-listening';
}

export class FileDialog {
    public static readonly openUserConfig = 'file-dialog-open-user-config';
    public static readonly saveUserConfig = 'file-dialog-save-user-config';
    public static readonly selectSharedConfig = 'file-dialog-select-shared-config';
    public static readonly getDefaultSharedConfig = 'file-dialog-get-default-shared-config';
    public static readonly listUserConfigFiles = 'file-dialog-list-user-config-files';
    public static readonly readUserConfigFile = 'file-dialog-read-user-config-file';
}

export class SharedConfig {
    public static readonly configure = 'shared-config-configure';
    public static readonly write = 'shared-config-write';
    public static readonly acknowledge = 'shared-config-acknowledge';
    public static readonly changeDetected = 'shared-config-change-detected';
}

export class LayerOsd {
    public static readonly requestLayerSvg = 'layer-osd-request-layer-svg';
    public static readonly layerSvgReply = 'layer-osd-layer-svg-reply';
    public static readonly showLayer = 'layer-osd-show-layer';
    public static readonly hideLayer = 'layer-osd-hide-layer';
    public static readonly openEditor = 'layer-osd-open-editor';
    public static readonly applyAppearance = 'layer-osd-apply-appearance';
    public static readonly editorInit = 'layer-osd-editor-init';
    public static readonly editorPreview = 'layer-osd-editor-preview';
    public static readonly editorAppearanceChanged = 'layer-osd-editor-appearance-changed';
    public static readonly editorClose = 'layer-osd-editor-close';
}

export class IpcEvents {
    public static readonly app = App;
    public static readonly autoUpdater = AutoUpdate;
    public static readonly device = Device;
    public static readonly fileDialog = FileDialog;
    public static readonly layerOsd = LayerOsd;
    public static readonly sharedConfig = SharedConfig;
    public static readonly smartMacroDoc = SmartMacroDoc;
}

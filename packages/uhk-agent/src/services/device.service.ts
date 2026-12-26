import { ipcMain } from 'electron';
import { cloneDeep, isEqual } from 'lodash';
import { Device } from 'node-hid';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import {
    ALL_UHK_DEVICES,
    AreBleAddressesPairedIpcResponse,
    BackupUserConfigurationInfo,
    ChangeKeyboardLayoutIpcResponse,
    clampBootloaderTimeout,
    CommandLineArgs,
    ConfigurationReply,
    convertBleAddressArrayToString,
    convertBleStringToNumberArray,
    CurrentlyUpdatingModuleInfo,
    DeviceConnectionState,
    escapeZephyrControlChars,
    findUhkModuleById,
    FirmwareJson,
    FIRMWARE_UPGRADE_METHODS,
    FirmwareUpgradeConnectPrompt,
    FirmwareUpgradeIpcResponse,
    getHardwareConfigFromDeviceResponse,
    getUserConfigFromDeviceResponse,
    HardwareConfiguration,
    HardwareModules,
    IpcEvents,
    IpcResponse,
    isDeviceProtocolSupportFirmwareChecksum,
    isDeviceProtocolSupportGitInfo,
    isDeviceProtocolSupportStatusError,
    isVersionGte,
    isVersionLt,
    isSameFirmware,
    KeyboardLayout,
    LEFT_HALF_MODULE,
    LeftSlotModules,
    LogService,
    mapObjectToUserConfigBinaryBuffer,
    ModuleFirmwareUpgradeProgress,
    ModuleFirmwareUpgradeSkipInfo,
    ModuleFirmwareUpgradeSkipReason,
    ModuleInfo,
    ModuleSlotToId,
    RecoveryDeviceInfo,
    RIGHT_HALF_FIRMWARE_UPGRADE_MODULE_NAME,
    RightSlotModules,
    SaveUserConfigurationData,
    shouldUpgradeFirmware,
    SHELL_COMMAND_TOO_LONG_ERROR,
    simulateInvalidUserConfigError,
    UHK_60_DEVICE,
    UHK_60_V2_DEVICE,
    UHK_80_DEVICE,
    UHK_80_DEVICE_LEFT,
    UHK_DEVICE_IDS,
    UHK_DEVICE_IDS_TYPE,
    UHK_DONGLE,
    UHK_MODULE_IDS,
    UHK_MODULES,
    UhkDeviceProduct,
    UhkModule,
    UpdateFirmwareData,
    UploadFileData,
    VERSIONS,
    ZephyrLogEntry,
} from 'uhk-common';
import {
    checkFirmwareAndDeviceCompatibility,
    ConfigBufferId,
    convertBufferToIntArray,
    DevicePropertyIds,
    EnumerationModes,
    findDeviceConfigInFirmwareJson,
    getCurrentUhkDeviceProduct,
    getCurrentUhkDongleHID,
    getCurrenUhk80LeftHID,
    getDeviceFirmwarePath,
    getFirmwarePackageJson,
    getModuleFirmwarePath,
    isUhkDeviceConnected,
    isUkhKeyboardConnected,
    readUhkResponseAs0EndString,
    snooze,
    TmpFirmware,
    UhkHidDevice,
    UhkOperations,
    UpdateDeviceFirmwareOptions,
    usbDeviceJsonFormatter,
    UsbVariables,
    waitForDevices,
    waitUntil,
} from 'uhk-usb';
import {
    backupUserConfiguration,
    copySmartMacroDocToWebserver,
    deleteUserConfigHistory,
    getApplicationSettings,
    getBackupUserConfigurationContent,
    getDefaultFirmwarePath,
    getSmartMacroDocRootPath,
    getUserConfigFromHistoryAsync,
    loadUserConfigHistoryAsync,
    makeFolderWriteableToUserOnLinux,
    saveTmpFirmware,
    saveUserConfigHistoryAsync
} from '../util';

import { LayerOsdService } from './layer-osd.service';
import { QueueManager } from './queue-manager';
import { ZephyrLogService } from './zephyr-log.service';

// the poller iterates at most every 250ms, so it is at least 10 seconds
const DONGLE_BOND_POLL_ITERATIONS = 40;

const DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE = '4.21.0';

const UHK80_LEFT_HALF_CONNECT_MESSAGE = 'To continue the firmware upgrade, now connect the left half via USB. (You can disconnect the right half or use a second USB cable.)';
const UHK80_RIGHT_HALF_CONNECT_MESSAGE = 'To finish the firmware upgrade, now connect the right half via USB. (You can disconnect the left half or use a second USB cable.)';

interface UpdateModuleFirmwareOptions {
    eventSender: Electron.WebContents;
    forceUpgrade: boolean;
    hardwareModules: HardwareModules;
    moduleSlotId: ModuleSlotToId;
    packageJson: FirmwareJson;
    uhkDeviceProduct: UhkDeviceProduct;
    uhkDeviceProtocolVersion: string;
}

const getConnectedUhk80LeftHID = (): Promise<Device> => getCurrenUhk80LeftHID()
    .then(device => device ?? Promise.reject(new Error('The UHK 80 left half is not connected via USB.')));

/**
 * IpcMain pair of the UHK Communication
 * Functionality:
 * - Send UserConfiguration to the UHK Device
 * - Read UserConfiguration from the UHK Device
 */
export class DeviceService {
    private _pollerAllowed: boolean;
    private _uhkDevicePolling: boolean;
    private _checkStatusBuffer: boolean;
    private dongleZephyrLogService: ZephyrLogService;
    private leftHalfZephyrLogService: ZephyrLogService;
    private queueManager = new QueueManager();
    private wasCalledSaveUserConfiguration = false;
    private isI2cDebuggingEnabled = false;
    private i2cWatchdogRecoveryCounter = -1;
    private savedState: DeviceConnectionState;

    constructor(private logService: LogService,
                private win: Electron.BrowserWindow,
                private device: UhkHidDevice,
                private operations: UhkOperations,
                private options: CommandLineArgs,
                private rootDir: string,
                private layerOsdService: LayerOsdService
    ) {
        this.dongleZephyrLogService =  new ZephyrLogService({
            cliArgs: this.options,
            currentDeviceFn: getCurrentUhkDongleHID,
            logService: this.logService,
            ipcEvents: {
                execShellCommand: IpcEvents.device.execShellCommandOnDongle,
                isZephyrLoggingEnabled: IpcEvents.device.isDongleZephyrLoggingEnabled,
                isZephyrLoggingEnabledReply: IpcEvents.device.isDongleZephyrLoggingEnabledReply,
                toggleZephyrLogging: IpcEvents.device.toggleDongleZephyrLogging,
            },
            rootDir: this.rootDir,
            uhkDeviceProduct: UHK_DONGLE,
            win: this.win,
        })
        this.leftHalfZephyrLogService =  new ZephyrLogService({
            cliArgs: this.options,
            currentDeviceFn: getCurrenUhk80LeftHID,
            logService: this.logService,
            ipcEvents: {
                execShellCommand: IpcEvents.device.execShellCommandOnLeftHalf,
                isZephyrLoggingEnabled: IpcEvents.device.isLeftHalfZephyrLoggingEnabled,
                isZephyrLoggingEnabledReply: IpcEvents.device.isLeftHalfZephyrLoggingEnabledReply,
                toggleZephyrLogging: IpcEvents.device.toggleLeftHalfZephyrLogging,
            },
            rootDir: this.rootDir,
            uhkDeviceProduct: UHK_80_DEVICE_LEFT,
            win: this.win,
        })
        this.uhkDevicePoller()
            .catch(error => {
                this.logService.error('[DeviceService] UHK Device poller error', error);
            });

        this.device.getUdevInfoAsync()
            .then(info => {
                this.logService.misc('[DeviceService] Udev info:', info);
            })
            .catch(error => {
                this.logService.misc('[DeviceService] Cannot query udev info:', error);
            });

        ipcMain.on(IpcEvents.device.areBleAddressesPaired, (...args) => {
            this.queueManager.add({
                method: this.areBleAddressesPaired,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.changeKeyboardLayout, (...args) => {
            this.queueManager.add({
                method: this.changeKeyboardLayout,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.deleteHostConnection, (...args) => {
            this.queueManager.add({
                method: this.deleteHostConnection,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.eraseBleSettings, (...args) => {
            this.queueManager.add({
                method: this.eraseBleSettings,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.execShellCommandOnRightHalf, (...args) => {
            this.queueManager.add({
                method: this.execShellCommand,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        ipcMain.on(IpcEvents.device.toggleI2cDebugging, this.toggleI2cDebugging.bind(this));

        ipcMain.on(IpcEvents.device.isRightHalfZephyrLoggingEnabled, (...args) => {
            this.queueManager.add({
                method: this.isRightHalfZephyrLoggingEnabled,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.toggleRightHalfZephyrLogging, (...args) => {
            this.queueManager.add({
                method: this.toggleRightHalfZephyrLogging,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.saveUserConfiguration, (...args) => {
            this.queueManager.add({
                method: this.saveUserConfiguration,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.loadConfigurations, (...args) => {
            this.queueManager.add({
                method: this.loadConfigurations,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.updateFirmware, (...args) => {
            this.queueManager.add({
                method: this.updateFirmware,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        ipcMain.on(IpcEvents.device.startConnectionPoller, this.startPollUhkDevice.bind(this));

        ipcMain.on(IpcEvents.device.startDonglePairing, (...args) => {
            this.queueManager.add({
                method: this.startDonglePairing,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.startLeftHalfPairing, (...args) => {
            this.queueManager.add({
                method: this.startLeftHalfPairing,
                bind: this,
                params: args,
                asynchronous: true
            });
        });


        ipcMain.on(IpcEvents.device.recoveryDevice, (...args) => {
            this.queueManager.add({
                method: this.recoveryDevice,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.recoveryModule, (...args) => {
            this.queueManager.add({
                method: this.recoveryModule,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.enableUsbStackTest, (...args) => {
            this.queueManager.add({
                method: this.enableUsbStackTest,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        ipcMain.on(IpcEvents.device.readConfigSizes, (...args) => {
            this.queueManager.add({
                method: this.readConfigSizes,
                bind: this,
                params: args,
                asynchronous: true
            });
        });

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        ipcMain.on(IpcEvents.device.getUserConfigFromHistory, this.getUserConfigFromHistory.bind(this));
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        ipcMain.on(IpcEvents.device.deleteUserConfigHistory, this.deleteUserConfigHistory.bind(this));
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        ipcMain.on(IpcEvents.device.loadUserConfigHistory, this.loadUserConfigFromHistory.bind(this));

        logService.misc('[DeviceService] init success');
    }

    public async areBleAddressesPaired(event: Electron.IpcMainEvent, args: [string[]]): Promise<void> {
        this.logService.misc('[DeviceService] Check BLE Addresses are paired');

        const response: AreBleAddressesPairedIpcResponse = {
            success: true,
            addresses: {},
        };

        try {
            await this.stopPollUhkDevice();

            const addresses: string[] = args[0];
            for (const address of addresses) {
                response.addresses[address] = await this.device.isPairedWith(convertBleStringToNumberArray(address));
            }
        }
        catch (error) {
            this.logService.error('[DeviceService] Check BLE Addresses pairing failed');
            response.success = false;
            response.error = {
                message: error.message,
            };
        }
        finally {
            this.savedState = undefined;
            this.startPollUhkDevice();
        }

        event.sender.send(IpcEvents.device.areBleAddressesPairedReply, response);
    }

    /**
     * Return with the actual UserConfiguration from UHK Device
     * @returns {Promise<Buffer>}
     */
    public async loadConfigurations(event: Electron.IpcMainEvent, args: []): Promise<void> {
        this.logService.misc('[DeviceService] load user configuration');

        let response: ConfigurationReply;

        try {
            await this.stopPollUhkDevice();

            const sendProgress = (progress: number) => {
                event.sender.send(IpcEvents.device.loadConfigurationProgress, progress);
            };

            sendProgress(0);
            await this.operations.waitUntilKeyboardBusy();

            const preTransferPercent = 3;
            const transferPercentRange = 0.82;
            sendProgress(preTransferPercent);

            const result = await this.operations.loadConfigurations((percent) => {
                sendProgress(preTransferPercent + Math.round(percent * transferPercentRange));
            });

            sendProgress(88);
            const modules: HardwareModules = await this.getHardwareModules(false);
            sendProgress(95);

            const hardwareConfig = getHardwareConfigFromDeviceResponse(result.hardwareConfiguration);
            const uniqueId = hardwareConfig.uniqueId;

            if (simulateInvalidUserConfigError(this.options) && !this.wasCalledSaveUserConfiguration) {
                result.userConfiguration = 'invalid user config';
            }

            const parsedUserConfiguration = getUserConfigFromDeviceResponse(result.userConfiguration);

            response = {
                success: true,
                ...result,
                modules,
                backupConfiguration: parsedUserConfiguration.result !== 'success'
                    ? await getBackupUserConfigurationContent(this.logService, uniqueId)
                    : {
                        info: BackupUserConfigurationInfo.Unknown
                    }
            };
            sendProgress(100);
        } catch (error) {
            response = {
                success: false,
                error: error.message
            };
        } finally {
            await this.device.close();
            this.startPollUhkDevice();
        }

        event.sender.send(IpcEvents.device.loadConfigurationReply, JSON.stringify(response));
    }

    public async getHardwareModules(catchError: boolean): Promise<HardwareModules> {
        try {
            await this.operations.waitUntilKeyboardBusy();

            const deviceVersionInformation = await this.operations.getDeviceVersionInfo();

            const hardwareModules: HardwareModules = {
                moduleInfos: [],
                rightModuleInfo: {
                    ...deviceVersionInformation,
                    modules: {},
                }
            };

            const isGitInfoSupported = isDeviceProtocolSupportGitInfo(hardwareModules.rightModuleInfo.deviceProtocolVersion);
            const isFirmwareChecksumSupported = isDeviceProtocolSupportFirmwareChecksum(hardwareModules.rightModuleInfo.deviceProtocolVersion);
            const halvesStates = await this.device.getHalvesStates();

            const leftModuleInfo: ModuleInfo = {
                module: LEFT_HALF_MODULE,
                info: {}
            };
            hardwareModules.moduleInfos.push(leftModuleInfo);

            if (halvesStates.isLeftHalfConnected) {
                leftModuleInfo.info = await this.operations.getModuleVersionInfo(
                    LEFT_HALF_MODULE.slotId,
                    isGitInfoSupported,
                    isFirmwareChecksumSupported
                );
            }

            if (halvesStates.leftModuleSlot !== LeftSlotModules.NoModule) {
                const module = findUhkModuleById(halvesStates.leftModuleSlot);

                hardwareModules.moduleInfos.push({
                    module: module,
                    info: await this.operations.getModuleVersionInfo(module.slotId, isGitInfoSupported, isFirmwareChecksumSupported)
                });
            }

            if (halvesStates.rightModuleSlot !== RightSlotModules.NoModule) {
                const module = findUhkModuleById(halvesStates.rightModuleSlot);

                hardwareModules.moduleInfos.push({
                    module: module,
                    info: await this.operations.getModuleVersionInfo(module.slotId, isGitInfoSupported, isFirmwareChecksumSupported)
                });
            }

            if (isFirmwareChecksumSupported) {
                for (const moduleInfo of hardwareModules.moduleInfos) {
                    const moduleId = moduleInfo.module.id;
                    const builtFirmwareChecksum = readUhkResponseAs0EndString(await this.operations.getRightModuleProperty(DevicePropertyIds.BuiltFirmwareChecksumByModuleId, [moduleId]));
                    hardwareModules.rightModuleInfo.modules[moduleId] = {
                        builtFirmwareChecksum
                    };
                }
            }
            return hardwareModules;
        } catch (err) {
            if (!catchError) {
                throw err;
            }

            this.logService.error('[DeviceService] Read hardware modules information failed', err);

            return {
                moduleInfos: [],
                rightModuleInfo: {
                    modules: {}
                }
            };
        }
    }

    public async close(): Promise<void> {
        this.logService.misc('[DeviceService] closing.');
        await this.dongleZephyrLogService.close();
        await this.leftHalfZephyrLogService.close();
        await this.stopPollUhkDevice();
        this.logService.misc('[DeviceService] closed.');
    }

    /**
     * The bootloader timeout comes from the command line argument or from the Advanced settings of Agent.
     * The command line argument has precedence.
     */
    private async resolveBootloaderTimeout(): Promise<number> {
        const commandLineTimeout = this.options['bootloader-timeout'];

        if (commandLineTimeout !== undefined) {
            return clampBootloaderTimeout(commandLineTimeout);
        }

        const { bootloaderTimeout } = await getApplicationSettings();

        return clampBootloaderTimeout(bootloaderTimeout);
    }

    private async backupUserConfigurationBeforeFirmwareUpgrade(): Promise<void> {
        try {
            this.logService.misc('[DeviceService] Read user configuration for backup before firmware upgrade');
            const result = await this.operations.loadConfigurations();
            const parsedUserConfiguration = getUserConfigFromDeviceResponse(result.userConfiguration);

            if (parsedUserConfiguration.result !== 'success') {
                this.logService.misc(`[DeviceService] Skip user configuration backup before firmware upgrade. Result: ${parsedUserConfiguration.result}`);
                return;
            }

            const hardwareConfig = getHardwareConfigFromDeviceResponse(result.hardwareConfiguration);
            await backupUserConfiguration({
                deviceId: hardwareConfig.deviceId,
                uniqueId: hardwareConfig.uniqueId,
                configuration: parsedUserConfiguration.userConfiguration.toJsonObject(),
                saveInHistory: false,
            });
            this.logService.misc('[DeviceService] User configuration backed up before firmware upgrade', {
                deviceId: hardwareConfig.deviceId,
                uniqueId: hardwareConfig.uniqueId,
            });
        } catch (error) {
            this.logService.error('[DeviceService] Failed to back up user configuration before firmware upgrade', error);
        }
    }

    public async updateFirmware(event: Electron.IpcMainEvent, args?: Array<string>): Promise<void> {
        const response: FirmwareUpgradeIpcResponse = {
            success: false,
        };

        response.userConfigSaved = false;
        response.firmwareDowngraded = false;
        const data: UpdateFirmwareData = JSON.parse(args[0]);

        if (this.options['ignore-firmware-checksums']) {
            data.forceUpgrade = true;
        }

        let firmwarePathData: TmpFirmware;
        let shouldEnableFirmwareVersionCheck = false;
        let uhkDeviceProduct: UhkDeviceProduct;

        try {
            await this.stopPollUhkDevice();
            await this.dongleZephyrLogService.disable();
            await this.leftHalfZephyrLogService.disable();

            firmwarePathData = data.uploadFile
                ? await saveTmpFirmware(data.uploadFile)
                : getDefaultFirmwarePath(this.rootDir);

            const packageJson = await getFirmwarePackageJson(firmwarePathData);
            this.logService.misc(`[DeviceService] Operating system: ${os.type()} ${os.release()} ${os.arch()}`);
            this.logService.misc('[DeviceService] Agent version:', VERSIONS.version);
            this.logService.misc('[DeviceService] New firmware version:', packageJson.firmwareVersion);
            this.logService.misc('[DeviceService] New firmware user config version:', packageJson.userConfigVersion);

            event.sender.send(IpcEvents.device.updateFirmwareJson, packageJson);

            uhkDeviceProduct = await getCurrentUhkDeviceProduct(this.options);
            checkFirmwareAndDeviceCompatibility(packageJson, uhkDeviceProduct);

            await this.backupUserConfigurationBeforeFirmwareUpgrade();

            const isUhk60 = uhkDeviceProduct.id === UHK_60_DEVICE.id || uhkDeviceProduct.id === UHK_60_V2_DEVICE.id;
            const updateDeviceFirmwareOptions: UpdateDeviceFirmwareOptions = {
                bootloaderTimeout: await this.resolveBootloaderTimeout(),
            };

            let dongleHid = await getCurrentUhkDongleHID();
            if (dongleHid) {
                this.logFirmwareUpgradeSeparator(UHK_DONGLE.logName);
            }
            if (dongleHid && isUhk60) {
                this.logService.misc(`[DeviceService] Skip dongle firmware upgrade, the connected keyboard is ${uhkDeviceProduct.logName}.`);
            }
            else if (dongleHid) {
                this.logService.misc('[DeviceService] UHK Dongle firmware upgrade starts:',
                    JSON.stringify(UHK_DONGLE, usbDeviceJsonFormatter));
                const dongleFirmwarePath = getDeviceFirmwarePath(UHK_DONGLE, packageJson);
                let dongleUhkDevice: UhkHidDevice;

                try {
                    dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongleHid);
                    let dongleOperations = new UhkOperations(this.logService, dongleUhkDevice);
                    let versionInfo = await dongleOperations.getDeviceVersionInfo(UHK_MODULE_IDS.DONGLE);
                    this.logService.misc('[DeviceService] Current Dongle built firmware checksum:',
                        versionInfo.builtFirmwareChecksum);

                    const deviceConfig = findDeviceConfigInFirmwareJson(UHK_DONGLE, packageJson);

                    this.logService.misc('[DeviceService] New Dongle firmware checksum:',
                        deviceConfig.md5);

                    if (data.forceUpgrade || versionInfo.builtFirmwareChecksum !== deviceConfig.md5) {
                        event.sender.send(IpcEvents.device.moduleFirmwareUpgrading, {
                            forceUpgraded: versionInfo.builtFirmwareChecksum === deviceConfig.md5,
                            moduleName: UHK_DONGLE.name,
                            newFirmwareChecksum: deviceConfig.md5,
                        } as CurrentlyUpdatingModuleInfo);
                        await dongleOperations.updateDeviceFirmware(dongleFirmwarePath, UHK_DONGLE, this.createFirmwareProgressReporter(event.sender, UHK_DONGLE.name), updateDeviceFirmwareOptions);
                        this.logService.misc('[DeviceService] Waiting for keyboard');
                        await waitForDevices(UHK_DONGLE.keyboard);
                        await dongleUhkDevice.close();

                        dongleHid = await getCurrentUhkDongleHID();
                        if (dongleHid) {
                            dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongleHid);
                            dongleOperations = new UhkOperations(this.logService, dongleUhkDevice);
                            versionInfo = await dongleOperations.getDeviceVersionInfo(UHK_MODULE_IDS.DONGLE);
                            event.sender.send(IpcEvents.device.dongleVersionInfoLoaded, versionInfo);
                        }
                    }
                    else {
                        event.sender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                            moduleName: UHK_DONGLE.name,
                            newFirmwareChecksum: deviceConfig?.md5,
                            reason: ModuleFirmwareUpgradeSkipReason.DeviceChecksumMatches,
                        } as ModuleFirmwareUpgradeSkipInfo);
                        this.logService.misc('Skip dongle firmware upgrade.');
                    }
                }
                finally {
                    await dongleUhkDevice?.close();
                    await this.device.close();
                }

                await snooze(1000);
            }

            this.logFirmwareUpgradeSeparator(uhkDeviceProduct.logName);
            let hardwareModules = await this.getHardwareModules(false);

            this.logService.misc('[DeviceService] UHK Device firmware upgrade starts:',
                JSON.stringify(uhkDeviceProduct, usbDeviceJsonFormatter));
            const deviceFirmwarePath = getDeviceFirmwarePath(uhkDeviceProduct, packageJson);

            this.logService.misc('[DeviceService] Current Device right built firmware checksum:',
                hardwareModules.rightModuleInfo.builtFirmwareChecksum);

            const deviceConfig = findDeviceConfigInFirmwareJson(uhkDeviceProduct, packageJson);
            this.logService.misc('[DeviceService] New Device right firmware checksum:',
                deviceConfig.md5);

            if (data.forceUpgrade || hardwareModules.rightModuleInfo.builtFirmwareChecksum !== deviceConfig.md5) {
                event.sender.send(IpcEvents.device.moduleFirmwareUpgrading, {
                    forceUpgraded: hardwareModules.rightModuleInfo.builtFirmwareChecksum === deviceConfig.md5,
                    newFirmwareChecksum: deviceConfig.md5,
                    moduleName: RIGHT_HALF_FIRMWARE_UPGRADE_MODULE_NAME,
                } as CurrentlyUpdatingModuleInfo);
                await this.operations.updateDeviceFirmware(deviceFirmwarePath, uhkDeviceProduct, this.createFirmwareProgressReporter(event.sender, RIGHT_HALF_FIRMWARE_UPGRADE_MODULE_NAME), updateDeviceFirmwareOptions);
                this.logService.misc('[DeviceService] Waiting for keyboard');
                await waitForDevices(uhkDeviceProduct.keyboard);

                if (uhkDeviceProduct.id === UHK_DEVICE_IDS.UHK80_RIGHT) {
                    this.logService.misc('[DeviceService] Disable firmware version check.');
                    await this.operations.disableFirmwareVersionCheck();
                    shouldEnableFirmwareVersionCheck = true;
                }

                hardwareModules = await this.getHardwareModules(false);
                event.sender.send(IpcEvents.device.hardwareModulesLoaded, hardwareModules);

                if(shouldUpgradeFirmware(packageJson.userConfigVersion)) {
                    this.logService.misc('[DeviceService] Skip user config saving because user config version is newer than what firmware supports');
                    response.firmwareDowngraded = true;
                } else {
                    this.logService.misc('[DeviceService] User configuration will be saved after right module firmware upgrade');
                    this.logService.config('[DeviceService] User configuration', data.userConfig);
                    const buffer = mapObjectToUserConfigBinaryBuffer(data.userConfig);
                    await this.operations.saveUserConfiguration(buffer);
                    this._checkStatusBuffer = true;
                    response.userConfigSaved = true;
                }
            }
            else {
                event.sender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                    moduleName: RIGHT_HALF_FIRMWARE_UPGRADE_MODULE_NAME,
                    newFirmwareChecksum: deviceConfig?.md5,
                    reason: ModuleFirmwareUpgradeSkipReason.DeviceChecksumMatches,
                } as ModuleFirmwareUpgradeSkipInfo);
                this.logService.misc('Skip right firmware upgrade.');
            }

            const isUhk80 = uhkDeviceProduct.firmwareUpgradeMethod === FIRMWARE_UPGRADE_METHODS.MCUBOOT;

            // The UHK 80 right module (trackpoint, touchpad or trackball) is flashed through the right half,
            // so update it right after the right half firmware, while the right half is still connected.
            if (isUhk80) {
                await this.updateModuleFirmware({
                    eventSender: event.sender,
                    forceUpgrade: data.forceUpgrade,
                    hardwareModules,
                    moduleSlotId: ModuleSlotToId.rightModule,
                    packageJson,
                    uhkDeviceProduct,
                    uhkDeviceProtocolVersion: hardwareModules.rightModuleInfo.deviceProtocolVersion,
                });
            }

            const leftModuleInfo: ModuleInfo = hardwareModules.moduleInfos
                .find(moduleInfo => moduleInfo.module.slotId === ModuleSlotToId.leftHalf);
            const leftModuleFirmwareInfo = hardwareModules.rightModuleInfo.modules[leftModuleInfo.module.id];

            this.logFirmwareUpgradeSeparator(leftModuleInfo.module.name);
            this.logService.misc('[DeviceService] Left module firmware version: ', leftModuleInfo.info.firmwareVersion);
            this.logService.misc('[DeviceService] Left module remote firmware checksum: ', leftModuleInfo.info.remoteFirmwareChecksum);
            if (leftModuleFirmwareInfo) {
                this.logService.misc('[DeviceService] Left module built firmware checksum: ', leftModuleFirmwareInfo.builtFirmwareChecksum);
            }

            const isLeftModuleFirmwareSame = isSameFirmware(
                {
                    firmwareChecksum: leftModuleInfo.info.remoteFirmwareChecksum,
                    firmwareVersion: leftModuleInfo.info.firmwareVersion
                },
                {
                    firmwareChecksum: leftModuleFirmwareInfo?.builtFirmwareChecksum,
                    firmwareVersion: packageJson.firmwareVersion
                }
            );

            if (data.forceUpgrade || !isLeftModuleFirmwareSame) {
                const moduleConfig = packageJson.modules.find(firmwareDevice => firmwareDevice.moduleId === leftModuleInfo.module.id);

                event.sender.send(IpcEvents.device.moduleFirmwareUpgrading, {
                    forceUpgraded: isLeftModuleFirmwareSame,
                    moduleName: leftModuleInfo.module.name,
                    newFirmwareChecksum: moduleConfig.md5,
                } as CurrentlyUpdatingModuleInfo);

                if(uhkDeviceProduct.firmwareUpgradeMethod === FIRMWARE_UPGRADE_METHODS.MCUBOOT) {
                    await this.waitForUhkDeviceWithConnectPrompt(
                        event.sender,
                        UHK_80_DEVICE_LEFT,
                        UHK80_LEFT_HALF_CONNECT_MESSAGE
                    );

                    await snooze(1000);
                    const firmwarePath = getDeviceFirmwarePath(UHK_80_DEVICE_LEFT, packageJson);
                    await this.operations.updateFirmwareWithMcuManager(firmwarePath, UHK_80_DEVICE_LEFT, this.createFirmwareProgressReporter(event.sender, leftModuleInfo.module.name), updateDeviceFirmwareOptions);

                    await this.updateModuleFirmware({
                        eventSender: event.sender,
                        forceUpgrade: data.forceUpgrade,
                        hardwareModules,
                        moduleSlotId: ModuleSlotToId.leftModule,
                        packageJson,
                        uhkDeviceProduct: UHK_80_DEVICE_LEFT,
                        uhkDeviceProtocolVersion: packageJson.deviceProtocolVersion,
                    });
                }
                else {
                    if (this.options['legacy-kboot'] || isVersionLt(hardwareModules.rightModuleInfo.deviceProtocolVersion, DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE)) {
                        this.logModuleFlashMethod(leftModuleInfo.module.name, uhkDeviceProduct, hardwareModules.rightModuleInfo.firmwareVersion, false);
                        await this.operations
                            .updateModuleWithKboot({
                                firmwarePath: getModuleFirmwarePath(leftModuleInfo.module, packageJson),
                                device: uhkDeviceProduct,
                                module: leftModuleInfo.module,
                                onProgress: this.createFirmwareProgressReporter(event.sender, leftModuleInfo.module.name),
                                prompt: (message) => this.firmwareUpgradePrompt(event.sender, message),
                            });
                    }
                    else {
                        await this.updateModuleFirmware({
                            eventSender: event.sender,
                            forceUpgrade: data.forceUpgrade,
                            hardwareModules,
                            moduleSlotId: ModuleSlotToId.leftHalf,
                            packageJson,
                            uhkDeviceProduct,
                            uhkDeviceProtocolVersion: hardwareModules.rightModuleInfo.deviceProtocolVersion,
                        });
                    }

                    await this.updateModuleFirmware({
                        eventSender: event.sender,
                        forceUpgrade: data.forceUpgrade,
                        hardwareModules,
                        moduleSlotId: ModuleSlotToId.leftModule,
                        packageJson,
                        uhkDeviceProduct,
                        uhkDeviceProtocolVersion: packageJson.deviceProtocolVersion,
                    });
                }
            }
            else {
                const moduleConfig = packageJson.modules.find(firmwareDevice => firmwareDevice.moduleId === leftModuleInfo.module.id);

                event.sender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                    moduleName: leftModuleInfo.module.name,
                    newFirmwareChecksum: moduleConfig?.md5,
                    reason: ModuleFirmwareUpgradeSkipReason.ModuleChecksumMatches,
                } as ModuleFirmwareUpgradeSkipInfo);
                this.logService.misc('[DeviceService] Skip left firmware upgrade.');

                await this.updateModuleFirmware({
                    eventSender: event.sender,
                    forceUpgrade: data.forceUpgrade,
                    hardwareModules,
                    moduleSlotId: ModuleSlotToId.leftModule,
                    packageJson,
                    uhkDeviceProduct: isUhk80 ? UHK_80_DEVICE_LEFT : uhkDeviceProduct,
                    uhkDeviceProtocolVersion: isUhk80 ? packageJson.deviceProtocolVersion : hardwareModules.rightModuleInfo.deviceProtocolVersion,
                });
            }

            // The UHK 80 is driven by its right half, and the left half work may have required swapping the
            // USB cable, so make sure the right half is plugged back in before the upgrade is considered done.
            if (isUhk80) {
                await this.waitForUhkDeviceWithConnectPrompt(
                    event.sender,
                    uhkDeviceProduct,
                    UHK80_RIGHT_HALF_CONNECT_MESSAGE
                );
            }

            // The UHK 80 right module is already updated right after the right half firmware.
            if (!isUhk80) {
                await this.updateModuleFirmware({
                    eventSender: event.sender,
                    forceUpgrade: data.forceUpgrade,
                    hardwareModules,
                    moduleSlotId: ModuleSlotToId.rightModule,
                    packageJson,
                    uhkDeviceProduct,
                    uhkDeviceProtocolVersion: hardwareModules.rightModuleInfo.deviceProtocolVersion,
                });
            }

            await copySmartMacroDocToWebserver(firmwarePathData, this.logService);
            await makeFolderWriteableToUserOnLinux(getSmartMacroDocRootPath());
            response.success = true;
        } catch (error) {
            const err = { message: error.message, stack: error.stack };
            this.logService.error('[DeviceService] updateFirmware error', err);

            response.error = err;
        }

        if (data.uploadFile) {
            await rm(firmwarePathData.tmpDirectory, { recursive: true, force: true });
        }

        this.logFirmwareUpgradeSeparator('Finishing firmware upgrade');
        await snooze(500);

        try {
            if (shouldEnableFirmwareVersionCheck) {
                await waitForDevices(uhkDeviceProduct.keyboard);
                this.logService.misc('[DeviceService] Enable firmware version check.');
                await this.operations.enableFirmwareVersionCheck();
            }
        }
        catch (error) {
            const err = { message: error.message, stack: error.stack };
            this.logService.error('[DeviceService] error while enabling firmware version check', err);

            response.error = err;
        }

        await snooze(500);

        this.savedState = undefined;
        this.startPollUhkDevice();
        if (await getCurrentUhkDongleHID()) {
            await this.dongleZephyrLogService.enable();
        }
        if (await getCurrenUhk80LeftHID()) {
            await this.leftHalfZephyrLogService.enable();
        }

        event.sender.send(IpcEvents.device.firmwareUpgradeConnectPrompt, undefined);
        event.sender.send(IpcEvents.device.updateFirmwareReply, response);
    }

    public async recoveryDevice(event: Electron.IpcMainEvent, args: [RecoveryDeviceInfo]): Promise<void> {
        const response: FirmwareUpgradeIpcResponse = {
            success: false,
        };

        try {
            await this.stopPollUhkDevice();
            const arg = args[0];
            const userConfig: Object = arg.userConfig;
            const deviceId: UHK_DEVICE_IDS_TYPE = arg.deviceId;
            const firmwarePathData: TmpFirmware = getDefaultFirmwarePath(this.rootDir);
            const packageJson = await getFirmwarePackageJson(firmwarePathData);

            const uhkDeviceProduct = ALL_UHK_DEVICES.find(uhkProduct => uhkProduct.id === deviceId);
            checkFirmwareAndDeviceCompatibility(packageJson, uhkDeviceProduct);

            this.logService.misc(
                '[DeviceService] UHK Device recovery starts:',
                JSON.stringify(uhkDeviceProduct, usbDeviceJsonFormatter));
            const deviceFirmwarePath = getDeviceFirmwarePath(uhkDeviceProduct, packageJson);

            await this.operations.updateDeviceFirmware(deviceFirmwarePath, uhkDeviceProduct, undefined, {
                bootloaderTimeout: await this.resolveBootloaderTimeout(),
            });

            this.logService.misc('[DeviceService] Waiting for keyboard');
            await waitForDevices(uhkDeviceProduct.keyboard);

            if (deviceId === UHK_DEVICE_IDS.UHK_DONGLE || deviceId === UHK_DEVICE_IDS.UHK80_LEFT) {
                this.logService.misc('[DeviceService] skip save user configuration');
            }
            else {
                this.logService.config(
                    '[DeviceService] User configuration will be saved after right module recovery',
                    userConfig);
                const buffer = mapObjectToUserConfigBinaryBuffer(userConfig);
                await this.operations.saveUserConfiguration(buffer);
                this._checkStatusBuffer = true;
                response.userConfigSaved = true;

                await copySmartMacroDocToWebserver(firmwarePathData, this.logService);
                await makeFolderWriteableToUserOnLinux(getSmartMacroDocRootPath());
            }
            response.success = true;
            response.firmwareDowngraded = false;
        } catch (error) {
            const err = { message: error.message, stack: error.stack };
            this.logService.error('[DeviceService] updateFirmware error', err);
            response.error = err;
        }

        event.sender.send(IpcEvents.device.recoveryDeviceReply, response);
        await snooze(500);

        this.savedState = undefined;
        this.startPollUhkDevice();
    }

    public async recoveryModule(event: Electron.IpcMainEvent, args: [number]): Promise<void> {
        const response: FirmwareUpgradeIpcResponse = {
            success: false,
        };
        const moduleId: number = args[0];

        try {
            await this.stopPollUhkDevice();

            const firmwarePathData: TmpFirmware = getDefaultFirmwarePath(this.rootDir);
            const packageJson = await getFirmwarePackageJson(firmwarePathData);

            const uhkDeviceProduct = await getCurrentUhkDeviceProduct(this.options);
            checkFirmwareAndDeviceCompatibility(packageJson, uhkDeviceProduct);

            this.logService.misc(
                '[DeviceService] UHK Module recovery starts:',
                JSON.stringify(uhkDeviceProduct, usbDeviceJsonFormatter));

            const uhkModule = UHK_MODULES.find(module => module.id === moduleId);
            this.logService.misc('[DeviceService] UHK Module: ', JSON.stringify(uhkModule));

            const firmwarePath = getModuleFirmwarePath(uhkModule, packageJson);
            const prompt = (message: string | undefined): void => this.firmwareUpgradePrompt(event.sender, message);
            const { deviceProtocolVersion } = await this.operations.getDeviceVersionInfo();
            const isMcuboot = uhkDeviceProduct.firmwareUpgradeMethod === FIRMWARE_UPGRADE_METHODS.MCUBOOT;
            const supportsKbootNative = isVersionGte(deviceProtocolVersion, DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE);
            const useKbootNative = supportsKbootNative && !(this.options['legacy-kboot'] && !isMcuboot);
            const flashingDevice = isMcuboot && uhkModule.slotId === ModuleSlotToId.leftModule ? UHK_80_DEVICE_LEFT : uhkDeviceProduct;
            this.logModuleFlashMethod(uhkModule.name, flashingDevice, deviceProtocolVersion, useKbootNative);

            if (useKbootNative) {
                await this.dongleZephyrLogService.disable();
                await this.leftHalfZephyrLogService.disable();

                if (flashingDevice === UHK_80_DEVICE_LEFT) {
                    await this.waitForUhk80LeftHalfApplicationWithConnectPrompt(
                        event.sender,
                        `To recover the ${uhkModule.name} module, now connect the left half via USB. (You can disconnect the right half or use a second USB cable.)`
                    );
                }

                await this.updateModuleWithKbootNative(firmwarePath, flashingDevice, uhkModule, undefined, prompt);
            }
            else {
                await this.operations
                    .updateModuleWithKboot({
                        firmwarePath,
                        device: uhkDeviceProduct,
                        module: uhkModule,
                        prompt,
                    });
            }

            response.success = true;
        } catch (error) {
            const err = { message: error.message, stack: error.stack };
            this.logService.error('[DeviceService] Module recovery error', err);

            response.error = err;
        }

        this.savedState = undefined;
        this.startPollUhkDevice();
        if (await getCurrentUhkDongleHID()) {
            await this.dongleZephyrLogService.enable();
        }
        if (await getCurrenUhk80LeftHID()) {
            await this.leftHalfZephyrLogService.enable();
        }
        await snooze(500);
        event.sender.send(IpcEvents.device.recoveryModuleReply, response);
    }

    public async enableUsbStackTest(event: Electron.Event) {
        try {
            await this.stopPollUhkDevice();
            await this.operations.enableUsbStackTest();
        } finally {
            this.startPollUhkDevice();
        }
    }

    public async readConfigSizes(event: Electron.IpcMainEvent): Promise<void> {
        try {
            await this.stopPollUhkDevice();
            const configSizes = await this.operations.getConfigSizesFromKeyboard();
            event.sender.send(IpcEvents.device.readConfigSizesReply, JSON.stringify(configSizes));
        } finally {
            this.startPollUhkDevice();
        }
    }

    public async deleteHostConnection(
        event: Electron.IpcMainEvent,
        args: [{ isConnectedDongleAddress: boolean, index: number, address: string }]
    ): Promise<void> {
        const {isConnectedDongleAddress, index, address} = args[0];
        this.logService.misc('[DeviceService] delete host connection', { isConnectedDongleAddress, index, address });

        try {
            await this.stopPollUhkDevice();
            await this.dongleZephyrLogService.disable();
            let dongleUhkDevice: UhkHidDevice;
            try {
                if (isConnectedDongleAddress) {
                    const dongleHid = await getCurrentUhkDongleHID();
                    if (dongleHid) {
                        dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongleHid);
                        await dongleUhkDevice.deleteAllBonds();
                    }
                }

                await this.device.deleteBond(convertBleStringToNumberArray(address));
                this.logService.misc('[DeviceService] delete host connection success', { address });
                await snooze(1000);
                event.sender.send(IpcEvents.device.deleteHostConnectionSuccess, {index, address});
            }
            finally {
                if (dongleUhkDevice) {
                    await dongleUhkDevice.close();
                }
            }
        } catch (error) {
            if (isConnectedDongleAddress) {
                await this.forceReenumerateDongle();
            }
            await this.forceReenumerateDevice();
            this.logService.misc('[DeviceService] delete host connection failed', { address, error });
            event.sender.send(IpcEvents.device.deleteHostConnectionFailed, error.message);
        }
        finally {
            this.savedState = undefined;
            this.startPollUhkDevice();
            await this.dongleZephyrLogService.enable();
        }
    }

    public async eraseBleSettings(event: Electron.IpcMainEvent): Promise<void> {
        this.logService.misc('[DeviceService] erase BLE Settings');
        const response: IpcResponse = {
            success: true,
        };
        try {
            await this.stopPollUhkDevice();
            await this.operations.eraseBleSettings();
            this.logService.misc('[DeviceService] erase BLE settings success');
        }
        catch(error) {
            this.logService.error('[DeviceService] erase BLE settings failed', error);
            response.success = false;
            response.error = {
                message: error.message,
            };
        }
        finally {
            this.startPollUhkDevice();
        }

        event.sender.send(IpcEvents.device.eraseBleSettingsReply, response);
    }

    public async execShellCommand(_: Electron.IpcMainEvent, [command]: [string]): Promise<void> {
        this.logService.misc(`[DeviceService] execute shell command (escaped): ${escapeZephyrControlChars(command)}`);

        try {
            await this.stopPollUhkDevice();
            await this.operations.execShellCommand(command);
            this.logService.misc('[DeviceService] execute shell command success');
            // give some time for the command to complete
            await snooze(5);
            await this.readZephyrLog();
        }
        catch(error) {
            this.logService.error('[DeviceService] execute shell command failed', error);

            if (error.message === SHELL_COMMAND_TOO_LONG_ERROR) {
                const uhkDeviceProduct = await getCurrentUhkDeviceProduct(this.options);

                const logEntry: ZephyrLogEntry = {
                    log: error.message,
                    level: 'error',
                    device: uhkDeviceProduct?.logName || UHK_80_DEVICE.logName,
                }
                this.win.webContents.send(IpcEvents.device.zephyrLog, logEntry)
            }

        }
        finally {
            this.startPollUhkDevice();
        }
    }

    public async startDonglePairing(event: Electron.IpcMainEvent): Promise<void> {
        this.logService.misc('[DeviceService] start Dongle pairing');
        try {
            await this.stopPollUhkDevice();
            await this.dongleZephyrLogService.disable();
            const dongleHid = await getCurrentUhkDongleHID();
            if (!dongleHid) {
                throw new Error('Cannot find dongle!');
            }

            let dongleUhkDevice: UhkHidDevice;
            try {
                dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongleHid);
                const result = await this.operations.pairToDongle(dongleUhkDevice);
                this.logService.misc('[DeviceService] Dongle pairing success');
                await snooze(1000);
                event.sender.send(IpcEvents.device.donglePairingSuccess, result.pairAddress);
            }
            finally {
                if(dongleUhkDevice) {
                    await dongleUhkDevice.close();
                }
            }
        }
        catch(error) {
            this.logService.error('[DeviceService] Dongle pairing failed', error);
            await this.forceReenumerateDongle();
            await this.forceReenumerateDevice();
            event.sender.send(IpcEvents.device.donglePairingFailed, error.message);
        }
        finally {
            this.savedState = undefined;
            this.startPollUhkDevice();
            await this.dongleZephyrLogService.enable();
        }
    }

    public async startLeftHalfPairing(event: Electron.IpcMainEvent): Promise<void> {
        this.logService.misc('[DeviceService] start Left half pairing');

        try {
            await this.stopPollUhkDevice();
            await this.leftHalfZephyrLogService.disable();
            if (!(await isUkhKeyboardConnected(UHK_80_DEVICE_LEFT))) {
                this.logService.misc('[DeviceService] Both keyboard halves must be connected via USB.');
                this.logService.misc('[DeviceService] Please connect them and retry pairing the halves.');
                event.sender.send(IpcEvents.device.leftHalfPairingFailed, '');

                return;
            }

            await waitUntil({
                shouldWait: async () => !(await isUkhKeyboardConnected(UHK_80_DEVICE_LEFT)),
                wait: 250,
            });

            await snooze(1000);
            const leftHalfHid = await getCurrenUhk80LeftHID();
            let leftHalfDevice: UhkHidDevice;
            try {
                leftHalfDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, leftHalfHid);
                const result = await this.operations.pairToLeftHalf(leftHalfDevice);
                this.logService.misc('[DeviceService] Pairing the keyboard halves succeeded.');
                await snooze(1000);
                event.sender.send(IpcEvents.device.leftHalfPairingSuccess, result.pairAddress);
            }
            finally {
                if (leftHalfDevice) {
                    await leftHalfDevice.close();
                }
            }

        } catch(error) {
            this.logService.error('[DeviceService] Left half pairing failed', error);
            await this.forceReenumerateDevice();
            await this.forceReenumerateLeftHalf();
            event.sender.send(IpcEvents.device.leftHalfPairingFailed, error.message);
        }
        finally {
            this.savedState = undefined;
            this.startPollUhkDevice();
            await this.leftHalfZephyrLogService.enable();
        }
    }

    public startPollUhkDevice(): void {
        this.logService.misc('[DeviceService] start poll UHK Device');
        this._pollerAllowed = true;
    }

    public async stopPollUhkDevice(): Promise<void> {
        this.logService.misc('[DeviceService] stop poll UHK Device');
        this._pollerAllowed = false;
        this.layerOsdService?.reset();

        while (true) {
            if (!this._uhkDevicePolling) {
                this.logService.misc('[DeviceService] stopped poll UHK Device');
                return;
            }

            await snooze(100);
        }
    }

    private async changeKeyboardLayout(event: Electron.IpcMainEvent, args: [KeyboardLayout, unknown]): Promise<void> {
        const layout: KeyboardLayout = args[0];
        const hardwareConfiguration: HardwareConfiguration = new HardwareConfiguration().fromJsonObject(args[1]);
        const layoutName = layout === KeyboardLayout.ISO ? 'iso': 'ansi';

        this.logService.misc(`[DeviceService] Change keyboard layout to ${layoutName}`);
        const response = new ChangeKeyboardLayoutIpcResponse();

        try {
            await this.stopPollUhkDevice();

            await this.operations.saveHardwareConfiguration(layout === KeyboardLayout.ISO, hardwareConfiguration.deviceId, hardwareConfiguration.uniqueId);

            const hardwareInfo = await this.operations.loadConfiguration(ConfigBufferId.hardwareConfig);
            response.hardwareConfig = JSON.stringify(convertBufferToIntArray(hardwareInfo));
            response.success = true;

            this.logService.misc('[DeviceService] Keyboard layout changed to', layoutName);
        } catch (error) {
            this.logService.error('[DeviceService] Change keyboard  layout error', error);

            response.success = false;
            response.error = { message: error.message };
        } finally {
            this.startPollUhkDevice();
        }

        event.sender.send(IpcEvents.device.changeKeyboardLayoutReply, response);
    }

    private async checkStatusBuffer(deviceProtocolVersion: string): Promise<void> {
        if (!this._checkStatusBuffer) {
            return;
        }

        this._checkStatusBuffer = false;

        if (!isDeviceProtocolSupportStatusError(deviceProtocolVersion)) {
            return;
        }

        const message = await this.operations.getVariable(UsbVariables.statusBuffer);
        this.win.webContents.send(IpcEvents.device.statusBufferChanged, message);
    }

    private createFirmwareProgressReporter(eventSender: Electron.WebContents, moduleName: string) {
        let lastProgress = 0;

        return (percent: number) => {
            const progress = Math.max(0, Math.min(100, Math.round(percent)));

            if (progress === lastProgress) {
                return;
            }

            lastProgress = progress;
            eventSender.send(IpcEvents.device.moduleFirmwareUpgradeProgress, {
                moduleName,
                progress,
            } as ModuleFirmwareUpgradeProgress);
        };
    }

    /**
     * HID API not support device attached and detached event.
     * This method check the keyboard is attached to the computer or not.
     * The halves are connected and merged or not.
     * Every 250ms check the HID device list.
     * @private
     */
    private async uhkDevicePoller(): Promise<void> {
        let deviceProtocolVersion: string;
        let iterationCount = 0;
        // set only while a dongle that can be queried is connected
        let dongleBond: { deviceBleAddress: number[], isBondBroken: boolean };

        while (true) {
            if (this._pollerAllowed) {
                this._uhkDevicePolling = true;
                iterationCount++;

                try {
                    const state = await this.device.getDeviceConnectionStateAsync();
                    if (!isEqual(state, this.savedState)) {
                        const newState = cloneDeep(state);
                        dongleBond = undefined;

                        if (state.hasPermission && state.communicationInterfaceAvailable) {
                            state.hardwareModules = await this.getHardwareModules(false);
                            deviceProtocolVersion = state.hardwareModules.rightModuleInfo.deviceProtocolVersion;
                            const isDeviceSupportWirelessUSBCommands = await this.device.isDeviceSupportWirelessUSBCommands();
                            let deviceBleAddress: number[];
                            if (isDeviceSupportWirelessUSBCommands) {
                                deviceBleAddress = await this.device.getBleAddress();
                                state.bleAddress = convertBleAddressArrayToString(deviceBleAddress);
                            }

                            if (isDeviceSupportWirelessUSBCommands
                                && !state.dongle.multiDevice
                                && !state.dongle.bootloaderActive
                                && state.dongle.serialNumber) {

                                await this.dongleZephyrLogService.disable();
                                const dongle = await getCurrentUhkDongleHID();
                                let dongleUhkDevice: UhkHidDevice;
                                try {
                                    dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongle);
                                    const dongleBleAddress = await dongleUhkDevice.getBleAddress();
                                    state.dongle.bleAddress = convertBleAddressArrayToString(dongleBleAddress);
                                    const dongleBondState = await dongleUhkDevice.getBondState(deviceBleAddress);
                                    state.dongle.isPairedWithKeyboard = dongleBondState.isPaired;
                                    state.dongle.isBondBroken = dongleBondState.isBondBroken;
                                    dongleBond = { deviceBleAddress, isBondBroken: dongleBondState.isBondBroken };
                                    state.isPairedWithDongle = await this.device.isPairedWith(dongleBleAddress);
                                    const dongleOperations = new UhkOperations(this.logService, dongleUhkDevice);
                                    state.dongle.versionInfo = await dongleOperations.getDeviceVersionInfo();
                                }
                                catch (err) {
                                    this.logService.error("Can't query Dongle BLE Addresses", err);
                                }
                                finally {
                                    if (dongleUhkDevice) {
                                        await dongleUhkDevice.close();
                                    }
                                    await this.dongleZephyrLogService.enable();
                                }
                            }
                            else {
                                await this.dongleZephyrLogService.disable();
                            }

                            this._checkStatusBuffer = true;
                        } else {
                            deviceProtocolVersion = undefined;
                            state.hardwareModules = {
                                moduleInfos: [],
                                rightModuleInfo: {
                                    modules: {}
                                }
                            };
                        }
                        this.win.webContents.send(IpcEvents.device.deviceConnectionStateChanged, state);

                        this.savedState = newState;

                        this.logService.misc('[DeviceService] Device connection state changed to:', JSON.stringify(state, null, 2));
                    }
                    else if (dongleBond && iterationCount % DONGLE_BOND_POLL_ITERATIONS === 0) {
                        // The dongle is queried only when the connection state changes, but its bond can break at any time.
                        const isBondBroken = await this.isDongleBondBroken(dongleBond.deviceBleAddress);
                        if (isBondBroken !== dongleBond.isBondBroken) {
                            this.savedState = undefined;
                        }
                    }

                    const isLayerOsdDeviceConnected = !!state.connectedDevice
                        && state.hasPermission
                        && state.communicationInterfaceAvailable
                        && !state.multiDevice;
                    this.layerOsdService?.update(
                        isLayerOsdDeviceConnected ? this.device.getLastDeviceState() : undefined,
                        deviceProtocolVersion
                    );

                    if (state.isMacroStatusDirty) {
                        this._checkStatusBuffer = true;
                    }

                    await this.pollDebugInfo(iterationCount);
                    await this.checkStatusBuffer(deviceProtocolVersion);

                    if (state.isZephyrLogAvailable) {
                        await this.readZephyrLog()
                    }

                    if (state.leftHalfDetected) {
                        await this.leftHalfZephyrLogService.enable();
                    }
                    else {
                        await this.leftHalfZephyrLogService.disable();
                    }
                } catch (err) {
                    this.layerOsdService?.reset();
                    this.logService.error('[DeviceService] Device connection state query error', err);
                }
            }

            this._uhkDevicePolling = false;
            await snooze(250);
        }
    }

    private async isDongleBondBroken(deviceBleAddress: number[]): Promise<boolean> {
        await this.dongleZephyrLogService.disable();
        let dongleUhkDevice: UhkHidDevice;
        try {
            const dongle = await getCurrentUhkDongleHID();
            dongleUhkDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, dongle);
            const bondState = await dongleUhkDevice.getBondState(deviceBleAddress);

            return bondState.isBondBroken;
        }
        finally {
            if (dongleUhkDevice) {
                await dongleUhkDevice.close();
            }
            await this.dongleZephyrLogService.enable();
        }
    }

    private async pollDebugInfo(iterationCount: number): Promise<void> {
        if(!this.isI2cDebuggingEnabled) {
            return;
        }

        // the connection state pool runs in every 250ms,
        // but we query the i2c state in every sec so every 4th iteration
        if (iterationCount % 4 !== 0) {
            return;
        }

        const debugInfo = await this.operations.getDebugInfo();

        if (this.i2cWatchdogRecoveryCounter !== debugInfo.i2cWatchdogRecoveryCounter) {
            this.logService.misc(`[DeviceService] I2C watchdog counter changed from ${this.i2cWatchdogRecoveryCounter} => ${debugInfo.i2cWatchdogRecoveryCounter}`);
            this.i2cWatchdogRecoveryCounter = debugInfo.i2cWatchdogRecoveryCounter;
            this.win.webContents.send(IpcEvents.device.i2cWatchdogCounterChanged, this.i2cWatchdogRecoveryCounter);
        }
    }

    private async saveUserConfiguration(event: Electron.IpcMainEvent, args: Array<string>): Promise<void> {
        const response = new IpcResponse();
        const data: SaveUserConfigurationData = JSON.parse(args[0]);

        try {
            await this.stopPollUhkDevice();

            const sendProgress = (progress: number) => {
                event.sender.send(IpcEvents.device.saveUserConfigurationProgress, progress);
            };

            sendProgress(0);
            await backupUserConfiguration(data);
            const preTransferPercent = 1;
            const transferPercentRange = 0.94;
            sendProgress(preTransferPercent);

            this.logService.config('[DeviceService] User configuration will be saved', data.configuration);
            const buffer = mapObjectToUserConfigBinaryBuffer(data.configuration);
            await this.operations.saveUserConfiguration(buffer, (percent) => {
                sendProgress(preTransferPercent + Math.round(percent * transferPercentRange));
            });

            this._checkStatusBuffer = true;

            if (data.saveInHistory) {
                sendProgress(97);
                await saveUserConfigHistoryAsync(buffer, data.deviceId, data.uniqueId);
                await this.loadUserConfigFromHistory(event);
            }

            sendProgress(100);
            response.success = true;
        } catch (error) {
            this.logService.error('[DeviceService] Transferring error', error);
            response.error = { message: error.message };
        } finally {
            this.wasCalledSaveUserConfiguration = true;
            await this.device.close();
            this.startPollUhkDevice();
        }

        event.sender.send(IpcEvents.device.saveUserConfigurationReply, response);

        return Promise.resolve();
    }

    private async getUserConfigFromHistory(event: Electron.IpcMainEvent, [filename]: [string]): Promise<void> {
        const response: UploadFileData = {
            filename,
            data: await getUserConfigFromHistoryAsync(filename),
            saveInHistory: false
        };

        event.sender.send(IpcEvents.device.getUserConfigFromHistoryReply, response);
    }

    private async deleteUserConfigHistory(event: Electron.IpcMainEvent, [deviceUniqueId]: [number]): Promise<void> {
        const response = await deleteUserConfigHistory(deviceUniqueId);

        event.sender.send(IpcEvents.device.deleteUserConfigHistoryReply, response);
    }

    private async toggleI2cDebugging(_: Electron.IpcMainEvent, [enabled]: [boolean]): Promise<void> {
        this.logService.misc('[DeviceService] Toggle I2C debugging =>', enabled);

        this.isI2cDebuggingEnabled = enabled;
    }

    private async isRightHalfZephyrLoggingEnabled(event: Electron.IpcMainEvent): Promise<void> {
        this.logService.misc('[DeviceService] Check Right Half zephyr logging');

        try {
            await this.stopPollUhkDevice();
            const response = await this.operations.getVariable(UsbVariables.ShellEnabled);
            const enabled = response === 1
            this.logService.misc(`[DeviceService] Is Right Half zephyr logging enabled: ${enabled}`);
            event.sender.send(IpcEvents.device.isRightHalfZephyrLoggingEnabledReply, enabled);
        }
        finally {
            this.startPollUhkDevice();
        }
    }

    private async toggleRightHalfZephyrLogging(_: Electron.IpcMainEvent, [enabled]: [boolean]): Promise<void> {
        this.logService.misc('[DeviceService] Toggle Right Half zephyr logging =>', enabled);

        try {
            await this.stopPollUhkDevice();
            const value = enabled ? 1 : 0;
            await this.operations.setVariable(UsbVariables.ShellEnabled, value);
        }
        finally {
            this.startPollUhkDevice();
        }
    }

    private async loadUserConfigFromHistory(event: Electron.IpcMainEvent): Promise<void> {
        const files = await loadUserConfigHistoryAsync();

        event.sender.send(IpcEvents.device.loadUserConfigHistoryReply, files);
    }

    private async forceReenumerateDongle(): Promise<void> {
        this.logService.misc('[DeviceService] Dongle force reenumerate');

        let uhkHidDevice: UhkHidDevice;
        try {
            await snooze(1000);
            const uhkDeviceProduct = await getCurrentUhkDongleHID();

            if (uhkDeviceProduct) {
                this.logService.misc('[DeviceService] Dongle not found, skip reenumeration');
                return;
            }

            uhkHidDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, uhkDeviceProduct);
            await uhkHidDevice.reenumerate({
                device: UHK_DONGLE,
                enumerationMode: EnumerationModes.NormalKeyboard,
                force: true,
            });
            this.logService.misc('[DeviceService] Dongle force reenumerate done');
        }
        catch(reenumerationError) {
            this.logService.error("[DeviceService] Can't force reenumerate dongle", reenumerationError);
        }
        finally {
            if (uhkHidDevice) {
                await uhkHidDevice.close();
            }
            await snooze(1000);
        }
    }

    private async forceReenumerateLeftHalf(): Promise<void> {
        this.logService.misc('[DeviceService] Left half force reenumerate');

        let uhkHidDevice: UhkHidDevice;
        try {
            await snooze(1000);
            const uhkDeviceProduct = await getCurrenUhk80LeftHID();
            uhkHidDevice = new UhkHidDevice(this.logService, this.options, this.rootDir, uhkDeviceProduct);
            await uhkHidDevice.reenumerate({
                device: UHK_80_DEVICE_LEFT,
                enumerationMode: EnumerationModes.NormalKeyboard,
                force: true,
            });
            this.logService.misc('[DeviceService] Left half force reenumerate done');
        }
        catch(reenumerationError) {
            this.logService.error("[DeviceService] Can't force reenumerate left half", reenumerationError);
        }
        finally {
            if (uhkHidDevice) {
                await uhkHidDevice.close();
            }
            await snooze(1000);
        }
    }

    private async forceReenumerateDevice(): Promise<void> {
        this.logService.misc('[DeviceService] Device force reenumerate');

        try {
            await this.device.close();
            await snooze(1000);
            const uhkDeviceProduct = await getCurrentUhkDeviceProduct(this.options);
            await this.device.reenumerate({
                device: uhkDeviceProduct,
                enumerationMode: EnumerationModes.NormalKeyboard,
                force: true,
            });
            this.logService.misc('[DeviceService] Device force reenumerate done');
        }
        catch(reenumerationError) {
            this.logService.error("[DeviceService] Can't reenumerate force reenumerate device", reenumerationError);
        }
        finally {
            await this.device.close();
            await snooze(1000);
        }
    }

    private async readZephyrLog(): Promise<void> {
        let uhkDeviceProduct: UhkDeviceProduct;

        try {
            uhkDeviceProduct = await getCurrentUhkDeviceProduct(this.options);
            const log = await this.operations.getVariable(UsbVariables.ShellBuffer)
            this.logService.misc(`[DeviceService] Right half zephyr log (escaped): ⟦${escapeZephyrControlChars(log as string)}⟧`);
            const logEntry: ZephyrLogEntry = {
                log: log as string,
                level: 'info',
                device: uhkDeviceProduct.logName,
            }
            this.win.webContents.send(IpcEvents.device.zephyrLog, logEntry)
        }
        catch (error) {
            this.logService.error(`[DeviceService] Right half can't read zephyr log`, error);
            const logEntry: ZephyrLogEntry = {
                log: error.message as string,
                level: 'error',
                device: uhkDeviceProduct?.logName || UHK_80_DEVICE.logName,
            }
            this.win.webContents.send(IpcEvents.device.zephyrLog, logEntry)
        }
    }

    /**
     * Modules of the UHK 80 left half are flashed through the left half's own USB connection.
     */
    private async updateModuleWithKbootNative(
        firmwarePath: string,
        uhkDeviceProduct: UhkDeviceProduct,
        module: UhkModule,
        onProgress?: (progress: number) => void,
        prompt?: (message: string | undefined) => void,
    ): Promise<void> {
        const leftHalfDevice = uhkDeviceProduct === UHK_80_DEVICE_LEFT
            ? new UhkHidDevice(this.logService, this.options, this.rootDir, await getConnectedUhk80LeftHID())
            : undefined;
        const operations = leftHalfDevice ? new UhkOperations(this.logService, leftHalfDevice) : this.operations;

        try {
            await operations.updateModuleWithKbootNative(firmwarePath, uhkDeviceProduct, module, onProgress, prompt);
        } finally {
            await leftHalfDevice?.close();
        }
    }

    private logFirmwareUpgradeSeparator(name: string): void {
        this.logService.misc(`[DeviceService] ----------- ${name} -----------`);
    }

    private logModuleFlashMethod(moduleName: string, uhkDeviceProduct: UhkDeviceProduct, deviceProtocolVersion: string, useKbootNative: boolean): void {
        const reason = useKbootNative
            ? `device protocol ${deviceProtocolVersion} >= ${DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE}`
            : this.options['legacy-kboot']
                ? '--legacy-kboot requested'
                : `device protocol ${deviceProtocolVersion} < ${DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE}`;
        const method = useKbootNative ? 'native kboot' : 'legacy kboot';

        this.logService.misc(`[DeviceService] Flashing "${moduleName}" module via ${uhkDeviceProduct.logName} using **${method}** (because ${reason})`);
    }

    private async updateModuleFirmware({
        eventSender,
        forceUpgrade,
        hardwareModules,
        moduleSlotId,
        packageJson,
        uhkDeviceProduct,
        uhkDeviceProtocolVersion,
    }: UpdateModuleFirmwareOptions): Promise<void> {
        const moduleInfo = hardwareModules.moduleInfos.find(info => info.module.slotId === moduleSlotId);

        if (!moduleInfo) {
            return;
        }

        if (moduleSlotId !== ModuleSlotToId.leftHalf) {
            this.logFirmwareUpgradeSeparator(moduleInfo.module.name);
        }
        const isMcuboot = uhkDeviceProduct.firmwareUpgradeMethod === FIRMWARE_UPGRADE_METHODS.MCUBOOT;
        const supportsKbootNative = isVersionGte(uhkDeviceProtocolVersion, DEVICE_PROTOCOL_VERSION_SUPPORT_KBOOT_NATIVE);
        const useKbootNative = supportsKbootNative && !(this.options['legacy-kboot'] && !isMcuboot);

        if (isMcuboot && !supportsKbootNative) {
            eventSender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                moduleName: moduleInfo.module.name,
                newFirmwareChecksum: '',
                reason: ModuleFirmwareUpgradeSkipReason.Uhk80Limitation,
            } as ModuleFirmwareUpgradeSkipInfo);

            return;
        }

        if (moduleInfo.module.firmwareUpgradeSupported) {
            this.logService.misc(`[DeviceService] "${moduleInfo.module.name}" firmware version:`, moduleInfo.info.firmwareVersion);
            this.logService.misc(`[DeviceService] "${moduleInfo.module.name}" current remote firmware checksum:`, moduleInfo.info.remoteFirmwareChecksum);

            const moduleFirmwareInfo = hardwareModules.rightModuleInfo.modules[moduleInfo.module.id];
            if (moduleFirmwareInfo) {
                this.logService.misc(`[DeviceService] "${moduleInfo.module.name}" new built firmware checksum:`, moduleFirmwareInfo.builtFirmwareChecksum);
            }

            const isModuleFirmwareSame = isSameFirmware(
                {
                    firmwareChecksum: moduleInfo.info.remoteFirmwareChecksum,
                    firmwareVersion: moduleInfo.info.firmwareVersion
                },
                {
                    firmwareChecksum: moduleFirmwareInfo?.builtFirmwareChecksum,
                    firmwareVersion: packageJson.firmwareVersion
                }
            );

            if (forceUpgrade || !isModuleFirmwareSame) {
                const moduleConfig = packageJson.modules.find(firmwareDevice => firmwareDevice.moduleId === moduleInfo.module.id);

                eventSender.send(IpcEvents.device.moduleFirmwareUpgrading, {
                    forceUpgraded: isModuleFirmwareSame,
                    moduleName: moduleInfo.module.name,
                    newFirmwareChecksum: moduleConfig.md5,
                } as CurrentlyUpdatingModuleInfo);

                const firmwarePath = getModuleFirmwarePath(moduleInfo.module, packageJson);
                this.logModuleFlashMethod(moduleInfo.module.name, uhkDeviceProduct, uhkDeviceProtocolVersion, useKbootNative);

                if (useKbootNative) {
                    if (uhkDeviceProduct === UHK_80_DEVICE_LEFT) {
                        await this.waitForUhk80LeftHalfApplicationWithConnectPrompt(
                            eventSender,
                            UHK80_LEFT_HALF_CONNECT_MESSAGE
                        );
                    }

                    await this.updateModuleWithKbootNative(
                        firmwarePath,
                        uhkDeviceProduct,
                        moduleInfo.module,
                        this.createFirmwareProgressReporter(eventSender, moduleInfo.module.name)
                    );
                }
                else {
                    await this.operations.updateModuleWithKboot({
                        firmwarePath,
                        device: uhkDeviceProduct,
                        module: moduleInfo.module,
                        onProgress: this.createFirmwareProgressReporter(eventSender, moduleInfo.module.name),
                        prompt: (message) => this.firmwareUpgradePrompt(eventSender, message),
                    });
                }

                this.logService.misc(`[DeviceService] "${moduleInfo.module.name}" firmware update done.`);
            } else {
                const moduleConfig = packageJson.modules.find(firmwareDevice => firmwareDevice.moduleId === moduleInfo.module.id);

                eventSender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                    moduleName: moduleInfo.module.name,
                    newFirmwareChecksum: moduleConfig?.md5,
                    reason: ModuleFirmwareUpgradeSkipReason.ModuleChecksumMatches,
                } as ModuleFirmwareUpgradeSkipInfo);
                this.logService.misc(`[DeviceService] Skip "${moduleInfo.module.name}" firmware upgrade.`);
            }
        } else {
            eventSender.send(IpcEvents.device.moduleFirmwareUpgradeSkip, {
                moduleName: moduleInfo.module.name,
                newFirmwareChecksum: '',
                reason: ModuleFirmwareUpgradeSkipReason.NotSupported,
            } as ModuleFirmwareUpgradeSkipInfo);
            this.logService.misc(`[DeviceService] Skip "${moduleInfo.module.name}" firmware upgrade. Currently not supported`);
        }
    }

    /**
     * Waits until the device is reachable, showing a connect prompt while it is not.
     */
    private async waitForDeviceWithConnectPrompt(
        eventSender: Electron.WebContents,
        isConnected: () => Promise<boolean>,
        message: string
    ): Promise<void> {
        if (!(await isConnected())) {
            this.firmwareUpgradePrompt(eventSender, message)
        }

        await waitUntil({
            shouldWait: async () => !(await isConnected()),
            wait: 250,
        });

        this.firmwareUpgradePrompt(eventSender, undefined)
    }

    private waitForUhkDeviceWithConnectPrompt(
        eventSender: Electron.WebContents,
        device: UhkDeviceProduct,
        message: string
    ): Promise<void> {
        return this.waitForDeviceWithConnectPrompt(eventSender, () => isUhkDeviceConnected(device), message);
    }

    /**
     * The UHK 80 left module is flashed through the left half's own USB connection, and the native kboot
     * commands go to its application, so the application must be reachable. The plain
     * isUhkDeviceConnected() check also matches the left half bootloader, which is still enumerated for a
     * moment after reflashing the left half.
     */
    private waitForUhk80LeftHalfApplicationWithConnectPrompt(
        eventSender: Electron.WebContents,
        message: string
    ): Promise<void> {
        return this.waitForDeviceWithConnectPrompt(
            eventSender,
            async () => (await getCurrenUhk80LeftHID()) !== undefined,
            message
        );
    }

    private firmwareUpgradePrompt(
        eventSender: Electron.WebContents,
        message: string
    ): void {
        this.logService.misc(`[DeviceService] firmware upgrade prompt: ${message}`);
        eventSender.send(IpcEvents.device.firmwareUpgradeConnectPrompt, { message } as FirmwareUpgradeConnectPrompt);
    }
}

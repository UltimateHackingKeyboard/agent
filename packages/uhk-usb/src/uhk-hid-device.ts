import isRoot from 'is-root';
import { Device, HIDAsync } from 'node-hid';
import * as path from 'path';
import {
    ALL_UHK_DEVICES,
    BLE_ADDRESS_LENGTH,
    Buffer,
    CommandLineArgs,
    convertBleAddressArrayToString,
    DEFAULT_BOOTLOADER_TIMEOUT_MS,
    DeviceConnectionState,
    FIRMWARE_UPGRADE_METHODS,
    HalvesInfo,
    isBitSet,
    isDeviceProtocolSupportNewPairingsWithSlots,
    isEqualArray,
    isVersionLt,
    LeftSlotModules,
    LogService,
    mapI2cAddressToModuleName,
    ModuleSlotToI2cAddress,
    NewPairedDevice,
    ProtocolVersions,
    RightSlotModules,
    UdevRulesInfo,
    UhkBuffer,
    UHK_BLE_MIN_PRODUCT_iD,
    UHK_DONGLE,
    UHK_80_DEVICE,
    UHK_80_DEVICE_LEFT,
    UHK_VENDOR_ID,
} from 'uhk-common';
import { pathExists} from 'uhk-fs';

import {
    DevicePropertyIds,
    EnumerationModes,
    KbootCommands,
    LAYER_NUMBER_TO_STRING,
    MODULE_ID_TO_STRING,
    PairingStatuses,
    PairIds,
    UsbCommand
} from './constants.js';
import {
    BondState,
    DeviceState,
    PairingInfo,
    ReenumerateOption,
    ReenumerateResult,
} from './models/index.js';
import {
    bufferToString,
    convertBufferToIntArray,
    getFileContentAsync,
    getUhkDevice,
    isBootloader,
    isUhkCommunicationInterface,
    isUhkCommunicationUsage,
    retry,
} from './util.js';
import {
    calculateHalvesState,
    findDeviceByDeviceIdentifier,
    getDeviceEnumerateVidPidPairs,
    getNumberOfConnectedDevices,
    getUhkHidDevices,
    isDongleCommunicationDevice,
    isFlatpak,
    isSerialPortInVidPids,
    listAvailableDevices,
    safeListSerialPorts,
    snooze,
    usbDeviceJsonFormatter,
    validateConnectedDevices,
} from './utils/index.js';

export const BOOTLOADER_TIMEOUT_MS = DEFAULT_BOOTLOADER_TIMEOUT_MS;

export const UHK_HID_DEVICE_NOT_CONNECTED = '[UhkHidDevice] Device is not connected';

const MAX_BLE_ADDRESSES_IN_NEW_PAIRING_RESPONSE = 10;
const MAX_BLE_ADDRESSES_IN_NEW_PAIRING_WITH_SLOTS_RESPONSE = 8;
/**
 * HID API wrapper to support unified logging and async write
 */
export class UhkHidDevice {
    private _device: HIDAsync;
    private _deviceInfo: Device;
    private _hasPermission = false;
    private _lastDeviceState: DeviceState | undefined;
    private _protocolVersions: ProtocolVersions | undefined;
    private _udevRulesInfo = UdevRulesInfo.Unknown;

    constructor(private logService: LogService,
                private options: CommandLineArgs,
                private rootDir: string,
                private hidDevice?: Device) {
    }

    /**
     * Return true if the app has right to communicate over the USB.
     * Need only on linux.
     * If return false need to run {project-root}/rules/setup-rules.sh or
     * the Agent will ask permission to run at the first time.
     * @returns {boolean}
     */
    public async hasPermission(): Promise<boolean> {
        if (this.options.spe) {
            return false;
        }

        try {
            if (this._hasPermission) {
                return true;
            }

            this.logService.misc('[UhkHidDevice] Devices before checking permission:');
            const devs = await getUhkHidDevices();
            await listAvailableDevices({
                hidDevices: devs,
                logService: this.logService,
            });

            const dev = this.options.vid || this.options['serial-number']
                ? devs.find(findDeviceByDeviceIdentifier(this.options))
                : devs.find((x: Device) => isUhkCommunicationInterface(x) || isBootloader(x));

            if (!dev) {
                return true;
            }

            const device = await HIDAsync.open(dev.path);
            await device.close();

            this._hasPermission = true;

            return this._hasPermission;
        } catch (err) {
            this.logService.error('[UhkHidDevice] hasPermission', err);
        }

        return false;
    }

    public async deleteBond(address: number[]): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: Delete all bonds');
        const buffer = Buffer.from([UsbCommand.UnpairAll, ...address]);
        await this.write(buffer);
    }

    public async deleteAllBonds(): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: Delete all bonds');
        const buffer = Buffer.from([UsbCommand.UnpairAll, 0, 0, 0, 0, 0, 0]);
        await this.write(buffer);
    }

    public async getBleAddress(): Promise<number[]> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: get BLE address');
        const buffer = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.BleAddress]);
        const responseBuffer = await this.write(buffer);

        const address = [];
        // 1st byte is the status code we skip it
        for(let i = 1; i < BLE_ADDRESS_LENGTH + 1; i++) {
            address.push(responseBuffer.readUInt8(i));
        }

        return address;
    }

    public async getPairedRightPairBleAddress(): Promise<number[]> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: get paired right pair BLE address');
        const buffer = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.PairedRightPeerBleAddress]);
        const responseBuffer = await this.write(buffer);

        const address = [];
        // 1st byte is the status code we skip it
        for(let i = 1; i < BLE_ADDRESS_LENGTH + 1; i++) {
            address.push(responseBuffer.readUInt8(i));
        }

        return address;
    }

    public async getPairingInfo(): Promise<PairingInfo> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: read pairing info');
        const buffer = Buffer.from([UsbCommand.GetPairingData]);
        const responseBuffer = await this.write(buffer);
        const numbers = convertBufferToIntArray(responseBuffer);
        // firs byte is the status code
        const address = numbers.slice(1, 7);
        const r = numbers.slice(7, 23);
        const c = numbers.slice(23, 39);


        return {
            address,
            r,
            c,
        };
    }

    public async getPairingStatus(): Promise<PairingStatuses> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: read pairing info');
        const buffer = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.PairingStatus]);
        const responseBuffer = await this.write(buffer);

        // 1st byte is the status code we skip it
        const status = responseBuffer.readUInt8(1);

        switch (status) {
            case PairingStatuses.InProgress:
            case PairingStatuses.Success:
            case PairingStatuses.Failed:
                return status;

            default:
                throw new Error(`Unknown pairing status: ${status}`);
        }
    }

    public async isPairedWith(address: number[]): Promise<boolean> {
        const bondState = await this.getBondState(address);

        return bondState.isPaired;
    }

    public async getBondState(address: number[]): Promise<BondState> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: is paired with');
        const buffer = Buffer.from([
            UsbCommand.IsPaired,
            ...address,
        ]);
        const responseBuffer = await this.write(buffer);

        // 1st byte is the status code we skip it
        return {
            isPaired: responseBuffer.readUInt8(1) === 1,
            // older firmwares always send 0
            isBondBroken: responseBuffer.readUInt8(2) === 1,
        };
    }

    public async pairCentral(): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: pair central');
        const buffer = Buffer.from([UsbCommand.PairCentral]);
        await this.write(buffer);
    }

    public async pairPeripheral(): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: pair peripheral');
        const buffer = Buffer.from([UsbCommand.PairPeripheral]);
        await this.write(buffer);
    }

    public async setPairingInfo(pairId: PairIds, info: PairingInfo): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: set pairing info');
        const buffer = Buffer.from([
            UsbCommand.SetPairingData,
            pairId,
            ...info.address,
            ...info.r,
            ...info.c,
        ]);

        await this.write(buffer);
    }

    public async switchToPairingMode(): Promise<void> {
        await this.assertDeviceSupportWirelessUSBCommands();

        this.logService.usbOps('[UhkHidDevice] USB[T]: switch to pairing mode');
        const buffer = Buffer.from([UsbCommand.EnterPairingMode]);
        await this.write(buffer);
    }

    public async isDeviceSupportWirelessUSBCommands(): Promise<boolean> {
        const protocolVersions = await this.getProtocolVersions();

        if (isVersionLt(protocolVersions.deviceProtocolVersion, '4.11.0')) {
            return false;
        }

        return [UHK_80_DEVICE, UHK_80_DEVICE_LEFT, UHK_DONGLE].some(product => {
            return product.keyboard.some(vidPid => {
                return vidPid.vid === this._deviceInfo.vendorId && vidPid.pid === this._deviceInfo.productId;
            });
        });
    }

    private async assertDeviceSupportWirelessUSBCommands(): Promise<void> {
        const isSupport = await this.isDeviceSupportWirelessUSBCommands();

        if (!isSupport) {
            throw new Error('UHK Device does not support Wireless USB commands.');
        }
    }

    /**
     * Return with the USB device communication sate.
     * @returns {DeviceConnectionState}
     */
    public async getDeviceConnectionStateAsync(): Promise<DeviceConnectionState> {
        const devs = await this.getUhkDevices();
        const result: DeviceConnectionState = {
            bootloaderActive: false,
            bleDeviceConnected: false,
            communicationInterfaceAvailable: false,
            dongle: {
                bootloaderActive: false,
                multiDevice: false,
                serialNumber: '',
            },
            leftHalfBootloaderActive: false,
            hasPermission: await this.hasPermission(),
            halvesInfo: {
                areHalvesMerged: true,
                leftModuleSlot: LeftSlotModules.NoModule,
                isLeftHalfConnected: true,
                rightModuleSlot: RightSlotModules.NoModule
            },
            hardwareModules: {},
            isHalvesBondBroken: false,
            isMacroStatusDirty: false,
            isZephyrLogAvailable: false,
            leftHalfDetected: false,
            multiDevice: await getNumberOfConnectedDevices(this.options) > 1,
            newPairedDevices: [],
            udevRulesInfo: await this.getUdevInfoAsync(),
        };

        if (result.multiDevice) {
            return result;
        }

        function setDongleSerialNumber(serialNumber: string): void {
            if (result.dongle.serialNumber) {
                if (result.dongle.serialNumber !== serialNumber) {
                    result.dongle.multiDevice = true;
                }
            }
            else {
                result.dongle.serialNumber = serialNumber;
            }
        }

        for (const dev of devs) {
            if (this.options.vid || this.options['serial-number']) {
                const isUhkDevice = findDeviceByDeviceIdentifier(this.options);

                if (isUhkDevice(dev)) {
                    if (!result.connectedDevice) {
                        result.connectedDevice = getUhkDevice(dev);
                    }

                    if (isUhkCommunicationInterface(dev)) {
                        result.communicationInterfaceAvailable = true;
                    } else if (isBootloader(dev)) {
                        result.bootloaderActive = true;
                    }
                }
            } else {
                if (!result.connectedDevice) {
                    result.connectedDevice = getUhkDevice(dev);
                }

                if (isUhkCommunicationInterface(dev)) {
                    result.communicationInterfaceAvailable = true;
                }
                else if (isBootloader(dev)) {
                    result.bootloaderActive = true;
                }
                else if (dev.vendorId === UHK_VENDOR_ID && dev.productId >= UHK_BLE_MIN_PRODUCT_iD) {
                    result.bleDeviceConnected = true;
                }
                else if (UHK_80_DEVICE_LEFT.keyboard.some(vidPid => dev.vendorId === vidPid.vid && dev.productId === vidPid.pid)) {
                    result.leftHalfDetected = true;
                }
            }

            if (isDongleCommunicationDevice(dev)) {
                setDongleSerialNumber(dev.serialNumber);
            }
        }

        const serialDevices = await safeListSerialPorts(this.logService);

        for (const serialDevice of serialDevices) {
            if (isSerialPortInVidPids(serialDevice, UHK_DONGLE.bootloader)) {
                result.dongle.bootloaderActive = true;
                setDongleSerialNumber(serialDevice.serialNumber);
            }
            else if (isSerialPortInVidPids(serialDevice, UHK_80_DEVICE.bootloader)) {
                result.connectedDevice = UHK_80_DEVICE;
                result.bootloaderActive = true;
            }
            else if (isSerialPortInVidPids(serialDevice, UHK_80_DEVICE_LEFT.bootloader)) {
                result.leftHalfBootloaderActive = true;
            }
        }

        if (result.connectedDevice && result.hasPermission && result.communicationInterfaceAvailable) {
            const deviceState = await this.getDeviceState();
            result.activeKeymapIndex = deviceState.activeKeymapIndex;
            result.halvesInfo = calculateHalvesState(deviceState);
            result.isHalvesBondBroken = deviceState.isPeerBondBroken;
            result.isMacroStatusDirty = deviceState.isMacroStatusDirty;
            result.isZephyrLogAvailable = deviceState.isZephyrLogAvailable;

            if (deviceState.newPairedDevice) {
                result.newPairedDevices = await this.getPairedDevices();
            }
        } else if (!result.connectedDevice) {
            this._device = undefined;
            this._lastDeviceState = undefined;
        }

        return result;
    }

    public getLastDeviceState(): DeviceState | undefined {
        return this._lastDeviceState;
    }

    /**
     * Send data to the UHK device and wait for the response.
     * Throw an error when 1st byte of the response is not 0
     * @param {Buffer} buffer
     * @returns {Promise<Buffer>}
     */
    public async write(buffer: Buffer): Promise<Buffer> {
        try {
            const device = await this.getDevice();
            const reportId = this.getReportId();

            this.logService.setUsbReportId(reportId);
            const sendData = this.getTransferData(buffer, reportId);
            this.logService.usb('[UhkHidDevice] USB[W]:', bufferToString(sendData));
            await device.write(sendData);
            await snooze(1);
            let receivedData = await device.read(1000);
            const logString = bufferToString(receivedData);
            this.logService.usb('[UhkHidDevice] USB[R]:', logString);

            if (reportId) {
                receivedData = receivedData.subarray(1);
            }

            if (receivedData[0] !== 0) {
                throw new Error(`Communications error with UHK. Response code: ${receivedData[0]}`);
            }

            return Buffer.from(receivedData);
        } catch (err) {
            this.logService.error('[UhkHidDevice] Transfer error: ', err);
            await this.close();
            throw err;
        }
    }

    /**
     * Close the communication chanel with UHK Device
     */
    public async close(): Promise<void> {
        this.logService.misc('[UhkHidDevice] Device communication closing.');
        this._lastDeviceState = undefined;
        if (!this._device) {
            return;
        }
        try {
            await this._device.close();
        }
        catch (error) {
            this.logService.error('[UhkHidDevice] Error while closing device communication: ', error);
        }
        this._device = null;
        this.setDeviceInfo(undefined);
        this.logService.misc('[UhkHidDevice] Device communication closed.');
    }

    async reenumerate(
        { enumerationMode, force, device, timeout = BOOTLOADER_TIMEOUT_MS }: ReenumerateOption
    ): Promise<ReenumerateResult> {
        await this.close();
        const reenumMode = EnumerationModes[enumerationMode].toString();
        this.logService.misc(`[UhkHidDevice] Start reenumeration, device: ${device.logName}, mode: ${reenumMode}, timeout: ${timeout}ms`);
        const vidPidPairs = getDeviceEnumerateVidPidPairs(device, enumerationMode);

        const startTime = new Date();
        const waitTimeout = timeout + 20000;
        let jumped = false;
        let iteration = 0;

        while (new Date().getTime() - startTime.getTime() < waitTimeout) {
            iteration++;
            const allDevice = [];
            for (const vidPid of vidPidPairs) {

                if (enumerationMode === EnumerationModes.Bootloader && device.firmwareUpgradeMethod === FIRMWARE_UPGRADE_METHODS.MCUBOOT) {
                    const serialDevices = await safeListSerialPorts(this.logService);
                    await listAvailableDevices({
                        serialDevices,
                        logService: this.logService,
                    })
                    for (const serialDevice of serialDevices) {
                        if (Number.parseInt(serialDevice.vendorId, 16) === vidPid.vid && Number.parseInt(serialDevice.productId, 16) === vidPid.pid) {
                            return {
                                vidPidPair: vidPid,
                                serialPath: serialDevice.path,
                                usbPath: '',
                            };
                        }
                    }
                } else {
                    const devs = await getUhkHidDevices([vidPid.vid]);
                    allDevice.push(...devs);

                    const reenumeratedDevice = force && iteration === 1
                        ? false
                        : devs.find((x: Device) =>
                            x.vendorId === vidPid.vid &&
                            x.productId === vidPid.pid);

                    if (reenumeratedDevice) {
                        this.logService.misc('[UhkHidDevice] Reenumerating devices');

                        return {
                            vidPidPair: vidPid,
                            serialPath: '',
                            usbPath: reenumeratedDevice.path,
                        };
                    }
                }
            }

            await snooze(100);

            if (!jumped) {
                let keyboardDevice: HIDAsync;
                for (const vidPid of device.keyboard) {
                    const devs = await getUhkHidDevices([vidPid.vid]);
                    const foundDevice = devs.find((dev: Device) => {
                        return dev.vendorId === vidPid.vid
                            && dev.productId === vidPid.pid
                            // TODO: remove duplication of isUhkCommunicationInterface
                            && isUhkCommunicationUsage(dev);
                    });

                    if (foundDevice) {
                        keyboardDevice = await HIDAsync.open(foundDevice.path);
                        this.setDeviceInfo(foundDevice);
                    }
                }

                if (keyboardDevice) {
                    const reportId = device.reportId;
                    this.logService.setUsbReportId(reportId);
                    const message = Buffer.from([
                        UsbCommand.Reenumerate,
                        enumerationMode,
                        timeout & 0xff,
                        (timeout & 0xff << 8) >> 8,
                        (timeout & 0xff << 16) >> 16,
                        (timeout & 0xff << 24) >> 24
                    ]);
                    const data = this.getTransferData(message, reportId);
                    this.logService.usbOps(`[UhkHidDevice] USB[T]: Enumerated device, mode: ${reenumMode}`);
                    this.logService.usb('[UhkHidDevice] USB[W]:', bufferToString(data).substr(3));
                    try {
                       await keyboardDevice.write(data);
                    } catch (error) {
                        this.logService.misc('[UhkHidDevice] Reenumeration error. We hope it would not break the process', error);
                    } finally {
                        if (keyboardDevice) {
                            try {
                                this.logService.misc('[UhkHidDevice] closing normal keyboard after reenumeration');
                                await keyboardDevice.close();
                            } catch (error) {
                                this.logService.misc("[UhkHidDevice] can't normal keyboard after reenumeration", error);
                            }
                        }
                    }
                    jumped = true;
                } else {
                    this.logService.usbOps('[UhkHidDevice] USB[T]: Enumerated device is not ready yet');
                }
            }
            else {
                this.logService.misc(`[UhkHidDevice] Could not find reenumerated device: ${reenumMode}. Waiting...`);
                await listAvailableDevices({
                    hidDevices: allDevice,
                    logService: this.logService,
                    showUnchangedMsg: false,
                });
            }
        }

        this.logService.error(`[UhkHidDevice] Could not find reenumerated device: ${reenumMode}. Timeout`);

        throw new Error(`Could not reenumerate as ${reenumMode}`);
    }

    async sendKbootCommandToModule(module: ModuleSlotToI2cAddress, command: KbootCommands, maxTry = 1): Promise<void> {
        let transfer: Buffer;
        this.logService.usbOps(`[UhkHidDevice] USB[T]: Send KbootCommand ${mapI2cAddressToModuleName(module)} ${KbootCommands[command].toString()}`);
        if (command === KbootCommands.idle) {
            transfer = Buffer.from([UsbCommand.SendKbootCommandToModule, command]);
        } else {
            transfer = Buffer.from([UsbCommand.SendKbootCommandToModule, command, module]);
        }
        await retry(async () => await this.write(transfer), maxTry, this.logService);
    }

    async getHalvesStates(): Promise<HalvesInfo> {
        const deviceState = await this.getDeviceState();

        return calculateHalvesState(deviceState);
    }

    async getDeviceState(): Promise<DeviceState> {
        this.logService.usb('[UhkHidDevice] USB[T]: Get device state');
        const buffer = await this.write(Buffer.from([UsbCommand.GetDeviceState]));
        const activeLayerNumber = buffer[6] & 0x7f;
        const activeLayerToggled = (buffer[6] & 0x80) === 1;
        const deviceState: DeviceState = {
            isEepromBusy: isBitSet(buffer[1], 0),
            isMacroStatusDirty: buffer[7] !== 0,
            isModuleFlashBusy: isBitSet(buffer[1], 1),
            areHalvesMerged: isBitSet(buffer[2], 0),
            isLeftHalfConnected: buffer[3] !== 0,
            activeKeymapIndex: buffer[8],
            activeLayerNumber,
            activeLayerName: LAYER_NUMBER_TO_STRING[activeLayerNumber],
            activeLayerHeld: activeLayerNumber !== 0 && !activeLayerToggled,
            activeLayerToggled,
            pressedKeyCount: buffer.length > 9 ? buffer[9] : 0,
            heldModifierMask: buffer.length > 10 ? buffer[10] : 0,
            otherInputDuringHold: buffer.length > 11 ? buffer[11] !== 0 : false,
            pendingDualRoleLayerNumber: buffer.length > 12 ? buffer[12] : 0,
            leftKeyboardHalfSlot: MODULE_ID_TO_STRING[buffer[3]],
            leftModuleSlot: MODULE_ID_TO_STRING[buffer[4]],
            newPairedDevice: isBitSet(buffer[2], 2),
            isZephyrLogAvailable: isBitSet(buffer[2], 3),
            isPeerBondBroken: isBitSet(buffer[2], 4),
            rightModuleSlot: MODULE_ID_TO_STRING[buffer[5]]
        };

        this._lastDeviceState = deviceState;

        return deviceState;
    }

    async getPairedDevices(): Promise<NewPairedDevice[]> {
        const protocolVersions = await this.getProtocolVersions();

        if (isDeviceProtocolSupportNewPairingsWithSlots(protocolVersions.deviceProtocolVersion)) {
            return this.getPairedDevicesWithSlots();
        }

        this.logService.misc('[UhkHidDevice] Read paired devices');
        let iteration = 0;
        const result: NewPairedDevice[] = [];

        while (true) {
            this.logService.usb('[UhkHidDevice] USB[T]: Read paired devices');
            const command = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.NewPairings, iteration]);
            const buffer = await this.write(command);
            const uhkBuffer = UhkBuffer.fromArray(convertBufferToIntArray(buffer));
            // skip the first byte
            uhkBuffer.readUInt8();

            const remainingNewConnections = uhkBuffer.readUInt8();

            const count = Math.min(remainingNewConnections, MAX_BLE_ADDRESSES_IN_NEW_PAIRING_RESPONSE);

            for (let i = 0; i < count; i++) {
                const address: number[] = [];
                for (let i = 0; i < BLE_ADDRESS_LENGTH; i++) {
                    address.push(uhkBuffer.readUInt8());
                }
                result.push({ address: convertBleAddressArrayToString(address) });
            }

            if (remainingNewConnections <= MAX_BLE_ADDRESSES_IN_NEW_PAIRING_RESPONSE) {
                break;
            }

            iteration += 1;
        }

        return result;
    }

    /**
     * Same paging shape as {@link DevicePropertyIds.NewPairings}, but every entry also carries the host
     * connection slot the firmware wants the bond to end up in, and a page holds 8 entries instead of 10.
     */
    private async getPairedDevicesWithSlots(): Promise<NewPairedDevice[]> {
        this.logService.misc('[UhkHidDevice] Read paired devices with slots');
        let iteration = 0;
        const result: NewPairedDevice[] = [];

        while (true) {
            this.logService.usb('[UhkHidDevice] USB[T]: Read paired devices with slots');
            const command = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.NewPairingsWithSlots, iteration]);
            const buffer = await this.write(command);
            const uhkBuffer = UhkBuffer.fromArray(convertBufferToIntArray(buffer));
            // skip the first byte
            uhkBuffer.readUInt8();

            const remainingNewConnections = uhkBuffer.readUInt8();

            const count = Math.min(remainingNewConnections, MAX_BLE_ADDRESSES_IN_NEW_PAIRING_WITH_SLOTS_RESPONSE);

            for (let i = 0; i < count; i++) {
                const address: number[] = [];
                for (let j = 0; j < BLE_ADDRESS_LENGTH; j++) {
                    address.push(uhkBuffer.readUInt8());
                }
                result.push({
                    address: convertBleAddressArrayToString(address),
                    slot: uhkBuffer.readUInt8(),
                });
            }

            if (remainingNewConnections <= MAX_BLE_ADDRESSES_IN_NEW_PAIRING_WITH_SLOTS_RESPONSE) {
                break;
            }

            iteration += 1;
        }

        return result;
    }

    async getProtocolVersions(): Promise<ProtocolVersions> {
        if (this._protocolVersions) {
            return this._protocolVersions;
        }

        this.logService.usbOps('[UhkHidDevice] USB[T]: Read device protocol version information');
        const command = Buffer.from([UsbCommand.GetProperty, DevicePropertyIds.ProtocolVersions]);
        const buffer = await this.write(command);
        const uhkBuffer = UhkBuffer.fromArray(convertBufferToIntArray(buffer));
        // skip the first byte
        uhkBuffer.readUInt8();

        this._protocolVersions = {
            firmwareVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`,
            deviceProtocolVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`,
            moduleProtocolVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`,
            userConfigVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`,
            hardwareConfigVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`,
            smartMacrosVersion: `${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}.${uhkBuffer.readUInt16()}`
        };

        this.logService.misc(`[UhkHidDevice] productId: ${this._deviceInfo.productId} protocol versions: ${JSON.stringify(this._protocolVersions)}`);

        return this._protocolVersions;
    }

    public async getUdevInfoAsync(): Promise<UdevRulesInfo> {
        if (this._udevRulesInfo === UdevRulesInfo.Ok) {
            return UdevRulesInfo.Ok;
        }

        if (process.platform === 'win32' || process.platform === 'darwin') {
            this._udevRulesInfo = UdevRulesInfo.Ok;
            return UdevRulesInfo.Ok;
        }

        if (isRoot()) {
            this._udevRulesInfo = UdevRulesInfo.Ok;
            return UdevRulesInfo.Ok;
        }

        if (this.options['preserve-udev-rules']) {
            this._udevRulesInfo = UdevRulesInfo.Ok;
            return UdevRulesInfo.Ok;
        }

        if (isFlatpak()) {
            // Flatpak grants device access through its own permissions and does not
            // expose the host udev rules to the sandbox. Whether the keyboard is
            // usable is determined by hasPermission() opening the device, so the
            // missing /etc/udev/rules.d/50-uhk60.rules must not force the setup page.
            this._udevRulesInfo = UdevRulesInfo.Ok;
            return UdevRulesInfo.Ok;
        }

        if (!(await pathExists('/etc/udev'))) {
            return UdevRulesInfo.UdevDirNotExists;
        }

        if (!(await pathExists('/etc/udev/rules.d/50-uhk60.rules'))) {
            return UdevRulesInfo.NeedToSetup;
        }

        const expectedUdevSettings = await getFileContentAsync(path.join(this.rootDir, 'rules/50-uhk60.rules'));
        const currentUdevSettings = await getFileContentAsync('/etc/udev/rules.d/50-uhk60.rules');

        if (isEqualArray(expectedUdevSettings, currentUdevSettings)) {
            this._udevRulesInfo = UdevRulesInfo.Ok;
            return UdevRulesInfo.Ok;
        }

        return UdevRulesInfo.Different;
    }

    /**
     * Return the stored version of HID device. If not exist try to initialize.
     * @returns {HIDAsync}
     * @private
     */
    private async getDevice(): Promise<HIDAsync> {
        if (!this._device) {
            this._device = await this.connectToDevice();

            if (!this._device) {
                throw new Error(UHK_HID_DEVICE_NOT_CONNECTED);
            }
        }

        return this._device;
    }

    /**
     * Initialize new UHK HID device.
     */
    private async connectToDevice(): Promise<HIDAsync> {
        try {
            const devs = await this.getUhkDevices();
            await listAvailableDevices({
                hidDevices: devs,
                logService: this.logService,
            });

            if (this.hidDevice) {
                const device = devs.find(dev => dev.path === this.hidDevice.path);
                if (device) {
                    this.setDeviceInfo(this.hidDevice);
                }
                else {
                    this.logService.misc(`[UhkHidDevice] UHK Device not found with path: ${this.hidDevice.path}`);
                }
            }
            else if ( this.options.vid || this.options['serial-number']) {
                await validateConnectedDevices(this.options);
                this.setDeviceInfo(devs.find(findDeviceByDeviceIdentifier(this.options)));
            }
            else  {
                await validateConnectedDevices(this.options);
                this.setDeviceInfo(devs.find(isUhkCommunicationInterface));
            }

            if (!this._deviceInfo) {
                this.logService.misc('[UhkHidDevice] UHK Device not found:');
                return null;
            }
            const device = await HIDAsync.open(this._deviceInfo.path);
            if (this.options['usb-non-blocking']) {
                this.logService.misc('[UhkHidDevice] set non blocking communication mode');
                await this._device.setNonBlocking(true);
            }
            this.logService.misc('[UhkHidDevice] Used device:', JSON.stringify(this._deviceInfo, usbDeviceJsonFormatter));
            return device;
        } catch (err) {
            this.logService.error('[UhkHidDevice] Can not create device:', err);
        }

        return null;
    }

    /**
     * Based on the command line arguments and deviceInfo it calculate the reportId
     * @private
     */
    private getReportId(): number {
        if (this.options['no-report-id']) {
            return undefined;
        }

        if (this.options['report-id'] !== undefined) {
            return Number(this.options['report-id']);
        }

        const uhkProduct = ALL_UHK_DEVICES.find(device => {
            return device.keyboard.some(x => x.vid === this._deviceInfo.vendorId && x.pid === this._deviceInfo.productId) ||
                device.bootloader.some(x => x.vid === this._deviceInfo.vendorId && x.pid === this._deviceInfo.productId) ||
                device.buspal.some(x => x.vid === this._deviceInfo.vendorId && x.pid === this._deviceInfo.productId);
        });

        return uhkProduct?.reportId || 0;
    }

    /**
     * Create the communication package that will send over USB and
     * @param {Buffer} buffer
     * @param {number} reportId
     * @returns {number[]}
     * @private
     * @static
     */
    private getTransferData(buffer: Buffer, reportId: number): number[] {
        const data = convertBufferToIntArray(buffer);

        if (reportId !== undefined) {
            data.unshift(reportId);
        }

        return data;
    }

    private async getUhkDevices(): Promise<Array<Device>> {
        return this.options.vid
            ? getUhkHidDevices([this.options.vid])
            : getUhkHidDevices();
    }

    private setDeviceInfo(device:Device | undefined): void {
        this._deviceInfo = device;
        this._protocolVersions = undefined;
    }
}

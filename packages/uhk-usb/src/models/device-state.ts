export interface DeviceState {
    isEepromBusy: boolean;
    isMacroStatusDirty: boolean;
    isPeerBondBroken: boolean;
    isModuleFlashBusy: boolean;
    isZephyrLogAvailable: boolean;
    areHalvesMerged: boolean;
    isLeftHalfConnected: boolean;
    activeKeymapIndex: number;
    activeLayerNumber: number;
    activeLayerName: string;
    activeLayerHeld: boolean;
    activeLayerToggled: boolean;
    /**
     * Number of physically pressed keys (GetDeviceState byte 9, device protocol 4.22.0+).
     */
    pressedKeyCount: number;
    /**
     * HID input modifier mask seen by the layer switcher (GetDeviceState byte 10, device protocol 4.22.0+).
     */
    heldModifierMask: number;
    /**
     * Latched when another key was pressed or mouse activity happened during the current layer/modifier hold
     * (GetDeviceState byte 11, device protocol 4.23.0+).
     */
    otherInputDuringHold: boolean;
    /**
     * Pending secondary-role layer of a held dual-role key, or 0 if none
     * (GetDeviceState byte 12, device protocol 4.23.0+).
     */
    pendingDualRoleLayerNumber: number;
    leftKeyboardHalfSlot: string;
    leftModuleSlot: string;
    newPairedDevice: boolean;
    rightModuleSlot: string;
}

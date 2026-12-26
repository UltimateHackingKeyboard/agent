import { isVersionGteV1CanUndefined } from './version-helpers.js';

const DEVICE_PROTOCOL_VERSION_THAT_SUPPORT_LAYER_OSD = '4.23.0';

export function isDeviceProtocolSupportLayerOsd(deviceProtocolVersion: string): boolean {
    return isVersionGteV1CanUndefined(deviceProtocolVersion, DEVICE_PROTOCOL_VERSION_THAT_SUPPORT_LAYER_OSD);
}

export { IpcEvents } from './ipcEvents.js';
export * from './clamp-bootloader-timeout.js';
export * from './constants.js';
export * from './copy-rgb-color.js';
export * from './convert-array-to-hex-array.js';
export * from './convert-array-to-hex-string.js';
export * from './create-md5-hash.js';
export * from './date-formatter.js';
export * from './disable-agent-upgrade-protection.js';
export * from './find-uhk-module-by-id.js';
export * from './enum-from-string.js';
export * from './get-formatted-timestamp.js';
export * from './get-md5-hash-from-file-name.js';
export * from './get-slot-id-name.js';
export * from './helpers.js';
export * from './is-bit-set.js';
export * from './is-device-protocol-support-active-keymap-index.js';
export * from './is-device-protocol-support-firmware-checksum.js';
export * from './is-device-protocol-support-git-info.js';
export * from './is-device-protocol-support-new-pairings-with-slots.js';
export * from './is-device-protocol-support-status-error.js';
export * from './is-equal-array.js';
export * from './keyid-dropdown-options.js';
export * from './keyid-language-labels.js';
export * from './is-official-uhk-firmware.js';
export * from './is-same-firmware.js';
export * from './is-user-config-version-higher-than-firmware.js';
export * from './map-i2c-address-to-module-name.js';
export * from './map-i2c-address-to-slot-id.js';
export * from './macro-arg-value-abbreviations.js';
export * from './parse-macro-argument-declarations.js';
export * from './read-user-configuration-version.js';
export * from './scancode-shortcut-conversion.js';
export * from './should-upgrade-agent.js';
export * from './should-upgrade-firmware.js';
export * from './simulate-invalid-user-config-error.js';
export * from './sort-string-desc.js';
export * from './to-hex-string.js';
export * from './user-configuration-history-helpers.js';
export * from './validate-macro-argument-value.js';
export * from './version-helpers.js';
export * from './versions.js';

// Source: http://stackoverflow.com/questions/13720256/javascript-regex-camelcase-to-sentence
export function camelCaseToSentence(camelCasedText: string): string {
    return camelCasedText.replace(/^[a-z]|[A-Z]/g, function (v, i) {
        return i === 0 ? v.toUpperCase() : ' ' + v.toLowerCase();
    });
}

export function capitalizeFirstLetter(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

export function runInElectron(): boolean {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(window as any)?.electron;
}

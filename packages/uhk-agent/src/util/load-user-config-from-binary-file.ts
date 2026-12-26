import { open, readFile } from 'node:fs/promises';
import {
    readUserConfigurationVersionFromBinary,
    UhkBuffer,
    UserConfiguration,
} from "uhk-common";

/**
 * Load user configuration history from a binary file.
 *
 * @param filePath - The path to the binary file.
 * @returns The user configuration.
 */
export async function loadUserConfigFromBinaryFile(filePath:string): Promise<UserConfiguration> {
    const buffer = await readFile(filePath);
    const userConfig = new UserConfiguration();

    userConfig.fromBinary(UhkBuffer.fromArray([...buffer]));

    return userConfig;
}

/**
 * Read the user configuration version from a binary file without deserializing the whole configuration.
 *
 * @param filePath - The path to the binary file.
 * @returns The user configuration version.
 */
export async function readUserConfigVersionFromBinaryFile(filePath: string): Promise<string> {
    const file = await open(filePath, 'r');

    try {
        const buffer = Buffer.alloc(6);
        const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);

        if (bytesRead < buffer.length) {
            throw new Error(`User configuration file is too short: ${filePath}`);
        }

        return readUserConfigurationVersionFromBinary(UhkBuffer.fromArray([...buffer]));
    } finally {
        await file.close();
    }
}

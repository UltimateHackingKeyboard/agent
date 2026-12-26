import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
    convertHistoryFilenameToDisplayText,
    DeviceUserConfigHistory,
    getMd5HashFromFilename,
    HistoryFileInfo,
    sortStringDesc,
    UHK_DEVICES,
    UNKNOWN_DEVICE,
    UserConfigHistory,
} from 'uhk-common';

import { getUserConfigHistoryDirAsync } from './get-user-config-history-dir-async';
import {
    loadUserConfigFromBinaryFile,
    readUserConfigVersionFromBinaryFile,
} from './load-user-config-from-binary-file';

async function createHistoryFileInfo(filePath: string, fileName: string): Promise<HistoryFileInfo> {
    let userConfigVersion = '';

    try {
        userConfigVersion = await readUserConfigVersionFromBinaryFile(filePath);
    } catch {
        // Maybe the user config is corrupted.
    }

    return {
        filePath,
        md5Hash: getMd5HashFromFilename(fileName),
        timestamp: convertHistoryFilenameToDisplayText(fileName),
        userConfigVersion,
    };
}

export async function loadUserConfigHistoryAsync(): Promise<UserConfigHistory> {
    const history: UserConfigHistory = {
        commonFiles: [],
        devices: []
    };

    const userConfigHistoryDir = await getUserConfigHistoryDirAsync();
    const entries = await readdir(userConfigHistoryDir);

    for (const entry of entries) {
        const filePath = path.join(userConfigHistoryDir, entry);
        const entryStat = await stat(filePath);

        if (entryStat.isFile()) {
            if (path.extname(entry) === '.bin') {
                history.commonFiles.push(await createHistoryFileInfo(filePath, entry));
            }
        } else if (entryStat.isDirectory()) {
            const entrySplit = entry.split('-');

            if (entrySplit.length !== 2) {
                continue;
            }

            const deviceId = Number.parseInt(entrySplit[1], 10);

            if (isNaN(deviceId)) {
                continue;
            }

            const deviceHistoryDir = path.join(userConfigHistoryDir, entry);
            const fileNames = (await readdir(deviceHistoryDir))
                .filter(file => path.extname(file) === '.bin')
                .sort(sortStringDesc);
            const files: HistoryFileInfo[] = [];

            for (const file of fileNames) {
                files.push(await createHistoryFileInfo(path.join(deviceHistoryDir, file), file));
            }

            const deviceHistory: DeviceUserConfigHistory = {
                uniqueId: Number.parseInt(entrySplit[0], 10),
                device: UHK_DEVICES.find(device => device.id === deviceId) || UNKNOWN_DEVICE,
                deviceName: '',
                files,
            };

            for (const file of deviceHistory.files) {
                try {
                    const userConfig = await loadUserConfigFromBinaryFile(file.filePath);
                    deviceHistory.deviceName = userConfig.deviceName;
                    break;
                } catch {
                    // Maybe the user config is newer than Agent supports, or corrupted.
                }
            }

            history.devices.push(deviceHistory);
        }
    }

    history.commonFiles
        .sort((a, b) => sortStringDesc(a.timestamp, b.timestamp));

    return history;
}

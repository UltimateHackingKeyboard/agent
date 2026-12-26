export interface HistoryFileInfo {
    /**
     * The filename of the saved user configuration
     */
    file: string;
    /**
     * Text that will show in the 2nd column as
     *   - Current
     *   - Same as current
     *   - Restore
     */
    displayText: string;
    showRestore: boolean;
    /**
     * Whether the saved user configuration can be restored with the current Agent and firmware
     */
    restoreApplicable: boolean;
    /**
     * Explains why the saved user configuration cannot be restored
     */
    restoreTooltip: string;
    /**
     * The timestamp of the saved user configuration
     */
    timestamp: string;
}

export interface Tab {
    deviceUniqueId: number;
    displayText: string;
    files: HistoryFileInfo[];
    isCurrentDevice: boolean;
    tooltip: string;
}

export interface UserConfigHistoryComponentState {
    deleting: boolean;
    selectedTabIndex: number | null;
    commonFiles: HistoryFileInfo[];
    tabs: Tab[];
    loading: boolean;
    disabled: boolean;
}

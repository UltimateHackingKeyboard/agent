import { OverlayModule } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { APP_INITIALIZER, NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ConfirmationPopoverModule } from 'angular-confirmation-popover';
import { NgbDropdownModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { NotifierModule } from 'gramli-angular-notifier';

import { AngularSplitModule } from 'angular-split';
import { ColorPickerDirective } from 'ngx-color-picker';
import { NgSelectModule } from '@ng-select/ng-select';
import { NouisliderModule } from 'ng2-nouislider';
import { ClipboardModule } from 'ngx-clipboard';
import { ContextMenuModule } from '@perfectmemory/ngx-contextmenu';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { MonacoEditorModule } from '@materia-ui/ngx-monaco-editor';

import { AddOnComponent } from './components/add-on';
import { BackToComponent } from './components/back-to/back-to.component';
import CircleTooltipComponent from './components/circle-tooltip/circle-tooltip.component';
import { BlePairingPanelComponent } from './components/device/ble-pairing-panel/ble-pairing-panel.component';
import { FadeTimeoutSliderComponent } from './components/device/led-settings/fade-timeout-slider.component';
import { DonglePairingPanelComponent } from './components/device/dongle-pairing-panel/dongle-pairing-panel.component';
import { HalvesPairingPanelComponent } from './components/device/halves-pairing-panel/halves-pairing-panel.component';
import { SharedConfigChangePanelComponent } from './components/shared-config-change-panel/shared-config-change-panel.component';
import { KeyboardSliderComponent } from './components/keyboard/slider';
import { LayerOsdRendererComponent } from './components/layer-osd/layer-osd-renderer.component';
import {
    AdvancedSettingsPageComponent,
    BatterySettingsComponent,
    DeviceConfigurationComponent,
    DeviceFirmwareComponent,
    HostConnectionsComponent,
    FunctionalBacklightColorComponent,
    MouseSpeedComponent,
    LEDSettingsComponent,
    RestoreUserConfigurationComponent,
    RecoveryModeComponent,
    TypingBehaviorPage
} from './components/device';
import {
    KeymapAddComponent,
    KeymapAddEmptyComponent,
    KeymapEditComponent,
    KeymapHeaderComponent,
    KeymapAddSecondaryMenuComponent
} from './components/keymap';
import { LayerOptionComponent, LayersComponent } from './components/layers';
import { ColorPaletteButtonComponent } from './components/layers/colors/color-palette-button.component';
import {
    MacroActionEditorComponent,
    MacroCommandComponent,
    MacroDelayTabComponent,
    MacroEditComponent,
    MacroHeaderComponent,
    MacroItemComponent,
    MacroKeyTabComponent,
    MacroListComponent,
    MacroMouseTabComponent,
    MacroNotFoundComponent,
    MacroTextTabComponent
} from './components/macro';
import { NotificationComponent } from './components/notification';
import { PopoverComponent } from './components/popover';
import { NgxResize } from './components/resize';
import {
    DeviceTabComponent,
    KeymapTabComponent,
    KeypressTabComponent,
    LayerTabComponent,
    MacroTabComponent,
    MouseTabComponent,
    NoneTabComponent,
} from './components/popover/tab';
import { ScancodeSelectComponent } from './components/popover/tab/keypress/scancode-select';
import { CaptureKeystrokeButtonComponent } from './components/popover/widgets/capture-keystroke';
import { IconComponent } from './components/popover/widgets/icon';
import { AboutComponent, SettingsComponent, ContributorBadgeComponent } from './components/agent';
import { SecondSideMenuContainerComponent, SideMenuComponent } from './components/side-menu';
import { SvgKeyboardComponent } from './components/svg/keyboard';
import {
    SvgIconTextKeyComponent,
    SvgKeyboardKeyComponent,
    SvgKeystrokeKeyComponent,
    SvgMouseClickKeyComponent,
    SvgMouseKeyComponent,
    SvgMouseMoveKeyComponent,
    SvgMouseScrollKeyComponent,
    SvgMouseSpeedKeyComponent,
    SvgOneLineTextKeyComponent,
    SvgSecondaryRoleComponent,
    SvgSingleIconKeyComponent,
    SvgSwitchKeymapKeyComponent,
    SvgTextIconKeyComponent,
    SvgTwoLineTextKeyComponent
} from './components/svg/keys';
import { SvgModuleComponent } from './components/svg/module';
import { SvgSpriteImage } from './components/svg/svg-sprite-image';
import { SvgKeyboardWrapComponent } from './components/svg/wrap';
import { appRoutingProviders, routing } from './app.routes';
import { UhkAgentIconComponent } from './components/uhk-icon/uhk-agent-icon.component';

import { CancelableDirective, DragAndDropDirective, ExternalUrlDirective } from './directives';
import { NgxColorPickerEyeDropper } from './directives/ngx-color-picker-eye-dropper';
import {
    AsHexColorPipe,
    EscapeHtmlPipe,
    HostConnectionTypeLabelPipePipe,
    NewLineToBrPipe,
    SafeHtmlPipe,
    SafeStylePipe,
    SafeUrlPipe,
} from './pipes';

import { CaptureService } from './services/capture.service';
import { MapperService } from './services/mapper.service';
import { SvgModuleProviderService } from './services/svg-module-provider.service';

import { KeymapEditGuard } from './components/keymap/edit';
import { MacroNotFoundGuard } from './components/macro/not-found';
import { DataStorageRepositoryService } from './services/datastorage-repository.service';
import { DefaultUserConfigurationService } from './services/default-user-configuration.service';
import { FileDialogService } from './services/file-dialog.service';
import { SharedConfigService } from './services/shared-config.service';
import { LogService } from 'uhk-common';
import { AutoUpdateSettings } from './components/auto-update-settings/auto-update-settings';
import { angularNotifierConfig } from './models/angular-notifier-config';
import { UndoableNotifierComponent } from './components/undoable-notifier';
import { UhkHeader } from './components/uhk-header/uhk-header';
import { UpdateAvailableComponent } from './components/update-available';
import { UhkMessageComponent } from './components/uhk-message';
import { AppRendererService } from './services/app-renderer.service';
import { AppUpdateRendererService } from './services/app-update-renderer.service';
import { IpcCommonRenderer } from './services/ipc-common-renderer';
import { MissingDeviceComponent } from './components/missing-device';
import { LinuxPrivilegeCheckerComponent } from './components/linux-privilege-checker';
import { MacPrivilegeCheckerComponent } from './components/mac-privilege-checker';
import { PrivilegeCheckerComponent } from './components/privilege-checker';
import { UhkDeviceConnectedGuard } from './services/uhk-device-connected.guard';
import { UhkDeviceDisconnectedGuard } from './services/uhk-device-disconnected.guard';
import { UhkDeviceUninitializedGuard } from './services/uhk-device-uninitialized.guard';
import { UhkMultiDeviceGuard } from './services/uhk-multi-device.guard';
import { MainPage } from './pages/main-page/main.page';
import { DeviceRendererService } from './services/device-renderer.service';
import { UhkDeviceInitializedGuard } from './services/uhk-device-initialized.guard';
import { ProgressButtonComponent } from './components/progress-button/progress-button.component';
import { MainAppComponent } from './app.component';
import { LoadingDevicePageComponent } from './pages/loading-page/loading-device.page';
import { MultiDevicePageComponent } from './pages/multi-device.page';
import { UpdateAgentPageComponent } from './pages/update-agent.page';
import { UpdateFirmwarePageComponent } from './pages/update-firmware.page';
import { UhkDeviceLoadingGuard } from './services/uhk-device-loading.guard';
import { XtermComponent } from './components/xterm/xterm.component';
import { ZephyrTerminalComponent } from './components/zephyr-terminal/zephyr-terminal.component';
import { SliderWrapperComponent } from './components/slider-wrapper/slider-wrapper.component';
import { EditableTextComponent } from './components/editable-text/editable-text.component';
import { Autofocus } from './directives/autofocus/autofocus.directive';
import { NgSelectMaxHeight } from './directives/ng-select-max-height';
import { UhkDeviceBootloaderNotActiveGuard } from './services/uhk-device-bootloader-not-active.guard';
import { FileUploadComponent } from './components/file-upload';
import { AutoGrowInputComponent } from './components/auto-grow-input';
import { HelpPageComponent } from './components/agent/help-page/help-page.component';
import { UdevRulesComponent } from './components/udev-rules/udev-rules.component';
import { HighlightArrowComponent } from './components/highlight-arrow/highlight-arrow.component';
import { UhkProgressBarComponent } from './components/progressbar/uhk-progress-bar.component';
import { OutOfSpaceWarningComponent } from './components/out-of-space-warning';
import { UserConfigurationHistoryComponent } from './components/user-configuration-history';
import { KeyActionDragAndDropService } from './services/key-action-drag-and-drop.service';
import { KeyActionColoringService } from './services/key-action-coloring.service';
import { FirmwareFileUploadComponent } from './components/device/firmware-file-upload/firmware-file-upload.component';
import { FirmwareUpgradePanelComponent } from './components/device/firmware-upgrade-panel';
import { MacroCommandEditorComponent } from './components/macro/action-editor/tab/command';
import { AgentUpdateNeededGuard } from './services/agent-update-needed-guard.service';
import { SmartMacroDocRendererService } from './services/smart-macro-doc-renderer.service';
import { SmartMacroDocDirective } from './components/macro/directives/smart-macro-doc.directive';
import { SmartMacroDocService } from './services/smart-macro-doc-service';
import { MonacoEditorUhkSetupService } from './services/monaco-editor-uhk-setup.service';
import appInitFactory from './services/app-init-factory';

@NgModule({
    declarations: [
        AdvancedSettingsPageComponent,
        AsHexColorPipe,
        BackToComponent,
        BlePairingPanelComponent,
        BatterySettingsComponent,
        HostConnectionTypeLabelPipePipe,
        NewLineToBrPipe,
        SafeHtmlPipe,
        MainAppComponent,
        ColorPaletteButtonComponent,
        CircleTooltipComponent,
        DeviceConfigurationComponent,
        DeviceFirmwareComponent,
        HostConnectionsComponent,
        EscapeHtmlPipe,
        FadeTimeoutSliderComponent,
        FirmwareFileUploadComponent,
        FirmwareUpgradePanelComponent,
        FunctionalBacklightColorComponent,
        MouseSpeedComponent,
        LEDSettingsComponent,
        KeymapEditComponent,
        KeymapHeaderComponent,
        NotificationComponent,
        DonglePairingPanelComponent,
        HalvesPairingPanelComponent,
        SharedConfigChangePanelComponent,
        SvgIconTextKeyComponent,
        SvgKeyboardKeyComponent,
        SvgKeystrokeKeyComponent,
        SvgMouseKeyComponent,
        SvgMouseClickKeyComponent,
        SvgMouseMoveKeyComponent,
        SvgMouseScrollKeyComponent,
        SvgMouseSpeedKeyComponent,
        SvgOneLineTextKeyComponent,
        SvgSingleIconKeyComponent,
        SvgSwitchKeymapKeyComponent,
        SvgTextIconKeyComponent,
        SvgTwoLineTextKeyComponent,
        SvgKeyboardKeyComponent,
        SvgKeyboardWrapComponent,
        SvgKeyboardComponent,
        SvgModuleComponent,
        LayerOptionComponent,
        LayersComponent,
        PopoverComponent,
        KeymapAddComponent,
        KeymapAddEmptyComponent,
        KeymapAddSecondaryMenuComponent,
        SideMenuComponent,
        DeviceTabComponent,
        KeypressTabComponent,
        KeymapTabComponent,
        ScancodeSelectComponent,
        LayerTabComponent,
        MacroTabComponent,
        MouseTabComponent,
        NoneTabComponent,
        CaptureKeystrokeButtonComponent,
        IconComponent,
        MacroEditComponent,
        MacroListComponent,
        MacroHeaderComponent,
        MacroItemComponent,
        MacroActionEditorComponent,
        MacroCommandComponent,
        MacroCommandEditorComponent,
        MacroDelayTabComponent,
        MacroKeyTabComponent,
        MacroMouseTabComponent,
        MacroTextTabComponent,
        MacroNotFoundComponent,
        AddOnComponent,
        AboutComponent,
        ContributorBadgeComponent,
        SettingsComponent,
        SvgSpriteImage,
        KeyboardSliderComponent,
        LayerOsdRendererComponent,
        CancelableDirective,
        DragAndDropDirective,
        SafeStylePipe,
        SafeUrlPipe,
        AutoUpdateSettings,
        UndoableNotifierComponent,
        UhkHeader,
        UhkAgentIconComponent,
        UhkProgressBarComponent,
        UpdateAvailableComponent,
        UhkMessageComponent,
        MissingDeviceComponent,
        LinuxPrivilegeCheckerComponent,
        MacPrivilegeCheckerComponent,
        PrivilegeCheckerComponent,
        MainPage,
        ProgressButtonComponent,
        LoadingDevicePageComponent,
        MultiDevicePageComponent,
        UpdateAgentPageComponent,
        UpdateFirmwarePageComponent,
        XtermComponent,
        ZephyrTerminalComponent,
        SliderWrapperComponent,
        EditableTextComponent,
        Autofocus,
        NgSelectMaxHeight,
        RestoreUserConfigurationComponent,
        RecoveryModeComponent,
        FileUploadComponent,
        AutoGrowInputComponent,
        HelpPageComponent,
        ExternalUrlDirective,
        SecondSideMenuContainerComponent,
        SvgSecondaryRoleComponent,
        TypingBehaviorPage,
        UdevRulesComponent,
        HighlightArrowComponent,
        OutOfSpaceWarningComponent,
        SmartMacroDocDirective,
        UserConfigurationHistoryComponent,
    ],
    imports: [
        AngularSplitModule,
        CommonModule,
        NgxColorPickerEyeDropper,
        ColorPickerDirective,
        BrowserAnimationsModule,
        FontAwesomeModule,
        FormsModule,
        routing,
        MonacoEditorModule,
        NgSelectModule,
        NouisliderModule,
        OverlayModule,
        NotifierModule.withConfig(angularNotifierConfig),
        ConfirmationPopoverModule.forRoot({
            confirmButtonType: 'danger' // set defaults here
        }),
        ClipboardModule,
        ContextMenuModule,
        HttpClientModule,
        NgbTooltipModule,
        NgbDropdownModule,
        NgxResize
    ],
    providers: [
        {
            provide: APP_INITIALIZER,
            useFactory: appInitFactory,
            multi: true,
            deps: [MonacoEditorUhkSetupService]
        },
        SvgModuleProviderService,
        KeyActionDragAndDropService,
        KeyActionColoringService,
        MapperService,
        appRoutingProviders,
        KeymapEditGuard,
        MacroNotFoundGuard,
        CaptureService,
        DataStorageRepositoryService,
        DefaultUserConfigurationService,
        FileDialogService,
        SharedConfigService,
        LogService,
        AppUpdateRendererService,
        AppRendererService,
        IpcCommonRenderer,
        DeviceRendererService,
        SmartMacroDocRendererService,
        SmartMacroDocService,
        UhkDeviceConnectedGuard,
        UhkDeviceDisconnectedGuard,
        UhkDeviceInitializedGuard,
        UhkDeviceUninitializedGuard,
        UhkDeviceLoadingGuard,
        UhkDeviceBootloaderNotActiveGuard,
        UhkMultiDeviceGuard,
        AgentUpdateNeededGuard
    ],
    exports: [
        UhkMessageComponent,
        MainAppComponent
    ]
})
export class SharedModule {
}

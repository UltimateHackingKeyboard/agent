import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Observable } from 'rxjs';

import { AppState, deviceConfigurationLoaded, upgradeFirmwareTooltip } from '../store';
import { SkipFirmwareUpgradeAction, UpdateFirmwareAction } from '../store/actions/device';

@Component({
    selector: 'update-firmware',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false,
    template: `
        <div class="uhk-message-wrapper">
            <div class="text-center">
                <h1>Update Firmware</h1>
                <p class="mt-3">Agent supports a <span class="text-dotted"
                                             [ngbTooltip]="upgradeFirmwareTooltip$ | async"
                                             tooltipClass="tooltip-firmware-version">new configuration version</span>. If you want to save new configurations, you must update the firmware.</p>
                <ng-container *ngIf="{ configurationLoaded: (configurationLoaded$ | async) } as viewModel">
                    <a class="btn btn-primary btn-lg mt-2"
                       routerLink="/device/firmware"
                       [class.disabled]="!viewModel.configurationLoaded"
                       [attr.aria-disabled]="!viewModel.configurationLoaded"
                       [attr.tabindex]="viewModel.configurationLoaded ? null : -1"
                       (click)="onUpdate()"
                    >
                        Update Firmware
                    </a>
                    <p class="mt-3 text-muted" *ngIf="!viewModel.configurationLoaded">
                        Loading the keyboard configuration before the update...
                    </p>
                </ng-container>
            </div>
        </div>

        <div style="display: flex; justify-content: center; margin-top: 4rem">
            <a routerLink="/" (click)="onSkipFirmwareUpgrade()"> Skip firmware update </a>, and use Agent without saving new configurations.
        </div>
    `,
    styleUrls: ['../components/uhk-message/uhk-message.component.scss'],
})
export class UpdateFirmwarePageComponent {
    upgradeFirmwareTooltip$: Observable<string>;
    configurationLoaded$: Observable<boolean>;

    private readonly store = inject<Store<AppState>>(Store);

    constructor() {
        this.upgradeFirmwareTooltip$ = this.store.select(upgradeFirmwareTooltip);
        this.configurationLoaded$ = this.store.select(deviceConfigurationLoaded);
    }

    onUpdate(): void {
        this.store.dispatch(new UpdateFirmwareAction(false));
    }

    onSkipFirmwareUpgrade(): void {
        this.store.dispatch(new SkipFirmwareUpgradeAction());
    }
}

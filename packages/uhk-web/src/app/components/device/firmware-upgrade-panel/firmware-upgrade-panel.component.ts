import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
    selector: 'firmware-upgrade-panel',
    standalone: false,
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './firmware-upgrade-panel.component.html',
    styleUrls: ['./firmware-upgrade-panel.component.scss']
})
export class FirmwareUpgradePanelComponent {
    @Input() upgradeFirmwareTooltip = '';
    @Output() updateFirmware = new EventEmitter<void>();
}

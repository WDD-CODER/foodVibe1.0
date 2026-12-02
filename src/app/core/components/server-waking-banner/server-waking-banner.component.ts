import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ServerWakingService } from '@services/server-waking.service'

@Component({
  selector: 'app-server-waking-banner',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './server-waking-banner.component.html',
  styleUrl: './server-waking-banner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ServerWakingBannerComponent {
  protected readonly waking = inject(ServerWakingService)
}

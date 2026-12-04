import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'

/**
 * Plan 873: the centred card of the public account pages (`/reset-password`, `/join/:token`): the foodCo brand block,
 * an optional title, an optional error line (the app's error look) and the content. Same brand look as the sign-in
 * window (`.auth-brand`). `wide` gives the welcome page its two-column width on a desktop.
 */
@Component({
  selector: 'app-auth-card',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './auth-card.component.html',
  styleUrl: './auth-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthCardComponent {
  /** The heading text (already translated); empty shows no heading. */
  readonly heading = input('')
  readonly wide = input(false)
  /** An error message (already translated); shown with the alert icon. */
  readonly error = input('')
  readonly errorTestId = input('auth-card-error')
}

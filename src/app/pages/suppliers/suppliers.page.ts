import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router, RouterOutlet } from '@angular/router'
import { filter, map, startWith } from 'rxjs/operators'

@Component({
  selector: 'app-suppliers-page',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './suppliers.page.html',
  styleUrl: './suppliers.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-form-route]': '!isListRoute_()' }
})
export class SuppliersPage {
  private readonly router = inject(Router)

  protected readonly isListRoute_ = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url.startsWith('/suppliers/list')),
      startWith(this.router.url.startsWith('/suppliers/list'))
    )
  )
}

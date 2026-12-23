import { ChangeDetectionStrategy, Component } from '@angular/core'
import { RouterOutlet } from '@angular/router'

@Component({
  selector: 'app-venues-page',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './venues.page.html',
  styleUrl: './venues.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class VenuesPage {}

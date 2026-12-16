import { ChangeDetectionStrategy, Component, computed, inject, signal, WritableSignal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { Router, RouterLink } from '@angular/router'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { ClientDataService } from '@services/client-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CLIENT_KINDS, CLIENT_LIFECYCLES, RESERVED_CLIENT_TAGS, type Client } from '@models/client.model'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { ClientFormComponent } from 'src/app/shared/client-form/client-form.component'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { StringParam, StringSetParam, useListState } from 'src/app/core/utils/list-state.util'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { useListControls } from 'src/app/core/utils/list-controls.util'
import { matchesClientQuery } from 'src/app/core/utils/client-display.util'
import { clientLifecycle } from '../../client-lifecycle.util'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

type ClientSort = 'last_contact' | 'name'
type ClientTone = 'amber' | 'red' | null

const RESERVED_TAGS: readonly string[] = RESERVED_CLIENT_TAGS

/** Plan 547: the Front Desk client list — search, kind/tag/lifecycle filters, sort, owner-only add. */
@Component({
  selector: 'app-client-list',
  standalone: true,
  imports: [
    NameFitDirective,
    DatePipe,
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    ...COLUMN_CAROUSEL,
    ListShellComponent,
    EmptyStateComponent,
    ModalShellComponent,
    ClientFormComponent,
    InputClearComponent,
    TooltipDirective
  ],
  templateUrl: './client-list.component.html',
  styleUrl: './client-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ClientListComponent {
  private readonly clientData = inject(ClientDataService)
  private readonly permission = inject(PermissionService)
  private readonly translation = inject(TranslationService)
  private readonly userMsg = inject(UserMsgService)
  private readonly router = inject(Router)

  protected readonly isOwner_ = this.permission.isOwner_
  protected readonly kinds = CLIENT_KINDS
  protected readonly lifecycles = CLIENT_LIFECYCLES

  protected readonly searchQuery_ = signal('')
  protected readonly selectedKinds_ = signal<Set<string>>(new Set())
  protected readonly selectedTags_ = signal<Set<string>>(new Set())
  protected readonly selectedLifecycles_ = signal<Set<string>>(new Set())
  protected readonly sortBy_ = signal<string>('last_contact')
  protected readonly isAddOpen_ = signal(false)
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void
  protected readonly filterCategories = useCollapsibleCategories()
  protected readonly listControls = useListControls<never>({ search: this.searchQuery_ })

  /** The moment the list was opened; the lifecycle is worked out against it. */
  private readonly now_ = Date.now()

  /** Declared columns (plan 746): the two counts → tags → kinds → last contact → phone; the owner sees all. */
  protected readonly columns = computed<readonly ListColumn[]>(() => {
    const shared: ListColumn[] = [
      { id: 'name', track: 'minmax(8rem, 1.6fr)', min: '10rem', phoneMin: '7rem', stay: true },
      { id: 'phone', track: '1fr', min: '9rem', fall: 6 },
      { id: 'kinds', track: '1.2fr', min: '7rem', fall: 4 },
      { id: 'tags', track: '1.4fr', min: '7rem', fall: 3 }
    ]
    if (!this.isOwner_()) return shared
    return [
      ...shared,
      { id: 'last', track: '0.8fr', min: '7rem', fall: 5 },
      { id: 'events', track: '0.6fr', min: '4.5rem', fall: 2 },
      { id: 'requests', track: '0.6fr', min: '4.5rem', fall: 1 }
    ]
  })

  constructor() {
    void this.clientData.ensureLoaded() // plan 896: the page loads its own data (the route no longer blocks)
    const panel = useResponsivePanelState('clients')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel
    useListState('clients', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'kind', signal: this.selectedKinds_, serializer: StringSetParam },
      { urlParam: 'tag', signal: this.selectedTags_, serializer: StringSetParam },
      { urlParam: 'life', signal: this.selectedLifecycles_, serializer: StringSetParam },
      { urlParam: 'sort', signal: this.sortBy_, serializer: StringParam }
    ])
  }

  /** Every client that was not merged into another one. */
  protected readonly baseClients_ = computed(() => this.clientData.realClients_().filter((c) => !c.mergedInto))

  protected readonly isEmptyList_ = computed(() => this.baseClients_().length === 0)

  /** Only a load that worked may show rows or the empty message (plan 779). */
  protected readonly loadState = computed(() => this.clientData.loadState_())

  protected onRetry(): void {
    void this.clientData.retryLoad()
  }

  /** Every tag in use, reserved tags first (in their fixed order), then the others A–Z. */
  protected readonly allTags_ = computed(() => {
    const used = new Set<string>()
    for (const c of this.baseClients_()) for (const t of c.tags ?? []) used.add(t)
    const reserved: string[] = RESERVED_CLIENT_TAGS.filter((t) => used.has(t))
    const others = [...used].filter((t) => !RESERVED_TAGS.includes(t)).sort((a, b) => a.localeCompare(b, 'he'))
    return [...reserved, ...others]
  })

  protected readonly hasActiveFilters_ = computed(
    () =>
      this.selectedKinds_().size > 0 ||
      this.selectedTags_().size > 0 ||
      (this.isOwner_() && this.selectedLifecycles_().size > 0)
  )

  protected readonly filteredClients_ = computed(() => {
    const q = this.searchQuery_().trim()
    const kinds = this.selectedKinds_()
    const tags = this.selectedTags_()
    const lifecycles = this.isOwner_() ? this.selectedLifecycles_() : new Set<string>()
    const now = this.now_
    let list = this.baseClients_()
    if (q) list = list.filter((c) => matchesClientQuery(c, q))
    if (kinds.size) list = list.filter((c) => (c.kinds ?? []).some((k) => kinds.has(k)))
    if (tags.size) list = list.filter((c) => (c.tags ?? []).some((t) => tags.has(t)))
    if (lifecycles.size) list = list.filter((c) => lifecycles.has(clientLifecycle(c, now)))
    const byName = (a: Client, b: Client): number => (a.name ?? '').localeCompare(b.name ?? '', 'he')
    if (this.sortBy_() === 'name') return [...list].sort(byName)
    return [...list].sort((a, b) => {
      const la = a.lastContactAt
      const lb = b.lastContactAt
      if (la != null && lb != null && la !== lb) return lb - la
      if (la != null && lb == null) return -1
      if (la == null && lb != null) return 1
      return byName(a, b)
    })
  })

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  protected toggleIn(target: WritableSignal<Set<string>>, value: string): void {
    target.update((set) => {
      const next = new Set(set)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  protected clearAllFilters(): void {
    this.listControls.clearAll(
      () => this.selectedKinds_.set(new Set()),
      () => this.selectedTags_.set(new Set()),
      () => this.selectedLifecycles_.set(new Set())
    )
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }

  protected setSort(sort: ClientSort): void {
    this.sortBy_.set(sort)
  }

  /** Reserved tags show their dictionary word; any other tag shows as typed. */
  protected tagLabel(tag: string): string {
    if (!RESERVED_TAGS.includes(tag)) return tag
    return this.translation.translate('client_tag_' + tag) || tag
  }

  /** The full text of a chip cell, for its tooltip (the cell shows one line). */
  protected kindsTip(item: Client): string {
    return (item.kinds ?? []).map((kind) => this.translation.translate('client_kind_' + kind)).join(', ')
  }

  protected tagsTip(item: Client): string {
    return (item.tags ?? []).map((tag) => this.tagLabel(tag)).join(', ')
  }

  protected tagTone(tag: string): ClientTone {
    if (tag === 'vip') return 'amber'
    if (tag === 'allergy' || tag === 'repeat_no_show') return 'red'
    return null
  }

  /** Plan 551: a click anywhere on the row opens the profile. */
  protected openClient(client: Client): void {
    void this.router.navigate(['/clients', client._id])
  }

  protected openAdd(): void {
    if (this.isOwner_()) this.isAddOpen_.set(true)
  }

  protected closeAdd(): void {
    this.isAddOpen_.set(false)
  }

  protected onSaved(): void {
    this.isAddOpen_.set(false)
    this.userMsg.onSetSuccessMsg(this.translation.translate('client_saved'))
  }
}

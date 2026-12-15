import { signal } from '@angular/core'

/**
 * Plan 870: a page (the reset page's "send me a new link") asks the sign-in window to open on its
 * forgot-password view. The window reads it when it is open and clears it.
 */
export const forgotRequested_ = signal(false)

import { CanActivateFn, ActivatedRouteSnapshot } from '@angular/router'
import { environment } from '../../../environments/environment'

/**
 * Plan 875: `/q/<token>` is a server page. Where the app (not the server) answers it — a local slot — this sends
 * the browser to the server's page. With no `apiUrl` (same origin) it does nothing. Never lets the route open.
 */
export function createQuoteLinkGuard(apiUrl: string, go: (url: string) => void): CanActivateFn {
  return (route: ActivatedRouteSnapshot) => {
    const token = route.paramMap.get('token') ?? ''
    if (apiUrl && token) go(`${apiUrl}/q/${encodeURIComponent(token)}`)
    return false
  }
}

export const quoteLinkGuard: CanActivateFn = (route, state) =>
  createQuoteLinkGuard(environment.apiUrl, (url) => window.location.replace(url))(route, state)

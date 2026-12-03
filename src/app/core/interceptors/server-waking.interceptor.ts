import { HttpInterceptorFn } from '@angular/common/http'
import { inject } from '@angular/core'
import { finalize } from 'rxjs'
import { environment } from '../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { SERVER_WAKING_STALL_MS, SKIP_SERVER_WAKING_WATCH, ServerWakingService } from '@services/server-waking.service'

/** Watches own-backend requests for a long wait; never changes a request, a response or an error. */
export const serverWakingInterceptor: HttpInterceptorFn = (req, next) => {
  const isAbsolute = /^https?:\/\//i.test(req.url)
  const isOwnBackendRequest = isAbsolute
    ? (!!environment.apiUrl && req.url.startsWith(environment.apiUrl)) ||
      (!!environment.authApiUrl && req.url.startsWith(environment.authApiUrl))
    : true
  if (!isOwnBackendRequest || req.context.get(SKIP_SERVER_WAKING_WATCH) || req.url.includes(API.log)) {
    return next(req)
  }
  const waking = inject(ServerWakingService)
  waking.watchStarted()
  const timer = setTimeout(() => waking.startProbe(), SERVER_WAKING_STALL_MS)
  return next(req).pipe(
    finalize(() => {
      clearTimeout(timer)
      waking.watchEnded()
    })
  )
}

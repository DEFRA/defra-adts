import { logDiagnosticEvent } from './observability.js'

const LIMS_PING_PATH = 'general/getpingOK'

// Records LIMS connectivity once at startup. It never throws, so a LIMS outage cannot stop the service starting.
export const logLimsStartupCheck = async (limsClient, logger = console) => {
  let url
  try {
    url = limsClient.resolveUrl(LIMS_PING_PATH).href
    const response = await limsClient.request(LIMS_PING_PATH)
    logDiagnosticEvent(logger, {
      level: response.ok ? 'info' : 'warn',
      event: 'lims.startup_check',
      url,
      statusCode: response.status,
      errorCategory: response.ok ? undefined : 'upstream_http_error'
    })
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
    logDiagnosticEvent(logger, {
      level: 'error',
      event: 'lims.startup_check',
      url,
      errorCategory: timedOut ? 'upstream_timeout' : 'upstream_transport_error',
      errorCode: error?.cause?.code ?? error?.code
    })
  }
}

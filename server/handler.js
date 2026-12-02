import { dispatch } from './router.js'
import './routes/auth.js'
import './routes/board.js'
import './routes/telemetry.js'
import './routes/notifications.js'
import './routes/vault.js'
import './routes/onboarding.js'

/** Satu pintu untuk semua endpoint /api (lihat api/index.js dan vite.config.js). */
export default function handler(req, res) {
  return dispatch(req, res)
}

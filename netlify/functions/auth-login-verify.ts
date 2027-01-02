import handler from '../../server/api/auth-login-verify'
import { wrap } from './_adapter'

export default wrap(handler)

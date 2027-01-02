import handler from '../../server/api/auth-register-verify'
import { wrap } from './_adapter'

export default wrap(handler)

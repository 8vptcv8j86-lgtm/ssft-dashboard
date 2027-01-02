import handler from '../../server/api/audit'
import { wrap } from './_adapter'

export default wrap(handler)

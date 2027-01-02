import handler from '../../server/api/queue'
import { wrap } from './_adapter'

export default wrap(handler)

import { it } from 'vitest'
import { runMany } from './wild'

it('100 random circuits: nothing breaks, currents add up', () => runMany(201, 100))

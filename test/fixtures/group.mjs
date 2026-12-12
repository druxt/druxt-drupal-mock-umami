// Two processes that would run for ever, kept together as the demo keeps the
// mock and Nuxt. Prints their ids, for the test that stops this one.
import { run, together } from '../../scripts/start.mjs'

const group = together()
const forever = ['-e', 'setInterval(() => {}, 1000)']
const children = [
  group.add(run(process.execPath, forever)),
  group.add(run(process.execPath, forever)),
]
console.log(JSON.stringify(children.map((child) => child.pid)))

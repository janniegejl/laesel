// Runs before each file of unit and component tests. They may not use the emulators: neither the
// practice database that may be open, nor the one other tests are using at the same time.
import { Socket } from 'node:net'
import { afterEach } from 'vitest'
import practice from '../firebase.json'
import test from '../firebase.test.json'

const ports = new Set(
  [practice, test].flatMap(({ emulators: { auth, firestore } }) => [
    auth.port,
    firestore.port,
    firestore.websocketPort,
  ]),
)
let refused: Error | undefined

// Everything goes through here: fetch, http and the Firestore SDK.
const connect = Reflect.get(Socket.prototype, 'connect') as (...args: unknown[]) => Socket
Socket.prototype.connect = function (this: Socket, ...args: unknown[]) {
  const [target] = args.flat() as [unknown]
  const port = Number(typeof target === 'object' && target ? Reflect.get(target, 'port') : target)
  if (!ports.has(port)) return connect.apply(this, args)
  refused = new Error(`This test tried to use the emulator on port ${port}. Such a test belongs in tests/emulator/.`)
  return this.destroy(refused)
}

// The Firestore SDK keeps the error to itself and tries again.
afterEach(() => {
  const error = refused
  refused = undefined
  if (error) throw error
})

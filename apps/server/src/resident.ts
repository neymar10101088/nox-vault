// Desktop parent owns the child through an IPC pipe. Never adopt a process already
// listening on the preferred port. A lost pipe also stops the queue.
import { createLocalServer } from './server.js'

if (!process.send) throw new Error('此入口只能从桌面应用启动')
const server = createLocalServer({ desktop: true })
let ending = false
const stop = () => {
  if (ending) return
  ending = true
  server.close(() => {
    // Allow an aborted CLI job to remove its private screenshot before exiting.
    if (process.connected) process.disconnect()
    process.exitCode = 0
  })
  server.closeAllConnections()
  setTimeout(() => process.exit(0), 1500).unref()
}
process.once('disconnect', stop)
process.on('message', (msg) => {
  if (msg === 'quit') stop()
})
let port = Number(process.env.ARMORY_PORT ?? 4317)
if (!Number.isInteger(port) || port < 0 || port > 65535) port = 4317
server.on('error', (e: NodeJS.ErrnoException) => {
  if (port && (e.code === 'EADDRINUSE' || e.code === 'EACCES')) {
    port = 0
    server.listen(port, '127.0.0.1')
  } else process.exit(1)
})
server.once('listening', () => {
  const address = server.address()
  if (address && typeof address === 'object') process.send?.({ ready: true, port: address.port })
})
server.listen(port, '127.0.0.1')

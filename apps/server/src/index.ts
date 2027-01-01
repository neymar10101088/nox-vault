import { createLocalServer } from './server.js'

const port = Number(process.env.ARMORY_PORT || 4317)
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('ARMORY_PORT 必须为 1 到 65535 之间的整数')
const server = createLocalServer()
server.once('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? '本地端口 ' + port + ' 正在使用。可设置 ARMORY_PORT 后重试。'
      : '本地服务启动失败，请检查目录与端口。',
  )
  server.close()
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () =>
  console.log('Nox Vault · http://127.0.0.1:' + port + '  （按 Ctrl+C 停止）'),
)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close())

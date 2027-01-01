import { installRouter, messageOf } from '@armory/core'
import { clients, clientName } from '@armory/shared'

const client = clients.find((key) => key === process.argv[2])
if (!client) {
  console.error('用法：node apps/server/dist/install.js codex|claude|cursor')
  process.exitCode = 1
} else {
  try {
    console.log('已为 ' + clientName[client] + ' 安装路由 Skill\n' + installRouter(client))
  } catch (error) {
    console.error(messageOf(error, '写入失败，请检查目标目录权限。'))
    process.exitCode = 1
  }
}

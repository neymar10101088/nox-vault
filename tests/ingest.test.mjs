import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUrl, parseText, parseBookmarks, kindOf } from '../packages/core/dist/ingest.js'
import { validateImage } from '../packages/core/dist/models.js'
import { isPublicIP, request, validateDestination } from '../packages/core/dist/network.js'
import { png, repo, sandbox, fixture, configure } from './helpers.mjs'

test('GitHub 子路径、.git、跟踪参数、大小写与网址末尾斜线自动去重', (t) => {
  const db = sandbox(t)
  const r = db.ingestText(
    [
      repo,
      repo.toUpperCase() + '/tree/main#readme',
      repo + '.git?tab=readme',
      'https://demo.dev/?utm_medium=a&a=1',
      'https://demo.dev?a=1',
    ].join('\r\n'),
  )
  assert.deepEqual([r.added, r.duplicates, r.skipped], [2, 3, 0])
  assert.equal(db.db.queued, 2)
  assert.equal(db.db.list().length, 2)
  assert.equal(
    cleanUrl('github.com/username/my.repo/issues/1?foo=xx#readme。'),
    'https://github.com/username/my.repo',
  )
  assert.equal(kindOf('https://github.com/topics/ai'), 'web')
  assert.equal(
    cleanUrl('https://twitter.com/test/status/555/photo/1?s=123'),
    'https://x.com/test/status/555',
  )
  assert.equal(parseText('试试https://github.com/demo/dataquill很适合做整理').items[0].url, repo)
  assert.equal(parseText('请试用 demo.dev，实用').items[0].url, null)
  assert.equal(parseText('demo.dev').items[0].url, 'https://demo.dev/')
})

test('书签导出支持 X 存档、嵌套帖子、展开链接、文本和按 ID 去重', (t) => {
  const a = sandbox(t)
  const source =
    'window.YTD.bookmark.part0 = ' +
    JSON.stringify([
      { bookmark: { tweetId: '1222333444555666777' } },
      { url: 'https://twitter.com/other/status/1222333444555666777' },
      {
        tweet: {
          full_text: '看这个 https://t.co/xy',
          entities: {
            urls: [{ url: 'https://t.co/xy', expanded_url: repo + '/blob/main/README.md' }],
          },
        },
      },
      { tweet: { legacy: { full_text: '开源项目 ' + repo } } },
      { title: '纯文字收藏' },
      null,
      {},
    ]) +
    ';'
  const r = a.ingestBookmarks(source)
  assert.deepEqual([r.added, r.duplicates, r.skipped], [3, 2, 2])
  const parsed = parseBookmarks(
    JSON.stringify({
      data: { bookmarks: [{ text: '正文', expandedUrl: repo }, 'https://example.com'] },
    }),
  )
  assert.equal(parsed.items[0].text, '正文 ' + repo)
  assert.equal(parsed.items[1].url, 'https://example.com/')
  assert.throws(() => parseBookmarks('window.YTD.bad.part1 = alert("x")'), /解析/)
  assert.throws(() => parseBookmarks('[]'), /有效内容/)
})
test('输入边界、批量坏行和重复文本', (t) => {
  const a = sandbox(t)
  assert.equal(a.ingestText('试  一试').added, 1)
  assert.equal(a.ingestText('试 一试').duplicates, 1)
  const partial = a.ingestText(
    'not a url\n' + repo + '\nhttps://name:password@demo.dev',
    'batch',
    true,
  )
  assert.equal(partial.added, 1)
  assert.equal(partial.skipped, 2)
  assert.throws(() => parseText(''), /粘贴/)
  assert.throws(() => parseText('a'.repeat(12001)), /12,000/)
  assert.throws(() => parseText((repo + '\n').repeat(501)), /500/)
  for (const url of [
    'file:///abc',
    'javascript:alert(1)',
    'https://foo:bar@demo.dev',
    'https://demo.dev:3000',
    'https://site.dev/?api_key=123',
  ]) {
    assert.throws(() => cleanUrl(url))
  }
})
test('拒绝内网和保留地址，远程模型强制 HTTPS，离线允许明确的回环模型', async () => {
  for (const ip of [
    '127.0.0.1',
    '0.0.0.0',
    '10.1.2.3',
    '192.168.0.12',
    '172.17.1.2',
    '169.254.169.254',
    '198.18.3.14',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    'fe80::1',
    '2001:db8::1',
  ]) {
    assert.equal(isPublicIP(ip), false, ip)
  }
  assert.equal(isPublicIP('8.8.8.8'), true)
  assert.equal(isPublicIP('2606:4700:4700::1111'), true)
  for (const url of [
    'http://127.1',
    'http://[::1]',
    'http://localhost',
    'http://intranet',
    'https://169.254.169.254',
    'https://a.local',
    'http://0x7f000001',
    'https://198.18.0.3',
  ])
    await assert.rejects(request(url), /非公网/)
  assert.throws(() => validateDestination(new URL('http://foo.example/v1'), 'model'), /HTTPS/)
  assert.throws(() => validateDestination(new URL('https://example.com/'), 'github'), /GitHub/)
  assert.throws(() => validateDestination(new URL('https://example.com/'), 'public', true), /离线/)
  assert.doesNotThrow(() => validateDestination(new URL('http://127.0.0.1:1234/v1'), 'model', true))
})
test('视觉模型只收到确认的截图，输出项目去重，数据库不含原始图片', async (t) => {
  const log = []
  const a = sandbox(t, {
    transport: fixture({
      log,
      image: {
        projects: [
          { name: 'DataQuill', url: repo, highlights: ['离线处理'], purpose: '提取文档' },
          { name: 'DataQuill', url: repo + '/tree/main' },
          { name: '无地址工具', url: null, purpose: '识别图片', highlights: ['批量处理'] },
        ],
      },
    }),
  })
  await assert.rejects(a.ingestImage(png), /启用视觉模型/)
  assert.equal(log.length, 0)
  configure(a)
  assert.throws(() => validateImage('data:image/png;base64,ZW1wdHk='), /格式/)
  assert.throws(() => validateImage('data:image/svg+xml;base64,abc'), /仅支持/)
  const r = await a.ingestImage(png)
  assert.equal(r.added, 2)
  assert.equal(r.duplicates, 1)
  const items = await a.waitFor(r)
  assert.ok(items.every((i) => i.origin === 'screenshot'))
  assert.equal(items[0].status, 'verified')
  assert.match(items[0].sourceText, /离线处理/)
  assert.equal(items[1].status, 'reference')
  assert.equal(JSON.stringify(items).includes('base64,'), false)
  const content = JSON.parse(log[0][1].payload).messages.at(-1).content
  assert.equal(content[1].image_url.url, png)
  assert.equal(log.filter(([, o]) => o.payload?.includes('image_url')).length, 1)
})

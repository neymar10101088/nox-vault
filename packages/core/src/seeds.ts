import type { Entry, Evidence, Status, WeaponCard } from '@armory/shared'
import { kindOf } from './ingest.js'
import { compileCard } from './semantics.js'
import { licenseHint } from './sources.js'

interface Example {
  id: string
  name: string
  url: string
  status: Status
  score: number | null
  summary: string
  tags: string[]
  comment: string
  evidence: Partial<Evidence>
  card?: Partial<WeaponCard>
}
const samples: Example[] = [
  {
    id: 'firecrawl',
    name: 'Firecrawl',
    url: 'https://github.com/firecrawl/firecrawl',
    status: 'pending',
    score: null,
    summary: '将网站抓取为干净的 Markdown，供大模型和知识库使用。',
    tags: ['网页抓取', '数据提取'],
    comment: '示例已暂停，点击「重新验真」可获取实时证据。',
    evidence: {},
  },
  {
    id: 'playwright',
    name: 'Playwright',
    url: 'https://github.com/microsoft/playwright',
    status: 'verified',
    score: 96,
    summary: '跨浏览器自动化测试，支持页面交互、网页截图和端到端测试。',
    tags: ['浏览器自动化', '端到端测试'],
    comment: '浏览器二进制需要单独下载，注意安装体积与网络权限。',
    evidence: {
      httpStatus: 200,
      stars: 75500,
      forks: 4500,
      archived: false,
      ageDays: 1,
      license: 'Apache-2.0',
      commercial: licenseHint('Apache-2.0'),
      dependencies: ['Node.js', '浏览器二进制'],
      complexity: '中',
      excerpt:
        'Playwright 可以用统一接口操作 Chromium、Firefox 和 WebKit。适合多浏览器端到端测试、自动等待与截图比对。',
    },
    card: {
      trigger_scenarios: [
        '给网页截图并模拟页面点击',
        '做跨浏览器兼容性和端到端测试',
        '测试登录表单和页面跳转',
      ],
      capabilities: ['使用 Chromium、Firefox、WebKit 测试网页', '捕获截图并验证页面内容'],
      input: '经授权的测试站点 URL 或本地测试用例',
      output: '网页截图、测试报告与追踪记录',
      install_cmd: 'npm install --save-dev @playwright/test',
      run_cmd: 'npx playwright screenshot https://example.com page.png',
      risk_level: 'external_code',
      steps: [
        '先复核来源和版本，说明需要下载浏览器并等待明确确认。',
        '在隔离的 Node.js 项目安装依赖，单独确认后执行 npx playwright install chromium。',
        '确认目标站点和文件写入范围后，用示例网址测试截图，检查 page.png。',
      ],
    },
  },
  {
    id: 'markitdown',
    name: 'MarkItDown',
    url: 'https://github.com/microsoft/markitdown',
    status: 'verified',
    score: 92,
    summary: '将 PDF、Word、PPT 和 Excel 等文档转换为 Markdown。',
    tags: ['文档转换', 'Markdown'],
    comment: '按需安装文件格式依赖，扫描版 PDF 可能需要额外 OCR。',
    evidence: {
      httpStatus: 200,
      stars: 86400,
      forks: 4900,
      archived: false,
      ageDays: 4,
      license: 'MIT',
      commercial: licenseHint('MIT'),
      dependencies: ['Python', '可选格式解析库'],
      complexity: '中',
      excerpt:
        '将多种文档转为保留标题、列表、表格和链接的 Markdown，方便大模型读取或构建检索索引。',
    },
    card: {
      trigger_scenarios: [
        '将 PDF、Word、Excel 或 PowerPoint 转成 Markdown 文本',
        '批量解析办公文档供知识库索引',
        '提取文档里的表格和标题',
      ],
      capabilities: ['解析 PDF、DOCX、XLSX、PPTX', '保留标题、列表和表格等结构'],
      input: '本地文档路径，如 sample.pdf',
      output: 'UTF-8 Markdown 文件，如 result.md',
      install_cmd: 'python -m pip install "markitdown[all]"',
      run_cmd: 'markitdown sample.pdf -o result.md',
      risk_level: 'external_code',
      steps: [
        '确认来源、读写目录和安装范围，等用户明确授权。',
        '在独立 Python 虚拟环境中安装所需格式的依赖。',
        '用非敏感样例转换，核对 result.md 的内容和表格结构。',
      ],
    },
  },
  {
    id: 'v0',
    name: 'v0',
    url: 'https://v0.dev/',
    status: 'reference',
    score: 62,
    summary: '通过自然语言生成前端界面和可编辑的 React 组件。',
    tags: ['前端开发', 'UI 生成'],
    comment: '有用量和付费限制，提交设计稿前需核对数据条款。',
    evidence: {
      httpStatus: 200,
      pricing: '有免费额度及付费方案',
      creditCard: '未确认',
      signals: ['使用云端服务可能产生费用'],
      excerpt: '自然语言描述界面，生成前端原型和可迭代的组件代码。使用前请核实当前套餐和数据条款。',
    },
  },
  {
    id: 'autogpt-lite',
    name: 'AutoGPT Lite',
    url: 'https://github.com/armory-example/autogpt-lite',
    status: 'rejected',
    score: 8,
    summary: '号称可在本地一键部署的轻量级自主任务 Agent。',
    tags: ['智能体', '任务自动化'],
    comment: '仓库返回 404，无法核实原帖中的功能描述。',
    evidence: { httpStatus: 404, signals: ['演示用虚构仓库，链接不可用'] },
  },
]
export function seedEntries(): Entry[] {
  const now = Date.now()
  return samples.map((sample, i) => {
    const { id, card, evidence, ...fields } = sample
    const date = new Date(now - (i + 1) * 60000 * 15).toISOString()
    const row: Entry = {
      ...fields,
      id: 'demo-' + id,
      sourceText: sample.summary,
      kind: kindOf(sample.url),
      origin: 'sample',
      manual: false,
      sample: true,
      createdAt: date,
      updatedAt: date,
      revision: 1,
      worker: sample.status === 'pending' ? 'demo' : null,
      evidence: {
        target: sample.url,
        checkedAt: sample.status === 'pending' ? undefined : date,
        lastCommit:
          evidence.ageDays === undefined
            ? undefined
            : new Date(now - evidence.ageDays * 86400000).toISOString(),
        engine: 'demo',
        notes: ['静态示例，非实时验真结果。重新验真后会替换为真实数据。'],
        signals: [],
        ...evidence,
      },
      card: null,
    }
    if (card) row.card = { ...compileCard(row), ...card }
    return row
  })
}

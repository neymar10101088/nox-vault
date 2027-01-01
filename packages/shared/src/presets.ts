export const presets = [
  {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    text: 'gpt-4.1-mini',
    vision: 'gpt-4.1-mini',
  },
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    text: 'deepseek-flash',
    vision: 'deepseek-flash',
  },
  {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    text: 'openai/gpt-4.1-mini',
    vision: 'openai/gpt-4.1-mini',
  },
  {
    label: '本机模型',
    baseUrl: 'http://127.0.0.1:11434/v1',
    text: 'qwen3:8b',
    vision: 'qwen2.5vl:7b',
  },
] as const

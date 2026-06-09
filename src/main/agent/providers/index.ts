import type { ProviderConfig, ProviderId, Settings } from '../../../shared/types'
import { AnthropicProvider } from './anthropic'
import { OllamaProvider, OpenAIProvider } from './openaiCompat'
import type { Provider } from './types'

export function makeProvider(cfg: ProviderConfig): Provider {
  switch (cfg.id) {
    case 'ollama':
      return new OllamaProvider(cfg)
    case 'openai':
      return new OpenAIProvider(cfg)
    case 'anthropic':
      return new AnthropicProvider(cfg)
    default:
      return new OllamaProvider(cfg)
  }
}

export function providerFromSettings(settings: Settings): Provider {
  return makeProvider(settings.providers[settings.provider])
}

export function providerById(settings: Settings, id: ProviderId): Provider {
  return makeProvider(settings.providers[id])
}

export * from './types'

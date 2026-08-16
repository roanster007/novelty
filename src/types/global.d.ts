import type { NoveltyBridge } from './bridge'
import type { ChatApi } from './chat'

declare global {
  interface Window {
    novelty: NoveltyBridge
    noveltyChat?: ChatApi
  }
}

export {}

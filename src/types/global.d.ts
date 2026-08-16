import type { NoveltyBridge } from './bridge'

declare global {
  interface Window {
    novelty: NoveltyBridge
  }
}

export {}

/**
 * Type declarations for Chrome's built-in AI Prompt API (LanguageModel).
 * These APIs are available in Chrome 131+ with the Prompt API enabled.
 */

interface LanguageModelAvailabilityOptions {
  expectedInputs?: Array<{ type: string; languages?: string[] }>;
  expectedOutputs?: Array<{ type: string; languages?: string[] }>;
}

interface LanguageModelCreateOptions {
  initialPrompts?: Array<{ role: string; content: string }>;
  temperature?: number;
  topK?: number;
  expectedInputs?: Array<{ type: string; languages?: string[] }>;
  expectedOutputs?: Array<{ type: string; languages?: string[] }>;
  monitor?: (monitor: LanguageModelMonitor) => void;
}

interface LanguageModelMonitor extends EventTarget {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: LanguageModelDownloadEvent) => void
  ): void;
}

interface LanguageModelDownloadEvent extends Event {
  loaded: number;
}

interface LanguageModelPromptOptions {
  responseConstraint?: object;
  signal?: AbortSignal;
}

interface LanguageModelSession {
  prompt(input: string, options?: LanguageModelPromptOptions): Promise<string>;
  promptStreaming(input: string, options?: LanguageModelPromptOptions): AsyncIterable<string>;
  clone(): Promise<LanguageModelSession>;
  destroy(): void;
  readonly contextUsage: number;
  readonly contextWindow: number;
}

interface LanguageModelParams {
  defaultTopK: number;
  maxTopK: number;
  defaultTemperature: number;
  maxTemperature: number;
}

interface LanguageModelStatic {
  availability(options?: LanguageModelAvailabilityOptions): Promise<'available' | 'downloading' | 'unavailable'>;
  create(options?: LanguageModelCreateOptions): Promise<LanguageModelSession>;
  params(): Promise<LanguageModelParams>;
}

declare const LanguageModel: LanguageModelStatic;

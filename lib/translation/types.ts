export type TargetVariety = "mainland" | "sg-my";

export type TranslateInput = {
  sourceText: string;
  contextNote?: string;
  targetVariety: TargetVariety;
  /** English words the owner always wants kept, or always translated (ADR-0011). */
  keepWords?: string[];
  translateWords?: string[];
};

export type ChatMessage = { role: "system" | "user"; content: string };

/** Tokens one or more calls used, as the provider bills them. */
export type Usage = { inputCacheHit: number; inputCacheMiss: number; output: number };

export type ChatClient = {
  complete(
    messages: ChatMessage[],
    options?: { signal?: AbortSignal; onUsage?: (usage: Usage) => void },
  ): Promise<string>;
};

/** A word of the translation. `pinyin` is null when it has no Chinese characters. */
export type Segment = { text: string; pinyin: string | null };

export type Translation = {
  translation: string;
  /** The segments join to `translation`; null when the model's pinyin was unusable. */
  segments: Segment[] | null;
  /** Every call this translation made, retries included. Absent when unreported. */
  usage?: Usage;
};

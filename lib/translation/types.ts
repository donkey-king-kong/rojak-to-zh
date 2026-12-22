export type TargetVariety = "mainland" | "sg-my";

export type TranslateInput = {
  sourceText: string;
  contextNote?: string;
  targetVariety: TargetVariety;
};

export type ChatMessage = { role: "system" | "user"; content: string };

export type ChatClient = {
  complete(
    messages: ChatMessage[],
    options?: { signal?: AbortSignal },
  ): Promise<string>;
};

/** A word of the translation. `pinyin` is null when it has no Chinese characters. */
export type Segment = { text: string; pinyin: string | null };

export type Translation = {
  translation: string;
  /** The segments join to `translation`; null when the model's pinyin was unusable. */
  segments: Segment[] | null;
};

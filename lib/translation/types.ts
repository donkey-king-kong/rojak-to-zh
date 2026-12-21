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

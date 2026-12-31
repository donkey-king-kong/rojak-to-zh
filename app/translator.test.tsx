// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Translator } from "./translator";

// jsdom has no layout, so it lacks the text measuring the pinyin spacing uses.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

const PASSWORD_KEY = "rojak.password";
const VARIETY_KEY = "rojak.variety";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

let fetchMock: ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;
let balanceMock: ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

beforeEach(() => {
  window.localStorage.clear();
  fetchMock = vi.fn(async () => jsonResponse({ translation: "能打包吗？" }));
  balanceMock = vi.fn(async () =>
    jsonResponse({ available: true, balances: [{ currency: "USD", total: 4.82, granted: 0.5, toppedUp: 4.32 }] }),
  );
  // fetchMock sees only translation requests; the header balance goes to balanceMock.
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    String(url).includes("/api/balance") ? balanceMock(url, init) : fetchMock(url, init),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function unlocked() {
  window.localStorage.setItem(PASSWORD_KEY, "pw");
}

function setSource(text: string) {
  fireEvent.change(screen.getByLabelText(/source text/i), { target: { value: text } });
}

/** The cost sits in two elements, so match their joined text. */
const costText = (amount: string) => (_: string, element: Element | null) =>
  element?.className === "cost" && element.textContent === `This translation: ${amount}`;

describe("password gate", () => {
  it("shows only the gate when no password is stored", () => {
    render(<Translator />);
    expect(screen.getByLabelText(/password/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /unlock/i })).toBeTruthy();
    expect(screen.queryByLabelText(/source text/i)).toBeNull();
  });

  it("rejects a password that can't be sent in a header, without storing it", async () => {
    const user = userEvent.setup();
    render(<Translator />);
    await user.type(screen.getByLabelText(/password/i), "密码123");
    await user.click(screen.getByRole("button", { name: /unlock/i }));
    expect(screen.getByRole("alert").textContent).toMatch(/only English letters/i);
    expect(window.localStorage.getItem(PASSWORD_KEY)).toBeNull();
    expect(screen.queryByLabelText(/source text/i)).toBeNull();
  });

  it("stores the password on unlock and sends it with the first translation", async () => {
    const user = userEvent.setup();
    render(<Translator />);
    await user.type(screen.getByLabelText(/password/i), "open-sesame");
    await user.click(screen.getByRole("button", { name: /unlock/i }));
    expect(window.localStorage.getItem(PASSWORD_KEY)).toBe("open-sesame");

    await user.type(screen.getByLabelText(/source text/i), "Can tapau or not?");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/translate");
    expect((init.headers as Record<string, string>)["x-app-password"]).toBe("open-sesame");
  });

  it("on a 401 clears the password, shows the gate with the message and keeps the text", async () => {
    unlocked();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { code: "wrong_password", message: "That password isn't right. Please try again." } },
        401,
      ),
    );
    const user = userEvent.setup();
    render(<Translator />);
    setSource("Can tapau or not?");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));

    await screen.findByLabelText(/password/i);
    expect(window.localStorage.getItem(PASSWORD_KEY)).toBeNull();
    expect(screen.getByText(/password isn't right/i)).toBeTruthy();

    // Unlock again: the source text is still there.
    await user.type(screen.getByLabelText(/password/i), "second-try");
    await user.click(screen.getByRole("button", { name: /unlock/i }));
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe(
      "Can tapau or not?",
    );
  });

  it("says a password is wrong right after unlocking, before any translation", async () => {
    balanceMock.mockResolvedValue(jsonResponse({ error: { code: "wrong_password" } }, 401));
    const user = userEvent.setup();
    render(<Translator />);
    await user.type(screen.getByLabelText(/password/i), "wrong");
    await user.click(screen.getByRole("button", { name: /unlock/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/password isn't right/i);
    expect(screen.getByLabelText(/password/i)).toBeTruthy();
    expect(window.localStorage.getItem(PASSWORD_KEY)).toBeNull();
  });

  it("stores the source text only in the recent translations", async () => {
    unlocked();
    const user = userEvent.setup();
    render(<Translator />);
    setSource("private words");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    window.localStorage.removeItem("rojak.history");
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("private words");
  });
});

describe("target variety", () => {
  it("defaults to Mainland", () => {
    unlocked();
    render(<Translator />);
    expect((screen.getByRole("radio", { name: /mainland/i }) as HTMLInputElement).checked).toBe(true);
  });

  it("remembers the last choice and sends it", async () => {
    unlocked();
    const user = userEvent.setup();
    const first = render(<Translator />);
    await user.click(screen.getByRole("radio", { name: /singapore\/malaysia/i }));
    expect(window.localStorage.getItem(VARIETY_KEY)).toBe("sg-my");
    first.unmount();

    render(<Translator />);
    expect(
      (screen.getByRole("radio", { name: /singapore\/malaysia/i }) as HTMLInputElement).checked,
    ).toBe(true);

    setSource("Got meeting at 3.");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(init.body as string).targetVariety).toBe("sg-my");
  });
});

describe("limits", () => {
  it("blocks submit over 4,000 characters and says so", async () => {
    unlocked();
    const user = userEvent.setup();
    render(<Translator />);
    setSource("a".repeat(4001));
    const button = screen.getByRole("button", { name: /^translate$/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getAllByText(/1 over/i).length).toBeGreaterThan(0);
    await user.click(button);
    fireEvent.keyDown(screen.getByLabelText(/source text/i), { key: "Enter", ctrlKey: true });
    expect(fetchMock).not.toHaveBeenCalled();

    setSource("a".repeat(4000));
    expect(button.disabled).toBe(false);
  });

  it("counts code points like the server", () => {
    unlocked();
    render(<Translator />);
    setSource("😀".repeat(4000));
    expect((screen.getByRole("button", { name: /^translate$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("blocks submit when the context note is over 300 characters", () => {
    unlocked();
    render(<Translator />);
    setSource("Hello");
    fireEvent.change(screen.getByLabelText(/context note/i), { target: { value: "n".repeat(301) } });
    expect((screen.getByRole("button", { name: /^translate$/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("submitting", () => {
  it("submits with Ctrl+Enter or Cmd+Enter from the text box", async () => {
    unlocked();
    render(<Translator />);
    setSource("Can or not?");
    fireEvent.keyDown(screen.getByLabelText(/source text/i), { key: "Enter", ctrlKey: true });
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setSource("Can or not?");
    fireEvent.keyDown(screen.getByLabelText(/source text/i), { key: "Enter", metaKey: true });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("disables the button and shows a loading state while translating", async () => {
    unlocked();
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));
    render(<Translator />);
    setSource("Can or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    const busy = (await screen.findByRole("button", { name: /translating/i })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    resolve(jsonResponse({ translation: "好" }));
    await screen.findByText("好", { selector: ".result" });
    setSource("Can or not?");
    expect((screen.getByRole("button", { name: /^translate$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("empties the message once translated, keeping the result and the variety", async () => {
    unlocked();
    render(<Translator />);
    fireEvent.click(screen.getByRole("radio", { name: /singapore/i }));
    fireEvent.click(screen.getByRole("radio", { name: "Polite" }));
    setSource("Can or not?");
    fireEvent.change(screen.getByLabelText(/context note/i), { target: { value: "to my boss" } });
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByLabelText(/context note/i) as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("radio", { name: "Match text" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: /singapore/i }) as HTMLInputElement).checked).toBe(true);
  });

  it("keeps the next message when it was typed during the translation", async () => {
    unlocked();
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));
    render(<Translator />);
    setSource("Can or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    setSource("Next one");
    resolve(jsonResponse({ translation: "好" }));
    await screen.findByText("好", { selector: ".result" });
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe("Next one");
  });
});

describe("result", () => {
  it("marks the translation as simplified Chinese", async () => {
    unlocked();
    render(<Translator />);
    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    const result = await screen.findByText("能打包吗？", { selector: ".result" });
    expect(result.closest("[lang]")?.getAttribute("lang")).toBe("zh-Hans");
  });

  it("copies the translation and confirms it", async () => {
    unlocked();
    const user = userEvent.setup();
    // After setup(): user-event installs its own clipboard stub there.
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Translator />);
    setSource("Can tapau or not?");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    await user.click(screen.getByRole("button", { name: /^copy translation$/i }));
    expect(writeText).toHaveBeenCalledWith("能打包吗？");
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/copied/i));
  });

  it("says so when copying fails", async () => {
    unlocked();
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    Object.defineProperty(document, "execCommand", { value: () => false, configurable: true });
    render(<Translator />);
    setSource("Can tapau or not?");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    await user.click(screen.getByRole("button", { name: /^copy translation$/i }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toMatch(/couldn't copy/i),
    );
  });

  it("shows short results at sign size and long results at reading size", async () => {
    unlocked();
    const long = "我们这周末要做那个 app。".repeat(12);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ translation: "能打包吗？" }))
      .mockResolvedValueOnce(jsonResponse({ translation: long }));
    render(<Translator />);
    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    const short = await screen.findByText("能打包吗？", { selector: ".result" });
    expect(short.className).not.toMatch(/result--long/);

    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    const longResult = await screen.findByText(long, { selector: ".result" });
    expect(longResult.className).toMatch(/result--long/);
  });

  it("falls back to execCommand when the clipboard API is unavailable", async () => {
    unlocked();
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const exec = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });
    render(<Translator />);
    setSource("Can tapau or not?");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    await user.click(screen.getByRole("button", { name: /^copy translation$/i }));
    expect(exec).toHaveBeenCalledWith("copy");
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/copied/i));
  });
});

describe("errors", () => {
  async function failWith(response: Response | Error) {
    unlocked();
    if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
    else fetchMock.mockResolvedValueOnce(response);
    render(<Translator />);
    setSource("Hello");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    return screen.findByRole("alert");
  }

  it("shows the rate limit with the wait time", async () => {
    const alert = await failWith(
      jsonResponse({ error: { code: "rate_limited", message: "Too many requests. Please wait a moment and try again." } }, 429, {
        "Retry-After": "37",
      }),
    );
    expect(alert.textContent).toMatch(/too many requests/i);
    expect(alert.textContent).toMatch(/try again in 37 s/i);
  });

  it.each([
    ["translation_failed", 502, "The translation didn't work. Please try again."],
    ["text_too_long", 413, "That text is too long. Please shorten it and try again."],
    ["invalid_input", 400, "Please enter some text and choose a target variety."],
    ["server_misconfigured", 500, "The server isn't set up correctly. Please tell the site owner."],
  ])("shows the server's message for %s inline, keeping the text", async (code, status, message) => {
    const alert = await failWith(jsonResponse({ error: { code, message } }, status));
    expect(alert.textContent).toContain(message);
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe("Hello");
  });

  it("shows a network message when fetch throws", async () => {
    const alert = await failWith(new TypeError("Failed to fetch"));
    expect(alert.textContent).toMatch(/can't reach the server/i);
  });
});

describe("pinyin", () => {
  const PINYIN_KEY = "rojak.showPinyin";
  const translation = "能打包 app 吗？";
  const pinyin = [
    { text: "能", pinyin: "néng" },
    { text: "打包", pinyin: "dǎ bāo" },
    { text: " app ", pinyin: null },
    { text: "吗", pinyin: "ma" },
    { text: "？", pinyin: null },
  ];

  async function translateWith(body: unknown) {
    unlocked();
    fetchMock.mockResolvedValue(jsonResponse(body));
    const view = render(<Translator />);
    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByRole("button", { name: /^copy translation$/i });
    return view;
  }

  const readings = (container: HTMLElement) =>
    [...container.querySelectorAll(".reading")].map((rt) => rt.textContent);
  const toggle = () => screen.getByRole("button", { name: /^pinyin$/i });

  it("shows each syllable over its own character, hidden from screen readers", async () => {
    const { container } = await translateWith({ translation, pinyin });
    expect(readings(container)).toEqual(["néng", "dǎ", "bāo", "ma"]);
    for (const rt of container.querySelectorAll(".reading")) {
      expect(rt.getAttribute("aria-hidden")).toBe("true");
    }
    expect(container.querySelector('[lang="zh-Hans"]')?.textContent).toBe("能néng打dǎ包bāo app 吗ma？");
    expect(screen.queryByText(/pinyin unavailable/i)).toBeNull();
  });

  it("is on by default, can be hidden, and remembers that", async () => {
    const first = await translateWith({ translation, pinyin });
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(readings(first.container)).toEqual([]);
    expect(first.container.querySelector('[lang="zh-Hans"]')?.textContent).toBe(translation);
    expect(window.localStorage.getItem(PINYIN_KEY)).toBe("off");
    first.unmount();

    const second = await translateWith({ translation, pinyin });
    expect(readings(second.container)).toEqual([]);
    fireEvent.click(toggle());
    expect(readings(second.container)).toHaveLength(4);
    expect(window.localStorage.getItem(PINYIN_KEY)).toBeNull();
  });

  it("copies only the Chinese translation", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await translateWith({ translation, pinyin });
    fireEvent.click(screen.getByRole("button", { name: /^copy translation$/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(translation));
  });

  it("shows the translation and says so when there is no pinyin", async () => {
    const { container } = await translateWith({ translation, pinyin: null });
    expect(container.querySelector('[lang="zh-Hans"]')?.textContent).toBe(translation);
    expect(screen.getByText("Pinyin unavailable for this one.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^pinyin$/i })).toBeNull();
  });
});

describe("theme toggle", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("starts from the device setting and remembers a switch", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("dark") }));
    render(<Translator />);
    await user.click(screen.getByRole("button", { name: /switch to light theme/i }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("rojak.theme")).toBe("light");
    expect(screen.getByRole("button", { name: /switch to dark theme/i })).toBeTruthy();
  });

  it("uses a remembered theme over the device setting", () => {
    window.localStorage.setItem("rojak.theme", "dark");
    render(<Translator />);
    expect(screen.getByRole("button", { name: /switch to light theme/i })).toBeTruthy();
  });
});

describe("spending", () => {
  it("shows the balance left once unlocked, and its breakdown on tap", async () => {
    unlocked();
    const user = userEvent.setup();
    render(<Translator />);
    const pill = await screen.findByRole("button", { name: /US\$4\.82 left/ });
    expect((balanceMock.mock.calls[0][1] as RequestInit).headers).toEqual({ "x-app-password": "pw" });
    await user.click(pill);
    expect(pill.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("US$4.32")).toBeTruthy();
    expect(screen.getByText("US$0.50")).toBeTruthy();
  });

  it("doesn't ask for the balance before unlock", () => {
    render(<Translator />);
    expect(balanceMock).not.toHaveBeenCalled();
  });

  it("says when the balance can't be read", async () => {
    unlocked();
    balanceMock.mockResolvedValue(jsonResponse({ error: { code: "balance_unavailable" } }, 502));
    render(<Translator />);
    expect(await screen.findByRole("button", { name: /balance unavailable/i })).toBeTruthy();
  });

  it("shows each translation's cost, adds it to this device's total and refreshes the balance", async () => {
    unlocked();
    const user = userEvent.setup();
    fetchMock.mockImplementation(async () => jsonResponse({ translation: "好", pinyin: null, costUsd: 0.0012 }));
    render(<Translator />);
    await screen.findByRole("button", { name: /left/ });
    setSource("ok");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    expect(await screen.findByText(costText("US$0.0012"))).toBeTruthy();
    setSource("ok");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText(costText("US$0.0012"));
    const stored = JSON.parse(window.localStorage.getItem("rojak.spent") ?? "null");
    expect(stored.usd).toBeCloseTo(0.0024, 10);
    await waitFor(() => expect(balanceMock.mock.calls.length).toBeGreaterThanOrEqual(3));

    await user.click(screen.getByRole("button", { name: /left/ }));
    expect(screen.getByText("US$0.0024")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /^reset$/i }));
    expect(window.localStorage.getItem("rojak.spent")).toBeNull();
    expect(screen.getByText("US$0.00")).toBeTruthy();
  });

  it("shows no cost line when the cost is unknown", async () => {
    unlocked();
    const user = userEvent.setup();
    render(<Translator />);
    setSource("ok");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(screen.queryByText(/this translation:/i)).toBeNull();
    expect(window.localStorage.getItem("rojak.spent")).toBeNull();
  });
});

describe("long text", () => {
  it("holds the Chinese until its pinyin arrives, then shows both with the total cost", async () => {
    unlocked();
    const user = userEvent.setup();
    let deliver!: (r: Response) => void;
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/api/pinyin")
        ? new Promise<Response>((r) => (deliver = r))
        : jsonResponse({ translation: "你好", pinyin: null, costUsd: 0.01, pinyinLater: true }),
    );
    const { container } = render(<Translator />);
    setSource("hello");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/pinyin"))).toBe(true));
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/pinyin"))!;
    expect(JSON.parse(init!.body as string)).toEqual({ text: "你好" });
    expect(screen.getByLabelText("Translating")).toBeTruthy();
    expect(container.textContent).not.toContain("你好");

    deliver(jsonResponse({ pinyin: [{ text: "你好", pinyin: "nǐ hǎo" }], costUsd: 0.002 }));
    expect(await screen.findByText(costText("US$0.0120"))).toBeTruthy();
    expect([...container.querySelectorAll(".reading")].map((rt) => rt.textContent)).toEqual(["nǐ", "hǎo"]);
    expect(screen.queryByLabelText("Translating")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem("rojak.spent") ?? "null").usd).toBeCloseTo(0.012, 10);
  });

  it("says pinyin is unavailable when the pinyin request fails", async () => {
    unlocked();
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/api/pinyin")
        ? jsonResponse({ error: { code: "rate_limited" } }, 429)
        : jsonResponse({ translation: "你好", pinyin: null, costUsd: null, pinyinLater: true }),
    );
    render(<Translator />);
    setSource("hello");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    expect(await screen.findByText("Pinyin unavailable for this one.")).toBeTruthy();
  });
});

describe("spending panel", () => {
  it("closes on Escape and on a tap outside", async () => {
    unlocked();
    const user = userEvent.setup();
    render(<Translator />);
    const pill = await screen.findByRole("button", { name: /left/ });
    await user.click(pill);
    await user.keyboard("{Escape}");
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    await user.click(pill);
    await user.click(screen.getByLabelText(/source text/i));
    expect(pill.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("recent translations", () => {
  const saved = (id: string, sourceText: string, text: string) => ({
    id, at: 1, sourceText, contextNote: "to my boss", variety: "sg-my", text, pinyin: null, costUsd: 0.002,
  });
  const store = (...entries: unknown[]) => window.localStorage.setItem("rojak.history", JSON.stringify(entries));
  const list = () => screen.queryByRole("region", { name: /recent translations/i });

  beforeEach(unlocked);

  it("is hidden until there is something to show, then lists new translations", async () => {
    render(<Translator />);
    expect(list()).toBeNull();
    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await waitFor(() => expect(list()?.textContent).toContain("Can tapau or not?"));
  });

  it("reopens a translation as it was, without a request or a changed default", async () => {
    store(saved("a", "Eat already?", "吃了吗？"));
    render(<Translator />);
    fireEvent.click(screen.getByRole("button", { name: /^吃了吗/ }));
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe("Eat already?");
    expect((screen.getByLabelText(/context note/i) as HTMLInputElement).value).toBe("to my boss");
    expect((screen.getByRole("radio", { name: /singapore/i }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(costText("US$0.0020"))).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Natural Chinese" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(VARIETY_KEY)).toBeNull();
  });

  it("can't be reopened over a running translation", async () => {
    store(saved("a", "Eat already?", "吃了吗？"));
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<Translator />);
    setSource("hello");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    expect((screen.getByRole("button", { name: /^吃了吗/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("deletes one, and clears all only after a second tap", async () => {
    store(saved("a", "one", "一"), saved("b", "two", "二"), saved("c", "three", "三"));
    render(<Translator />);
    fireEvent.click(screen.getByRole("button", { name: "Delete one" }));
    expect(list()?.textContent).not.toContain("一");
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(list()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete all 2?" }));
    expect(list()).toBeNull();
    expect(window.localStorage.getItem("rojak.history")).toBeNull();
  });

  it("starts folded, and opens from its heading", async () => {
    store(saved("a", "Eat already?", "吃了吗？"));
    const user = userEvent.setup();
    render(<Translator />);
    const details = list()!.querySelector("details")!;
    expect(details.open).toBe(false);
    await user.click(screen.getByText("Recent translations"));
    expect(details.open).toBe(true);
  });

  it("shows five first, and the rest on request", () => {
    store(...Array.from({ length: 7 }, (_, i) => saved(`${i}`, `text ${i}`, "好")));
    render(<Translator />);
    expect(screen.getAllByRole("button", { name: /^Delete text/ })).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Show all 7" }));
    expect(screen.getAllByRole("button", { name: /^Delete text/ })).toHaveLength(7);
  });
});

describe("your words", () => {
  beforeEach(unlocked);
  const add = (word: string) => {
    fireEvent.change(screen.getByLabelText(/english word or phrase/i), { target: { value: word } });
    fireEvent.click(screen.getByText("Add word"));
  };

  it("remembers words, sends them with a translation, and removes them", async () => {
    const first = render(<Translator />);
    add("meeting");
    fireEvent.click(screen.getByLabelText("Always translate"));
    add("deadline");
    first.unmount();

    render(<Translator />);
    setSource("Meeting before the deadline");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toMatchObject({
      keepWords: ["meeting"],
      translateWords: ["deadline"],
    });

    fireEvent.click(screen.getByLabelText("Remove meeting"));
    fireEvent.click(screen.getByLabelText("Remove deadline"));
    expect(window.localStorage.getItem("rojak.words")).toBeNull();
  });
});

describe("tone", () => {
  beforeEach(unlocked);
  const checked = (name: string) => (screen.getByRole("radio", { name }) as HTMLInputElement).checked;
  const sent = (call: number) => JSON.parse(fetchMock.mock.calls[call][1]!.body as string);

  it("matches the text by default, sends a choice, and reopens with it", async () => {
    render(<Translator />);
    expect(checked("Match text")).toBe(true);
    setSource("Can help or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(sent(0)).not.toHaveProperty("formality");

    setSource("Can help or not?");
    fireEvent.click(screen.getByRole("radio", { name: "Polite" }));
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(sent(1).formality).toBe("polite");

    fireEvent.click(screen.getByRole("radio", { name: "Casual" }));
    fireEvent.click(screen.getByRole("button", { name: /Polite$/ }));
    expect(checked("Polite")).toBe(true);
  });
});

describe("Chinese to English", () => {
  beforeEach(unlocked);
  const go = () => fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
  const sent = (call: number) => JSON.parse(fetchMock.mock.calls[call][1]!.body as string);

  it("detects Chinese, hides what only shapes Chinese, and shows English", async () => {
    window.localStorage.setItem("rojak.words", JSON.stringify({ keep: ["meeting"], translate: [] }));
    fetchMock.mockImplementation(async () => jsonResponse({ translation: "Can I get takeaway?", pinyin: null }));
    render(<Translator />);
    fireEvent.click(screen.getByRole("radio", { name: "Polite" }));
    setSource("能打包吗？");
    expect(screen.queryByRole("radio", { name: "Polite" })).toBeNull();
    expect(screen.queryByRole("radio", { name: /mainland/i })).toBeNull();
    go();
    const result = await screen.findByText("Can I get takeaway?", { selector: ".result" });
    expect(result.getAttribute("lang")).toBe("en");
    expect(screen.queryByText(/pinyin unavailable/i)).toBeNull();
    expect(sent(0)).toEqual({ sourceText: "能打包吗？", direction: "zh-en", targetVariety: "mainland" });

    // Reopening it later brings the direction back.
    setSource("hello");
    fireEvent.click(screen.getByRole("button", { name: /To English$/ }));
    expect(screen.getByRole("button", { name: /direction: Chinese to English/i })).toBeTruthy();
    expect(screen.getByRole("region", { name: "English" })).toBeTruthy();
  });

  it("lets the guess be corrected, until the text changes language", async () => {
    render(<Translator />);
    // Shown before anything is typed too.
    expect(screen.getByRole("button", { name: /direction: English to Chinese/i })).toBeTruthy();
    setSource("meeting 改到 Friday");
    fireEvent.click(screen.getByRole("button", { name: /direction: English to Chinese/i }));
    go();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent(0).direction).toBe("zh-en");

    setSource("好的，没问题");
    setSource("Can or not?");
    expect(screen.getByRole("button", { name: /direction: English to Chinese/i })).toBeTruthy();
  });
});

describe("new version", () => {
  beforeEach(() => {
    unlocked();
    window.sessionStorage.clear();
  });

  /** Renders version "old" while the site serves `live()`; `comeBack` returns to the tab. */
  function open(live: () => Promise<Response>, version = "old") {
    const reload = vi.fn();
    const check = vi.fn(live);
    const others = window.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      String(url).includes("/api/version") ? check() : others(url, init),
    );
    const view = render(<Translator version={version} reload={reload} />);
    return { reload, check, unmount: view.unmount };
  }
  const serves = (version: string | null) => async () => jsonResponse({ version });
  const comeBack = () => fireEvent(window, new Event("focus"));
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  const button = () => screen.queryByRole("button", { name: /new version/i });

  it("reloads by itself when nothing is typed or shown", async () => {
    const { reload } = open(serves("new"));
    comeBack();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(button()).toBeNull();
  });

  it("does nothing on the current version, when the check fails, or without a version", async () => {
    for (const [live, version] of [
      [serves("old"), "old"],
      [serves(null), "old"],
      [async () => new Response("nope", { status: 500 }), "old"],
      [async () => Promise.reject(new TypeError("offline")), "old"],
      [serves("new"), ""],
    ] as const) {
      const { reload, check, unmount } = open(live, version);
      comeBack();
      await settle();
      expect(check).toHaveBeenCalledTimes(version ? 1 : 0);
      expect(reload).not.toHaveBeenCalled();
      expect(button()).toBeNull();
      unmount();
    }
  });

  it("offers a button over typed text, and brings the text back after refreshing", async () => {
    const { reload, unmount } = open(serves("new"));
    fireEvent.click(screen.getByRole("radio", { name: "Polite" }));
    setSource("Can tapau or not?");
    fireEvent.change(screen.getByLabelText(/context note/i), { target: { value: "to my boss" } });
    comeBack();
    await waitFor(() => expect(button()).toBeTruthy());
    expect(reload).not.toHaveBeenCalled();

    fireEvent.click(button()!);
    expect(reload).toHaveBeenCalledTimes(1);
    unmount();

    render(<Translator version="new" />);
    expect((screen.getByLabelText(/source text/i) as HTMLTextAreaElement).value).toBe("Can tapau or not?");
    expect((screen.getByLabelText(/context note/i) as HTMLInputElement).value).toBe("to my boss");
    expect((screen.getByRole("radio", { name: "Polite" }) as HTMLInputElement).checked).toBe(true);
    // Kept only for that one refresh.
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain("tapau");
  });

  it("doesn't reload over a half-typed word or password", async () => {
    window.localStorage.clear();
    const { reload } = open(serves("new"));
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "half" } });
    comeBack();
    await waitFor(() => expect(button()).toBeTruthy());
    expect(reload).not.toHaveBeenCalled();
  });

  it("waits for a running translation, then offers the button beside its result", async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockImplementation(() => new Promise((r) => (finish = r)));
    const { reload } = open(serves("new"));
    setSource("Can tapau or not?");
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));
    setSource("");
    comeBack();
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(button()).toBeNull();

    await act(async () => finish(jsonResponse({ translation: "能打包吗？" })));
    await screen.findByText("能打包吗？", { selector: ".result" });
    expect(button()).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads by itself only once per version, so it can't loop", async () => {
    const first = open(serves("new"));
    comeBack();
    await waitFor(() => expect(first.reload).toHaveBeenCalled());
    first.unmount();

    // The reload still brought the old page.
    const second = open(serves("new"));
    comeBack();
    await waitFor(() => expect(button()).toBeTruthy());
    expect(second.reload).not.toHaveBeenCalled();
  });

  it("checks once when the tab is switched to and focused together", async () => {
    const { check } = open(serves("old"));
    fireEvent(document, new Event("visibilitychange"));
    comeBack();
    await settle();
    expect(check).toHaveBeenCalledTimes(1);
  });
});

const explained = {
  meaning: "Asks if takeaway is possible.",
  usage: "Said to shop staff.",
  alternatives: [],
  words: [{ text: "打包", pinyin: "dǎ bāo", meaning: "to take away", usage: "Said when ordering." }],
  costUsd: 0.001,
};

describe("explaining a translation", () => {
  const explainCalls = () => fetchMock.mock.calls.filter(([url]) => url === "/api/explain");
  const explainButton = () => screen.getByRole("button", { name: /^explain$/i });

  function serve(explain: () => Response | Promise<Response>, translate: object = { translation: "能打包吗？" }) {
    unlocked();
    fetchMock.mockImplementation(async (url) => (url === "/api/explain" ? explain() : jsonResponse(translate)));
  }

  async function translated(text = "Can tapau or not?") {
    const user = userEvent.setup();
    render(<Translator />);
    setSource(text);
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await waitFor(() => explainButton());
    return user;
  }

  it("asks only when clicked, once, and counts the cost", async () => {
    serve(() => jsonResponse(explained));
    const user = await translated();
    expect(explainCalls()).toHaveLength(0);

    await user.click(explainButton());
    expect(await screen.findByText("Asks if takeaway is possible.")).toBeTruthy();
    expect(screen.getByText("dǎ bāo")).toBeTruthy();
    // The source text box was emptied, but the explanation still gets the message.
    expect(JSON.parse(explainCalls()[0][1]?.body as string)).toEqual({
      chinese: "能打包吗？",
      english: "Can tapau or not?",
      direction: "en-zh",
      targetVariety: "mainland",
    });
    expect(JSON.parse(window.localStorage.getItem("rojak.spent") ?? "").usd).toBeCloseTo(0.001);

    // Hiding and showing it again is free.
    await user.click(explainButton());
    expect(explainButton().getAttribute("aria-expanded")).toBe("false");
    await user.click(explainButton());
    expect(screen.getByText("Asks if takeaway is possible.")).toBeTruthy();
    expect(explainCalls()).toHaveLength(1);
  });

  it("explains the received Chinese, not the English result", async () => {
    serve(() => jsonResponse(explained), { translation: "Another time, maybe.", pinyin: null });
    const user = await translated("改天吧");
    await user.click(explainButton());
    await screen.findByText("Asks if takeaway is possible.");
    expect(JSON.parse(explainCalls()[0][1]?.body as string)).toMatchObject({
      chinese: "改天吧",
      english: "Another time, maybe.",
      direction: "zh-en",
    });
  });

  it("shows a failure and can try again", async () => {
    let fail = true;
    serve(() =>
      fail
        ? jsonResponse({ error: { code: "assist_failed", message: "The AI didn't answer properly." } }, 502)
        : jsonResponse(explained),
    );
    const user = await translated();
    await user.click(explainButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn't answer/);
    fail = false;
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Asks if takeaway is possible.")).toBeTruthy();
  });

  it("drops an explanation that arrives after the next translation, but counts it", async () => {
    let finish: (r: Response) => void = () => {};
    serve(() => new Promise<Response>((resolve) => (finish = resolve)));
    const user = await translated();
    await user.click(explainButton());
    setSource("Next one");
    await user.click(screen.getByRole("button", { name: /^translate$/i }));
    await waitFor(() => expect(explainButton().getAttribute("aria-expanded")).toBe("false"));
    await act(async () => finish(jsonResponse(explained)));
    expect(screen.queryByText("Asks if takeaway is possible.")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem("rojak.spent") ?? "").usd).toBeCloseTo(0.001);
  });
});

describe("finding a word", () => {
  const word = {
    text: "舍不得",
    pinyin: "shě bu de",
    meaning: "can't bear to let go",
    usage: "Everyday speech.",
    example: { chinese: "我舍不得走。", english: "I don't want to leave." },
  };

  async function search(body: object, status = 200) {
    unlocked();
    window.localStorage.setItem(VARIETY_KEY, "sg-my");
    fetchMock.mockResolvedValue(jsonResponse(body, status));
    const user = userEvent.setup();
    render(<Translator />);
    await user.click(screen.getByText("Find a word"));
    await user.type(screen.getByLabelText(/describe what/i), "not wanting it to end");
    await user.click(screen.getByRole("button", { name: /find words/i }));
    return user;
  }

  it("sends the description and shows the words with an example", async () => {
    await search({ words: [word], costUsd: 0.002 });
    expect(await screen.findByText("舍不得")).toBeTruthy();
    expect(screen.getByText("shě bu de")).toBeTruthy();
    expect(screen.getByText("我舍不得走。")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy 舍不得" })).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/find-words");
    expect(JSON.parse(init?.body as string)).toEqual({ description: "not wanting it to end", targetVariety: "sg-my" });
    expect(JSON.parse(window.localStorage.getItem("rojak.spent") ?? "").usd).toBeCloseTo(0.002);
  });

  it("suggests another description when nothing fits", async () => {
    await search({ words: [], costUsd: null });
    expect(await screen.findByText(/no word found/i)).toBeTruthy();
  });

  it("goes back to the gate on a wrong password", async () => {
    await search({ error: { code: "wrong_password", message: "That password isn't right." } }, 401);
    expect(await screen.findByRole("button", { name: /unlock/i })).toBeTruthy();
  });
});

export const CLEAR_AFTER_MS = 30_000;

type Clipboard = {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
  clear(): void;
};

/** Removes a copied password again, but never something copied after it. */
export const createSecretClipboard = (clipboard: Clipboard) => {
  let secret: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearNow = async () => {
    clearTimeout(timer);
    const pending = secret;
    secret = null;
    if (pending !== null && (await clipboard.readText()) === pending) clipboard.clear();
  };

  return {
    async copy(text: string, isSecret: boolean) {
      clearTimeout(timer);
      secret = null;
      await clipboard.writeText(text);
      if (isSecret) {
        secret = text;
        timer = setTimeout(() => void clearNow(), CLEAR_AFTER_MS);
      }
    },
    /** True while a copied password still waits to be removed. */
    isPending: () => secret !== null,
    /** Also used on quit, so closing the app does not leave a password behind. */
    clearNow,
  };
};

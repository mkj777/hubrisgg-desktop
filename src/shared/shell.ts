export type Tab = "website" | "vault";

/** What the top bar shows. Main owns it and pushes every change. */
export type ShellState = {
  tab: Tab;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
  /** The website could not be loaded. */
  siteFailed: boolean;
};

export type ShellApi = {
  state(): Promise<ShellState>;
  /** Returns a function that stops listening. */
  onState(listener: (state: ShellState) => void): () => void;
  selectTab(tab: Tab): Promise<void>;
  back(): Promise<void>;
  forward(): Promise<void>;
  reload(): Promise<void>;
  /** Reloads the website, or loads it if nothing was loaded yet. */
  retry(): Promise<void>;
  /**
   * Enlarges the top bar to the whole window, so a menu is not clipped, and
   * resolves once that happened.
   */
  setMenuOpen(open: boolean): Promise<void>;
};

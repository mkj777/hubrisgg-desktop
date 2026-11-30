export type UpdateState =
  /** Not an installed app, for example in development. */
  | { state: "unsupported" }
  | { state: "idle" }
  | { state: "checking" }
  | { state: "upToDate" }
  | { state: "downloading"; next: string; percent: number }
  /** Downloaded. It is installed when the app closes. */
  | { state: "ready"; next: string }
  | { state: "restarting"; next: string }
  | { state: "failed"; error: string };

export type UpdateStatus = UpdateState & { version: string };

export type UpdatesApi = {
  status(): Promise<UpdateStatus>;
  /** Looks for an update. A found one is installed at once and the app restarts. */
  checkNow(): Promise<void>;
  /** Returns a function that stops listening. */
  onStatus(listener: (status: UpdateStatus) => void): () => void;
};

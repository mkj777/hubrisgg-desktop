import { ipcRenderer } from "electron";

// Runs in the isolated world of hubris.gg and exposes nothing to the page. It
// tells the app how wide the website's sidebar is (so the vault can sit next
// to it) and when the sidebar is clicked, and carries out the app's shortcuts
// for the sidebar.
if (location.origin === "https://hubris.gg") {
  const gapWidth = () => {
    const gap = document.querySelector("[data-slot=sidebar-gap]");
    return gap ? Math.round(gap.getBoundingClientRect().width) : 0;
  };

  let last = -1;
  const report = () => {
    const width = gapWidth();
    if (width === last) return;
    last = width;
    ipcRenderer.send("site:gap", width);
  };

  // The sidebar folds with a CSS transition, so the width is followed per frame.
  let frame = 0;
  const burst = () => {
    const end = performance.now() + 700;
    cancelAnimationFrame(frame);
    const step = () => {
      report();
      if (performance.now() < end) frame = requestAnimationFrame(step);
    };
    step();
  };

  const resizes = new ResizeObserver(report);
  const watched = new WeakSet<Element>();
  const watch = () => {
    for (const selector of ["[data-slot=sidebar-gap]", "[data-slot=sidebar-inset]"]) {
      const element = document.querySelector(selector);
      if (element && !watched.has(element)) {
        watched.add(element);
        resizes.observe(element);
      }
    }
    report();
  };

  addEventListener("DOMContentLoaded", () => {
    new MutationObserver(watch).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-state", "data-mobile"],
    });
    document.addEventListener("transitionrun", burst, true);
    addEventListener("resize", burst);
    watch();
  });

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const part = target.closest("[data-slot^=sidebar]");
      if (!part) return;
      // Only entries count, not empty space of the sidebar.
      const control = target.closest("a,button");
      if (!control) return;
      ipcRenderer.send("site:sidebar-click", {
        slot: part.getAttribute("data-slot") ?? "",
        text: (control.textContent ?? "").trim().slice(0, 30),
        href: control.getAttribute("href")?.slice(0, 200) ?? null,
      });
    },
    true,
  );

  // Ctrl+S: the website's own sidebar shortcut (Ctrl+B) folds it.
  ipcRenderer.on("site:toggle-sidebar", () => {
    dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true }));
  });

  // Ctrl+1 to Ctrl+3: the sidebar entry is clicked, so the website opens the
  // page the way it does for a click (Search remembers the last search).
  // Without the entry (the narrow layout hides it) the page is opened by path.
  const pages: Record<string, { label: string; path: string }> = {
    search: { label: "Search", path: "/" },
    multisearch: { label: "Multisearch", path: "/multisearch" },
    "top-players": { label: "Top Players", path: "/top-players" },
  };
  ipcRenderer.on("site:open-page", (_event, page: unknown) => {
    const target = typeof page === "string" && Object.hasOwn(pages, page) ? pages[page] : null;
    if (!target) return;
    const entry = Array.from(document.querySelectorAll("a[data-slot=sidebar-menu-button]")).find(
      (link) => link.textContent?.trim() === target.label,
    );
    if (entry instanceof HTMLElement) {
      entry.click();
      return;
    }
    history.pushState(null, "", target.path);
    dispatchEvent(new PopStateEvent("popstate"));
  });
}

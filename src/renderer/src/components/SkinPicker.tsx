import { useMemo, useState } from "react";
import { Check } from "lucide-react";

import { SkinCard } from "@/components/SkinCard";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useSkins, type Skin } from "@/lib/gameData";
import { cn } from "@/lib/utils";

// More than 2,000 skins: the grid grows while scrolling.
const PAGE_SIZE = 60;

const searchText = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Every word has to appear in the skin or champion name; punctuation is ignored. */
const matches = (skin: Skin, query: string) => {
  const haystack = searchText(`${skin.name} ${skin.champion}`);
  return query.split(/\s+/).every((word) => haystack.includes(searchText(word)));
};

export function SkinPicker({
  initialIds,
  onSave,
  onCancel,
  onCloseAutoFocus,
}: {
  onCloseAutoFocus: (event: Event) => void;
  initialIds: string[];
  onSave: (ids: string[]) => Promise<boolean>;
  onCancel: () => void;
}) {
  const { data: skins, failed } = useSkins();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set(initialIds));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [saving, setSaving] = useState(false);

  // Skins the account already had come first. The order stays put while picking.
  const ordered = useMemo(() => {
    const owned = new Set(initialIds);
    return [...(skins ?? [])].sort((a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)));
  }, [skins, initialIds]);

  const results = useMemo(
    () => ordered.filter((skin) => matches(skin, query.trim())),
    [ordered, query],
  );

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="h-[calc(100vh-7rem)] w-[min(70rem,calc(100vw-4rem))]">
      <div>
        <DialogTitle>Skins</DialogTitle>
        <DialogDescription>Select the skins this account owns.</DialogDescription>
      </div>
      <Input
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setLimit(PAGE_SIZE);
        }}
        placeholder="Search skin or champion"
        aria-label="Search skin or champion"
      />
      <ScrollArea
        key={query}
        className="min-h-0 flex-1"
        onViewportScroll={(event) => {
          const view = event.currentTarget;
          if (view.scrollHeight - view.scrollTop - view.clientHeight < 600) {
            setLimit((current) => Math.min(current + PAGE_SIZE, results.length + PAGE_SIZE));
          }
        }}
      >
        {failed ? (
          <p className="text-muted-foreground">Skins unavailable. Close and open again to retry.</p>
        ) : !skins ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 pr-3">
            {Array.from({ length: 12 }, (_, index) => (
              <Skeleton key={index} className="aspect-[308/560]" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <p className="text-muted-foreground">No skins found.</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3 p-1 pr-3">
            {results.slice(0, limit).map((skin) => {
              const isSelected = selected.has(skin.id);
              return (
                <button
                  key={skin.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggle(skin.id)}
                  className="relative min-w-0 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <SkinCard
                    skin={skin}
                    className={cn("transition-opacity", !isSelected && "opacity-60 hover:opacity-100")}
                  />
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-4" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">{selected.size} selected</span>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              if (!(await onSave([...selected]))) setSaving(false);
            }}
          >
            Save
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}

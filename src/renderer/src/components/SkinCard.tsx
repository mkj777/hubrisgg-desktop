import { GameIcon } from "@/components/GameIcon";
import type { Skin } from "@/lib/gameData";
import { cn } from "@/lib/utils";

/** Portrait loading art (308 x 560) with the skin and champion name. */
export function SkinCard({ skin, className }: { skin: Skin; className?: string }) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-1", className)}>
      <GameIcon src={skin.image} alt="" className="aspect-[308/560] w-full rounded-md" />
      <figcaption className="min-w-0">
        <span className="block truncate text-xs font-semibold" title={skin.name}>
          {skin.name}
        </span>
        <span className="block truncate text-[10px] text-muted-foreground">{skin.champion}</span>
      </figcaption>
    </figure>
  );
}

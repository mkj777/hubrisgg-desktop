import { useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { REGIONS, type AccountInput, type Region } from "../../../shared/types.ts";

function RegionSelect({ value, onChange }: { value: Region; onChange: (region: Region) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button id="region" type="button" variant="outline" className="w-full justify-between">
          {value.toUpperCase()}
          <ChevronDown className="text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="overflow-hidden p-0">
        <ScrollArea className="h-[min(17rem,var(--radix-dropdown-menu-content-available-height))]">
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next) => onChange(next as Region)}
            className="p-1"
          >
            {REGIONS.map((region) => (
              <DropdownMenuRadioItem key={region} value={region}>
                {region.toUpperCase()}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Field({
  id,
  label,
  optional,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
        {optional && <span className="font-normal text-[#7a7a7a]"> (optional)</span>}
      </label>
      {children}
    </div>
  );
}

export function AccountForm({
  title,
  initial,
  takenUsernames = [],
  onSave,
  onCancel,
}: {
  title: string;
  initial: AccountInput;
  /** Usernames that cannot be added again. */
  takenUsernames?: string[];
  /** `opened` holds the values the form started with. */
  onSave: (input: AccountInput, opened: AccountInput) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [opened] = useState(initial);
  const [input, setInput] = useState(initial);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof AccountInput>(key: K, value: AccountInput[K]) =>
    setInput((current) => ({ ...current, [key]: value }));
  // Login names ignore case. The vault stores them without outer spaces.
  const username = input.username.trim().toLowerCase();
  const taken = takenUsernames.some((other) => other.toLowerCase() === username);

  return (
    <form
      className="flex max-w-md flex-col gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        if (!(await onSave(input, opened))) setSaving(false);
      }}
    >
      <h1 className="text-2xl font-semibold">{title}</h1>
      <Field id="username" label="Username">
        <Input
          id="username"
          autoFocus
          required
          autoComplete="off"
          spellCheck={false}
          value={input.username}
          onChange={(event) => set("username", event.target.value)}
        />
      </Field>
      <Field id="password" label="Password">
        <div className="flex gap-2">
          <Input
            id="password"
            required
            type={showPassword ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={input.password}
            onChange={(event) => set("password", event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((current) => !current)}
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </Button>
        </div>
      </Field>
      <Field id="region" label="Region">
        <RegionSelect value={input.region} onChange={(region) => set("region", region)} />
      </Field>
      <Field id="riotId" label="Riot ID" optional>
        <Input
          id="riotId"
          placeholder="Name#TAG"
          spellCheck={false}
          value={input.riotId}
          onChange={(event) => set("riotId", event.target.value)}
        />
      </Field>
      <Field id="email" label="Email" optional>
        <Input
          id="email"
          type="email"
          autoComplete="off"
          value={input.email}
          onChange={(event) => set("email", event.target.value)}
        />
      </Field>
      <Field id="notes" label="Notes" optional>
        <textarea
          id="notes"
          rows={4}
          value={input.notes}
          onChange={(event) => set("notes", event.target.value)}
          className="w-full resize-y rounded-lg border border-input bg-input/30 px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </Field>
      <div className="flex items-center gap-2">
        <Checkbox
          id="banned"
          checked={input.banned === true}
          onCheckedChange={(checked) => set("banned", checked === true)}
        />
        <label htmlFor="banned" className="text-sm">
          Banned
        </label>
      </div>
      <div className="flex gap-2">
        {/* Disabled also stops saving with the Enter key. */}
        <Button type="submit" disabled={saving || taken}>
          Save
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {taken && !saving && (
        <p role="status" className="text-sm text-destructive">
          This account is already added.
        </p>
      )}
    </form>
  );
}

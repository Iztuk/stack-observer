import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AgentValues = {
  name: string;
  enabled: boolean;
};

type AgentFormProps = {
  initial: AgentValues;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: (values: AgentValues) => void;
  onCancel: () => void;
};

export function AgentForm({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
  onCancel,
}: AgentFormProps) {
  const [name, setName] = useState(initial.name);
  const [enabled, setEnabled] = useState(initial.enabled);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName) onSubmit({ name: trimmedName, enabled });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="agent-name">Name</Label>
          <Input
            id="agent-name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Production server"
            maxLength={120}
            required
            disabled={busy}
            className="max-w-lg"
          />
        </div>
        <div className="flex items-center gap-3">
          <Checkbox
            id="agent-enabled"
            checked={enabled}
            onCheckedChange={(value) => setEnabled(value === true)}
            disabled={busy}
          />
          <Label htmlFor="agent-enabled">Enabled</Label>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? "Saving…" : submitLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

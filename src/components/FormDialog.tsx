import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus } from "lucide-react";

export function FormDialog<T extends Record<string, any>>({
  title,
  trigger,
  fields,
  initial,
  onSubmit,
  open: openProp,
  onOpenChange,
  submitLabel,
}: {
  title: string;
  trigger?: React.ReactNode;
  fields: {
    name: keyof T & string;
    label: string;
    type?: string;
    required?: boolean;
    step?: string;
    options?: { label: string; value: string }[];
  }[];
  initial: T;
  onSubmit: (v: T) => Promise<unknown> | unknown;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  submitLabel?: string;
}) {
  const isControlled = openProp !== undefined;
  const [openInner, setOpenInner] = useState(false);
  const open = isControlled ? openProp! : openInner;
  const setOpen = (o: boolean) => {
    if (!isControlled) setOpenInner(o);
    onOpenChange?.(o);
  };
  const [v, setV] = useState<T>(initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setV(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="size-4" /> Ajouter
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onSubmit(v);
              setOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        >
          {fields.map((f) => (
            <div key={f.name}>
              <Label htmlFor={f.name}>{f.label}</Label>
              {f.type === "select" && f.options ? (
                <Select
                  value={((v[f.name] as any) ?? "") || "__none__"}
                  onValueChange={(val) => setV({ ...v, [f.name]: val === "__none__" ? "" : val })}
                >
                  <SelectTrigger id={f.name}>
                    <SelectValue placeholder="Sélectionner..." />
                  </SelectTrigger>
                  <SelectContent>
                    {f.options.map((o) => (
                      <SelectItem key={o.value || "__none__"} value={o.value || "__none__"}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id={f.name}
                  type={f.type ?? "text"}
                  step={f.step}
                  required={f.required}
                  value={(v[f.name] as any) ?? ""}
                  onChange={(e) =>
                    setV({
                      ...v,
                      [f.name]: f.type === "number" ? Number(e.target.value) : e.target.value,
                    })
                  }
                />
              )}
            </div>
          ))}
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "..." : (submitLabel ?? "Enregistrer")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">{title}</h1>
        {description && <p className="text-muted-foreground mt-1">{description}</p>}
      </div>
      {action}
    </div>
  );
}

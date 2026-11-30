import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignedAvatarImage } from "@/components/SignedImg";
import { Upload, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface PhotoUploaderProps {
  value?: string | null;
  onChange: (url: string | null) => void;
  fallback?: string;
  folder?: string; // e.g. "students" | "teachers"
}

const MAX_SIZE = 2 * 1024 * 1024; // 2 MB
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
const BUCKET = "people-photos";

export function PhotoUploader({
  value,
  onChange,
  fallback = "?",
  folder = "misc",
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File) => {
    if (!ALLOWED.includes(file.type)) {
      toast.error("Format invalide (JPG, PNG ou WebP)");
      return;
    }
    if (file.size > MAX_SIZE) {
      toast.error("Image trop volumineuse (max 2 Mo)");
      return;
    }
    setBusy(true);
    const ext = file.name.split(".").pop() || "jpg";
    let prefix = folder;
    if (folder === "avatars") {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        setBusy(false);
        return toast.error("Vous devez être connecté");
      }
      prefix = `avatars/${u.user.id}`;
    }
    const path = `${prefix}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) {
      setBusy(false);
      return toast.error(error.message);
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    onChange(data.publicUrl);
    setBusy(false);
    toast.success("Photo téléversée");
  };

  const handleRemove = () => {
    onChange(null);
  };

  return (
    <div className="flex items-center gap-3">
      <Avatar className="size-16 border border-border">
        {value && <SignedAvatarImage src={value} alt="photo" />}
        <AvatarFallback>{fallback.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex flex-col gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
            {value ? "Changer" : "Téléverser"}
          </Button>
          {value && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={handleRemove}>
              <Trash2 className="size-3 text-destructive" />
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">JPG, PNG, WebP — max 2 Mo</p>
      </div>
    </div>
  );
}

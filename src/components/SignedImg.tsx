import { AvatarImage } from "@/components/ui/avatar";
import { useSignedPhotoUrl } from "@/lib/photo-url";
import type { ComponentProps } from "react";

type ImgProps = Omit<ComponentProps<"img">, "src"> & { src?: string | null };

/** <img> that resolves people-photos URLs to short-lived signed URLs. */
export function SignedImg({ src, ...rest }: ImgProps) {
  const signed = useSignedPhotoUrl(src);
  if (!signed) return null;
  return <img src={signed} {...rest} />;
}

type AvatarImgProps = Omit<ComponentProps<typeof AvatarImage>, "src"> & {
  src?: string | null;
};

/** Radix AvatarImage that resolves people-photos URLs to signed URLs. */
export function SignedAvatarImage({ src, ...rest }: AvatarImgProps) {
  const signed = useSignedPhotoUrl(src);
  if (!signed) return null;
  return <AvatarImage src={signed} {...rest} />;
}

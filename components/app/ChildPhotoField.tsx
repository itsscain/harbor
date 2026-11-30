"use client";

import { MemberPhotoField } from "@/components/app/MemberPhotoField";

/** A kid's photo avatar — the shared member photo picker (squared, shrunk, location removed). */
export function ChildPhotoField({
  childId,
  name,
  photoUrl,
  color,
}: {
  childId: string;
  name: string;
  photoUrl: string | null;
  color: string;
}) {
  return <MemberPhotoField kind="child" memberId={childId} name={name} photoUrl={photoUrl} color={color} />;
}

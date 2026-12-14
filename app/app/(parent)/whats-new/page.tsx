import { PageHeader } from "@/components/ui/PageHeader";
import { WhatsNew } from "@/components/app/WhatsNew";

export const metadata = { title: "What's new" };

// What's new — the changes a family would notice (lib/whats-new.ts), newest first.
export default function WhatsNewPage() {
  return (
    <>
      <PageHeader title="What's new" subtitle="What changed in Harbor lately." backHref="/app/more" />
      <WhatsNew />
    </>
  );
}

import { PageHeader } from "@/components/ui/PageHeader";
import { HelpGuide } from "@/components/app/help/HelpGuide";

export const metadata = { title: "Guides" };

// Guides — how to do anything in Harbor, in a few steps that name the real buttons. More's
// search lands here with the answer already open (?open=<id>).
export default async function HelpPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  return (
    <>
      <PageHeader title="Guides" subtitle="How to do anything, in a few steps." backHref="/app/more" />
      <HelpGuide open={open ?? null} />
    </>
  );
}

import { notFound } from "next/navigation";
import { PartnerPortalClient } from "@/components/microsite/PartnerPortalClient";
import { getProjectBySlug } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PartnerPortalPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const bundle = await getProjectBySlug(slug);
  if (!bundle) notFound();

  return <PartnerPortalClient project={bundle.project} />;
}

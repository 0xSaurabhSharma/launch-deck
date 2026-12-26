import { notFound } from "next/navigation";
import { MicrositeClient } from "@/components/microsite/MicrositeClient";
import { getChannelPartnerByCode, getProjectBySlug } from "@/lib/db";
import { generateQrDataUrl, getReraQrTarget } from "@/lib/pdf/qr";

export const dynamic = "force-dynamic";

export default async function PublicMicrositePage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cp?: string }>;
}) {
  const { slug } = await props.params;
  const { cp } = await props.searchParams;
  const bundle = await getProjectBySlug(slug);
  if (!bundle) notFound();

  const partner = cp ? await getChannelPartnerByCode(bundle.project.id, cp) : null;
  const data = bundle.project.project_data;
  const reraQrDataUrl = await generateQrDataUrl(
    getReraQrTarget(data.identity.reraWebsite, data.identity.reraNumber),
    data.identity.brandPrimaryHex || "#0F172A"
  );

  const walkthroughVideos = bundle.assets.filter(
    (a) => a.category === "walkthrough_video" && a.public_url
  );

  return (
    <MicrositeClient
      project={bundle.project}
      unitTypes={bundle.unitTypes}
      walkthroughVideos={walkthroughVideos}
      partner={partner}
      reraQrDataUrl={reraQrDataUrl}
    />
  );
}

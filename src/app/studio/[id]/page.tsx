import { notFound } from "next/navigation";
import { ProjectStudioClient } from "@/components/studio/ProjectStudioClient";
import { getProjectBundle } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function StudioProjectPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const bundle = await getProjectBundle(id);

  if (!bundle) {
    notFound();
  }

  return <ProjectStudioClient initialBundle={bundle} />;
}

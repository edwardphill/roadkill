import { ReportDetail } from "./ReportDetail";

export default async function ReportPage({ params, searchParams }: PageProps<"/reports/[id]">) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  return <ReportDetail id={id} justSaved={isNew === "1"} />;
}

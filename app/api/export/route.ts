import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listCandidates } from "@/lib/capture";
import { candidatesToCsv } from "@/lib/csv";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (!user.companyId) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  const csv = candidatesToCsv(await listCandidates(user.companyId));
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${user.companyId}-candidates.csv"`,
    },
  });
}

"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  buildCandidateResumePdf,
  candidatePdfFilename,
  type CandidateResume,
} from "@/lib/candidate-resume-pdf";

export function DownloadCandidatePdfButton({ resume }: { resume: CandidateResume }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function onClick() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const bytes = await buildCandidateResumePdf(resume);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const url = URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = candidatePdfFilename(resume.fullName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError("Could not create the PDF.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onClick}
        disabled={pending}
        aria-busy={pending}
      >
        <Download aria-hidden />
        Download PDF
      </Button>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function DraftBanner() {
  return (
    <p role="note" className="mt-4 rounded-lg border-2 border-dashed border-destructive/50 bg-cabai-soft px-4 py-3 text-sm font-semibold text-destructive">
      DRAF: wajib ditinjau pemilik sebelum rilis. Teks ini belum ditinjau konsultan hukum.
    </p>
  );
}

export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 space-y-4 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">{children}</div>;
}

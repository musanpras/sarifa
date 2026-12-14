"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#fbf7f1", color: "#211a16", padding: 24 }}>
        <main>
          <h1>Sarifa sedang bermasalah</h1>
          <p>Coba muat ulang halaman ini.</p>
          <button onClick={reset} style={{ minHeight: 44, padding: "0 16px" }}>
            Muat ulang
          </button>
        </main>
      </body>
    </html>
  );
}

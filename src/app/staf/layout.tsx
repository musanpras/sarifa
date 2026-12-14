export default function StaffAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <p className="font-display text-3xl font-semibold text-primary">Sarifa</p>
      <p className="text-sm text-muted-foreground">Panel staf, kurir dan admin</p>
      {children}
    </main>
  );
}

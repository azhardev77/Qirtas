export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <main className="mx-auto flex min-h-screen max-w-[500px] flex-col items-center justify-center px-6 py-16 text-center">
        <p
          lang="ar"
          dir="rtl"
          className="mb-6 font-arabic text-2xl leading-relaxed text-gold"
        >
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </p>
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">
          Turn Every Day Into an Act of Ibadah.
        </h1>
        <button
          type="button"
          className="mt-8 inline-flex min-h-[48px] items-center justify-center rounded-full bg-gold px-8 py-3 font-body text-sm font-semibold text-canvas transition-colors hover:bg-goldHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Explore Qirtas
        </button>
      </main>
    </div>
  );
}

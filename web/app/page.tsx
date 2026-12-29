export default function Home() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: "clamp(40px, 9vw, 96px)", fontWeight: 600, letterSpacing: "-0.03em", margin: 0 }}>Landfall</h1>
        <p style={{ fontSize: 18, opacity: 0.75 }}>Where the cloud touches the ground. Opening soon.</p>
      </div>
    </main>
  );
}

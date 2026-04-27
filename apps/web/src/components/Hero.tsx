import logo from "../assets/logo.webp";

export function Hero() {
  return (
    <section className="hero flow" aria-label="Image processing app">
      <img
        className="app-logo"
        src={logo}
        alt="Corgi postal mascot carrying photos in a WebP box"
      />
      <h1>smaller images.</h1>
      <p className="dek">convert images into optimized webp.</p>
    </section>
  );
}

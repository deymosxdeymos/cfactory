import { useState } from "react";
import { acceptedImageExtensions } from "../constants";

export function Header() {
  const [formatsOpen, setFormatsOpen] = useState(false);

  return (
    <header className="topbar" aria-label="Upload options">
      <div className="formats-menu" data-open={formatsOpen ? "true" : "false"}>
        <button
          className="service-label"
          type="button"
          aria-expanded={formatsOpen}
          aria-controls="supported-formats"
          onClick={() => setFormatsOpen((open) => !open)}
        >
          <span aria-hidden="true">+</span>
          supported formats
        </button>
        <div id="supported-formats" className="service-popover" hidden={!formatsOpen}>
          <div className="service-strip cluster" aria-label="Supported image types">
            {acceptedImageExtensions.map((extension) => (
              <span key={extension}>{extension}</span>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

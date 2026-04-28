import thinkingLogo from "../assets/logo-thinking.webp";

export function QueueEmptyState() {
  return (
    <div className="queue-empty-state">
      <img src={thinkingLogo} alt="Corgi mascot thinking" />
      <p>all quiet on the western front.</p>
      <p>drop an image and watch the magic happen.</p>
    </div>
  );
}

import { APP_NAME } from "@/lib/config";
import { CopyButton } from "./copy-button";

/** Two ways to keep the private link. `url` is the full address. */
export function SaveLink({ url, prominent = false }: { url: string; prominent?: boolean }) {
  const text = `My private ${APP_NAME} link. It opens my goal, so keep it to yourself: ${url}`;
  return (
    <div className="grid w-full gap-3 sm:grid-cols-2">
      <a
        className={`btn ${prominent ? "btn-solid" : "btn-quiet"}`} target="_blank" rel="noopener noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
      >
        Send to myself on WhatsApp
      </a>
      <CopyButton text={url} label="Copy private link" />
    </div>
  );
}

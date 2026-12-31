import { CopyButton } from "./copy-button";

export function ShareButtons({ url, text, download }: { url: string; text: string; download: string }) {
  const q = encodeURIComponent;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <a className="btn btn-solid" target="_blank" rel="noopener noreferrer"
        href={`https://x.com/intent/post?text=${q(text)}&url=${q(url)}`}>Share on X</a>
      <a className="btn btn-solid" target="_blank" rel="noopener noreferrer"
        href={`https://wa.me/?text=${q(`${text} ${url}`)}`}>WhatsApp</a>
      <CopyButton text={url} label="Copy link" />
      <a className="btn btn-quiet" href={download} download>Download image</a>
    </div>
  );
}

/**
 * The small web page a shared link opens when Stickerê isn't installed (or the link was opened on a
 * computer): what was shared, an "Open in Stickerê" button that hands over to the app, and the store buttons.
 * Every value from the database is escaped. Colors follow the app's light and dark system colors.
 */
const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const STORE_LINKS = [
  { label: "Get it on Google Play", url: process.env.EXPO_PUBLIC_PLAY_STORE_URL },
  { label: "Download on the App Store", url: process.env.EXPO_PUBLIC_APP_STORE_URL },
].filter((link): link is { label: string; url: string } => Boolean(link.url?.startsWith("https://")));

/** A rendered link page: its status, headers and HTML. */
export type LinkPage = { status: number; headers: Record<string, string>; html: string };

export function linkPage({
  title,
  description,
  appUrl,
  images = [],
  status = 200,
}: {
  title: string;
  description: string;
  /** The app's own link, `stickere://...`. */
  appUrl: string;
  /** Sticker image URLs to show, already absolute paths on this server. */
  images?: string[];
  status?: number;
}): LinkPage {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<title>${escape(title)} · Stickerê</title>
<style>
  :root { color-scheme: light dark; --bg: #F2F2F7; --card: #FFFFFF; --label: #000000; --secondary: rgba(60, 60, 67, 0.6); --tint: #007AFF; }
  @media (prefers-color-scheme: dark) { :root { --bg: #000000; --card: #1C1C1E; --label: #FFFFFF; --secondary: rgba(235, 235, 245, 0.6); --tint: #0A84FF; } }
  body { margin: 0; background: var(--bg); color: var(--label); font: 17px/1.4 -apple-system, system-ui, Roboto, sans-serif; }
  main { max-width: 480px; margin: 0 auto; padding: 32px 16px; }
  h1 { font-size: 28px; margin: 0 0 4px; }
  p { color: var(--secondary); margin: 0 0 24px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; background: var(--card); border-radius: 20px; padding: 16px; margin-bottom: 24px; }
  .grid img { width: 100%; aspect-ratio: 1; object-fit: contain; }
  a.button { display: block; text-align: center; padding: 14px 20px; border-radius: 999px; background: var(--tint); color: #FFFFFF; text-decoration: none; font-weight: 600; margin-bottom: 12px; min-height: 24px; }
  a.button:focus-visible { outline: 3px solid var(--label); outline-offset: 2px; }
  a.store { background: var(--card); color: var(--tint); }
</style>
</head>
<body>
<main>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
${images.length ? `<div class="grid">${images.map((src) => `<img src="${escape(src)}" alt="" loading="lazy">`).join("")}</div>` : ""}
<a class="button" href="${escape(appUrl)}">Open in Stickerê</a>
${STORE_LINKS.map((link) => `<a class="button store" href="${escape(link.url)}">${escape(link.label)}</a>`).join("\n")}
</main>
</body>
</html>`;
  return {
    status,
    html,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "referrer-policy": "no-referrer",
    },
  };
}

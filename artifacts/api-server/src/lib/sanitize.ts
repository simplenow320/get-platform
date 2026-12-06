import xss from "xss";

/**
 * Strip all HTML tags and dangerous characters from user-supplied content.
 * Used before storing plain-text field values (text, url, number, boolean, image).
 */
export function sanitizeContent(input: string | undefined | null): string {
  if (!input) return "";
  return xss(input, {
    whiteList: {},        // no tags allowed
    stripIgnoreTag: true, // strip tags instead of escaping
    stripIgnoreTagBody: ["script", "style"],
  });
}

/**
 * Sanitize rich-text HTML: keep a safe allowlist of formatting tags and strip
 * everything else. Used for `richtext`-type fields so clients can use bold,
 * italic, lists, and hyperlinks without opening XSS vectors.
 *
 * Allowed tags: b, strong, i, em, ul, ol, li, a (href only, safe protocols), br, p
 */
export function sanitizeRichContent(input: string | undefined | null): string {
  if (!input) return "";
  return xss(input, {
    whiteList: {
      b: [],
      strong: [],
      i: [],
      em: [],
      ul: [],
      ol: [],
      li: [],
      a: ["href"],
      br: [],
      p: [],
    },
    stripIgnoreTag: true,
    stripIgnoreTagBody: ["script", "style"],
    onTagAttr(tag, name, value) {
      if (tag === "a" && name === "href") {
        const trimmed = (value || "").trim().toLowerCase();
        if (trimmed.startsWith("javascript:") || trimmed.startsWith("vbscript:") || trimmed.startsWith("data:")) {
          return "";
        }
      }
      return undefined;
    },
  });
}

/**
 * Link and image values end up in `href` / `src` / `background-image` on the
 * builder's live site (see the embed script). Stripping tags is not enough:
 * `javascript:alert(1)` has no tags. Only allow web URLs, mail/phone links,
 * and same-site relative paths. Anything else is stored as "".
 */
const SAFE_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const SAFE_IMAGE_PROTOCOLS = new Set(["http:", "https:"]);

export function sanitizeUrl(input: string | undefined | null, kind: "link" | "image" = "link"): string {
  const cleaned = sanitizeContent(input).trim();
  if (!cleaned) return "";
  // Control characters and whitespace inside a scheme are a classic bypass
  // ("java\tscript:"), so reject them outright.
  if (/[\u0000-\u001f\u007f]/.test(cleaned)) return "";
  // Relative URLs: "/path", "./x", "../x", "#anchor", "?q=1". Not "//host".
  if (/^(\/(?!\/)|\.{1,2}\/|#|\?)/.test(cleaned)) return cleaned;
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    // Bare host like "example.com/page": treat as https.
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(cleaned)) return `https://${cleaned}`;
    return "";
  }
  const allowed = kind === "image" ? SAFE_IMAGE_PROTOCOLS : SAFE_LINK_PROTOCOLS;
  return allowed.has(parsed.protocol) ? cleaned : "";
}

/** One place that picks the right sanitizer for a content field type. */
export function sanitizeForFieldType(value: string, type: string): string {
  if (type === "richtext") return sanitizeRichContent(value);
  if (type === "url") return sanitizeUrl(value, "link");
  if (type === "image") return sanitizeUrl(value, "image");
  return sanitizeContent(value);
}

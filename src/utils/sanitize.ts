/**
 * Security utilities for sanitizing third-party Modrinth HTML/Markdown output
 * and validating external URLs before rendering or navigation.
 */

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim(), 'https://modrinth.com');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'blockquote', 'pre', 'code',
  'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'del',
  'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'details', 'summary', 'div', 'span',
]);

const STRIP_WITH_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'input',
  'button', 'textarea', 'select', 'svg', 'math', 'template', 'noscript',
]);

/**
 * Parses HTML via native browser DOMParser and strips executable nodes,
 * inline event handlers (on*), and unsafe URI schemes (javascript:, data:, etc.).
 */
export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';
  if (typeof DOMParser === 'undefined') {
    return dirtyHtml.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(dirtyHtml, 'text/html');

  const cleanNode = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();

        if (STRIP_WITH_CONTENT.has(tag)) {
          el.remove();
          continue;
        }

        if (!ALLOWED_TAGS.has(tag)) {
          // Replace unknown wrapper tags cleanly with their sanitized children
          cleanNode(el);
          const frag = doc.createDocumentFragment();
          while (el.firstChild) frag.appendChild(el.firstChild);
          el.replaceWith(frag);
          continue;
        }

        // Clean all attributes strictly
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || name === 'style' || name === 'srcdoc') {
            el.removeAttribute(attr.name);
            continue;
          }

          if (tag === 'a') {
            if (name === 'href') {
              if (!isSafeHttpUrl(attr.value)) {
                el.removeAttribute('href');
              }
            } else if (name !== 'title' && name !== 'target' && name !== 'rel') {
              el.removeAttribute(attr.name);
            }
          } else if (tag === 'img') {
            if (name === 'src') {
              if (!isSafeHttpUrl(attr.value)) {
                el.remove();
                break;
              }
            } else if (name !== 'alt' && name !== 'title' && name !== 'width' && name !== 'height') {
              el.removeAttribute(attr.name);
            }
          } else if (tag === 'th' || tag === 'td') {
            if (name !== 'align' && name !== 'colspan' && name !== 'rowspan') {
              el.removeAttribute(attr.name);
            }
          } else {
            el.removeAttribute(attr.name);
          }
        }

        if (tag === 'a' && el.hasAttribute('href')) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
        if (tag === 'img') {
          el.setAttribute('loading', 'lazy');
          el.setAttribute('decoding', 'async');
        }

        cleanNode(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

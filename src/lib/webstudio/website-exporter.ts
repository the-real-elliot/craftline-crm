import {
  WEBSTUDIO_BREAKPOINTS,
  type BreakpointId,
  type NodeStyleMap,
  type WebStudioAsset,
  type WebStudioNode,
  type WebStudioPage,
} from '../types/webstudio.ts';
import { WEBSTUDIO_ICONS } from './catalog-elements.ts';
import { getAssetBlob } from './blob-store.ts';
import type { WebStudioSnapshot } from './history-manager.ts';
import { computeAutoCanvasHeight, serializeSnapshot } from './project-serializer.ts';
import { buildZipArchive, type ZipInputFile } from './zip-writer.ts';

export interface ExportedFileEntry {
  path: string;
  mimeType: string;
  content: string | Uint8Array;
}

export interface ExportedWebsiteBundle {
  files: ExportedFileEntry[];
  htmlFiles: { pageId: string; fileName: string; title: string; html: string }[];
  css: string;
  js: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPageFileName(page: WebStudioPage): string {
  if (page.isHome || page.slug === '/') return 'index.html';
  const safe = page.slug.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9-_]/gi, '-');
  return `${safe || page.id}.html`;
}

function resolvePageHref(
  href: string | undefined,
  targetPageId: string | undefined,
  pages: WebStudioPage[]
): string {
  if (targetPageId) {
    const page = pages.find((p) => p.id === targetPageId);
    if (page) return getPageFileName(page);
  }
  return href || '#';
}

function styleMapToCssDecls(styles: Partial<NodeStyleMap>, isRootCanvasChild = false): string[] {
  const decls: string[] = [];

  if (styles.hidden) {
    decls.push('display: none');
    return decls;
  }

  const posMode = styles.positionMode ?? (isRootCanvasChild ? 'absolute' : 'relative');
  if (posMode === 'absolute') {
    decls.push('position: absolute');
    if (typeof styles.x === 'number') decls.push(`left: ${styles.x}px`);
    if (typeof styles.y === 'number') decls.push(`top: ${styles.y}px`);
  } else {
    decls.push('position: relative');
    decls.push('left: auto');
    decls.push('top: auto');
  }

  if (styles.width) decls.push(`width: ${styles.width}`);
  if (styles.height) decls.push(`height: ${styles.height}`);
  if (styles.minWidth) decls.push(`min-width: ${styles.minWidth}`);
  if (styles.maxWidth) decls.push(`max-width: ${styles.maxWidth}`);
  if (styles.minHeight) decls.push(`min-height: ${styles.minHeight}`);
  if (styles.maxHeight) decls.push(`max-height: ${styles.maxHeight}`);

  if (typeof styles.zIndex === 'number') decls.push(`z-index: ${styles.zIndex}`);

  if (styles.display) decls.push(`display: ${styles.display}`);
  else if (styles.layoutMode === 'flex') decls.push('display: flex');
  else if (styles.layoutMode === 'grid') decls.push('display: grid');

  if (styles.flexDirection) decls.push(`flex-direction: ${styles.flexDirection}`);
  if (styles.flexWrap) decls.push(`flex-wrap: ${styles.flexWrap}`);
  if (styles.justifyContent) decls.push(`justify-content: ${styles.justifyContent}`);
  if (styles.alignItems) decls.push(`align-items: ${styles.alignItems}`);
  if (typeof styles.gridColumns === 'number') {
    decls.push(`grid-template-columns: repeat(${Math.max(1, styles.gridColumns)}, minmax(0, 1fr))`);
  }
  if (typeof styles.gap === 'number') decls.push(`gap: ${styles.gap}px`);

  if (typeof styles.paddingTop === 'number') decls.push(`padding-top: ${styles.paddingTop}px`);
  if (typeof styles.paddingRight === 'number') decls.push(`padding-right: ${styles.paddingRight}px`);
  if (typeof styles.paddingBottom === 'number') decls.push(`padding-bottom: ${styles.paddingBottom}px`);
  if (typeof styles.paddingLeft === 'number') decls.push(`padding-left: ${styles.paddingLeft}px`);

  if (typeof styles.marginTop === 'number') decls.push(`margin-top: ${styles.marginTop}px`);
  if (typeof styles.marginRight === 'number') decls.push(`margin-right: ${styles.marginRight}px`);
  if (typeof styles.marginBottom === 'number') decls.push(`margin-bottom: ${styles.marginBottom}px`);
  if (typeof styles.marginLeft === 'number') decls.push(`margin-left: ${styles.marginLeft}px`);

  if (styles.fontFamily) decls.push(`font-family: ${styles.fontFamily}`);
  if (typeof styles.fontSize === 'number') decls.push(`font-size: ${styles.fontSize}px`);
  if (styles.fontWeight) decls.push(`font-weight: ${styles.fontWeight}`);
  if (typeof styles.lineHeight === 'number') decls.push(`line-height: ${styles.lineHeight}`);
  if (typeof styles.letterSpacing === 'number') decls.push(`letter-spacing: ${styles.letterSpacing}em`);
  if (styles.textAlign) decls.push(`text-align: ${styles.textAlign}`);
  if (styles.color) decls.push(`color: ${styles.color}`);
  if (styles.textDecoration) decls.push(`text-decoration: ${styles.textDecoration}`);
  if (styles.textTransform) decls.push(`text-transform: ${styles.textTransform}`);
  if (styles.textShadow) decls.push(`text-shadow: ${styles.textShadow}`);
  if (styles.textBackground) decls.push(`background-color: ${styles.textBackground}`);

  if (styles.backgroundGradient) decls.push(`background-image: ${styles.backgroundGradient}`);
  else if (styles.backgroundColor) decls.push(`background-color: ${styles.backgroundColor}`);

  if (typeof styles.opacity === 'number') decls.push(`opacity: ${styles.opacity}`);
  if (typeof styles.borderWidth === 'number') decls.push(`border-width: ${styles.borderWidth}px`);
  if (styles.borderStyle) decls.push(`border-style: ${styles.borderStyle}`);
  if (styles.borderColor) decls.push(`border-color: ${styles.borderColor}`);
  if (typeof styles.borderRadius === 'number') decls.push(`border-radius: ${styles.borderRadius}px`);
  if (styles.boxShadow) decls.push(`box-shadow: ${styles.boxShadow}`);
  if (styles.overflow) decls.push(`overflow: ${styles.overflow}`);

  const filters: string[] = [];
  if (typeof styles.blur === 'number' && styles.blur > 0) filters.push(`blur(${styles.blur}px)`);
  if (typeof styles.brightness === 'number' && styles.brightness !== 100)
    filters.push(`brightness(${styles.brightness}%)`);
  if (typeof styles.contrast === 'number' && styles.contrast !== 100)
    filters.push(`contrast(${styles.contrast}%)`);
  if (typeof styles.saturate === 'number' && styles.saturate !== 100)
    filters.push(`saturate(${styles.saturate}%)`);
  if (filters.length > 0) decls.push(`filter: ${filters.join(' ')}`);

  if (typeof styles.rotation === 'number' && styles.rotation !== 0) {
    decls.push(`transform: rotate(${styles.rotation}deg)`);
  }

  if (typeof styles.transitionMs === 'number') {
    decls.push(`transition: all ${styles.transitionMs}ms ease`);
  }

  return decls;
}

function renderNodeHtml(
  node: WebStudioNode,
  pages: WebStudioPage[],
  resolveMediaSrc: (raw: string | undefined, preferredName: string) => string
): string {
  if (!node.visible) return '';

  const anim = node.animation;
  const animCssVars =
    anim && anim.type !== 'none'
      ? `--ws-dur:${anim.durationMs}ms;--ws-delay:${anim.delayMs}ms;--ws-ease:${anim.easing};`
      : '';
  const animDataAttrs =
    anim && anim.type !== 'none'
      ? ` data-ws-anim="${escapeHtml(anim.type)}" data-ws-trigger="${escapeHtml(anim.trigger)}"`
      : '';
  const styleAttr = (extra = '') => {
    const combined = `${extra}${animCssVars}`;
    return combined ? ` style="${combined}"` : '';
  };
  const animAttrs = `${animDataAttrs}${styleAttr()}`;

  const clickIx = node.interactions?.find((i) => i.trigger === 'click');
  const ixAttrs =
    clickIx && clickIx.action !== 'none'
      ? ` data-ws-action="${escapeHtml(clickIx.action)}"${
          clickIx.targetPageId
            ? ` data-ws-target-href="${escapeHtml(resolvePageHref(undefined, clickIx.targetPageId, pages))}"`
            : ''
        }${clickIx.externalUrl ? ` data-ws-target-href="${escapeHtml(clickIx.externalUrl)}"` : ''}${
          clickIx.openInNewTab ? ' data-ws-new-tab="true"' : ''
        }${clickIx.targetNodeId ? ` data-ws-target-node="${escapeHtml(clickIx.targetNodeId)}"` : ''}`
      : '';

  const cls = `ws-node ws-node-${node.id} ws-type-${node.type}`;
  const childrenHtml = node.children
    .map((c) => renderNodeHtml(c, pages, resolveMediaSrc))
    .join('\n');

  switch (node.type) {
    case 'heading': {
      const tag = node.props.headingLevel ?? 'h2';
      return `<${tag} id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}${ixAttrs}>${escapeHtml(node.props.text ?? '')}</${tag}>`;
    }

    case 'paragraph':
      return `<p id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}${ixAttrs}>${escapeHtml(node.props.text ?? '')}</p>`;

    case 'richtext':
      return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}${ixAttrs}>${node.props.html ?? escapeHtml(node.props.text ?? '')}</div>`;

    case 'image': {
      const src = resolveMediaSrc(node.props.src, `${node.name || node.id}.png`);
      const objFit = node.styles.objectFit ?? 'cover';
      const objPos = node.styles.objectPosition ?? 'center center';
      const scale = node.styles.imageScale && node.styles.imageScale !== 1 ? `transform:scale(${node.styles.imageScale});` : '';
      return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}${ixAttrs}><img src="${escapeHtml(src)}" alt="${escapeHtml(node.props.alt ?? node.name)}" style="width:100%;height:100%;display:block;object-fit:${objFit};object-position:${objPos};${scale}" loading="lazy" /></div>`;
    }

    case 'video': {
      const rawSrc = node.props.src ?? '';
      const isYoutube = /youtube\.com\/embed|youtu\.be|vimeo\.com/i.test(rawSrc);
      if (isYoutube) {
        return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}><iframe src="${escapeHtml(rawSrc)}" title="${escapeHtml(node.props.alt ?? node.name)}" style="width:100%;height:100%;border:0;" allowfullscreen loading="lazy"></iframe></div>`;
      }
      const src = resolveMediaSrc(rawSrc, `${node.id}.mp4`);
      const attrs = [
        node.props.controls !== false ? 'controls' : '',
        node.props.autoplay ? 'autoplay' : '',
        node.props.muted ? 'muted' : '',
        node.props.loop ? 'loop' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}><video src="${escapeHtml(src)}" ${attrs} style="width:100%;height:100%;object-fit:cover;"></video></div>`;
    }

    case 'button': {
      const ixHref =
        clickIx?.action === 'navigate_page' && clickIx.targetPageId
          ? resolvePageHref(undefined, clickIx.targetPageId, pages)
          : clickIx?.action === 'external_url' && clickIx.externalUrl
            ? clickIx.externalUrl
            : undefined;
      const href = node.props.targetPageId
        ? resolvePageHref(node.props.href, node.props.targetPageId, pages)
        : ixHref ?? resolvePageHref(node.props.href, node.props.targetPageId, pages);
      if (href && href !== '#') {
        const target = node.props.openInNewTab ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a id="${escapeHtml(node.id)}" href="${escapeHtml(href)}"${target} class="${cls}"${styleAttr('text-decoration:none;cursor:pointer;')}${animDataAttrs}${ixAttrs}>${escapeHtml(node.props.text ?? 'Button')}</a>`;
      }
      return `<button type="button" id="${escapeHtml(node.id)}" class="${cls}"${styleAttr('cursor:pointer;')}${animDataAttrs}${ixAttrs}>${escapeHtml(node.props.text ?? 'Button')}</button>`;
    }

    case 'link': {
      const href = resolvePageHref(node.props.href, node.props.targetPageId, pages);
      const target = node.props.openInNewTab ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a id="${escapeHtml(node.id)}" href="${escapeHtml(href)}"${target} class="${cls}"${animAttrs}${ixAttrs}>${escapeHtml(node.props.text ?? 'Link')}</a>`;
    }

    case 'icon': {
      const icon = WEBSTUDIO_ICONS[node.props.iconName ?? 'sparkles'] ?? WEBSTUDIO_ICONS.sparkles;
      const paths = icon.paths.map((d) => `<path d="${d}"/>`).join('');
      return `<div id="${escapeHtml(node.id)}" class="${cls}" aria-label="${escapeHtml(node.props.alt ?? icon.label)}"${animAttrs}${ixAttrs}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></div>`;
    }

    case 'svg':
      return `<div id="${escapeHtml(node.id)}" class="${cls}" role="img" aria-label="${escapeHtml(node.props.alt ?? node.name)}"${animAttrs}>${node.props.svgMarkup ?? ''}</div>`;

    case 'rectangle':
    case 'circle':
    case 'line':
    case 'divider':
      return `<div id="${escapeHtml(node.id)}" class="${cls}" aria-hidden="true"${animAttrs}></div>`;

    case 'navigation': {
      const items = (node.props.navItems ?? [])
        .map(
          (item) =>
            `<a href="${escapeHtml(resolvePageHref(item.href, item.targetPageId, pages))}" class="ws-nav-link">${escapeHtml(item.label)}</a>`
        )
        .join('');
      return `<nav id="${escapeHtml(node.id)}" class="${cls}" aria-label="${escapeHtml(node.name)}"${animAttrs}>${items}</nav>`;
    }

    case 'header': {
      const links = (node.props.navItems ?? [])
        .map(
          (item) =>
            `<a href="${escapeHtml(resolvePageHref(item.href, item.targetPageId, pages))}" class="ws-nav-link">${escapeHtml(item.label)}</a>`
        )
        .join('');
      const ctaHref = resolvePageHref(node.props.href, node.props.targetPageId, pages);
      return `<header id="${escapeHtml(node.id)}" class="${cls} ws-site-header"${animAttrs}>
        <a href="index.html" class="ws-brand">${escapeHtml(node.props.brandTitle ?? 'Craftline')}</a>
        <button type="button" class="ws-menu-toggle" aria-label="Toggle navigation">&#9776;</button>
        <nav class="ws-header-nav">${links}</nav>
        ${node.props.text ? `<a href="${escapeHtml(ctaHref)}" class="ws-header-cta">${escapeHtml(node.props.text)}</a>` : ''}
      </header>`;
    }

    case 'footer': {
      const links = (node.props.navItems ?? [])
        .map(
          (item) =>
            `<a href="${escapeHtml(resolvePageHref(item.href, item.targetPageId, pages))}" class="ws-footer-link">${escapeHtml(item.label)}</a>`
        )
        .join('');
      return `<footer id="${escapeHtml(node.id)}" class="${cls} ws-site-footer"${animAttrs}>
        <div class="ws-footer-inner">
          <div><strong class="ws-footer-brand">${escapeHtml(node.props.brandTitle ?? 'Craftline')}</strong><p class="ws-footer-copy">${escapeHtml(node.props.text ?? '')}</p></div>
          <nav class="ws-footer-links">${links}</nav>
        </div>
      </footer>`;
    }

    case 'form':
      return `<form id="${escapeHtml(node.id)}" class="${cls} ws-form" data-ws-success="${escapeHtml(node.props.successMessage ?? 'Submitted!')}"${animAttrs}>
        ${childrenHtml}
        <button type="submit" class="ws-form-submit">${escapeHtml(node.props.submitLabel ?? 'Submit')}</button>
        <div class="ws-form-feedback" aria-live="polite"></div>
      </form>`;

    case 'input': {
      const inputId = `${node.id}-inp`;
      return `<div id="${escapeHtml(node.id)}" class="${cls} ws-field">
        ${node.props.label ? `<label for="${escapeHtml(inputId)}" class="ws-label">${escapeHtml(node.props.label)}</label>` : ''}
        <input id="${escapeHtml(inputId)}" name="${escapeHtml(node.props.inputName ?? node.id)}" type="${escapeHtml(node.props.inputType ?? 'text')}" placeholder="${escapeHtml(node.props.placeholder ?? '')}" ${node.props.required ? 'required' : ''} class="ws-input" />
      </div>`;
    }

    case 'textarea': {
      const inputId = `${node.id}-txt`;
      return `<div id="${escapeHtml(node.id)}" class="${cls} ws-field">
        ${node.props.label ? `<label for="${escapeHtml(inputId)}" class="ws-label">${escapeHtml(node.props.label)}</label>` : ''}
        <textarea id="${escapeHtml(inputId)}" name="${escapeHtml(node.props.inputName ?? node.id)}" placeholder="${escapeHtml(node.props.placeholder ?? '')}" rows="4" ${node.props.required ? 'required' : ''} class="ws-textarea"></textarea>
      </div>`;
    }

    case 'checkbox': {
      const inputId = `${node.id}-chk`;
      return `<label id="${escapeHtml(node.id)}" for="${escapeHtml(inputId)}" class="${cls} ws-checkbox-label">
        <input id="${escapeHtml(inputId)}" name="${escapeHtml(node.props.inputName ?? node.id)}" type="checkbox" ${node.props.checked ? 'checked' : ''} />
        <span>${escapeHtml(node.props.label ?? 'Accept')}</span>
      </label>`;
    }

    case 'dropdown': {
      const inputId = `${node.id}-sel`;
      const opts = (node.props.options ?? ['Option 1', 'Option 2'])
        .map((o) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`)
        .join('');
      return `<div id="${escapeHtml(node.id)}" class="${cls} ws-field">
        ${node.props.label ? `<label for="${escapeHtml(inputId)}" class="ws-label">${escapeHtml(node.props.label)}</label>` : ''}
        <select id="${escapeHtml(inputId)}" name="${escapeHtml(node.props.inputName ?? node.id)}" class="ws-input">${opts}</select>
      </div>`;
    }

    case 'gallery': {
      const cols = node.styles.gridColumns ?? 3;
      const items = (node.props.galleryItems ?? [])
        .map((g, idx) => {
          const src = resolveMediaSrc(g.src, `${node.id}-${idx + 1}.png`);
          return `<figure class="ws-gallery-item"><img src="${escapeHtml(src)}" alt="${escapeHtml(g.alt)}" loading="lazy" />${g.caption ? `<figcaption>${escapeHtml(g.caption)}</figcaption>` : ''}</figure>`;
        })
        .join('');
      return `<div id="${escapeHtml(node.id)}" class="${cls} ws-gallery"${styleAttr(`display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${node.styles.gap ?? 16}px;`)}${animDataAttrs}>${items}</div>`;
    }

    case 'social': {
      const items = (node.props.socialLinks ?? [])
        .map(
          (s) =>
            `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="ws-social-pill">${escapeHtml(s.network)}</a>`
        )
        .join('');
      return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}>${items}</div>`;
    }

    case 'embed':
      return `<div id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}>${node.props.embedHtml ?? ''}</div>`;

    case 'container':
    case 'flex':
    case 'grid':
    case 'card':
    case 'group':
    default:
      return `<section id="${escapeHtml(node.id)}" class="${cls}"${animAttrs}${ixAttrs}>${childrenHtml}</section>`;
  }
}

function collectNodeCssRules(
  nodes: WebStudioNode[],
  rulesByBp: Record<BreakpointId, string[]>,
  hoverRules: string[],
  isRoot = true
): void {
  for (const node of nodes) {
    const baseDecls = styleMapToCssDecls(node.styles, isRoot);
    if (baseDecls.length > 0) {
      rulesByBp.desktop.push(`.ws-node-${node.id} { ${baseDecls.join('; ')}; }`);
    }

    if (
      node.styles.hoverBackgroundColor ||
      node.styles.hoverColor ||
      node.styles.hoverScale ||
      node.styles.hoverShadow
    ) {
      const hDecls: string[] = [];
      if (node.styles.hoverBackgroundColor) hDecls.push(`background-color: ${node.styles.hoverBackgroundColor}`);
      if (node.styles.hoverColor) hDecls.push(`color: ${node.styles.hoverColor}`);
      if (node.styles.hoverScale) hDecls.push(`transform: scale(${node.styles.hoverScale})`);
      if (node.styles.hoverShadow) hDecls.push(`box-shadow: ${node.styles.hoverShadow}`);
      hoverRules.push(`.ws-node-${node.id}:hover { ${hDecls.join('; ')}; }`);
    }

    if (typeof node.styles.activeScale === 'number') {
      hoverRules.push(`.ws-node-${node.id}:active { transform: scale(${node.styles.activeScale}); }`);
    }

    if (node.responsive) {
      for (const bp of ['laptop', 'tablet', 'mobile_landscape', 'mobile_portrait'] as const) {
        const patch = node.responsive[bp];
        if (patch && Object.keys(patch).length > 0) {
          const decls = styleMapToCssDecls(patch, false);
          if (decls.length > 0) {
            rulesByBp[bp].push(`.ws-node-${node.id} { ${decls.join('; ')}; }`);
          }
        }
      }
    }

    if (node.children.length > 0) {
      collectNodeCssRules(node.children, rulesByBp, hoverRules, false);
    }
  }
}

export function buildWebsiteCss(
  snapshot: WebStudioSnapshot,
  resolveFontUrl?: (url: string) => string
): string {
  const fontFaceRules = snapshot.designSystem.customFonts
    .filter((f) => f.sourceUrl && (f.format === 'woff2' || f.format === 'ttf'))
    .map((f) => {
      const url = resolveFontUrl ? resolveFontUrl(f.sourceUrl) : f.sourceUrl;
      return `@font-face { font-family: '${f.family.replace(/'/g, '')}'; src: url('${url}'); font-display: swap; }`;
    })
    .join('\n');

  const cssVars = snapshot.designSystem.colors
    .map((c) => `  --ws-${c.id}: ${c.value};`)
    .join('\n');

  const baseCss = `/* Craftline WebStudio Generated Stylesheet */
${fontFaceRules}
:root {
${cssVars}
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; font-family: Inter, system-ui, -apple-system, sans-serif; color: #050315; overflow-x: hidden; }
.ws-page-shell { width: 100%; min-height: 100vh; }
.ws-canvas-stage { position: relative; width: 100%; max-width: 1280px; margin: 0 auto; }
.ws-site-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.ws-brand { font-weight: 700; font-size: 18px; text-decoration: none; color: inherit; }
.ws-header-nav { display: flex; align-items: center; gap: 22px; }
.ws-nav-link { text-decoration: none; color: inherit; font-weight: 500; font-size: 14px; transition: opacity 150ms; }
.ws-nav-link:hover { opacity: 0.72; }
.ws-header-cta { display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 18px; border-radius: 8px; background: #433bff; color: #fff; text-decoration: none; font-size: 14px; font-weight: 600; }
.ws-menu-toggle { display: none; background: transparent; border: 1px solid rgba(148,163,184,0.35); border-radius: 8px; padding: 6px 10px; color: inherit; cursor: pointer; font-size: 16px; }
.ws-site-footer .ws-footer-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 24px; width: 100%; }
.ws-footer-brand { font-size: 18px; display: block; margin-bottom: 6px; }
.ws-footer-copy { margin: 0; font-size: 14px; opacity: 0.78; max-width: 420px; }
.ws-footer-links { display: flex; flex-wrap: wrap; gap: 18px; }
.ws-footer-link { color: inherit; text-decoration: none; font-size: 14px; opacity: 0.85; }
.ws-footer-link:hover { opacity: 1; text-decoration: underline; }
.ws-field { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.ws-label { font-size: 13px; font-weight: 600; color: #1e293b; }
.ws-input, .ws-textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; font: inherit; background: #fff; color: #0f172a; }
.ws-checkbox-label { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
.ws-form-submit { height: 42px; padding: 0 20px; border: 0; border-radius: 10px; background: #433bff; color: #fff; font-weight: 600; cursor: pointer; }
.ws-form-feedback { font-size: 13px; color: #16a36a; font-weight: 500; min-height: 18px; }
.ws-gallery-item { margin: 0; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; background: #fff; }
.ws-gallery-item img { width: 100%; height: 190px; object-fit: cover; display: block; }
.ws-gallery-item figcaption { padding: 10px 12px; font-size: 13px; color: #475569; }
.ws-social-pill { padding: 6px 12px; border-radius: 999px; border: 1px solid #cbd5e1; text-decoration: none; color: inherit; font-size: 12px; font-weight: 600; text-transform: capitalize; }
@keyframes wsFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes wsSlideUp { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
@keyframes wsSlideDown { from { opacity: 0; transform: translateY(-24px); } to { opacity: 1; transform: translateY(0); } }
@keyframes wsSlideLeft { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: translateX(0); } }
@keyframes wsSlideRight { from { opacity: 0; transform: translateX(-28px); } to { opacity: 1; transform: translateX(0); } }
@keyframes wsZoomIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
[data-ws-anim] { animation-duration: var(--ws-dur, 600ms); animation-delay: var(--ws-delay, 0ms); animation-timing-function: var(--ws-ease, ease-out); animation-fill-mode: both; }
[data-ws-anim].ws-anim-pending { opacity: 0; }
[data-ws-anim="fade-in"].ws-anim-active { animation-name: wsFadeIn; }
[data-ws-anim="slide-up"].ws-anim-active { animation-name: wsSlideUp; }
[data-ws-anim="slide-down"].ws-anim-active { animation-name: wsSlideDown; }
[data-ws-anim="slide-left"].ws-anim-active { animation-name: wsSlideLeft; }
[data-ws-anim="slide-right"].ws-anim-active { animation-name: wsSlideRight; }
[data-ws-anim="zoom-in"].ws-anim-active { animation-name: wsZoomIn; }
`;

  const rulesByBp: Record<BreakpointId, string[]> = {
    desktop: [],
    laptop: [],
    tablet: [],
    mobile_landscape: [],
    mobile_portrait: [],
  };
  const hoverRules: string[] = [];

  for (const page of snapshot.pages) {
    const height = computeAutoCanvasHeight(page);
    rulesByBp.desktop.push(
      `.ws-page-${page.id} { background-color: ${page.backgroundColor || '#ffffff'}; min-height: ${height}px; }`
    );
    collectNodeCssRules(page.nodes, rulesByBp, hoverRules, true);
  }

  const bpBlocks = WEBSTUDIO_BREAKPOINTS.filter((b) => b.maxMediaWidth !== null)
    .map((bp) => {
      const extraResponsive =
        bp.id === 'mobile_landscape'
          ? `.ws-menu-toggle { display: inline-flex; } .ws-header-nav { display: none; position: absolute; top: 100%; left: 0; right: 0; flex-direction: column; padding: 16px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; z-index: 50; } .ws-site-header.ws-menu-open .ws-header-nav { display: flex; } .ws-canvas-stage { max-width: ${bp.width}px; }`
          : `.ws-canvas-stage { max-width: ${bp.width}px; }`;
      const rules = rulesByBp[bp.id].join('\n  ');
      return `@media (max-width: ${bp.maxMediaWidth}px) {\n  ${extraResponsive}\n  ${rules}\n}`;
    })
    .join('\n\n');

  return `${baseCss}\n${rulesByBp.desktop.join('\n')}\n${hoverRules.join('\n')}\n\n${bpBlocks}\n`;
}

export const WEBSITE_RUNTIME_JS = `/* Craftline WebStudio Generated Runtime */
document.addEventListener('DOMContentLoaded', function () {
  // Mobile navigation toggles
  document.querySelectorAll('.ws-menu-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var header = btn.closest('.ws-site-header');
      if (header) header.classList.toggle('ws-menu-open');
    });
  });

  // Load & scroll-triggered animations
  var animEls = document.querySelectorAll('[data-ws-anim]');
  var observer = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.remove('ws-anim-pending');
        entry.target.classList.add('ws-anim-active');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 }) : null;

  animEls.forEach(function (el) {
    var trigger = el.getAttribute('data-ws-trigger') || 'on-load';
    var anim = el.getAttribute('data-ws-anim');
    if (anim === 'parallax') {
      window.addEventListener('scroll', function () {
        var rect = el.getBoundingClientRect();
        var shift = (rect.top - window.innerHeight * 0.5) * -0.06;
        el.style.transform = 'translateY(' + shift.toFixed(1) + 'px)';
      }, { passive: true });
      return;
    }
    if (trigger === 'on-load') {
      el.classList.add('ws-anim-active');
    } else if (trigger === 'on-scroll' && observer) {
      el.classList.add('ws-anim-pending');
      observer.observe(el);
    } else if (trigger === 'on-hover') {
      el.addEventListener('mouseenter', function () { el.classList.add('ws-anim-active'); });
    } else if (trigger === 'on-click') {
      el.addEventListener('click', function () { el.classList.add('ws-anim-active'); });
    }
  });

  // Click interactions
  document.querySelectorAll('[data-ws-action]').forEach(function (el) {
    el.addEventListener('click', function (ev) {
      var action = el.getAttribute('data-ws-action');
      if (action === 'navigate_page' || action === 'external_url') {
        var href = el.getAttribute('data-ws-target-href');
        if (!href) return;
        ev.preventDefault();
        if (el.getAttribute('data-ws-new-tab') === 'true') {
          window.open(href, '_blank', 'noopener,noreferrer');
        } else {
          window.location.href = href;
        }
      } else if (action === 'scroll_to_node') {
        ev.preventDefault();
        var targetId = el.getAttribute('data-ws-target-node');
        var node = targetId ? document.getElementById(targetId) : null;
        if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (action === 'toggle_visibility') {
        ev.preventDefault();
        var tId = el.getAttribute('data-ws-target-node');
        var target = tId ? document.getElementById(tId) : null;
        if (target) target.style.display = target.style.display === 'none' ? '' : 'none';
      }
    });
  });

  // Form feedback handler
  document.querySelectorAll('.ws-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fb = form.querySelector('.ws-form-feedback');
      if (fb) fb.textContent = form.getAttribute('data-ws-success') || 'Thank you! Submission received.';
      form.reset();
    });
  });
});
`;

function buildPageDocumentHtml(params: {
  page: WebStudioPage;
  snapshot: WebStudioSnapshot;
  inlineCss?: string;
  inlineJs?: string;
  resolveMediaSrc: (raw: string | undefined, preferredName: string) => string;
}): string {
  const { page, snapshot, inlineCss, inlineJs, resolveMediaSrc } = params;
  const googleFontsLinks = snapshot.designSystem.customFonts
    .filter((f) => f.format === 'google_css' && f.sourceUrl)
    .map((f) => `<link rel="stylesheet" href="${escapeHtml(f.sourceUrl)}" />`)
    .join('\n  ');

  const faviconLink = snapshot.globalSettings.faviconUrl
    ? `<link rel="icon" href="${escapeHtml(resolveMediaSrc(snapshot.globalSettings.faviconUrl, 'favicon.png'))}" />`
    : '';

  const ogMeta = page.seo.ogImage
    ? `<meta property="og:image" content="${escapeHtml(resolveMediaSrc(page.seo.ogImage, `og-${page.id}.png`))}" />`
    : '';

  const bodyNodesHtml = page.nodes
    .map((n) => renderNodeHtml(n, snapshot.pages, resolveMediaSrc))
    .join('\n      ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(page.seo.title || page.name)}</title>
  <meta name="description" content="${escapeHtml(page.seo.description || '')}" />
  ${page.seo.noIndex ? '<meta name="robots" content="noindex, nofollow" />' : ''}
  ${ogMeta}
  ${faviconLink}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  ${googleFontsLinks}
  ${inlineCss ? `<style>\n${inlineCss}\n  </style>` : '<link rel="stylesheet" href="./styles.css" />'}
</head>
<body class="ws-page-shell ws-page-${escapeHtml(page.id)}">
  <main class="ws-canvas-stage">
      ${bodyNodesHtml}
  </main>
  ${inlineJs ? `<script>\n${inlineJs}\n  </script>` : '<script src="./script.js"></script>'}
</body>
</html>
`;
}

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; ext: string } | null {
  const match = dataUrl.match(/^data:([^;,]+)(;base64)?,([\s\S]*)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const isBase64 = Boolean(match[2]);
  const raw = match[3];
  const ext = mime.includes('svg')
    ? 'svg'
    : mime.includes('png')
      ? 'png'
      : mime.includes('webp')
        ? 'webp'
        : mime.includes('jpeg') || mime.includes('jpg')
          ? 'jpg'
          : mime.includes('woff2')
            ? 'woff2'
            : mime.includes('ttf')
              ? 'ttf'
              : mime.includes('mp4')
                ? 'mp4'
                : 'bin';

  if (isBase64) {
    const binStr = atob(raw);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    return { bytes, ext };
  }
  return { bytes: new TextEncoder().encode(decodeURIComponent(raw)), ext };
}

/**
 * Generates an inline self-contained HTML string for the live sandboxed preview iframe,
 * wiring multi-page navigation clicks to `window.parent.postMessage`.
 */
export function buildPreviewPageHtml(snapshot: WebStudioSnapshot, pageId: string): string {
  const page = snapshot.pages.find((p) => p.id === pageId) ?? snapshot.pages[0];
  const css = buildWebsiteCss(snapshot);
  const pageMapScript = `
    (function() {
      var map = ${JSON.stringify(
        Object.fromEntries(snapshot.pages.map((p) => [getPageFileName(p), p.id]))
      )};
      document.addEventListener('click', function(e) {
        var a = e.target.closest('a[href]');
        if (!a) return;
        var href = a.getAttribute('href') || '';
        if (map[href]) {
          e.preventDefault();
          window.parent.postMessage({ type: 'ws-preview-nav', pageId: map[href] }, '*');
        }
      });
    })();
  `;
  return buildPageDocumentHtml({
    page,
    snapshot,
    inlineCss: css,
    inlineJs: `${WEBSITE_RUNTIME_JS}\n${pageMapScript}`,
    resolveMediaSrc: (raw) => raw ?? '',
  });
}

/**
 * Builds the complete multi-page HTML/CSS/JS + extracted asset bundle and ZIP archive.
 */
export async function exportWebsiteBundle(
  snapshot: WebStudioSnapshot,
  projectName: string,
  assets: WebStudioAsset[] = []
): Promise<ExportedWebsiteBundle & { zipBytes: Uint8Array }> {
  const extractedAssets = new Map<string, { fileName: string; bytes: Uint8Array }>();
  const idbResolved = new Map<string, string>();
  let assetSeq = 0;

  // Pre-resolve any IndexedDB media references
  for (const a of assets) {
    if (a.urlOrData.startsWith('idb://')) {
      const blob = await getAssetBlob(a.urlOrData.slice('idb://'.length));
      if (blob) {
        const buf = new Uint8Array(await blob.arrayBuffer());
        const ext = a.name.split('.').pop() || 'mp4';
        const fileName = `assets/${++assetSeq}-${a.name.replace(/[^a-z0-9._-]/gi, '_')}.${ext}`;
        extractedAssets.set(a.urlOrData, { fileName, bytes: buf });
        idbResolved.set(a.urlOrData, `./${fileName}`);
      }
    }
  }

  const resolveMediaSrc = (raw: string | undefined, preferredName: string): string => {
    if (!raw) return '';
    if (idbResolved.has(raw)) return idbResolved.get(raw)!;
    if (extractedAssets.has(raw)) return `./${extractedAssets.get(raw)!.fileName}`;
    if (raw.startsWith('data:')) {
      const decoded = dataUrlToUint8Array(raw);
      if (decoded) {
        const base = preferredName.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]/gi, '-').slice(0, 32);
        const fileName = `assets/${++assetSeq}-${base || 'asset'}.${decoded.ext}`;
        extractedAssets.set(raw, { fileName, bytes: decoded.bytes });
        return `./${fileName}`;
      }
    }
    return raw;
  };

  const css = buildWebsiteCss(snapshot, (url) => resolveMediaSrc(url, 'custom-font'));
  const htmlFiles = snapshot.pages.map((page) => {
    const fileName = getPageFileName(page);
    const html = buildPageDocumentHtml({
      page,
      snapshot,
      resolveMediaSrc,
    });
    return {
      pageId: page.id,
      fileName,
      title: page.seo.title || page.name,
      html,
    };
  });

  const manifestJson = JSON.stringify(
    {
      name: projectName,
      generatedBy: 'Craftline WebStudio (Phase 1 Export)',
      exportedAt: new Date().toISOString(),
      pages: htmlFiles.map((p) => ({ fileName: p.fileName, title: p.title })),
      assetCount: extractedAssets.size,
    },
    null,
    2
  );

  const readme = `# ${projectName}

Exported standalone multi-page website built with **Craftline WebStudio**.

## Files Included
${htmlFiles.map((p) => `- \`${p.fileName}\` — ${p.title}`).join('\n')}
- \`styles.css\` — Responsive styles & breakpoint media queries
- \`script.js\` — Scroll/hover/click interactions, mobile menu, and form handlers
- \`assets/\` — Extracted media, SVG graphics, and custom fonts
- \`project.json\` — Full re-importable Craftline WebStudio source document

Open \`index.html\` directly in any browser or serve the folder statically with any web server.
`;

  const files: ExportedFileEntry[] = [
    ...htmlFiles.map((h) => ({ path: h.fileName, mimeType: 'text/html', content: h.html })),
    { path: 'styles.css', mimeType: 'text/css', content: css },
    { path: 'script.js', mimeType: 'application/javascript', content: WEBSITE_RUNTIME_JS },
    { path: 'site.webmanifest.json', mimeType: 'application/json', content: manifestJson },
    { path: 'project.json', mimeType: 'application/json', content: serializeSnapshot(snapshot) },
    { path: 'README.md', mimeType: 'text/markdown', content: readme },
    ...Array.from(extractedAssets.values()).map((a) => ({
      path: a.fileName,
      mimeType: 'application/octet-stream',
      content: a.bytes,
    })),
  ];

  const zipFiles: ZipInputFile[] = files.map((f) => ({ path: f.path, content: f.content }));
  const zipBytes = buildZipArchive(zipFiles);

  return { files, htmlFiles, css, js: WEBSITE_RUNTIME_JS, zipBytes };
}

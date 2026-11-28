import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEBSTUDIO_BREAKPOINTS,
  hasBreakpointOverride,
  resolveNodeStyles,
  type WebStudioComponent,
} from '../src/lib/types/webstudio.ts';
import {
  cloneNodeWithFreshIds,
  createHistoryState,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
} from '../src/lib/webstudio/history-manager.ts';
import {
  alignSelectedNodes,
  createBlankPage,
  createInitialSnapshot,
  deserializeSnapshot,
  distributeSelectedNodes,
  groupSelectedNodes,
  moveLayerOrder,
  normalizePageSlug,
  reparentNode,
  serializeSnapshot,
  syncComponentInstances,
  ungroupNode,
  updateNodeStylesAtBreakpoint,
  validateProjectName,
} from '../src/lib/webstudio/project-serializer.ts';
import {
  ELEMENT_PALETTE,
  ELEMENT_PALETTE_CATEGORIES,
  createElementNode,
} from '../src/lib/webstudio/catalog-elements.ts';
import { SECTION_CATEGORIES, SECTION_LIBRARY } from '../src/lib/webstudio/catalog-sections.ts';
import { STARTER_TEMPLATES, TEMPLATE_CATEGORIES } from '../src/lib/webstudio/catalog-templates.ts';
import {
  buildWebsiteCss,
  exportWebsiteBundle,
  getPageFileName,
} from '../src/lib/webstudio/website-exporter.ts';
import { buildZipArchive } from '../src/lib/webstudio/zip-writer.ts';

describe('WebStudio Responsive Style Cascade', () => {
  it('cascades desktop styles down through breakpoints without mutating desktop', () => {
    const heading = createElementNode('heading', { x: 100, y: 80 });
    const mobilePatched = updateNodeStylesAtBreakpoint(heading, 'mobile_portrait', {
      fontSize: 24,
      textAlign: 'center',
    });

    assert.equal(heading.styles.fontSize, 40);
    assert.equal(mobilePatched.styles.fontSize, 40);
    assert.equal(mobilePatched.styles.textAlign, 'left');

    const desktopResolved = resolveNodeStyles(mobilePatched, 'desktop');
    assert.equal(desktopResolved.fontSize, 40);
    assert.equal(desktopResolved.textAlign, 'left');

    const mobileResolved = resolveNodeStyles(mobilePatched, 'mobile_portrait');
    assert.equal(mobileResolved.fontSize, 24);
    assert.equal(mobileResolved.textAlign, 'center');
    assert.equal(hasBreakpointOverride(mobilePatched, 'fontSize', 'mobile_portrait'), true);
    assert.equal(hasBreakpointOverride(mobilePatched, 'fontSize', 'desktop'), false);
  });

  it('defines all 5 responsive viewport breakpoints', () => {
    assert.equal(WEBSTUDIO_BREAKPOINTS.length, 5);
    assert.deepEqual(
      WEBSTUDIO_BREAKPOINTS.map((b) => b.id),
      ['desktop', 'laptop', 'tablet', 'mobile_landscape', 'mobile_portrait']
    );
  });
});

describe('WebStudio Undo/Redo History & Node Serialization', () => {
  it('pushes bounded snapshots, supports undo/redo, and clones unique IDs', () => {
    const init = createInitialSnapshot('Studio Test');
    let hist = createHistoryState(init);

    for (let i = 0; i < 65; i++) {
      const next = structuredClone(hist.present);
      next.globalSettings.siteTitle = `Step ${i}`;
      hist = pushHistorySnapshot(hist, next);
    }

    assert.equal(hist.past.length, 60);
    assert.equal(hist.present.globalSettings.siteTitle, 'Step 64');

    hist = undoHistory(hist);
    assert.equal(hist.present.globalSettings.siteTitle, 'Step 63');
    hist = redoHistory(hist);
    assert.equal(hist.present.globalSettings.siteTitle, 'Step 64');

    const card = createElementNode('card', { x: 40, y: 60 });
    const dup = cloneNodeWithFreshIds(card, { x: 24, y: 24 });
    assert.notEqual(dup.id, card.id);
    assert.equal(dup.styles.x, 64);
    assert.equal(dup.styles.y, 84);
  });

  it('supports grouping, ungrouping, layer ordering, reparenting, align & distribute', () => {
    const a = createElementNode('rectangle', { x: 40, y: 100 });
    const b = createElementNode('button', { x: 300, y: 180 });
    const c = createElementNode('heading', { x: 600, y: 260 });

    const { nextNodes: grouped, groupId } = groupSelectedNodes([a, b, c], [a.id, b.id]);
    assert.ok(groupId);
    assert.equal(grouped.length, 2);
    assert.equal(grouped[0].type, 'group');
    assert.equal(grouped[0].children.length, 2);

    const { nextNodes: ungrouped, childIds } = ungroupNode(grouped, groupId!);
    assert.equal(childIds.length, 2);
    assert.equal(ungrouped.length, 3);

    const container = createElementNode('container', { x: 20, y: 20 });
    const nested = reparentNode([container, a], a.id, container.id);
    assert.equal(nested.length, 1);
    assert.equal(nested[0].children.length, 1);

    const reordered = moveLayerOrder([a, b, c], a.id, 'front');
    assert.equal(reordered[2].id, a.id);

    const aligned = alignSelectedNodes([a, b, c], [a.id, b.id], 'left');
    assert.equal(aligned[1].styles.x, 40);

    const dist = distributeSelectedNodes([a, b, c], [a.id, b.id, c.id], 'horizontal');
    assert.ok((dist[1].styles.x ?? 0) > (dist[0].styles.x ?? 0));
    assert.ok((dist[2].styles.x ?? 0) > (dist[1].styles.x ?? 0));
  });

  it('normalizes page slugs, validates project names, syncs components, and roundtrips JSON', () => {
    assert.equal(normalizePageSlug('/About Us!!', false), 'about-us');
    assert.equal(normalizePageSlug('/about', true), '/');
    assert.equal(validateProjectName('A').valid, false);
    assert.equal(validateProjectName('Craftline Studio').valid, true);

    const home = createBlankPage('Home', '/', true, 0);
    const about = createBlankPage('About', 'about', false, 1);
    const btn = createElementNode('button', { x: 80, y: 120 });
    btn.componentId = 'cmp_cta';
    const copyBtn = cloneNodeWithFreshIds(btn);
    copyBtn.componentId = 'cmp_cta';
    copyBtn.styles.x = 320;

    home.nodes = [btn];
    about.nodes = [copyBtn];

    const updatedMaster = {
      ...btn,
      props: { ...btn.props, text: 'Book Demo Now' },
    };
    const comp: WebStudioComponent = {
      id: 'cmp_cta',
      name: 'Primary CTA',
      category: 'button',
      rootNode: updatedMaster,
      updatedAt: new Date().toISOString(),
    };

    const syncedPages = syncComponentInstances([home, about], comp);
    assert.equal(syncedPages[0].nodes[0].props.text, 'Book Demo Now');
    assert.equal(syncedPages[1].nodes[0].props.text, 'Book Demo Now');
    assert.equal(syncedPages[1].nodes[0].styles.x, 320);

    const snap = createInitialSnapshot('Serialize Me');
    const roundtrip = deserializeSnapshot(serializeSnapshot(snap));
    assert.equal(roundtrip.globalSettings.siteTitle, 'Serialize Me');
    assert.equal(roundtrip.pages.length, 1);
  });
});

describe('WebStudio Catalogs, Multi-Page Exporter & ZIP Archive', () => {
  it('provides all 28 elements, 16 section categories, and 11 template categories', () => {
    assert.equal(ELEMENT_PALETTE.length, 28);
    assert.equal(ELEMENT_PALETTE_CATEGORIES.length, 7);
    assert.equal(SECTION_CATEGORIES.length, 16);
    assert.ok(SECTION_LIBRARY.length >= 30);
    assert.equal(TEMPLATE_CATEGORIES.length, 11);
    assert.equal(STARTER_TEMPLATES.length, 11);

    for (const tpl of STARTER_TEMPLATES) {
      const snap = tpl.buildSnapshot();
      assert.ok(snap.pages.length >= 2, `Template ${tpl.id} must create multi-page site`);
      assert.ok(snap.pages[0].nodes.length >= 3, `Template ${tpl.id} home page must contain sections`);
    }
  });

  it('exports valid multi-page HTML, responsive CSS, JS interactions & PK ZIP archive', async () => {
    const saasTpl = STARTER_TEMPLATES.find((t) => t.id === 'tpl-saas')!;
    const snap = saasTpl.buildSnapshot();
    snap.pages[0].seo.title = 'CloudPulse SaaS Home';
    snap.pages[0].seo.description = 'Revenue intelligence built in Craftline WebStudio.';

    const css = buildWebsiteCss(snap);
    assert.ok(css.includes('@media (max-width: 1199px)'));
    assert.ok(css.includes('@media (max-width: 991px)'));
    assert.ok(css.includes('@media (max-width: 479px)'));

    const bundle = await exportWebsiteBundle(snap, 'CloudPulse Site', []);
    assert.equal(getPageFileName(snap.pages[0]), 'index.html');
    assert.ok(bundle.files.some((f) => f.path === 'index.html'));
    assert.ok(bundle.files.some((f) => f.path === 'about.html'));
    assert.ok(bundle.files.some((f) => f.path === 'contact.html'));
    assert.ok(bundle.files.some((f) => f.path === 'styles.css'));
    assert.ok(bundle.files.some((f) => f.path === 'script.js'));
    assert.ok(bundle.files.some((f) => f.path === 'project.json'));

    const homeHtml = bundle.htmlFiles[0].html;
    assert.ok(homeHtml.includes('<title>CloudPulse SaaS Home</title>'));
    assert.ok(homeHtml.includes('Revenue intelligence built in Craftline WebStudio.'));
    assert.ok(homeHtml.includes('./styles.css'));
    assert.ok(homeHtml.includes('./script.js'));

    // Verify PKZIP magic bytes 0x50 0x4b 0x03 0x04
    assert.equal(bundle.zipBytes[0], 0x50);
    assert.equal(bundle.zipBytes[1], 0x4b);
    assert.equal(bundle.zipBytes[2], 0x03);
    assert.equal(bundle.zipBytes[3], 0x04);

    const miniZip = buildZipArchive([
      { path: 'index.html', content: '<h1>Hello</h1>' },
      { path: 'styles.css', content: 'body { margin: 0; }' },
    ]);
    assert.equal(miniZip[0], 0x50);
    assert.equal(miniZip[1], 0x4b);

    // Regression: animated button with navigate_page interaction merges style attr & resolves href
    const ixSnap = createInitialSnapshot('Ix Button Site');
    const targetPage = createBlankPage('Pricing', 'pricing', false, 1);
    const animBtn = createElementNode('button', { x: 40, y: 40 });
    animBtn.animation = {
      type: 'slide-up',
      trigger: 'on-scroll',
      durationMs: 600,
      delayMs: 0,
      easing: 'ease-out',
      repeat: false,
    };
    animBtn.interactions = [
      { trigger: 'click', action: 'navigate_page', targetPageId: targetPage.id },
    ];
    ixSnap.pages[0].nodes = [animBtn];
    ixSnap.pages.push(targetPage);
    const ixBundle = await exportWebsiteBundle(ixSnap, 'Ix Button Site', []);
    const ixHome = ixBundle.htmlFiles[0].html;
    const btnLine = ixHome.split('\n').find((l) => l.includes(`id="${animBtn.id}"`)) ?? '';
    assert.ok(btnLine.includes('href="pricing.html"'));
    assert.equal((btnLine.match(/style="/g) ?? []).length, 1);
    assert.ok(btnLine.includes('--ws-dur:600ms'));
  });
});

import { DEFAULT_DESIGN_SYSTEM, type WebStudioPage } from '../types/webstudio.ts';
import { createPlaceholderImageSvg } from './catalog-elements.ts';
import { SECTION_LIBRARY } from './catalog-sections.ts';
import type { WebStudioSnapshot } from './history-manager.ts';
import { makeNodeId } from './history-manager.ts';

export type TemplateCategory =
  | 'Business'
  | 'Agency'
  | 'Portfolio'
  | 'Personal'
  | 'Technology'
  | 'SaaS'
  | 'Restaurant'
  | 'Education'
  | 'Real estate'
  | 'E-commerce storefront'
  | 'Landing pages';

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Business',
  'Agency',
  'Portfolio',
  'Personal',
  'Technology',
  'SaaS',
  'Restaurant',
  'Education',
  'Real estate',
  'E-commerce storefront',
  'Landing pages',
];

export interface StarterTemplateDefinition {
  id: string;
  name: string;
  category: TemplateCategory;
  accentColor: string;
  tagline: string;
  buildSnapshot: () => WebStudioSnapshot;
}

function getSec(id: string, y: number) {
  const sec = SECTION_LIBRARY.find((s) => s.id === id);
  return sec ? sec.build(y) : SECTION_LIBRARY[0].build(y);
}

function buildMultiPageSite(params: {
  siteTitle: string;
  brandTitle: string;
  accent: string;
  heroTitle: string;
  heroSub: string;
  heroVariation?: 'hero-centered' | 'hero-split';
  ctaLabel: string;
  aboutHeading: string;
  aboutCopy: string;
}): WebStudioSnapshot {
  const homeId = makeNodeId('page');
  const aboutId = makeNodeId('page');
  const contactId = makeNodeId('page');

  const makeHeader = (y = 20) => {
    const h = getSec('nav-classic', y);
    h.props = {
      ...h.props,
      brandTitle: params.brandTitle,
      text: params.ctaLabel,
      href: 'contact.html',
      targetPageId: contactId,
      navItems: [
        { id: 'nl1', label: 'Home', href: 'index.html', targetPageId: homeId },
        { id: 'nl2', label: 'About', href: 'about.html', targetPageId: aboutId },
        { id: 'nl3', label: 'Contact', href: 'contact.html', targetPageId: contactId },
      ],
    };
    return h;
  };

  const hero = getSec(params.heroVariation ?? 'hero-centered', 112);
  // Personalize hero first heading & subtext inside tree safely
  if (hero.children[0]?.type === 'heading') {
    hero.children[0].props.text = params.heroTitle;
  } else if (hero.children[0]?.children[0]?.children[0]?.type === 'heading') {
    hero.children[0].children[0].children[0].props.text = params.heroTitle;
  }
  if (hero.children[1]?.type === 'paragraph') {
    hero.children[1].props.text = params.heroSub;
  } else if (hero.children[0]?.children[0]?.children[1]?.type === 'paragraph') {
    hero.children[0].children[0].children[1].props.text = params.heroSub;
  }

  const features = getSec('features-grid-3', 760);
  const pricing = getSec('pricing-3tier', 1320);
  const footer = getSec('footer-dark', 1900);
  footer.props = {
    ...footer.props,
    brandTitle: params.brandTitle,
    navItems: [
      { id: 'fl1', label: 'Home', href: 'index.html', targetPageId: homeId },
      { id: 'fl2', label: 'About', href: 'about.html', targetPageId: aboutId },
      { id: 'fl3', label: 'Contact', href: 'contact.html', targetPageId: contactId },
    ],
  };

  const homePage: WebStudioPage = {
    id: homeId,
    name: 'Home',
    slug: '/',
    isHome: true,
    order: 0,
    backgroundColor: '#fbfbfe',
    canvasHeight: 2220,
    seo: {
      title: `${params.siteTitle} — Official Site`,
      description: params.heroSub,
      ogImage: createPlaceholderImageSvg(params.siteTitle, params.accent),
      noIndex: false,
    },
    nodes: [makeHeader(20), hero, features, pricing, footer],
  };

  const aboutSec = getSec('about-story', 120);
  if (aboutSec.children[0]?.children[1]?.children[0]?.type === 'heading') {
    aboutSec.children[0].children[1].children[0].props.text = params.aboutHeading;
  }
  if (aboutSec.children[0]?.children[1]?.children[1]?.type === 'paragraph') {
    aboutSec.children[0].children[1].children[1].props.text = params.aboutCopy;
  }

  const aboutPage: WebStudioPage = {
    id: aboutId,
    name: 'About',
    slug: 'about',
    isHome: false,
    order: 1,
    backgroundColor: '#ffffff',
    canvasHeight: 1550,
    seo: {
      title: `About — ${params.siteTitle}`,
      description: params.aboutCopy,
      noIndex: false,
    },
    nodes: [makeHeader(20), aboutSec, getSec('team-grid-3', 620), getSec('footer-dark', 1220)],
  };

  const contactPage: WebStudioPage = {
    id: contactId,
    name: 'Contact',
    slug: 'contact',
    isHome: false,
    order: 2,
    backgroundColor: '#fbfbfe',
    canvasHeight: 1200,
    seo: {
      title: `Contact — ${params.siteTitle}`,
      description: `Reach the ${params.brandTitle} team.`,
      noIndex: false,
    },
    nodes: [makeHeader(20), getSec('contact-split', 120), getSec('footer-dark', 760)],
  };

  const designSystem = structuredClone(DEFAULT_DESIGN_SYSTEM);
  designSystem.colors[0].value = params.accent;

  return {
    activePageId: homeId,
    pages: [homePage, aboutPage, contactPage],
    components: [],
    designSystem,
    globalSettings: {
      siteTitle: params.siteTitle,
      faviconUrl: '',
      sharedHeaderComponentId: null,
      sharedFooterComponentId: null,
    },
  };
}

export const STARTER_TEMPLATES: StarterTemplateDefinition[] = [
  {
    id: 'tpl-saas',
    name: 'Veloce Cloud SaaS',
    category: 'SaaS',
    accentColor: '#433bff',
    tagline: 'B2B software launch site with features, pricing tiers, and interactive lead form.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Veloce Cloud',
        brandTitle: 'Veloce',
        accent: '#433bff',
        heroTitle: 'Automate revenue operations in one unified workspace.',
        heroSub: 'Real-time analytics, workflow automation, and team permissions engineered for modern software teams.',
        ctaLabel: 'Start Trial',
        aboutHeading: 'Why high-growth software teams switch to Veloce',
        aboutCopy: 'Built to unify disconnected spreadsheets into fast, auditable customer pipelines.',
      }),
  },
  {
    id: 'tpl-business',
    name: 'Apex Advisory Group',
    category: 'Business',
    accentColor: '#2f27ce',
    tagline: 'Corporate advisory & B2B services flagship with credibility stats and booking page.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Apex Advisory',
        brandTitle: 'Apex',
        accent: '#2f27ce',
        heroTitle: 'Strategic operations consulting for category leaders.',
        heroSub: 'We partner with executive teams to streamline finance, supply chains, and market expansion.',
        heroVariation: 'hero-split',
        ctaLabel: 'Schedule Call',
        aboutHeading: 'Two decades of measurable enterprise transformation',
        aboutCopy: 'Our senior partners guide organizations through global expansion and operational clarity.',
      }),
  },
  {
    id: 'tpl-agency',
    name: 'Atelier Creative Studio',
    category: 'Agency',
    accentColor: '#4f46e5',
    tagline: 'Digital brand & web agency template showcasing work, team, and scope intake.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Atelier Studio',
        brandTitle: 'Atelier.',
        accent: '#4f46e5',
        heroTitle: 'Digital flagships designed to convert culture into growth.',
        heroSub: 'Brand strategy, visual identity, and interactive web engineering for ambitious companies.',
        heroVariation: 'hero-split',
        ctaLabel: 'Start a Project',
        aboutHeading: 'Design meets systems thinking',
        aboutCopy: 'We unite typography, motion, and accessible code to deliver distinctive digital flagships.',
      }),
  },
  {
    id: 'tpl-portfolio',
    name: 'Visual Creator Portfolio',
    category: 'Portfolio',
    accentColor: '#0284c7',
    tagline: 'Curated multi-project portfolio with galleries, bio, and client inquiry flow.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Jordan Vance — Portfolio',
        brandTitle: 'J. VANCE',
        accent: '#0284c7',
        heroTitle: 'Crafting serene, functional interfaces for ambitious brands.',
        heroSub: 'Independent product & brand designer with 8+ years shipping SaaS and consumer web products.',
        ctaLabel: 'Hire Me',
        aboutHeading: 'Design rooted in clarity and craft',
        aboutCopy: 'Selected collaborations spanning fintech, developer tools, and visual creation platforms.',
      }),
  },
  {
    id: 'tpl-personal',
    name: 'Founder & Author Hub',
    category: 'Personal',
    accentColor: '#2563eb',
    tagline: 'Personal brand homepage with newsletter signup, writing highlights, and contact.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Maya Lin — Notes & Essays',
        brandTitle: 'Maya Lin',
        accent: '#2563eb',
        heroTitle: 'Essays on software craft, leadership, and calm companies.',
        heroSub: 'Weekly dispatches for builders, product designers, and engineering founders.',
        ctaLabel: 'Subscribe',
        aboutHeading: 'About Maya',
        aboutCopy: 'Author, product advisor, and former VP of Design helping early teams sharpen their craft.',
      }),
  },
  {
    id: 'tpl-technology',
    name: 'NeuroGrid AI Infrastructure',
    category: 'Technology',
    accentColor: '#433bff',
    tagline: 'Deep-tech & developer platform showcase with split dark hero and benchmarks.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'NeuroGrid Compute',
        brandTitle: 'NeuroGrid',
        accent: '#433bff',
        heroTitle: 'Deterministic cloud compute for real-time AI workloads.',
        heroSub: 'Deploy low-latency inference pipelines across edge regions with predictable Spark budgets.',
        heroVariation: 'hero-split',
        ctaLabel: 'Request Access',
        aboutHeading: 'Engineered from bare metal up',
        aboutCopy: 'Built by distributed systems engineers focused on reliability, telemetry, and simplicity.',
      }),
  },
  {
    id: 'tpl-restaurant',
    name: 'Osteria Verde Dining',
    category: 'Restaurant',
    accentColor: '#16a36a',
    tagline: 'Warm hospitality site with seasonal gallery, story, and reservation request form.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Osteria Verde',
        brandTitle: 'Osteria Verde',
        accent: '#16a36a',
        heroTitle: 'Seasonal coastal cooking crafted from local harvests.',
        heroSub: 'Open Tuesday through Sunday for dinner, tasting menus, and private cellar dining.',
        ctaLabel: 'Reserve Table',
        aboutHeading: 'From farm harvest to open hearth',
        aboutCopy: 'Chef Elena Conti sources heirloom produce and sustainable seafood along the Pacific coast.',
      }),
  },
  {
    id: 'tpl-education',
    name: 'Northbridge Academy',
    category: 'Education',
    accentColor: '#2563eb',
    tagline: 'Cohort courses, curriculum overview, instructor cards, and enrollment page.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Northbridge Academy',
        brandTitle: 'Northbridge',
        accent: '#2563eb',
        heroTitle: 'Master practical design engineering with live cohorts.',
        heroSub: 'Hands-on workshops led by industry practitioners across UI architecture and visual systems.',
        ctaLabel: 'Enroll Now',
        aboutHeading: 'Learning built around real shipping',
        aboutCopy: 'Over 6,400 alumni apply Northbridge playbooks across startups and Fortune 500 teams.',
      }),
  },
  {
    id: 'tpl-realestate',
    name: 'Solstice Architectural Homes',
    category: 'Real estate',
    accentColor: '#0f172a',
    tagline: 'Luxury property showcase featuring photo galleries, specs, and private tour form.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Solstice Properties',
        brandTitle: 'SOLSTICE',
        accent: '#0f172a',
        heroTitle: 'Architectural residences shaped around natural light.',
        heroSub: 'Curated modern homes and private coastal estates represented with white-glove guidance.',
        heroVariation: 'hero-split',
        ctaLabel: 'Book Tour',
        aboutHeading: 'Curating timeless living spaces',
        aboutCopy: 'Every residence is evaluated for natural materiality, energy performance, and craftsmanship.',
      }),
  },
  {
    id: 'tpl-ecommerce',
    name: 'Kanso Objects Storefront',
    category: 'E-commerce storefront',
    accentColor: '#433bff',
    tagline: 'Clean product showcase storefront with lookbook gallery, highlights, and pricing.',
    buildSnapshot: () =>
      buildMultiPageSite({
        siteTitle: 'Kanso Objects',
        brandTitle: 'KANSO',
        accent: '#433bff',
        heroTitle: 'Tactile desk tools engineered for focused daily rituals.',
        heroSub: 'Precision-milled aluminum stands, acoustic mats, and modular organizers crafted to last.',
        ctaLabel: 'Shop Collection',
        aboutHeading: 'Designed for calm desks worldwide',
        aboutCopy: 'Small-batch industrial objects made with anodized metals and sustainably sourced wool.',
      }),
  },
  {
    id: 'tpl-landing',
    name: 'FocusFlow Product Waitlist',
    category: 'Landing pages',
    accentColor: '#433bff',
    tagline: 'High-converting single-goal product launch landing page with CTA & FAQ.',
    buildSnapshot: () => {
      const base = buildMultiPageSite({
        siteTitle: 'FocusFlow App',
        brandTitle: 'FocusFlow',
        accent: '#433bff',
        heroTitle: 'Protect deep work without silencing your whole team.',
        heroSub: 'Smart calendar blocking and async digest summaries in a calm workspace companion.',
        ctaLabel: 'Join Waitlist',
        aboutHeading: 'Reclaim 8 hours of focus every week',
        aboutCopy: 'Built for hybrid teams tired of notification fatigue and fragmented schedules.',
      });
      // Enrich single landing page with FAQ & CTA at bottom
      const home = base.pages[0];
      const faq = getSec('faq-list', 1900);
      const footer = home.nodes[home.nodes.length - 1];
      footer.styles.y = 2460;
      home.nodes = [...home.nodes.slice(0, -1), faq, footer];
      home.canvasHeight = 2780;
      base.pages = [home, ...base.pages.slice(1)];
      return base;
    },
  },
];

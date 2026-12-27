import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const failures = [];
let checks = 0;

function assert(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function filesUnder(directory, predicate = () => true) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const filename = path.join(directory, name);
    return statSync(filename).isDirectory()
      ? filesUnder(filename, predicate)
      : predicate(filename) ? [filename] : [];
  });
}

function htmlFor(route) {
  return readFileSync(path.join(dist, route.replace(/^\//, ''), 'index.html'), 'utf8');
}

function attribute(markup, name) {
  const match = markup.match(new RegExp(`\\s${name}=["']([^"']*)["']`, 'i'));
  return match?.[1] || '';
}

assert(existsSync(dist), 'dist/ is missing. Run npm run build first.');

const htmlFiles = filesUnder(dist, (filename) => filename.endsWith('.html'));
const allHtml = htmlFiles.map((filename) => ({ filename, html: readFileSync(filename, 'utf8') }));

for (const { filename, html } of allHtml) {
  for (const match of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)) {
    const anchor = match[0];
    const text = anchor.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const href = attribute(anchor, 'href');
    if (text.includes('book a free 15-minute fit call')) {
      assert(attribute(anchor, 'data-cta') === 'book-fit-call', `${filename}: fit-call CTA is missing data-cta="book-fit-call"`);
      assert(Boolean(attribute(anchor, 'data-placement')), `${filename}: fit-call CTA is missing data-placement`);
    }
    if (/^(?:\/contact)?#(?:cal-section|cal-inline-embed|fit-cal|cal-fit-embed|book-call)$/.test(href)) {
      assert(attribute(anchor, 'data-cta') === 'book-fit-call', `${filename}: fit-call destination ${href} is missing data-cta="book-fit-call"`);
      assert(Boolean(attribute(anchor, 'data-service')), `${filename}: fit-call destination ${href} is missing data-service`);
      assert(Boolean(attribute(anchor, 'data-placement')), `${filename}: fit-call destination ${href} is missing data-placement`);
    }
  }
}

const previews = [
  {
    route: '/counselling-for-couples',
    canonical: 'https://www.sangham.org/counselling-for-couples/',
    image: 'https://www.sangham.org/images/og-counselling.jpg',
    title: 'Couples Counselling in Cape Town and Online | Sangham',
  },
  {
    route: '/counselling/cape-town',
    canonical: 'https://www.sangham.org/counselling/cape-town/',
    image: 'https://www.sangham.org/images/og-counselling.jpg',
    title: 'In-Person Counselling in Cape Town | Michael Kaplan | Sangham',
  },
  {
    route: '/counselling',
    canonical: 'https://www.sangham.org/counselling/',
    image: 'https://www.sangham.org/images/og-counselling.jpg',
    title: 'Counselling for Adults in Cape Town and Online | Sangham',
  },
  {
    route: '/counselling-for-meditators',
    canonical: 'https://www.sangham.org/counselling-for-meditators/',
    image: 'https://www.sangham.org/images/og-counselling-for-meditators.jpg',
    title: 'Counselling for Meditators | Sangham',
  },
  {
    route: '/mentoring-for-young-men',
    canonical: 'https://www.sangham.org/mentoring-for-young-men/',
    image: 'https://www.sangham.org/images/og-mentoring-young-men.jpg',
    title: 'Mentoring for Young Men (Ages 18 to 25) | Sangham',
  },
  {
    route: '/mentoring-for-adolescents',
    canonical: 'https://www.sangham.org/mentoring-for-adolescents/',
    image: 'https://www.sangham.org/images/og-mentoring-adolescents.jpg',
    title: 'Mentoring for Teenagers (Ages 12 to 17) | Sangham',
  },
  {
    route: '/counselling/workplace-wellbeing',
    canonical: 'https://www.sangham.org/counselling/workplace-wellbeing/',
    image: 'https://www.sangham.org/images/og-counselling.jpg',
    title: 'Corporate Counselling and Workplace Wellbeing in Cape Town | Sangham',
  },
  {
    route: '/counselling/community-organisations',
    canonical: 'https://www.sangham.org/counselling/community-organisations/',
    image: 'https://www.sangham.org/images/og-counselling.jpg',
    title: 'Group Counselling for NGOs and Community Organisations | Sangham',
  },
];

// The corporate rates are quoted from the 2026 partnership proposal. A silent
// drift between the page and that document is the failure worth catching, so
// each published figure is asserted rather than trusted.
const corporateRates = ['R850', 'R3,400', 'R680', 'R1,750', 'R5,500', 'R7,500'];
const workplaceHtml = htmlFor('/counselling/workplace-wellbeing');
for (const rate of corporateRates) {
  assert(workplaceHtml.includes(rate), `/counselling/workplace-wellbeing: rate ${rate} is missing`);
}
assert(
  workplaceHtml.includes('valid for 12 months'),
  '/counselling/workplace-wellbeing: the counselling pool validity period is missing'
);

// The pro-bono offer is deliberately limited. Losing the qualifier would turn
// a pilot into an open-ended promise.
const communityHtml = htmlFor('/counselling/community-organisations');
assert(
  /limited number of (complete )?programmes/i.test(communityHtml),
  '/counselling/community-organisations: the pro-bono offer is no longer described as limited'
);

// The proposals are follow-up material sent after an enquiry, not public sales
// collateral. Neither page may link one, and neither may be served.
const organisationRoutes = ['/counselling/community-organisations', '/counselling/workplace-wellbeing'];
for (const route of organisationRoutes) {
  assert(!/\/downloads\/sangham-[^"']*\.pdf/.test(htmlFor(route)), `${route}: still links a proposal PDF`);
}
for (const proposal of [
  'downloads/sangham-reflective-group-counselling-programme.pdf',
  'downloads/sangham-corporate-counselling-workplace-wellbeing.pdf',
]) {
  assert(!existsSync(path.join(dist, proposal)), `${proposal} is still published in the build`);
}

// Both organisational pages carry the enquiry form, and it must ship the full
// attribution set so a lead can be reconciled with the click that produced it.
for (const route of organisationRoutes) {
  const html = htmlFor(route);
  assert(html.includes('id="org-enquiry-form"'), `${route}: the organisation enquiry form is missing`);
  for (const field of ['attribution_utm_source', 'attribution_utm_campaign', 'attribution_gclid', 'attribution_msclkid', 'attribution_initial_landing_page']) {
    assert(html.includes(`name="${field}"`), `${route}: enquiry form is missing hidden field ${field}`);
  }
  assert(/data-cta="organisation-enquiry"[^>]*data-service="(workplace-wellbeing|group-programme)"/.test(html) || /data-service="(workplace-wellbeing|group-programme)"[^>]*data-cta="organisation-enquiry"/.test(html), `${route}: organisation CTA is missing a distinguishing data-service`);
}

// Scroll depth has to be armed for both routes, or the paid traffic arriving
// on them reports no engagement at all.
const analyticsSource = readFileSync(path.join(root, 'src/scripts/analytics.ts'), 'utf8');
for (const route of organisationRoutes) {
  assert(analyticsSource.includes(`'${route}'`), `${route}: missing from the scroll-depth page list`);
}

// The success event must not be reachable without a successful response.
const formSource = readFileSync(path.join(root, 'src/components/OrganisationEnquiryForm.astro'), 'utf8');
assert(
  formSource.indexOf('if (!response.ok) throw') < formSource.indexOf("pushDataLayer('organisation_enquiry_submitted'"),
  'organisation_enquiry_submitted can fire before the response is checked'
);

for (const preview of previews) {
  const html = htmlFor(preview.route);
  assert(html.includes(`<link rel="canonical" href="${preview.canonical}">`), `${preview.route}: incorrect canonical URL`);
  assert(html.includes(`<meta property="og:url" content="${preview.canonical}">`), `${preview.route}: incorrect og:url`);
  assert(html.includes(`<meta property="og:image" content="${preview.image}">`), `${preview.route}: incorrect og:image`);
  assert(html.includes(`<meta property="og:title" content="${preview.title}">`), `${preview.route}: incorrect og:title`);
  assert(html.includes('<meta property="twitter:card" content="summary_large_image">'), `${preview.route}: missing Twitter large-image card`);
  assert(/<meta property="og:description" content="[^"]+">/.test(html), `${preview.route}: missing og:description`);
}

for (const route of ['/thank-you-fit-call', '/thank-you-enquiry']) {
  const html = htmlFor(route);
  assert(html.includes('<meta name="robots" content="noindex, nofollow">'), `${route}: missing noindex`);
}

const sitemap = filesUnder(dist, (filename) => filename.includes('sitemap') && filename.endsWith('.xml'))
  .map((filename) => readFileSync(filename, 'utf8'))
  .join('\n');
assert(!sitemap.includes('/thank-you-'), 'Confirmation page appears in the sitemap');

const sourceFiles = [
  ...filesUnder(path.join(root, 'src'), (filename) => /\.(astro|ts|md|css)$/.test(filename)),
  ...filesUnder(path.join(root, 'docs'), (filename) => filename.endsWith('.md')),
  ...filesUnder(path.join(root, 'scripts'), (filename) => filename.endsWith('.mjs') && !filename.endsWith('qa-soft-launch.mjs')),
];
const source = sourceFiles.map((filename) => readFileSync(filename, 'utf8')).join('\n');
assert(!source.includes('\u2014'), 'An em dash remains in source or documentation');
assert(!source.match(/action:\s*["']bookingSuccessful["']/), 'Deprecated Cal.com bookingSuccessful event remains');
assert(!source.includes("addEventListener('message'"), 'Generic iframe postMessage booking listener remains');
assert(source.includes('action: "bookingSuccessfulV2"'), 'Current Cal.com bookingSuccessfulV2 listener is missing');
assert(source.includes("gtag('consent', 'update'"), 'Consent preferences do not invoke the gtag command helper');
assert(!source.includes("dataLayer.push('consent', 'update'"), 'Consent update still pushes command arguments separately');

const layoutSource = readFileSync(path.join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
assert(/<main\s+id="main-content"\s+tabindex="-1"/.test(layoutSource), 'Skip-link target is not programmatically focusable');
const consentBootstrap = layoutSource.match(/<script is:inline>\s*(window\.dataLayer = window\.dataLayer \|\| \[\];[\s\S]*?)<\/script>/)?.[1] || '';
assert(Boolean(consentBootstrap), 'Consent bootstrap script could not be extracted for scenario tests');

function consentScenario(timeZone, storedConsent = null) {
  const dataLayer = [];
  const storage = storedConsent ? JSON.stringify({ ...storedConsent, ts: Date.now() }) : null;
  const context = {
    window: { dataLayer },
    localStorage: { getItem: () => storage },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) },
    Date,
    JSON,
  };
  vm.runInNewContext(consentBootstrap, context);
  return {
    commands: dataLayer.map((entry) => Array.from(entry)),
    requiresOptIn: context.window.sanghamRequiresOptIn,
  };
}

if (consentBootstrap) {
  const eea = consentScenario('Europe/Paris');
  assert(eea.requiresOptIn === true, 'EEA timezone does not require analytics opt-in');
  assert(eea.commands[0]?.[0] === 'consent' && eea.commands[0]?.[1] === 'default', 'EEA scenario does not send a consent default command');
  assert(eea.commands[0]?.[2]?.analytics_storage === 'denied', 'EEA analytics storage does not default to denied');
  assert(eea.commands[0]?.[2]?.ad_storage === 'denied', 'EEA advertising storage does not default to denied');

  const nonEea = consentScenario('Africa/Johannesburg');
  assert(nonEea.requiresOptIn === false, 'South African timezone is incorrectly treated as EEA');
  assert(nonEea.commands[0]?.[2]?.analytics_storage === 'granted', 'Non-EEA analytics storage does not use the configured granted default');
  assert(nonEea.commands[0]?.[2]?.ad_storage === 'denied', 'Non-EEA advertising storage does not default to denied');

  const unknown = consentScenario('');
  assert(unknown.requiresOptIn === true, 'Unknown timezone does not use the conservative opt-in default');
  assert(unknown.commands[0]?.[2]?.analytics_storage === 'denied', 'Unknown timezone analytics storage does not default to denied');

  const returning = consentScenario('Europe/Paris', { analytics: true, ad: false });
  assert(returning.commands[1]?.[0] === 'consent' && returning.commands[1]?.[1] === 'update', 'Returning visitor preferences do not send a consent update command');
  assert(returning.commands[1]?.[2]?.analytics_storage === 'granted', 'Stored analytics preference is not restored');
  assert(returning.commands[1]?.[2]?.ad_storage === 'denied', 'Stored advertising preference is not restored');
}

const contactHtml = htmlFor('/contact');
const homeHtml = htmlFor('/');
const writingHtml = htmlFor('/wisdom');
for (const [label, html] of [['contact', contactHtml], ['homepage newsletter', homeHtml], ['writing newsletter', writingHtml]]) {
  for (const field of ['attribution_utm_source', 'attribution_utm_medium', 'attribution_utm_campaign', 'attribution_utm_content', 'attribution_ref', 'attribution_initial_landing_page', 'attribution_initial_referrer']) {
    assert(html.includes(`name="${field}"`), `${label}: missing hidden attribution field ${field}`);
  }
}

const couplesPath = '/counselling-for-couples/';
const couples = htmlFor('/counselling-for-couples');
assert(sitemap.includes(couplesPath), 'The couples counselling page is missing from the sitemap');
for (const route of ['/', '/counselling', '/counselling/cape-town']) {
  assert(htmlFor(route).includes('href="' + couplesPath + '"'), route + ': couples counselling link missing');
}
for (const fee of ['R850', 'R3,400', 'R680']) {
  assert(couples.includes(fee), 'Couples counselling fee missing: ' + fee);
}
assert(couples.includes('id="cal-inline-embed"'), 'Couples fit-call calendar missing');
assert(couples.includes('href="/contact/?enquiry=couples#written-enquiry"') && contactHtml.includes('value="Couples counselling"'), 'Couples written enquiry path missing');
assert(analyticsSource.includes("'/counselling-for-couples': 'CP'"), 'Paid couples enquiries must carry their own reference');
assert(/data-service="couples"[^>]*data-placement="sticky-mobile"/.test(couples), 'Couples mobile contact prompt missing');

const routeFiles = new Set(htmlFiles.map((filename) => path.relative(dist, filename).replace(/\\/g, '/')));
for (const { filename, html } of allHtml) {
  const ids = new Set([...html.matchAll(/\sid=["']([^"']+)["']/gi)].map((match) => match[1]));
  for (const match of html.matchAll(/<a\b[^>]*\shref=["']([^"']+)["'][^>]*>/gi)) {
    const rawHref = match[1].replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|tel:|javascript:)/i.test(rawHref) || rawHref === '#') continue;
    const url = new URL(rawHref, 'https://www.sangham.org');
    if (url.origin !== 'https://www.sangham.org') continue;

    if (rawHref.startsWith('#')) {
      assert(ids.has(url.hash.slice(1)), `${filename}: missing same-page anchor target ${rawHref}`);
      continue;
    }

    const pathname = url.pathname;
    const target = pathname.endsWith('/')
      ? `${pathname.replace(/^\//, '')}index.html`
      : pathname.includes('.')
        ? pathname.replace(/^\//, '')
        : `${pathname.replace(/^\//, '')}/index.html`;
    assert(routeFiles.has(target) || existsSync(path.join(dist, target)), `${filename}: broken internal link ${rawHref}`);

    if (url.hash && routeFiles.has(target)) {
      const targetHtml = readFileSync(path.join(dist, target), 'utf8');
      assert(new RegExp(`\\sid=["']${url.hash.slice(1)}["']`).test(targetHtml), `${filename}: missing target anchor ${rawHref}`);
    }
  }
}

if (failures.length) {
  console.error(`Soft-launch QA failed with ${failures.length} issue(s):`);
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Soft-launch QA passed: ${checks} checks across ${htmlFiles.length} HTML pages.`);

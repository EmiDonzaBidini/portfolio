// Post-build: pre-renderiza el portfolio a HTML estático (ES en la raíz, EN en /en/)
// y genera sitemap.xml y llms.txt a partir del mismo contenido de App.tsx.
//
// Por qué: muchos crawlers de IA (GPTBot, ClaudeBot, PerplexityBot…) no ejecutan
// JavaScript. Sin esto, ven un <div id="root"></div> vacío.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = "https://emidonzabidini.github.io/portfolio/";
const DIST = path.resolve("dist");
const SSR_DIR = path.resolve("dist-ssr");

const ssr = await import(
  pathToFileURL(path.join(SSR_DIR, "entry-server.js")).href
);
const { render, content, skillGroups, tools, heroTags, expertise, EMAIL, LINKEDIN } = ssr;

const today = new Date().toISOString().slice(0, 10);
const urlFor = (lang) => (lang === "en" ? `${SITE}en/` : SITE);
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ── JSON-LD (schema.org) ─────────────────────────────────── */
function jsonLd(lang) {
  const t = content[lang];
  const current = t.experience.items[0];
  const educationOrgs = [...new Set(
    t.certs.items
      .filter((c) => ["Máster", "Master's", "Grado", "Degree"].includes(c.type))
      .map((c) => c.institution),
  )];

  const person = {
    "@type": "Person",
    "@id": `${SITE}#person`,
    name: "Emilia Donza Bidini",
    givenName: "Emilia",
    familyName: "Donza Bidini",
    jobTitle: current.role,
    description: t.meta.description,
    worksFor: { "@type": "Organization", name: current.company },
    address: { "@type": "PostalAddress", addressLocality: "Buenos Aires", addressCountry: "AR" },
    email: `mailto:${EMAIL}`,
    image: `${SITE}profile.jpg`,
    url: SITE,
    sameAs: [LINKEDIN],
    knowsLanguage: ["es", "en"],
    knowsAbout: [...new Set([...heroTags, ...skillGroups.flatMap((g) => g.skills)])],
    alumniOf: educationOrgs.map((name) => ({ "@type": "EducationalOrganization", name })),
    hasCredential: t.certs.items.map((c) => ({
      "@type": "EducationalOccupationalCredential",
      name: c.title,
      credentialCategory: c.type,
      recognizedBy: { "@type": "Organization", name: c.institution },
    })),
  };

  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE}#website`,
        url: SITE,
        name: "Emilia Donza Bidini",
        inLanguage: ["es", "en"],
      },
      {
        "@type": "ProfilePage",
        "@id": `${urlFor(lang)}#profile`,
        url: urlFor(lang),
        name: t.meta.title,
        description: t.meta.description,
        inLanguage: lang,
        dateModified: today,
        isPartOf: { "@id": `${SITE}#website` },
        mainEntity: { "@id": `${SITE}#person` },
      },
      person,
    ],
  };
  // "</" dentro de un <script> cerraría la etiqueta antes de tiempo
  return JSON.stringify(graph).replace(/</g, "\\u003c");
}

/* ── <head> por idioma ────────────────────────────────────── */
function head(lang) {
  const t = content[lang];
  const url = urlFor(lang);
  const ogImage = `${SITE}og.jpg`;
  return `
    <title>${esc(t.meta.title)}</title>
    <meta name="description" content="${esc(t.meta.description)}" />
    <meta name="author" content="Emilia Donza Bidini" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="es" href="${urlFor("es")}" />
    <link rel="alternate" hreflang="en" href="${urlFor("en")}" />
    <link rel="alternate" hreflang="x-default" href="${urlFor("es")}" />
    <link rel="alternate" type="text/markdown" title="LLM-friendly profile" href="${SITE}llms.txt" />
    <link rel="sitemap" type="application/xml" href="${SITE}sitemap.xml" />

    <meta property="og:type" content="profile" />
    <meta property="og:site_name" content="Emilia Donza Bidini" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${esc(t.meta.title)}" />
    <meta property="og:description" content="${esc(t.hero.headlineRest)}" />
    <meta property="og:image" content="${ogImage}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Emilia Donza Bidini · ${esc(t.hero.available)}" />
    <meta property="og:locale" content="${lang === "es" ? "es_AR" : "en_US"}" />
    <meta property="og:locale:alternate" content="${lang === "es" ? "en_US" : "es_AR"}" />
    <meta property="profile:first_name" content="Emilia" />
    <meta property="profile:last_name" content="Donza Bidini" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(t.meta.title)}" />
    <meta name="twitter:description" content="${esc(t.hero.headlineRest)}" />
    <meta name="twitter:image" content="${ogImage}" />

    <script type="application/ld+json">${jsonLd(lang)}</script>
  `;
}

/* ── HTML de cada idioma ──────────────────────────────────── */
const template = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const SEO_BLOCK = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;
if (!SEO_BLOCK.test(template) || !template.includes('<div id="root"></div>')) {
  throw new Error("prerender: index.html no tiene los marcadores esperados");
}

for (const lang of ["es", "en"]) {
  const html = template
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(SEO_BLOCK, `<!--seo:start-->${head(lang)}<!--seo:end-->`)
    .replace('<div id="root"></div>', `<div id="root">${render(lang)}</div>`);
  const outDir = lang === "en" ? path.join(DIST, "en") : DIST;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), html);
}

/* ── sitemap.xml ──────────────────────────────────────────── */
const alternates = ["es", "en"]
  .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlFor(l)}" />`)
  .join("\n");
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${["es", "en"]
  .map(
    (l) => `  <url>
    <loc>${urlFor(l)}</loc>
    <lastmod>${today}</lastmod>
${alternates}
    <xhtml:link rel="alternate" hreflang="x-default" href="${urlFor("es")}" />
  </url>`,
  )
  .join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(DIST, "sitemap.xml"), sitemap);

/* ── llms.txt (resumen en Markdown para LLMs, https://llmstxt.org) ── */
const en = content.en;
const es = content.es;
const md = [];
md.push("# Emilia Donza Bidini");
md.push("");
md.push(
  `> ${en.experience.items[0].role} at ${en.experience.items[0].company}. B2B Marketing & Growth professional based in Buenos Aires, Argentina. ${en.hero.headlineRest}`,
);
md.push("");
md.push(`- Portfolio (Spanish): ${urlFor("es")}`);
md.push(`- Portfolio (English): ${urlFor("en")}`);
md.push(`- LinkedIn: ${LINKEDIN}`);
md.push(`- Email: ${EMAIL}`);
md.push(`- CV (EN): ${SITE}cv/Emilia-Donza-Bidini-CV-EN.pdf`);
md.push(`- CV (ES): ${SITE}cv/Emilia-Donza-Bidini-CV-ES.pdf`);
md.push(`- Languages: Spanish (native), English (advanced)`);
md.push(`- Core expertise: ${heroTags.join(", ")}`);
md.push("");
md.push("## About");
md.push("");
md.push(en.about.p1);
md.push("");
md.push(en.about.p2);
md.push("");
md.push("## Key results");
md.push("");
for (const s of en.hero.stats) md.push(`- ${s.num} ${s.label}`);
md.push("");
md.push("## Experience");
for (const x of en.experience.items) {
  md.push("");
  md.push(`### ${x.role} — ${x.company}`);
  md.push(`${x.period} · ${x.location}`);
  md.push("");
  md.push(x.description);
  md.push("");
  md.push(`Focus: ${x.tags.join(", ")}`);
}
md.push("");
md.push("## Selected cases");
for (const p of en.projects.items) {
  md.push("");
  md.push(`### ${p.title} (${p.category})`);
  md.push(`- Challenge: ${p.problem}`);
  md.push(`- What I did: ${p.work}`);
  md.push(`- Result: ${p.result}`);
}
md.push("");
md.push("## Strategic events");
md.push("");
md.push(en.events.intro);
md.push("");
for (const e of en.events.items) md.push(`- **${e.title}** (${e.type}): ${e.description} Impact: ${e.impact}.`);
md.push("");
md.push("## Education and certifications");
md.push("");
for (const c of en.certs.items) md.push(`- ${c.title} — ${c.institution} (${c.year}, ${c.type})`);
md.push("");
md.push("## Skills");
md.push("");
for (const g of skillGroups) md.push(`- ${g.label}: ${g.skills.join(", ")}`);
md.push(`- Tools: ${tools.join(", ")}`);
md.push("");
md.push("## What I bring");
md.push("");
for (const d of en.diff.items) md.push(`- **${d.title}**: ${d.desc}`);
md.push(`- Areas of expertise: ${expertise.join(", ")}`);
md.push("");
md.push("## Resumen en español");
md.push("");
md.push(
  `Emilia Donza Bidini es ${es.experience.items[0].role} en ${es.experience.items[0].company} (Buenos Aires, Argentina). ${es.about.p1}`,
);
md.push("");
md.push(`Última actualización / Last updated: ${today}`);
md.push("");
fs.writeFileSync(path.join(DIST, "llms.txt"), md.join("\n"));

fs.rmSync(SSR_DIR, { recursive: true, force: true });
console.log("✓ prerender: dist/index.html, dist/en/index.html, sitemap.xml, llms.txt");

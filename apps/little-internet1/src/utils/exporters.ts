import type { PersonalSite } from '../types.ts';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateRssXml(site: PersonalSite): string {
  const publicEntries = site.entries
    .filter((e) => e.visibility === 'public')
    .sort((a, b) => b.date.localeCompare(a.date));

  const siteUrl = `https://${site.handle}`;
  const itemsXml = publicEntries
    .map((entry) => {
      const page = site.livingPages.find((p) => p.id === entry.livingPageId);
      const pubDate = new Date(`${entry.date}T09:00:00Z`).toUTCString();
      return `    <item>
      <title>${escapeXml(entry.title)}</title>
      <link>${escapeXml(`${siteUrl}/#entry/${entry.id}`)}</link>
      <guid isPermaLink="false">${escapeXml(`${site.id}-${entry.id}`)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(page?.title ?? entry.kind)}</category>
      <description>${escapeXml(entry.content)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(site.title)}</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>${escapeXml(site.subtitle)}</description>
    <language>en-us</language>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;
}

export function generateStaticHtmlSite(site: PersonalSite): string {
  const publicEntries = site.entries
    .filter((e) => e.visibility === 'public')
    .sort((a, b) => b.date.localeCompare(a.date));

  const approvedGuestbook = site.guestbook.filter((g) => g.approved);

  const pagesHtml = site.livingPages
    .map((page) => {
      const pageEntries = publicEntries.filter((e) => e.livingPageId === page.id);
      if (pageEntries.length === 0) return '';
      const entriesHtml = pageEntries
        .map(
          (entry) => `
        <article class="entry" id="entry-${escapeHtml(entry.id)}">
          <div class="meta">${escapeHtml(entry.date)} &middot; ${escapeHtml(entry.kind)}${entry.location ? ` &middot; ${escapeHtml(entry.location)}` : ''}</div>
          <h3>${escapeHtml(entry.title)}</h3>
          ${entry.imageDataUrl ? `<img src="${entry.imageDataUrl}" alt="${escapeHtml(entry.title)}" class="entry-img" />` : ''}
          <p>${escapeHtml(entry.content)}</p>
        </article>`
        )
        .join('\n');

      return `
      <section class="living-page">
        <h2>${escapeHtml(page.title)}</h2>
        <p class="page-sub">${escapeHtml(page.subtitle)}</p>
        ${entriesHtml}
      </section>`;
    })
    .join('\n');

  const guestbookHtml = approvedGuestbook.length
    ? approvedGuestbook
        .map(
          (g) => `
      <div class="gb-item">
        <div class="meta">${escapeHtml(g.author)}${g.siteHandle ? ` (${escapeHtml(g.siteHandle)})` : ''} &middot; ${escapeHtml(g.date)}${g.isTribute ? ' &middot; Tribute Candle' : ''}</div>
        <p>${escapeHtml(g.message)}</p>
      </div>`
        )
        .join('\n')
    : '<p class="muted">No guestbook notes yet.</p>';

  const linksHtml = site.friendDoors
    .map(
      (d) =>
        `<li><strong>${escapeHtml(d.title)}</strong> (${escapeHtml(d.handle)}) &mdash; ${escapeHtml(d.note)}</li>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(site.title)}</title>
  <style>
    body { font-family: Georgia, serif; background: #FAF8F4; color: #1C1917; max-width: 740px; margin: 0 auto; padding: 48px 24px; line-height: 1.7; }
    header { border-bottom: 1px solid #E5E0D8; padding-bottom: 24px; margin-bottom: 36px; }
    .handle { font-family: monospace; font-size: 13px; color: #57534E; }
    h1 { font-size: 36px; margin: 8px 0; line-height: 1.2; }
    .subtitle { color: #57534E; font-size: 17px; margin: 0; }
    .preservation { background: #F3EFE7; border: 1px solid #E5E0D8; padding: 16px 20px; border-radius: 10px; margin-bottom: 32px; font-size: 14px; }
    .living-page { margin-bottom: 48px; }
    .living-page h2 { font-size: 24px; border-bottom: 1px solid #E5E0D8; padding-bottom: 8px; }
    .page-sub { color: #57534E; font-size: 14px; margin-top: -4px; margin-bottom: 24px; }
    .entry { margin-bottom: 32px; padding-bottom: 24px; border-bottom: 1px dashed #E5E0D8; }
    .entry h3 { margin: 6px 0 10px; font-size: 20px; }
    .entry-img { max-width: 100%; border-radius: 8px; margin: 12px 0; }
    .meta { font-family: monospace; font-size: 12px; color: #78716C; }
    .gb-item { padding: 12px 0; border-bottom: 1px solid #EFECE6; }
    footer { margin-top: 56px; padding-top: 24px; border-top: 1px solid #E5E0D8; font-size: 13px; color: #78716C; }
  </style>
</head>
<body>
  <header>
    <div class="handle">${escapeHtml(site.handle)} &middot; Visitor #${String(site.hitCount).padStart(6, '0')}</div>
    <h1>${escapeHtml(site.title)}</h1>
    <p class="subtitle">${escapeHtml(site.subtitle)}</p>
  </header>

  ${
    site.preservation.enabled
      ? `<div class="preservation"><strong>Open Memory Archive</strong><br/>${escapeHtml(site.preservation.dedication)}</div>`
      : ''
  }

  <section>
    <h2>Answering Machine Greeting</h2>
    <p><em>"${escapeHtml(site.answeringMachine.greetingText)}"</em></p>
  </section>

  ${pagesHtml}

  <section>
    <h2>Webgarden (${site.garden.plants.length} plants kept)</h2>
    <ul>
      ${site.garden.plants.map((p) => `<li>${escapeHtml(p.name)} (${escapeHtml(p.species)}, planted ${escapeHtml(p.plantedDate)})</li>`).join('\n      ')}
    </ul>
  </section>

  <section>
    <h2>Guestbook</h2>
    ${guestbookHtml}
  </section>

  <section>
    <h2>Corners I Love</h2>
    <ul>${linksHtml}</ul>
  </section>

  <footer>
    Exported from Little Internet as a self-contained static web page. You own your corner.
  </footer>
</body>
</html>`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

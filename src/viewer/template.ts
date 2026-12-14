import { VIEWER_CSS } from './styles.ts';
import { VIEWER_JS } from './client.ts';

export const SITE_URL = 'https://mapmyenterprise.com';

/** Escape text for use in HTML text and attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ShellOptions {
  title: string;
  lang: string;
  dataJson: string;
}

/** The static page shell. Everything visible is rendered by the client script from the embedded data. */
export function htmlShell(opts: ShellOptions): string {
  const title = escapeHtml(opts.title);
  return [
    '<!DOCTYPE html>',
    '<html lang="' + escapeHtml(opts.lang) + '" data-theme="light">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="generator" content="mapmyenterprise Map Viewer">',
    '<meta name="color-scheme" content="light dark">',
    '<title>' + title + '</title>',
    '<style>' + VIEWER_CSS + '</style>',
    '</head>',
    '<body>',
    '<a class="sr-only" href="#view">Skip to the map</a>',
    '<header class="masthead" id="masthead"><h1>' + title + '</h1></header>',
    '<nav class="toolbar" aria-label="Views and tools">',
    '<div class="tabs" id="tabs" role="tablist" aria-label="Views"></div>',
    '<div class="controls">',
    '<div class="search"><label class="sr-only" for="q">Search the map</label><input id="q" type="search" placeholder="Search (press /)" autocomplete="off"></div>',
    '<label class="control-label" for="heat">Heatmap</label><select id="heat"></select>',
    '<button type="button" class="btn" id="theme" aria-pressed="false">Dark theme</button>',
    '<button type="button" class="btn btn-primary" id="print">Print poster</button>',
    '</div>',
    '</nav>',
    '<div class="layout" id="layout">',
    '<main id="view" role="tabpanel" tabindex="-1"><noscript><p class="empty">The Map Viewer needs JavaScript. The same content is in the Markdown report (exports/report.md).</p></noscript></main>',
    '<aside class="detail" id="detail" aria-live="polite" hidden></aside>',
    '</div>',
    '<footer><span>Made with /mapmyenterprise \u00b7 <a href="' + SITE_URL + '">mapmyenterprise.com</a></span><span id="generator"></span></footer>',
    '<script type="application/json" id="mme-data">' + opts.dataJson + '</script>',
    '<script>' + VIEWER_JS + '</script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

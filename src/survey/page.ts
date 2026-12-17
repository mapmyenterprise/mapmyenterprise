import type { SurveyPack } from '../core/survey.ts';
import { embedJson } from '../viewer/render.ts';
import { escapeHtml, SITE_URL } from '../viewer/template.ts';
import { SURVEY_CSS } from './styles.ts';
import { SURVEY_JS } from './client.ts';

/**
 * The survey as one self-contained page. "server": opened from `mapmyenterprise survey`, answers are saved to the
 * map folder. "file": a file to send to somebody, who sends the downloaded answers back.
 */
export function renderSurveyHtml(pack: SurveyPack, mode: 'server' | 'file'): string {
  const title = escapeHtml(pack.name);
  const intro =
    mode === 'server'
      ? 'Answer what you can. Every click is saved on this computer, so you can stop and come back at any time.'
      : 'Answer what you can. Nothing is sent anywhere: your answers stay in this browser until you download them and send the file back.';
  const end =
    mode === 'server'
      ? '<p id="end">Done? Your answers are saved. Tell your AI agent, or bring them into the map with <code>mapmyenterprise survey import</code>.</p><div class="actions"><button type="button" id="copy">Copy as text</button><span id="hint" role="status"></span></div>'
      : '<p id="end">Done? Download your answers and send the file back to the person who sent you this page.</p><div class="actions"><button type="button" class="primary" id="download">Download answers</button><button type="button" id="copy">Copy as text</button><span id="hint" role="status"></span></div>';
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    // Nothing is loaded from or sent to another host.
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'self\'; img-src data:; base-uri \'none\'; form-action \'none\'">',
    '<meta name="robots" content="noindex">',
    '<title>' + title + ' – survey</title>',
    '<link rel="icon" href="data:,">',
    '<style>' + SURVEY_CSS + '</style>',
    '</head>',
    '<body>',
    '<header>',
    '<h1>' + title + '</h1>',
    '<p>' + intro + '</p>',
    '<div class="role"><label for="by">Your role</label><input type="text" id="by" maxlength="80" autocomplete="organization-title" placeholder="e.g. Head of Sales"><small>Shown as the source of your answers. A role, not your name.</small></div>',
    '</header>',
    '<div class="bar"><div class="in"><div class="row"><span id="progress"></span><span id="saved" role="status"></span><label><input type="checkbox" id="open"> Only unanswered</label></div><div class="track"><div id="bar"></div></div><nav id="nav" aria-label="Sections"></nav></div></div>',
    '<main id="main"><noscript><p class="empty">This page needs JavaScript.</p></noscript></main>',
    '<footer>' + end + '<p class="small">Made with <a href="' + SITE_URL + '">mapmyenterprise.com</a> · ' + escapeHtml(pack.organisation) + ' · ' + escapeHtml(pack.generated) + '</p></footer>',
    '<script type="application/json" id="survey-data">' + embedJson({ mode, pack }) + '</script>',
    '<script>' + SURVEY_JS + '</script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

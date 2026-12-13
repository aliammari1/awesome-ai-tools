import { prepareBatch } from './prepare-batch.mjs';
import { parseIssueBody } from './issue-to-record.mjs';

const escape = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// Only an actual response from the submitter after a maintainer counts.
// Ignore automated reviews and bystanders. This is a queue hint, never a decision.
export function contributorReplied(item) {
  const submitter = item.author?.login;
  if (!submitter) return false;
  const activity = [...(item.comments ?? []), ...(item.reviews ?? [])]
    .filter(
      (event) =>
        !event.isMinimized &&
        event.author?.login &&
        !/(?:\[bot\]|^app\/)/i.test(event.author.login),
    )
    .sort(
      (a, b) => Date.parse(a.submittedAt ?? a.createdAt) - Date.parse(b.submittedAt ?? b.createdAt),
    );
  let asked = false;
  let replied = false;
  for (const event of activity) {
    if (event.author.login === submitter) {
      if (asked) replied = true;
    } else if (['OWNER', 'MEMBER', 'COLLABORATOR'].includes(event.authorAssociation)) {
      asked = true;
      replied = false;
    }
  }
  return replied;
}

// Why a set of selected rows cannot be staged together, or '' when it can. The page runs this
// same function (inlined via toString), so keep it self-contained.
export function selectionProblem(rows) {
  const blocked = rows.filter((row) => !row.eligible);
  if (blocked.length) return blocked.map((row) => '#' + row.id + ' ' + row.why).join(' ');
  const seen = new Map();
  for (const row of rows) {
    if (!row.slug) continue;
    if (seen.has(row.slug))
      return '#' + seen.get(row.slug) + ' and #' + row.id + ' would both create ' + row.slug + '.';
    seen.set(row.slug, row.id);
  }
  return '';
}

export function renderInbox(items, issues, options = { existing: [] }) {
  // Why a row cannot be staged, or '' when it can. Only validation failures are caught.
  function ineligibility(id) {
    try {
      prepareBatch([id], issues, options);
      return '';
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'Error') throw error;
      return error.message;
    }
  }
  const fields = new Map(issues.map((i) => [i.number, parseIssueBody(i.body)]));
  // The slug each issue would stage as, so a selection that collides can be refused together.
  const slugs = new Map();
  for (const issue of issues) {
    try {
      slugs.set(
        Number(issue.number),
        prepareBatch([Number(issue.number)], issues, options)[0].result.slug,
      );
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'Error') throw error;
    }
  }
  const rows = items
    .map((item) => {
      const f = item.kind === 'issue' ? fields.get(item.number) : null;
      const id = Number(item.number);
      const reasons = item.flags.map(escape).join('<br>');
      const blockedBy = item.kinds.filter((k) =>
        ['not-a-submission', 'malformed', 'needs-evidence', 'duplicate'].includes(k),
      );
      const why = !f
        ? item.kind === 'pr'
          ? 'Pull requests are reviewed on GitHub, not staged here.'
          : 'Not an issue form submission.'
        : blockedBy.length
          ? 'Flagged: ' + blockedBy.join(', ') + '.'
          : ineligibility(id);
      const canSelect = !why;
      return `<article data-replied="${!!item.replied}" data-group="${escape(item.class)}">
  <input type="checkbox" data-eligible="${canSelect}" data-slug="${escape(slugs.get(id) ?? '')}" data-why="${escape(why)}" value="${id}" aria-label="Select item ${id}">
  <div><a target="_blank" rel="noreferrer" href="https://github.com/aliammari1/awesome-ai-tools/${item.kind === 'pr' ? 'pull' : 'issues'}/${id}">#${id} · ${escape(item.title)}</a>
  <p>${escape(item.author)} · ${item.ageDays} days · ${escape(item.hosts.join(', '))}</p>
  ${f?.url ? `<details><summary>Submission details</summary><p>${escape(f.description)}</p><p>${escape(f.distinct)}</p><p>Affiliation: ${escape(f.affiliation || 'Requires explicit disclosure')} ${escape(f.affiliationDetails)}</p><p>Evidence: ${escape(f.metadataSourceUrl)}</p></details>` : ''}</div>
  <div><b>${item.replied ? 'Contributor replied · ' : ''}${escape(item.class)}</b><p>${reasons}</p>${why ? `<p>Cannot stage: ${escape(why)}</p>` : ''}</div></article>`;
    })
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Maintainer inbox</title>
 <style>body{font:16px/1.45 system-ui;color:#262237;max-width:74rem;margin:3rem auto;padding:0 1rem}header{background:#f5f2fa;padding:1rem;position:sticky;top:0}input,select,button{font:inherit;padding:.45rem;max-width:100%;box-sizing:border-box}article{display:grid;grid-template-columns:1.2rem 2fr 1fr;gap:1rem;align-items:start;border-bottom:1px solid #cec6d4;padding:1rem 0;overflow-wrap:anywhere}article[hidden]{display:none}p{margin:.3rem 0;color:#59546b}a{color:#522397;font-weight:600}summary{cursor:pointer}output{display:block;overflow-wrap:anywhere;margin-top:.6rem}@media(max-width:640px){article{grid-template-columns:1.2rem 1fr}article div:last-child{grid-column:2}header{position:static}}</style>
 <h1>Maintainer inbox</h1><p>${items.length} open items · ${new Date().toISOString().slice(0, 10)} · Local review only. Flags require human confirmation.</p>
 <header><input aria-label="Search" placeholder="Name, author, domain or #" type="search"><select aria-label="Queue"><option value="">All queues</option><option value="replied">Contributor replied</option>${[...new Set(items.map((i) => i.class))].map((c) => `<option>${escape(c)}</option>`).join('')}</select> <button>Clear selection</button> <select id="decision" aria-label="Local decision"><option value="review">Review</option><option value="evidence">Request evidence</option><option value="duplicate">Consolidate</option><option value="decline">Decline</option><option value="stage">Stage proposals</option></select> <button id="save">Save local plan</button><output></output></header>
 ${rows}
 <script>
 ${selectionProblem.toString()}
 const search=document.querySelector('input'),group=document.querySelector('select'),out=document.querySelector('output');
 function refresh(){
 let visible=0;
 for(const row of document.querySelectorAll('article')){
 row.hidden=(group.value==='replied' ? row.dataset.replied!=='true' : !!(group.value && group.value!==row.dataset.group))||!row.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
 if(!row.hidden)visible++;
 }
 const selected=Array.from(document.querySelectorAll('input:checked'));
 const ids=selected.map(i=>i.value);
 const problem=selectionProblem(selected.map(i=>({id:i.value,slug:i.dataset.slug,eligible:i.dataset.eligible==='true',why:i.dataset.why})));
 out.textContent=visible+' visible · '+ids.length+' selected across filters. '+(ids.length?(problem?'Cannot stage: '+problem:'Stage locally with bun run batch '+ids.join(' ')):'');
 const ready=!problem;
 const action=document.querySelector('#decision').value;
 const save=document.querySelector('#save');
 save.disabled=!ids.length||(!ready&&action==='stage');
 save.onclick=()=>{
 const a=document.createElement('a');
 a.download=action+'-plan.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify({action,items:ids.map(Number)},null,2)],{type:'application/json'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 }
 document.addEventListener('input',refresh);
 document.querySelector('button').onclick=()=>{document.querySelectorAll('input:checked').forEach(i=>i.checked=false);refresh()};
 refresh();
 </script></html>`;
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkSubmission, productKey } from '../src/lib/submission.ts';
import { contributorReplied, renderInbox, selectionProblem } from '../scripts/maintainer-inbox.mjs';
import { prepareBatch } from '../scripts/prepare-batch.mjs';
import { parseAffiliation } from '../scripts/review-submission.mjs';

const shared = ['github.com', 'huggingface.co'];
const body = readFileSync('tests/fixtures/intake-issue.md', 'utf8');
const issue = { number: 1, author: { login: 'example' }, body };
test('preflight matches canonical product URLs but separates shared project sites', () => {
  assert.equal(productKey('https://www.Example.org/docs', shared), 'example.org');
  assert.equal(
    productKey('https://github.com/Owner/Repo.git/tree/main', shared),
    'github.com/owner/repo',
  );
  assert.notEqual(
    productKey('https://github.com/org/a', shared),
    productKey('https://github.com/org/b', shared),
  );
  assert.equal(checkSubmission('https://mint.gg/', shared).key, 'mint.gg');
  for (const value of [
    'http://example.org',
    'https://u:p@example.org',
    'https://127.0.0.1',
    'https://example.org/?utm_source=ad',
    'javascript:alert(1)',
  ])
    assert.ok(checkSubmission(value, shared).error);
});
test('batch validates all selections including cross-item duplicates before staging', () => {
  const options = { existing: [], categories: ['productivity'] };
  const second = {
    ...issue,
    number: 2,
    body: body
      .replaceAll('Zebra Scheduler', 'Giraffe Calendar')
      .replaceAll('zebra-scheduler', 'giraffe-calendar'),
  };
  const batch = prepareBatch([1, 2], [issue, second], options);
  assert.equal(batch.length, 2);
  assert.equal(
    batch[1].result.record.provenance.submissionUrl,
    'https://github.com/aliammari1/awesome-ai-tools/issues/2',
  );
  assert.throws(() => prepareBatch([1, 2], [issue, { ...issue, number: 2 }], options), /already/);
  assert.throws(() => prepareBatch([1, 2], [issue], options), /missing/);
  assert.throws(
    () =>
      prepareBatch(
        [1],
        [{ ...issue, body: body.replace('No affiliation with this tool or its vendor', '') }],
        options,
      ),
    /affiliation/,
  );
  assert.equal(options.existing.length, 0);
});
test('template instructions do not count as a disclosure', () => {
  const template = readFileSync('.github/pull_request_template.md', 'utf8');
  assert.equal(parseAffiliation(template).state, 'missing');
  assert.equal(
    parseAffiliation(template.replace('Affiliation:', 'Affiliation: I am the founder')).state,
    'affiliated',
  );
});
test('the local report escapes untrusted HTML', () => {
  const html = renderInbox(
    [
      {
        kind: 'issue',
        number: 1,
        title: '</a><script>alert(1)</script>',
        author: 'fake',
        hosts: [],
        flags: [],
        kinds: [],
        class: 'unflagged',
      },
    ],
    [issue],
  );
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('a reply remains visible until a maintainer answers, ignoring bots and bystanders', () => {
  const comment = (login, authorAssociation, day) => ({
    author: { login },
    authorAssociation,
    createdAt: '2026-12-0' + day + 'T12:00:00Z',
  });
  const item = {
    author: { login: 'maker' },
    reviews: [
      {
        author: { login: 'owner' },
        authorAssociation: 'OWNER',
        submittedAt: '2026-12-02T00:00:00Z',
      },
    ],
    comments: [comment('maker', 'NONE', 1)],
  };
  assert.equal(contributorReplied(item), false);
  item.comments.push(
    comment('maker', 'CONTRIBUTOR', 3),
    comment('ci[bot]', 'MEMBER', 4),
    comment('reader', 'NONE', 5),
  );
  assert.equal(contributorReplied(item), true);
  item.comments.push(comment('owner', 'OWNER', 6));
  assert.equal(contributorReplied(item), false);
});

test('old issue headings preserve disclosed relationships and license answers', () => {
  const legacy = body
    .replace('Affiliation disclosure', 'What is your relationship to the tool?')
    .replace('Why this is a distinct product', 'Why this tool belongs')
    .replace('Open source (optional)\n\nUnknown / Unsure', 'Open source (optional)\n\nNo')
    .replace(
      'Pricing or license evidence URL (optional)\n\n_No response_',
      'Pricing or license evidence URL (optional)\n\nhttps://example.org/license',
    )
    .replace('Open source (optional)', 'Is it Open Source? (Optional)');
  const [entry] = prepareBatch([1], [{ ...issue, body: legacy }], {
    existing: [],
    categories: ['productivity'],
  });
  assert.equal(entry.result.record.openSource, false);
  assert.equal(entry.result.record.provenance.affiliation, 'independent');
});

test('batch rejects missing authors, altered checklists, conflicting disclosures and unsupported claims', () => {
  for (const author of [null, {}])
    assert.throws(
      () => prepareBatch([1], [{ ...issue, author }], { existing: [] }),
      /eligible author/,
    );
  for (const altered of [
    body.replace('Zebra Scheduler Test Fixture', '_No response_'),
    body + '\n### Affiliation disclosure\nNo affiliation',
    body.replace(/- \[x\][^]*$/, '- [x] anything'),
    body.replace('Unknown / Unsure', 'free'),
  ]) {
    assert.throws(() => prepareBatch([1], [{ ...issue, body: altered }], { existing: [] }));
  }
});

test('the inbox shows why a row cannot be staged and marks selections that would collide', () => {
  const row = (number) => ({
    kind: 'issue',
    number,
    title: 'Same tool',
    author: 'example',
    hosts: [],
    flags: [],
    kinds: [],
    class: 'unflagged',
  });
  const twin = { ...issue, number: 2 };
  const html = renderInbox([row(1), row(2)], [issue, twin]);
  const slugs = [...html.matchAll(/data-eligible="true" data-slug="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(slugs.length, 2, 'each twin is eligible on its own');
  assert.equal(slugs[0], slugs[1], 'both would stage as the same record');
  const rows = slugs.map((slug, i) => ({ id: String(i + 1), slug, eligible: true, why: '' }));
  assert.equal(selectionProblem(rows), `#1 and #2 would both create ${slugs[0]}.`);
  assert.equal(selectionProblem(rows.slice(0, 1)), '');
  assert.equal(
    selectionProblem([{ id: '3', slug: '', eligible: false, why: 'Flagged: duplicate.' }]),
    '#3 Flagged: duplicate.',
  );
  assert.ok(html.includes('function selectionProblem'), 'the page runs the same check');

  const blocked = renderInbox([{ ...row(1), kinds: ['duplicate'] }], [issue]);
  assert.match(blocked, /data-eligible="false"/);
  assert.match(blocked, /Cannot stage: Flagged: duplicate\./);
});

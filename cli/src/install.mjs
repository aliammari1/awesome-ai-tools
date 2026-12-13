// Plain-JS port of src/lib/install.ts (types stripped, logic unchanged). Kept in sync by hand so
// this package has no cross-package imports. Actions come only from recorded metadata.
/**
 * Run / Install / Connect actions, derived only from recorded metadata.
 *
 * Dependency-free and erasable-syntax only, so the website, scripts and any future MCP or CLI
 * surface can share one source of truth. Nothing here guesses: an action exists only when the
 * record carries the field it comes from, and free-text install instructions are accepted only
 * when they parse as a plain command from a known runner. Anything else is dropped, never shown.
 */

export const protocolLabels = {
  'mcp-server': 'MCP server',
  'mcp-client': 'MCP client',
  'mcp-registry': 'MCP registry',
  'agent-skills': 'Agent Skills',
  a2a: 'A2A',
  openapi: 'OpenAPI',
  webmcp: 'WebMCP',
  'rest-api': 'REST API',
  'graphql-api': 'GraphQL API',
};

/** Executables accepted in recorded install text. Keep short and conservative. */
const RUNNERS = {
  npx: { channel: 'npx', stdio: true },
  bunx: { channel: 'bunx', stdio: true },
  uvx: { channel: 'uvx', stdio: true },
  pnpm: { channel: 'pnpm', sub: [['dlx']], stdio: true },
  yarn: { channel: 'yarn', sub: [['dlx']], stdio: true },
  pipx: { channel: 'pipx', sub: [['run']], stdio: true },
  docker: { channel: 'Docker', sub: [['run'], ['pull']], stdio: false },
  npm: { channel: 'npm', sub: [['install'], ['i'], ['exec']], stdio: false },
  pip: { channel: 'pip', sub: [['install']], stdio: false },
  pip3: { channel: 'pip', sub: [['install']], stdio: false },
  uv: { channel: 'uv', sub: [['tool', 'install']], stdio: false },
  brew: { channel: 'Homebrew', sub: [['install']], stdio: false },
  cargo: { channel: 'Cargo', sub: [['install']], stdio: false },
  go: { channel: 'Go', sub: [['install']], stdio: false },
  code: { channel: 'VS Code', sub: [['--install-extension']], stdio: false },
  ollama: { channel: 'Ollama', sub: [['run'], ['pull']], stdio: false },
  claude: { channel: 'Claude Code', sub: [['mcp', 'add']], stdio: false },
};

/** Characters allowed in a token. No quotes, no shell metacharacters, no whitespace. */
const TOKEN = /^[A-Za-z0-9@/_.:=+,~%-]+$/;
const MAX_COMMAND_LENGTH = 200;

// Docker run options that take no value. Any other option written without `=` takes the next token.
const DOCKER_RUN_FLAGS = new Set([
  '--rm',
  '--init',
  '--privileged',
  '--read-only',
  '--tty',
  '--publish-all',
  '--no-healthcheck',
  '--oom-kill-disable',
  '--sig-proxy',
  '--disable-content-trust',
  '--quiet',
  '--help',
]);
const DOCKER_SHORT_FLAGS = 'itdPq';

/**
 * Whether `docker run …` can serve MCP over stdio: stdin kept open (`-i`, `--interactive[=true]`)
 * and the container in the foreground (no `-d`/`--detach`). Only the options before the image
 * count; anything after it is the container's own command line.
 */
export function dockerServesStdio(tokens) {
  if (tokens[0] !== 'docker' || tokens[1] !== 'run') return false;
  let interactive = false;
  let detached = false;
  for (let i = 2; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '--' || !t.startsWith('-') || t === '-') break;
    if (t.startsWith('--')) {
      const [flag, value] = t.split('=', 2);
      const on = value === undefined || value === 'true';
      if (flag === '--interactive') interactive = on;
      else if (flag === '--detach') detached = on;
      else if (value === undefined && !DOCKER_RUN_FLAGS.has(flag)) i++;
      continue;
    }
    // A short cluster such as -it or -iv /data: flags one at a time; a value-taking letter takes the
    // rest of the cluster, or the next token when it ends the cluster.
    const letters = t.slice(1);
    for (let j = 0; j < letters.length; j++) {
      const c = letters[j];
      if (c === 'i') interactive = true;
      else if (c === 'd') detached = true;
      else if (!DOCKER_SHORT_FLAGS.includes(c)) {
        if (j === letters.length - 1) i++;
        break;
      }
    }
  }
  return interactive && !detached;
}

/**
 * Parse recorded install text into a validated command, or null. Docker `run` is the only
 * place a command is long-running and also needs `-i` for stdio: we never edit the command, we
 * only copy what the record says.
 */
export function parseCommand(raw) {
  if (!raw) return null;
  const text = raw.trim();
  if (!text || text.length > MAX_COMMAND_LENGTH || /[\r\n]/.test(text)) return null;
  const tokens = text.split(/ +/);
  if (!tokens.every((token) => TOKEN.test(token))) return null;
  const executable = tokens[0];
  const runner = Object.hasOwn(RUNNERS, executable) ? RUNNERS[executable] : undefined;
  if (!runner) return null;
  if (runner.sub) {
    const rest = tokens.slice(1);
    const sub = runner.sub.find((words) => words.every((word, i) => rest[i] === word));
    // The subcommand must be followed by a package, image or flag target.
    if (!sub || rest.length <= sub.length) return null;
  } else if (tokens.length < 2) {
    return null;
  }
  return { tokens, runner, executable };
}

function httpsUrl(raw) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Server names in client configs: lowercase letters, digits and dashes only. */
function serverName(id) {
  return (
    id
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'server'
  );
}

const json = (value) => JSON.stringify(value, null, 2);

function hostLabel(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host === 'github.com') return 'GitHub';
  if (host === 'gitlab.com') return 'GitLab';
  if (host === 'huggingface.co') return 'Hugging Face';
  return host;
}

/** MCP client snippets for one recorded MCP server entry. Empty when nothing connectable is recorded. */
function mcpActions(id, protocol) {
  const name = serverName(id);
  const remote = httpsUrl(protocol.install);
  if (remote) {
    return [
      {
        id: 'mcp-claude-code',
        group: 'mcp',
        label: 'Claude Code',
        kind: 'command',
        syntax: 'shell',
        text: `claude mcp add --transport http ${name} ${remote}`,
        note: 'Run in a terminal.',
      },
      {
        id: 'mcp-claude-desktop',
        group: 'mcp',
        label: 'Claude Desktop and claude.ai',
        kind: 'command',
        syntax: 'shell',
        text: remote,
        note: 'Add as a custom connector: Settings, Connectors, then paste this URL.',
      },
      {
        id: 'mcp-cursor',
        group: 'mcp',
        label: 'Cursor',
        kind: 'config',
        syntax: 'json',
        text: json({ mcpServers: { [name]: { url: remote } } }),
        note: 'Add to ~/.cursor/mcp.json, or .cursor/mcp.json in a project.',
      },
      {
        id: 'mcp-vscode',
        group: 'mcp',
        label: 'VS Code',
        kind: 'config',
        syntax: 'json',
        text: json({ servers: { [name]: { type: 'http', url: remote } } }),
        note: 'Add to .vscode/mcp.json in your workspace.',
      },
    ];
  }
  const parsed = parseCommand(protocol.install);
  if (!parsed) return [];
  if (parsed.executable === 'claude') {
    return [
      {
        id: 'mcp-claude-code',
        group: 'mcp',
        label: 'Claude Code',
        kind: 'command',
        syntax: 'shell',
        text: parsed.tokens.join(' '),
        note: 'Run in a terminal.',
      },
    ];
  }
  if (!parsed.runner.stdio && parsed.executable !== 'docker') return [];
  // An MCP client talks over stdin: a container started without -i closes it at once.
  if (parsed.executable === 'docker' && !dockerServesStdio(parsed.tokens)) return [];
  const [command, ...args] = parsed.tokens;
  const entry = { command, args };
  return [
    {
      id: 'mcp-claude-code',
      group: 'mcp',
      label: 'Claude Code',
      kind: 'command',
      syntax: 'shell',
      text: `claude mcp add ${name} -- ${parsed.tokens.join(' ')}`,
      note: 'Run in a terminal.',
    },
    {
      id: 'mcp-claude-desktop',
      group: 'mcp',
      label: 'Claude Desktop',
      kind: 'config',
      syntax: 'json',
      text: json({ mcpServers: { [name]: entry } }),
      note: 'Settings, Developer, Edit Config (claude_desktop_config.json). Restart the app afterwards.',
    },
    {
      id: 'mcp-cursor',
      group: 'mcp',
      label: 'Cursor',
      kind: 'config',
      syntax: 'json',
      text: json({ mcpServers: { [name]: entry } }),
      note: 'Add to ~/.cursor/mcp.json, or .cursor/mcp.json in a project.',
    },
    {
      id: 'mcp-vscode',
      group: 'mcp',
      label: 'VS Code',
      kind: 'config',
      syntax: 'json',
      text: json({ servers: { [name]: { type: 'stdio', ...entry } } }),
      note: 'Add to .vscode/mcp.json in your workspace. VS Code uses the servers key.',
    },
  ];
}

/**
 * Every action the record supports, in display order: commands to run or install, MCP client
 * configuration, documentation links, then the source repository. Returns an empty list when the
 * record carries nothing actionable.
 */
export function buildInstallActions(tool) {
  const actions = [];
  const seen = new Set();
  const push = (action) => {
    const key = action.group + '|' + (action.text ?? action.href ?? action.id);
    if (seen.has(key)) return;
    seen.add(key);
    actions.push(action);
  };

  for (const protocol of tool.protocols ?? []) {
    const label = protocolLabels[protocol.kind] ?? protocol.kind;
    const parsed = parseCommand(protocol.install);
    if (parsed && protocol.kind !== 'mcp-server') {
      push({
        id: `run-${protocol.kind}`,
        group: 'run',
        label: `${label}: ${parsed.runner.channel}`,
        kind: 'command',
        syntax: 'shell',
        text: parsed.tokens.join(' '),
      });
    }
    if (protocol.kind === 'mcp-server') {
      const runnable =
        parsed &&
        (parsed.runner.stdio || (parsed.executable === 'docker' && parsed.tokens[1] === 'run'));
      if (parsed && !runnable && parsed.executable !== 'claude') {
        push({
          id: 'install-mcp-server',
          group: 'install',
          label: `${label}: install with ${parsed.runner.channel}`,
          kind: 'command',
          syntax: 'shell',
          text: parsed.tokens.join(' '),
          note: 'Installs the server. Start it as its documentation says.',
        });
      }
      if (runnable && parsed.executable !== 'claude') {
        push({
          id: 'run-mcp-server',
          group: 'run',
          label: `${label}: run with ${parsed.runner.channel}`,
          kind: 'command',
          syntax: 'shell',
          text: parsed.tokens.join(' '),
          note: 'Starts the server in your terminal. Clients below launch it for you.',
        });
      }
      for (const action of mcpActions(tool.id, protocol)) push(action);
    }
  }

  for (const protocol of tool.protocols ?? []) {
    const href = httpsUrl(protocol.url);
    if (!href) continue;
    const label = protocolLabels[protocol.kind] ?? protocol.kind;
    push({
      id: `docs-${protocol.kind}`,
      group: 'docs',
      label: `${label} docs`,
      kind: 'link',
      href,
    });
  }

  const source = httpsUrl(tool.openness?.sourceUrl);
  if (source) {
    push({
      id: 'source',
      group: 'source',
      label: `Source on ${hostLabel(source)}`,
      kind: 'link',
      href: source,
    });
  }
  return actions;
}

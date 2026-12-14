export interface CommandHelp {
  name: string;
  usage: string;
  summary: string;
  options: [string, string][];
  examples?: string[];
}

export const COMMANDS: CommandHelp[] = [
  {
    name: 'init',
    usage: 'mapmyenterprise init [dir] --org <name> [options]',
    summary: 'Create a new map (mme.yaml and elements/) in dir (default: current folder).',
    options: [
      ['--org <name>', 'Organisation name (required)'],
      ['--industry <text>', 'Industry, ideally a catalog id (manufacturing, wholesale-distribution, professional-services)'],
      ['--size <text>', 'Size, e.g. "240 employees"'],
      ['--country <XX>', 'ISO country code'],
      ['--website <url>', 'Website, used in the research phase'],
      ['--occasion <id>', 'baseline | nis2-dora | ai-adoption | erp-replacement | m-and-a | reorganisation'],
      ['--catalog <id>', 'Capability catalog to use (repeatable)'],
      ['--force', 'Overwrite an existing mme.yaml (elements are kept)'],
    ],
    examples: ['mapmyenterprise init acme-map --org "ACME GmbH" --industry manufacturing --occasion ai-adoption'],
  },
  {
    name: 'status',
    usage: 'mapmyenterprise status [--model dir] [--json]',
    summary: 'Show counts, coverage per facet, phase progress and the top gaps.',
    options: [['--model <dir>', 'Model folder (default: nearest folder with mme.yaml)'], ['--json', 'Machine-readable output']],
  },
  {
    name: 'validate',
    usage: 'mapmyenterprise validate [--model dir] [--json]',
    summary: 'Validate the model against mme-core. Exit code 1 on errors.',
    options: [['--model <dir>', 'Model folder'], ['--json', 'Machine-readable output'], ['--strict', 'Also fail on warnings']],
  },
  {
    name: 'gaps',
    usage: 'mapmyenterprise gaps [--model dir] [--json] [--all]',
    summary: 'List gaps (G01–G15) and coverage per facet.',
    options: [['--model <dir>', 'Model folder'], ['--json', 'Machine-readable output'], ['--all', 'Include informational gaps']],
  },
  {
    name: 'catalog',
    usage: 'mapmyenterprise catalog list | show <id> | apply <id> [options]',
    summary: 'Browse capability catalogs or apply one to the model (as proposed capabilities).',
    options: [
      ['--model <dir>', 'Model folder (apply)'],
      ['--max-level <n>', 'Deepest level to show/apply, default 2'],
      ['--include <ids>', 'Comma-separated L1 ids to include'],
      ['--json', 'Machine-readable output'],
    ],
    examples: ['mapmyenterprise catalog show wholesale-distribution --max-level 3', 'mapmyenterprise catalog apply cross-industry'],
  },
  {
    name: 'import',
    usage: 'mapmyenterprise import <file.csv> [--type application] [--map "Column=field"...] [--apply]',
    summary: 'Import a CSV as elements with de-duplication. Shows the plan unless --apply is given.',
    options: [
      ['--model <dir>', 'Model folder'],
      ['--type <type>', 'Element type, default application'],
      ['--map <Column=field>', 'Column mapping (repeatable); field "ignore" drops a column'],
      ['--source <text>', 'Provenance source'],
      ['--apply', 'Write the elements (default is a dry run)'],
      ['--json', 'Machine-readable output'],
    ],
    examples: ['mapmyenterprise import apps.csv --map "System=name" --map "Hersteller=vendor" --apply'],
  },
  {
    name: 'export',
    usage: 'mapmyenterprise export [--format all|markdown|context|archimate|csv|mermaid|html] [--out dir]',
    summary: 'Write exports (default all formats into <model>/exports).',
    options: [['--model <dir>', 'Model folder'], ['--format <list>', 'Comma-separated formats or all (repeatable)'], ['--out <dir>', 'Output folder, relative to the current directory (default: <model>/exports)']],
    examples: ['mapmyenterprise export --format html,archimate'],
  },
  {
    name: 'mcp',
    usage: 'mapmyenterprise mcp [--model dir]',
    summary: 'Start the MCP server on stdio for the model folder (also MME_MODEL_DIR).',
    options: [['--model <dir>', 'Model folder (default: nearest folder with mme.yaml, else the current folder)']],
    examples: ['claude mcp add --transport stdio --scope user mapmyenterprise -- npx -y mapmyenterprise mcp'],
  },
  {
    name: 'setup',
    usage: 'mapmyenterprise setup [--agent claude-code|codex|cursor|copilot|gemini|all] [--global] [--dry-run]',
    summary: 'Install the /mapmyenterprise skills into your agent and print the MCP configuration.',
    options: [
      ['--agent <name>', 'claude-code (default) | codex | cursor | copilot | gemini | all'],
      ['--global', 'Install into your home folder instead of the current project'],
      ['--dry-run', 'Only show what would be copied'],
    ],
    examples: ['npx -y mapmyenterprise setup --agent claude-code --global'],
  },
];

export function commandHelp(c: CommandHelp): string {
  const lines = [`Usage: ${c.usage}`, '', c.summary, ''];
  if (c.options.length) {
    lines.push('Options:');
    for (const [o, d] of c.options) lines.push(`  ${o.padEnd(24)} ${d}`);
  }
  if (c.examples?.length) {
    lines.push('', 'Examples:');
    for (const e of c.examples) lines.push(`  ${e}`);
  }
  return lines.join('\n');
}


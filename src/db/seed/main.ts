// Reads the seed command options and starts the requested setup.
import { options, seed } from './seed';
import { parseArgs } from 'node:util';
import type { OptionDefinition } from './types';
import db from '..';
import { seedInitialSite } from './initial-site';

async function main() {
  const helpOptions = {
    ...options,
    help: { type: 'boolean' as const, short: 'h' },
  };
  const { values } = parseArgs({ options: helpOptions });

  if (values.help) {
    const entries = Object.entries<OptionDefinition>(options);

    const rows = entries.map(([key, value]) => {
      const shortPart = value.short ? `${value.short}, ` : '';

      return {
        short: shortPart,
        long: key,
        type: `(${value.type})`,
        description: value.description,
      };
    });

    const widths = {
      short: Math.max(...rows.map(r => r.short.length), 0),
      long: Math.max(...rows.map(r => r.long.length)),
      type: Math.max(...rows.map(r => r.type.length)),
    };

    const optionString = rows
      .map(
        r =>
          '  ' +
          r.short.padEnd(widths.short) +
          r.long.padEnd(widths.long + 2) +
          r.type.padEnd(widths.type + 2) +
          r.description
      )
      .join('\n');

    console.log(`\nArguments:\n${optionString}`);
  } else {
    if (Object.keys(values).length > 0) {
      const entries = Object.entries(values);
      const maxKey = Math.max(...entries.map(([k]) => k.length));
      const args = entries
        .map(([key, value]) => `  ${key.padEnd(maxKey)} : ${value}`)
        .join('\n');
      console.log(`\nArguments:\n${args}`);
    }

    if (values['initial-site']) {
      await seedInitialSite();
      console.log('Site data seeded.');
    } else {
      await seed();
    }
  }
}

main()
  .then(async () => {
    await db.$client.end();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await db.$client.end();
    process.exit(1);
  });

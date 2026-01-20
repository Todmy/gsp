/**
 * config command - Get/set configuration
 */

import { Command } from 'commander';
import { initDb, getConfig, setConfig, getAllConfig } from '../../core/db.js';
import type { Break } from '../../core/types.js';

export const configCommand = new Command('config')
  .description('Get or set configuration')
  .option('--db <path>', 'Path to database file')
  .option('--json', 'Output as JSON')
  .argument('[key]', 'Configuration key to get or set')
  .argument('[value]', 'Value to set')
  .action((key, value, options) => {
    initDb(options.db);

    // If no key provided, show all config
    if (!key) {
      const allConfig = getAllConfig();
      const configMap: Record<string, string> = {};

      for (const row of allConfig) {
        configMap[row.key] = row.value;
      }

      if (options.json) {
        // Parse into structured format for JSON output
        const config = {
          work_start: configMap['work_start'] || '09:00',
          work_end: configMap['work_end'] || '18:00',
          work_days: JSON.parse(configMap['work_days'] || '[1,2,3,4,5]') as number[],
          breaks: JSON.parse(configMap['breaks'] || '[]') as Break[],
          base_minutes: parseInt(configMap['base_minutes'] || '15', 10),
          minutes_per_10_lines: parseInt(configMap['minutes_per_10_lines'] || '1', 10),
          max_minutes: parseInt(configMap['max_minutes'] || '240', 10),
          random_offset_minutes: parseInt(configMap['random_offset_minutes'] || '3', 10),
        };
        console.log(JSON.stringify(config, null, 2));
      } else {
        console.log('');
        console.log('GSP Configuration');
        console.log('=================');
        console.log('');
        console.log('Work Schedule:');
        console.log(`  work_start:             ${configMap['work_start'] || '09:00'}`);
        console.log(`  work_end:               ${configMap['work_end'] || '18:00'}`);
        console.log(`  work_days:              ${configMap['work_days'] || '[1,2,3,4,5]'}`);
        console.log(`  breaks:                 ${configMap['breaks'] || '[]'}`);
        console.log('');
        console.log('Duration Estimation:');
        console.log(`  base_minutes:           ${configMap['base_minutes'] || '15'}`);
        console.log(`  minutes_per_10_lines:   ${configMap['minutes_per_10_lines'] || '1'}`);
        console.log(`  max_minutes:            ${configMap['max_minutes'] || '240'}`);
        console.log(`  random_offset_minutes:  ${configMap['random_offset_minutes'] || '3'}`);
        console.log('');
        console.log('Use: gsp config <key> <value> to set a value');
        console.log('');
      }
      return;
    }

    // If only key provided, show that value
    if (value === undefined) {
      const currentValue = getConfig(key);
      if (currentValue === undefined) {
        console.error(`Unknown config key: ${key}`);
        process.exit(1);
      }

      if (options.json) {
        console.log(JSON.stringify({ [key]: currentValue }));
      } else {
        console.log(`${key}: ${currentValue}`);
      }
      return;
    }

    // Set the value
    const validKeys = [
      'work_start',
      'work_end',
      'work_days',
      'breaks',
      'base_minutes',
      'minutes_per_10_lines',
      'max_minutes',
      'random_offset_minutes',
    ];

    if (!validKeys.includes(key)) {
      console.error(`Unknown config key: ${key}`);
      console.log(`\nValid keys: ${validKeys.join(', ')}`);
      process.exit(1);
    }

    // Validate time format
    if ((key === 'work_start' || key === 'work_end') && !/^\d{2}:\d{2}$/.test(value)) {
      console.error('Time must be in HH:MM format');
      process.exit(1);
    }

    // Validate numeric values
    const numericKeys = ['base_minutes', 'minutes_per_10_lines', 'max_minutes', 'random_offset_minutes'];
    if (numericKeys.includes(key)) {
      const num = parseInt(value, 10);
      if (isNaN(num) || num < 0) {
        console.error('Value must be a non-negative number');
        process.exit(1);
      }
      value = String(num);
    }

    // Validate JSON values
    if (key === 'work_days' || key === 'breaks') {
      try {
        JSON.parse(value);
      } catch {
        console.error('Value must be valid JSON');
        process.exit(1);
      }
    }

    setConfig(key, value);

    if (!options.json) {
      console.log(`Set ${key} = ${value}`);
    } else {
      console.log(JSON.stringify({ [key]: value, updated: true }));
    }
  });

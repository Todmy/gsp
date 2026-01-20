#!/usr/bin/env node
/**
 * GSP CLI - Git Scheduled Push
 */

import { Command } from 'commander';
import { serveCommand } from './commands/serve.js';
import { statusCommand } from './commands/status.js';
import { listCommand } from './commands/list.js';
import { addCommand } from './commands/add.js';
import { pauseCommand, resumeCommand, runCommand } from './commands/control.js';
import { configCommand } from './commands/config.js';
import { importCommand } from './commands/import.js';

const program = new Command();

program
  .name('gsp')
  .description('Git Scheduled Push - Automated commit scheduler')
  .version('3.0.0');

// Register commands
program.addCommand(serveCommand);
program.addCommand(statusCommand);
program.addCommand(listCommand);
program.addCommand(addCommand);
program.addCommand(pauseCommand);
program.addCommand(resumeCommand);
program.addCommand(runCommand);
program.addCommand(configCommand);
program.addCommand(importCommand);

// Parse arguments
program.parse();

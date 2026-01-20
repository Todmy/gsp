/**
 * serve command - Start the web server
 */

import { Command } from 'commander';
import { startServer } from '../../server/index.js';

export const serveCommand = new Command('serve')
  .description('Start the GSP web server')
  .option('-p, --port <port>', 'Port to listen on', '3847')
  .option('--db <path>', 'Path to database file')
  .action((options) => {
    const port = parseInt(options.port, 10);

    console.log('Starting GSP server...');

    startServer({
      port,
      dbPath: options.db,
    });
  });

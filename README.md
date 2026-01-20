# GSP — Git Scheduled Push

Automated git commit scheduler with web UI. Schedule commits to push at specific times, interleave multiple features, and copy commits across repos.

## Features

- **Web UI** — Visual queue management with drag-drop reordering
- **Cross-repo scheduling** — Copy commits between GitHub/GitLab repos
- **Multi-feature interleaving** — Mix commits from different features while preserving order
- **Smart duration estimation** — Auto-calculate commit duration from diff size
- **Work schedule aware** — Respects work hours, breaks, weekends

## Installation

```bash
# Clone
git clone git@github.com:Todmy/gsp.git
cd gsp

# Install dependencies
npm install

# Build
npm run build

# Install globally
npm link
```

## Usage

### Web UI

```bash
gsp serve                    # Start at http://localhost:3847
gsp serve --port 8080        # Custom port
```

### CLI

```bash
# Status and monitoring
gsp status                   # Show queue status
gsp list                     # List scheduled commits
gsp logs [n]                 # Show recent logs

# Queue control
gsp pause                    # Pause scheduling
gsp resume                   # Resume scheduling
gsp run                      # Process due commits now

# Add commits
gsp add                      # Interactive mode
gsp add --project myapp \
        --source feat/login \
        --target main \
        --all \
        --start "2026-01-21 09:00"

# Configuration
gsp config                   # Show current config
gsp config set work_start 09:00
gsp config set work_end 18:00
```

## Configuration

Work schedule is stored in SQLite database. Configure via CLI or web UI:

- `work_start` — Start of work day (default: 09:00)
- `work_end` — End of work day (default: 18:00)
- `work_days` — Working days (default: Mon-Fri)
- `breaks` — Break periods (e.g., lunch 13:00-14:00)

Duration estimation:
- `duration_base` — Minimum duration (default: 15 min)
- `duration_per_lines` — Minutes per 10 lines changed (default: 1)
- `duration_max` — Maximum duration (default: 240 min)
- `duration_offset` — Random offset for natural times (default: ±3 min)

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev                  # Starts backend + frontend with hot reload

# Run tests
npm test

# Lint
npm run lint

# Build for production
npm run build
```

## Architecture

See [docs/architecture.md](docs/architecture.md) for technical details.

## License

MIT

# The Ernie Archive

The official setlist archive, statistical database
and private setlisting toolkit for Ernie & The Band.

## Project Goals

- Preserve the band's complete performance history.
- Provide accurate, searchable musical statistics.
- Help the band make informed setlisting decisions.
- Maintain a single source of statistical truth.
- Support corrections without losing historical data.
- Keep ongoing operating costs as low as possible.

## Development Status

| Phase | Status |
|---|---|
| 1. Foundation | Complete |
| 2. Musical Classification & Data Structure | Complete |
| 3. Statistical Engine & New Features | Complete |
| 4. Statistical Display & Layout Standards | Planned |
| 5. Complete Visual Overhaul | Planned |
| 6. Private Band Tools | Planned |
| 7. Archive Manager & Infrastructure | Planned |
| 8. Internal Testing & Historical Review | Planned |
| 9. Public Launch | Planned |

The existing website continues to use the legacy
database and interface until the new system is
integrated and approved.

## Getting Started

### Requirements

- Node.js
- npm
- Git

The backend has been tested locally with Node.js
16.20.2. A supported Node.js LTS release is
recommended for future development.

### Installation

    git clone https://github.com/bigmanbalz/ernie-stats.git
    cd ernie-stats
    npm ci

### Standard Commands

| Command | Purpose |
|---|---|
| npm test | Run all registered backend tests |
| npm run test:core | Test individual statistical engines |
| npm run test:integration | Test integrated systems |
| npm run test:verbose | Show detailed test results |
| npm run build:archive | Generate and activate a local archive |

Archive generation uses the existing source database.
It does not fetch new setlists or deploy the website.

## How the System Works

1. Setlist.fm supplies historical performance data.
2. Musical classification identifies songs, jams,
   teases, transitions and related musical entries.
3. Identity resolution associates equivalent titles.
4. Statistical engines calculate historical statistics.
5. Band Tools use those same statistical results.
6. Public and private outputs are separated.
7. Validated database versions are stored locally.
8. Future interfaces consume the generated databases.

Statistical rules should be implemented in shared
backend modules rather than duplicated in interfaces.

## Project Structure

| Location | Responsibility |
|---|---|
| database/ | Source data and configuration |
| site/ | Existing website |
| reports/ | Legacy statistical reports |
| docs/ | Developer documentation |
| .github/workflows/ | Existing automation |
| build-*.js | Statistical and data-building modules |
| classify-*.js | Musical classification |
| validate-*.js | Validation and regression tests |
| generate-*.js | Database generation |
| run-validation-suite.js | Central test runner |

## Developer Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Statistical Rules](docs/STATISTICAL-RULES.md)
- [Data Reference](docs/DATA-REFERENCE.md)
- [Configuration](docs/CONFIGURATION.md)
- [Maintenance](docs/MAINTENANCE.md)

These documents are maintained alongside the code.

## Development Standards

- Preserve original source data and annotations.
- Keep statistical calculations deterministic.
- Separate calculations from presentation.
- Avoid duplicating statistical logic.
- Keep configuration centralized.
- Document statistical rules and exceptions.
- Add regression tests for significant changes.
- Validate changes before activating new databases.
- Never publish private administrative information.
- Preserve the last known working database.
- Stage only intended files when committing changes.

## Security

Generated public and private databases are separated,
but this separation is not authentication.

Generated statistical databases are stored outside
the Git repository by default:

    ~/.ernie-archive-builds/

Do not commit generated private databases, credentials,
API keys or authentication secrets.

Existing tracked review and configuration files require
a separate repository privacy review before launch.

## Current Limitations

- The new statistical engine is not yet connected
  to the live website.
- Existing automatic updates use the legacy pipeline.
- Historical classification reviews remain outstanding.
- Private authentication has not been implemented.
- Large statistical collections require optimization
  before public deployment.
- Node.js 16 is no longer supported upstream.

## Data Attribution

Historical setlist data is sourced from Setlist.fm.

The Ernie Archive provides additional classification,
statistical analysis and band-specific tools.

Official band website:
https://www.ernieandtheband.com/

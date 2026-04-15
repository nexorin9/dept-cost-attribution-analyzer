# Department Monthly Per-Visit Cost Attribution Factor Decomposition Analyzer

Decomposes monthly per-visit cost changes into contribution factors by DRG/drugs/consumables/operations, outputting an attribution waterfall chart and detailed CSV, allowing department heads to directly see the driving factors.

## Project Overview

This tool is used for hospital department cost analysis and attribution, helping department managers quickly identify key factors affecting monthly per-visit costs.

### Core Features

- **Multi-format Data Loading**: Supports CSV (medical record front page), JSON (billing details), Excel (HIS summary) three data formats
- **Attribution Calculation Engine**: Decomposes per-visit cost changes into DRG contribution, drug contribution, consumables contribution, operation contribution and other factors
- **Waterfall Chart Visualization**: Generates intuitive attribution decomposition waterfall chart (HTML format)
- **Multi-format Reports**: Supports HTML reports and CSV export
- **CLI Interactive Tool**: Command-line tool for easy integration and automation

### Tech Stack

- TypeScript + Node.js
- ECharts 5.x (chart visualization)
- Commander.js (CLI framework)
- Mocha + Chai (testing)

## Technical Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLI Layer                               │
│                   (Commander.js / commander)                     │
│  analyze subcommand  │  report subcommand  │  export subcommand │
└────────┬───────────────┬─────────────────────┬───────────────────┘
         │               │                     │
         ▼               ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Data Loading Layer                         │
│              UnifiedDataLoader (src/data/)                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ CsvLoader    │ │ JsonLoader   │ │ ExcelLoader  │              │
│  │ (MR Front)   │ │ (Billing)    │ │ (HIS Summ)   │              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
└────────┬───────────────┬─────────────────────┬───────────────────┘
         │               │                     │
         ▼               ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Attribution Engine Layer                      │
│              AttributionEngine (src/engine/)                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ DRG Contrib  │ │ Drug Contrib │ │ Consumables  │              │
│  │ calcDrg*()   │ │ calcDrug*()  │ │ calcConsum*()│              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ Op Contrib   │ │ Preprocessor│ │ Validator    │              │
│  │ calcOp*()    │ │ preprocessor│ │ validate*()  │              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
└────────┬─────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Report Layer                              │
│         HtmlReportGenerator          CsvExporter                 │
│  ┌────────────────────┐          ┌──────────────┐              │
│  │ waterfallRenderer  │          │ cli-table3   │              │
│  │ (ECharts Waterfall)│          │ (CLI Table)  │              │
│  └────────────────────┘          └──────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

### Data Flow Description

1. **Input**: Medical record front page (CSV), billing details (JSON), HIS summary (Excel)
2. **Processing**: UnifiedDataLoader loads and validates data → AttributionEngine calculates factor contributions
3. **Output**: Attribution results (JSON) + HTML waterfall report + CSV details

## Directory Structure

```
dept-cost-attribution-analyzer/
├── src/                    # Source code
│   ├── cli/               # CLI entry point
│   ├── data/              # Data loading module
│   ├── engine/             # Attribution calculation engine
│   ├── report/             # Report generator
│   └── visualizer/         # Visualization module
├── data/                   # Sample data
├── templates/              # HTML templates
├── test/                   # Test files
├── .gitignore
├── README.md
└── package.json
```

## Sample Data Description

The `data/` directory contains three sets of synthetic sample data for demonstration and analysis:

### Datasets

| File | Description | Records |
|------|-------------|---------|
| `mr_sample.csv` | Medical record front page data (3 departments, 2 periods, 5 DRGs) | 120 |
| `billing_sample.json` | Billing details (11 expense categories) | 1320 |
| `his_summary_sample.xlsx` | HIS expense summary (3 departments × 2 periods) | 6 |

### Data Structure

**Medical Record Front Page (mr_sample.csv)**:
- Department codes: D001 (Cardiology), D002 (Respiratory Medicine), D003 (Gastroenterology)
- Periods: 2024-01 (base period), 2024-02 (report period)
- DRGs: DRG-001 Acute MI, DRG-002 Heart Failure, DRG-003 Arrhythmia, DRG-004 Hypertension, DRG-005 Coronary Intervention
- 20 patients per department per period, 1 discharge per patient
- Total cost per person = DRG base cost (10000/10200/10400 CNY) + expense category configuration ratio

**Billing Details (billing_sample.json)**:
- 11 billing details per patient per period (Western medicine, Chinese patent medicine, consumables, interventional materials, surgery, anesthesia, examination, lab, bed, nursing, other)
- Costs allocated by DRG structure ratio (see `scripts/generate-sample-data.ts`)
- Report period costs approximately 10% higher than base period

**HIS Summary (his_summary_sample.xlsx)**:
- Base period (2024-01): Per-visit cost ~10,190 CNY, 20 discharges per department, total cost 203,800 CNY per department
- Report period (2024-02): Per-visit cost ~11,209 CNY, 20 discharges per department, total cost 224,180 CNY per department
- Per-visit cost change: ~+1,019 CNY (+10%)

### Data Notes

This sample data is synthetic, used to demonstrate the attribution analysis process. Data is designed to satisfy:
- Medical record front page total cost strictly equals the sum of billing detail amounts (difference=0)
- HIS summary per-visit cost = total cost / discharges, consistent with medical record front page data
- Billing details cover 11 expense categories, fully mapped to six attribution factors: drugs/consumables/operations/examinations/bed/other

## Installation

```bash
npm install
```

## Usage

### Prepare Data

Place the following files in the `data/` directory:
- `mr_sample.csv` - Medical record front page data (required, CSV format)
- `billing_sample.json` - Billing details (optional, JSON format)
- `his_summary_sample.xlsx` - HIS expense summary (required, Excel format)

**Data Format Description**:
- CSV files must contain headers, field names are case-insensitive
- JSON files are in array format, each record contains department, inpatient number, DRG, expense category and other fields
- Excel files read the first Sheet

### Complete Usage Flow

```bash
# Step 1: Execute attribution analysis (must specify base period and report period)
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --data-dir ./data \
  --output-dir ./output

# Step 2: Generate HTML report
npm run report -- \
  --result-file ./output/result.json \
  --output ./output/attribution-report.html

# Step 3: Export CSV file
npm run export -- \
  --result-file ./output/result.json \
  --output-dir ./output
```

### Run CLI Directly

```bash
# Analyze data (requires compilation first)
node dist/cli/index.js analyze \
  --base-period 2024-01 \
  --report-period 2024-02

# View usage examples
node dist/cli/index.js --examples

# View help
node dist/cli/index.js --help
node dist/cli/index.js analyze --help
node dist/cli/index.js report --help
node dist/cli/index.js export --help
```

### Typical Usage Scenarios

#### Scenario 1: Compare two consecutive months

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02
```

#### Scenario 2: Analyze a single department

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --dept Cardiology
```

#### Scenario 3: Use custom expense category mapping

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --category-map ./my-category-config.json
```

### CLI Command Reference

| Command | Description | Required Parameters |
|---------|-------------|---------------------|
| `analyze` | Execute attribution analysis | `--base-period`, `--report-period` |
| `report` | Generate HTML report | `--result-file` |
| `export` | Export CSV file | `--result-file` |

### Global Options

| Option | Description |
|--------|-------------|
| `--help` | Show help information |
| `--version` | Show version number |
| `--examples` | Show usage examples |
| `--verbose` | Show verbose logs |

## Development

```bash
# Compile TypeScript
npm run build

# Run tests
npm test

# Link global command
npm link
```

## Configuration

### Expense Category Mapping (category-map)

Custom expense category mapping rules can be specified via the `--category-map` parameter. Default configuration maps expense categories to attribution factors:

| Attribution Factor | Mapped Expense Categories |
|--------------------|---------------------------|
| Drugs | Western medicine, Chinese patent medicine |
| Consumables | Consumables, Interventional materials |
| Operations | Surgery, Anesthesia |
| Examinations | Examination, Lab |
| Bed | Bed, Nursing |
| Other | Other |

Custom configuration example (`my-category-config.json`):

```json
{
  "Drugs": ["Western medicine", "Chinese patent medicine"],
  "Consumables": ["Consumables", "High-value consumables"],
  "Operations": ["Surgery", "Anesthesia", "Interventional"],
  "Examinations": ["Examination", "Lab", "Imaging"],
  "Bed": ["Bed", "Nursing", "HVAC"],
  "Other": ["Other", "Meals", "Miscellaneous"]
}
```

### Environment Variables

The project supports the following environment variables (configurable via `.env` file):

| Variable | Description | Default |
|----------|-------------|---------|
| `DATA_DIR` | Data directory path | `./data` |
| `OUTPUT_DIR` | Output directory path | `./output` |
| `LOG_LEVEL` | Log level (info/warn/error) | `info` |

`.env` file creation example:

```bash
# Copy .env.example to .env and modify the following values
DATA_DIR=./data
OUTPUT_DIR=./output
LOG_LEVEL=info
```

### Attribution Factor Configuration

Attribution factors (in calculation priority order):
1. **DRG Contribution** — Cost contribution from DRG structure changes
2. **Drug Contribution** — Contribution from drug expense changes
3. **Consumables Contribution** — Contribution from consumables expense changes
4. **Operation Contribution** — Contribution from surgery, anesthesia and other operation expense changes
5. **Examination Contribution** — Contribution from examination and lab expense changes
6. **Bed Contribution** — Contribution from bed and nursing expense changes
7. **Other Contribution** — Contribution from unclassified expenses

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |

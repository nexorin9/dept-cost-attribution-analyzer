# 科室月均次费用贡献因子归因分解器

将科室月均次费用变化分解到病组/药品/耗材/操作各贡献因子，输出归因分解瀑布图与明细CSV，让科主任直接看到驱动因素。

## 项目概述

本工具用于医院科室成本分析与归因，帮助科室管理者快速识别影响月均次费用的关键因素。

### 核心功能

- **多格式数据加载**：支持 CSV（病案首页）、JSON（计费明细）、Excel（HIS汇总）三种数据格式
- **归因计算引擎**：将均次费用变化分解为病组贡献、药品贡献、耗材贡献、操作贡献等因子
- **瀑布图可视化**：生成直观的归因分解瀑布图（HTML格式）
- **多格式报告**：支持 HTML 报告和 CSV 导出
- **CLI 交互工具**：命令行工具便于集成和自动化

### 技术栈

- TypeScript + Node.js
- ECharts 5.x（图表可视化）
- Commander.js（CLI框架）
- Mocha + Chai（测试）

## 技术架构

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLI 交互层                               │
│                   (Commander.js / commander)                     │
│  analyze 子命令  │  report 子命令  │  export 子命令             │
└────────┬───────────────┬─────────────────────┬───────────────────┘
         │               │                     │
         ▼               ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                       数据加载层                                  │
│              UnifiedDataLoader (src/data/)                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ CsvLoader    │ │ JsonLoader   │ │ ExcelLoader  │              │
│  │ (病案首页)   │ │ (计费明细)   │ │ (HIS汇总)    │              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
└────────┬───────────────┬─────────────────────┬───────────────────┘
         │               │                     │
         ▼               ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                      归因计算引擎层                               │
│              AttributionEngine (src/engine/)                    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ 病组贡献因子 │ │ 药品贡献因子 │ │ 耗材贡献因子 │              │
│  │ calcDrg*()   │ │ calcDrug*()  │ │ calcConsum*()│              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐              │
│  │ 操作贡献因子 │ │ 数据预处理   │ │ 验证与汇总   │              │
│  │ calcOp*()    │ │ preprocessor │ │ validate*()  │              │
│  └──────────────┘ └──────────────┘ └──────────────┘              │
└────────┬─────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│                      报告生成层                                   │
│         HtmlReportGenerator          CsvExporter                 │
│  ┌────────────────────┐          ┌──────────────┐              │
│  │ waterfallRenderer  │          │ cli-table3   │              │
│  │ (ECharts 瀑布图)  │          │ (CLI 表格)   │              │
│  └────────────────────┘          └──────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

### 数据流说明

1. **输入**：病案首页（CSV）、计费明细（JSON）、HIS汇总（Excel）
2. **处理**：UnifiedDataLoader 加载并验证数据 → AttributionEngine 计算各因子贡献
3. **输出**：归因结果（JSON）+ HTML瀑布图报告 + CSV明细

## 目录结构

```
dept-cost-attribution-analyzer/
├── src/                    # 源代码
│   ├── cli/               # CLI 入口
│   ├── data/              # 数据加载模块
│   ├── engine/             # 归因计算引擎
│   ├── report/             # 报告生成器
│   └── visualizer/         # 可视化模块
├── data/                   # 示例数据
├── templates/              # HTML 模板
├── test/                   # 测试文件
├── .gitignore
├── README.md
└── package.json
```

## 示例数据说明

`data/` 目录下包含三组示例合成数据集，用于演示和分析：

### 数据集

| 文件 | 说明 | 记录数 |
|------|------|--------|
| `mr_sample.csv` | 病案首页数据（3个科室，2个期间，5个病组） | 120条 |
| `billing_sample.json` | 计费明细数据（11个费用大类） | 1320条 |
| `his_summary_sample.xlsx` | HIS费用汇总（3科室×2期间） | 6条 |

### 数据结构

**病案首页 (mr_sample.csv)**：
- 科室代码：D001（心内科）、D002（呼吸内科）、D003（消化内科）
- 期间：2024-01（基期）、2024-02（报告期）
- 病组：DRG-001 急性心肌梗死、DRG-002 心力衰竭、DRG-003 心律失常、DRG-004 高血压、DRG-005 冠脉介入
- 每科室每期20位患者，每位患者出院人次为1
- 每人总费用 = 病组基准费用（10000/10200/10400元）+ 费用大类配置比例

**计费明细 (billing_sample.json)**：
- 每位患者每期间11条计费明细（西药费、中成药费、耗材费、介入材料费、手术费、麻醉费、检查费、检验费、床位费、护理费、其他费）
- 费用按病组结构比例分配（详见 `scripts/generate-sample-data.ts`）
- 报告期费用较基期上涨约10%

**HIS汇总 (his_summary_sample.xlsx)**：
- 基期（2024-01）：均次费用约10,190元，每科出院20人次，每科总费用203,800元
- 报告期（2024-02）：均次费用约11,209元，每科出院20人次，每科总费用224,180元
- 均次费用变化：约+1,019元（+10%）

### 数据说明

本示例数据为合成数据，用于演示归因分析流程。数据设计满足以下特性：
- 病案首页总费用与计费明细金额之和严格相等（差值=0）
- HIS汇总的均次费用 = 总费用 / 出院人次，与病案首页数据一致
- 计费明细覆盖11个费用大类，完整映射到药品/耗材/操作/检查/床位/其他六类归因因子

## 安装

```bash
npm install
```

## 使用方法

### 准备数据

在 `data/` 目录下放置以下文件：
- `mr_sample.csv` - 病案首页数据（必选，CSV格式）
- `billing_sample.json` - 计费明细数据（可选，JSON格式）
- `his_summary_sample.xlsx` - HIS 费用汇总（必选，Excel格式）

**数据格式说明**：
- CSV 文件需包含表头，字段名不区分大小写
- JSON 文件为数组格式，每条记录包含科室、住院号、病组、费用大类等字段
- Excel 文件读取第一个 Sheet

### 完整使用流程

```bash
# 步骤1：执行归因分析（必须指定基期和报告期）
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --data-dir ./data \
  --output-dir ./output

# 步骤2：生成 HTML 报告
npm run report -- \
  --result-file ./output/result.json \
  --output ./output/attribution-report.html

# 步骤3：导出 CSV 文件
npm run export -- \
  --result-file ./output/result.json \
  --output-dir ./output
```

### 使用 CLI 直接运行

```bash
# 分析数据（需要先编译）
node dist/cli/index.js analyze \
  --base-period 2024-01 \
  --report-period 2024-02

# 查看使用示例
node dist/cli/index.js --examples

# 查看帮助
node dist/cli/index.js --help
node dist/cli/index.js analyze --help
node dist/cli/index.js report --help
node dist/cli/index.js export --help
```

### 典型使用场景

#### 场景1：对比相邻两个月的数据

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02
```

#### 场景2：指定单个科室分析

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --dept 心内科
```

#### 场景3：使用自定义费用分类映射

```bash
npm run analyze -- \
  --base-period 2024-01 \
  --report-period 2024-02 \
  --category-map ./my-category-config.json
```

### CLI 命令参考

| 命令 | 说明 | 必填参数 |
|------|------|----------|
| `analyze` | 执行归因分析 | `--base-period`, `--report-period` |
| `report` | 生成 HTML 报告 | `--result-file` |
| `export` | 导出 CSV 文件 | `--result-file` |

### 全局选项

| 选项 | 说明 |
|------|------|
| `--help` | 显示帮助信息 |
| `--version` | 显示版本号 |
| `--examples` | 显示使用示例 |
| `--verbose` | 显示详细日志 |

## 开发

```bash
# 编译 TypeScript
npm run build

# 运行测试
npm test

# 链接全局命令
npm link
```

## 配置

### 费用分类映射（category-map）

可通过 `--category-map` 参数指定自定义费用分类映射规则。默认配置将费用大类映射到归因因子：

| 归因因子 | 映射的费用大类 |
|----------|----------------|
| 药品 | 西药费、中成药费 |
| 耗材 | 耗材费、介入材料费 |
| 操作 | 手术费、麻醉费 |
| 检查 | 检查费、检验费 |
| 床位 | 床位费、护理费 |
| 其他 | 其他费 |

自定义配置示例（`my-category-config.json`）：

```json
{
  "药品": ["西药费", "中成药费"],
  "耗材": ["耗材费", "高值耗材费"],
  "操作": ["手术费", "麻醉费", "介入费"],
  "检查": ["检查费", "检验费", "影像费"],
  "床位": ["床位费", "护理费", "冷暖费"],
  "其他": ["其他费", "餐费", "杂费"]
}
```

### 环境变量

项目支持以下环境变量（可通过 `.env` 文件配置）：

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `DATA_DIR` | 数据目录路径 | `./data` |
| `OUTPUT_DIR` | 输出目录路径 | `./output` |
| `LOG_LEVEL` | 日志级别（info/warn/error） | `info` |

创建 `.env` 文件示例：

```bash
# 复制 .env.example 为 .env 并修改以下值
DATA_DIR=./data
OUTPUT_DIR=./output
LOG_LEVEL=info
```

### 归因因子配置

归因因子包括（按计算优先级）：
1. **病组贡献**（DRG）—— 按病组结构变化导致的费用贡献
2. **药品贡献** —— 药品费用变化对均次费用的贡献
3. **耗材贡献** —— 耗材费用变化对均次费用的贡献
4. **操作贡献** —— 手术、麻醉等操作费用变化的贡献
5. **检查贡献** —— 检查、检验费用变化的贡献
6. **床位贡献** —— 床位费、护理费变化的贡献
7. **其他贡献** —— 其他未分类费用的贡献

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8qaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |

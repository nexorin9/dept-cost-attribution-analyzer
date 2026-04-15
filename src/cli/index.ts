/**
 * CLI 命令行入口
 * 支持 analyze、report、export 三个子命令
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';

// 设置包信息
const program = new Command();
program
  .name('dept-cost-attribution-analyzer')
  .description(`
科室月均次费用贡献因子归因分解器

将科室月均次费用变化分解到病组/药品/耗材/操作各贡献因子，
输出归因分解瀑布图与明细CSV，让科主任直接看到驱动因素。

典型使用流程:
  1. analyze  - 执行归因分析，生成 result.json
  2. report   - 基于 result.json 生成 HTML 报告（含瀑布图）
  3. export   - 基于 result.json 导出 CSV 文件`)
  .version('1.0.0');

// 默认路径配置（可被环境变量覆盖）
const DEFAULT_DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const DEFAULT_OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(process.cwd(), 'output');

// ============= 使用示例输出函数 =============
function printExamples(): void {
  console.log(`
========================================
  dept-cost-attribution-analyzer 使用示例
========================================

【示例1：完整分析流程】

  # 步骤1：执行归因分析（分析2024年1月 vs 2024年2月的数据）
  dept-cost-attribution-analyzer analyze \
    --base-period 2024-01 \
    --report-period 2024-02 \
    --data-dir ./data \
    --output-dir ./output

  # 步骤2：生成 HTML 报告
  dept-cost-attribution-analyzer report \
    --result-file ./output/result.json \
    --output ./output/attribution-report.html

  # 步骤3：导出 CSV 文件
  dept-cost-attribution-analyzer export \
    --result-file ./output/result.json \
    --output-dir ./output

【示例2：使用 npm scripts】

  # 分析数据
  npm run analyze -- --base-period 2024-01 --report-period 2024-02

  # 生成报告
  npm run report -- --result-file output/result.json

  # 导出 CSV
  npm run export -- --result-file output/result.json

【示例3：指定单个科室分析】

  dept-cost-attribution-analyzer analyze \
    --base-period 2024-01 \
    --report-period 2024-02 \
    --dept 心内科

【示例4：使用自定义费用分类映射】

  dept-cost-attribution-analyzer analyze \
    --base-period 2024-01 \
    --report-period 2024-02 \
    --category-map ./my-category-config.json

【示例5：查看详细日志】

  dept-cost-attribution-analyzer analyze \
    --base-period 2024-01 \
    --report-period 2024-02 \
    --verbose

========================================
`);
}

// ============= analyze 子命令 =============
program
  .command('analyze')
  .description(`
执行归因分析，计算科室月均次费用的各因子贡献
需要指定基期和报告期，数据目录需包含病案首页(CSV)和/或计费明细(JSON)和/或HIS汇总(Excel)`)
  .requiredOption('--base-period <period>', '基期，格式：YYYY-MM（如 2024-01）')
  .requiredOption('--report-period <period>', '报告期，格式：YYYY-MM（如 2024-02）')
  .option('--data-dir <dir>', '数据目录路径（默认：./data）', DEFAULT_DATA_DIR)
  .option('--output-dir <dir>', '输出目录路径（默认：./output）', DEFAULT_OUTPUT_DIR)
  .option('--dept <name>', '指定科室名称（不指定则分析所有科室）')
  .option('--category-map <path>', '费用分类映射配置文件路径（JSON格式）')
  .addHelpText('after', `
使用示例:
  $ dept-cost-attribution-analyzer analyze --base-period 2024-01 --report-period 2024-02
  $ dept-cost-attribution-analyzer analyze -b 2024-01 -r 2024-02 --dept 心内科
  $ dept-cost-attribution-analyzer analyze -b 2024-01 -r 2024-02 --data-dir ./mydata --output-dir ./myoutput`)
  .action(async (options) => {
    const { analyze } = await import('./commands/analyze');
    await analyze(options);
  });

// ============= report 子命令 =============
program
  .command('report')
  .description(`
生成 HTML 报告，包含归因分解瀑布图和因子明细表格
需要先执行 analyze 命令生成 result.json 文件`)
  .requiredOption('--result-file <path>', '归因结果 JSON 文件路径（由 analyze 命令生成）')
  .option('--output <path>', '输出 HTML 报告路径（默认：与 result-file 同目录/attribution-report.html）')
  .addHelpText('after', `
使用示例:
  $ dept-cost-attribution-analyzer report --result-file ./output/result.json
  $ dept-cost-attribution-analyzer report -f ./output/result.json -o ./output/report.html`)
  .action(async (options) => {
    const { report } = await import('./commands/report');
    await report(options);
  });

// ============= export 子命令 =============
program
  .command('export')
  .description(`
导出 CSV 文件，包含汇总表、因子明细表、科室期间对比表
同时在控制台以表格形式显示结果
需要先执行 analyze 命令生成 result.json 文件`)
  .requiredOption('--result-file <path>', '归因结果 JSON 文件路径（由 analyze 命令生成）')
  .option('--output-dir <dir>', '输出目录路径（默认：与 result-file 同目录）', DEFAULT_OUTPUT_DIR)
  .addHelpText('after', `
使用示例:
  $ dept-cost-attribution-analyzer export --result-file ./output/result.json
  $ dept-cost-attribution-analyzer export -f ./output/result.json -o ./output`)
  .action(async (options) => {
    const { exportResult } = await import('./commands/export');
    await exportResult(options);
  });

// ============= 全局选项 =============
program
  .option('--verbose', '显示详细日志信息')
  .on('option:verbose', () => {
    process.env.VERBOSE = 'true';
  })
  .option('--examples', '显示使用示例')
  .on('option:examples', () => {
    printExamples();
    process.exit(0);
  });

// 解析命令行参数
program.parse(process.argv);

// 如果没有提供任何命令，显示帮助信息
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
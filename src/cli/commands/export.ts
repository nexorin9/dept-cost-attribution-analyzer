/**
 * export 子命令
 * 导出 CSV 文件
 */

import * as path from 'path';
import * as fs from 'fs';
import { exportCsvFile } from '../../report/csvExporter';
import { AttributionResult } from '../../engine/types';
import Table from 'cli-table3';

interface ExportOptions {
  resultFile: string;
  outputDir?: string;
}

export async function exportResult(options: ExportOptions): Promise<void> {
  const { resultFile, outputDir } = options;

  console.log('='.repeat(60));
  console.log('导出归因分析 CSV 文件');
  console.log('='.repeat(60));
  console.log(`结果文件: ${resultFile}`);
  console.log('');

  // 读取归因结果
  if (!fs.existsSync(resultFile)) {
    console.error(`错误: 结果文件不存在 - ${resultFile}`);
    process.exit(1);
  }

  const resultData = fs.readFileSync(resultFile, 'utf-8');
  let results: AttributionResult[];

  try {
    results = JSON.parse(resultData);
  } catch (error) {
    console.error(`错误: 无法解析结果文件 - ${(error as Error).message}`);
    process.exit(1);
  }

  if (!Array.isArray(results) || results.length === 0) {
    console.error('错误: 结果文件不包含有效的归因数据');
    process.exit(1);
  }

  // 确定输出目录
  const outDir = outputDir || path.dirname(resultFile);

  // 确保输出目录存在
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log(`将导出 ${results.length} 个科室的数据`);
  console.log('');

  // 导出 CSV 文件
  for (const result of results) {
    console.log(`正在导出科室: ${result.deptName}...`);

    const csvFiles = exportCsvFile(result, outDir);
    console.log(`  汇总表: ${csvFiles.summaryPath}`);
    console.log(`  因子明细表: ${csvFiles.detailPath}`);
    console.log(`  科室期间对比表: ${csvFiles.comparisonPath}`);
    console.log('');

    // 在控制台打印表格
    printResultTable(result);
  }

  console.log('='.repeat(60));
  console.log(`CSV 导出完成! 文件保存在: ${outDir}`);
  console.log('='.repeat(60));
}

/**
 * 在控制台打印归因结果表格
 */
function printResultTable(result: AttributionResult): void {
  console.log(`科室: ${result.deptName} (${result.basePeriod} → ${result.reportPeriod})`);
  console.log(`均次费用变化: ${result.baseAvgCost.toFixed(2)} → ${result.reportAvgCost.toFixed(2)} (${result.totalChange >= 0 ? '+' : ''}${result.totalChange.toFixed(2)} 元)`);
  console.log('');

  // 创建因子明细表格
  const table = new Table({
    head: ['因子', '贡献金额(元)', '占比', '趋势', '基期费用', '报告期费用'],
    colWidths: [20, 15, 10, 8, 15, 15],
  });

  // 按贡献排序
  const sortedFactors = [...result.factors].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );

  for (const factor of sortedFactors) {
    const sign = factor.contribution >= 0 ? '+' : '';
    const trendIcon = factor.trend === 'increase' ? '↑' : '↓';
    table.push([
      factor.factorName,
      `${sign}${factor.contribution.toFixed(2)}`,
      `${sign}${factor.percentOfTotal.toFixed(2)}%`,
      trendIcon,
      factor.basePeriodCost.toFixed(2),
      factor.reportPeriodCost.toFixed(2),
    ]);
  }

  console.log(table.toString());
  console.log('');
  console.log(`验证误差: ${result.validationError.toFixed(4)} 元`);
  console.log('-'.repeat(60));
  console.log('');
}
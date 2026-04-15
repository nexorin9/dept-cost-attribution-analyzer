/**
 * CSV 导出器
 * 将归因结果导出为三张 CSV 文件
 */

import * as fs from 'fs';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Table = require('cli-table3') as typeof import('cli-table3');
import { AttributionResult, FactorAttribution } from '../engine/types';

/**
 * 导出 CSV 文件的核心函数
 */
export function exportCsvFile(
  result: AttributionResult,
  outputDir: string
): { summaryPath: string; detailPath: string; comparisonPath: string } {
  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 1. 汇总表
  const summaryPath = path.join(outputDir, 'attribution_summary.csv');
  const summaryContent = generateSummaryCsv(result);
  fs.writeFileSync(summaryPath, '\ufeff' + summaryContent, 'utf-8');

  // 2. 因子明细表
  const detailPath = path.join(outputDir, 'attribution_detail.csv');
  const detailContent = generateDetailCsv(result);
  fs.writeFileSync(detailPath, '\ufeff' + detailContent, 'utf-8');

  // 3. 科室期间对比表
  const comparisonPath = path.join(outputDir, 'dept_period_comparison.csv');
  const comparisonContent = generateComparisonCsv(result);
  fs.writeFileSync(comparisonPath, '\ufeff' + comparisonContent, 'utf-8');

  return { summaryPath, detailPath, comparisonPath };
}

/**
 * 生成汇总表 CSV
 */
function generateSummaryCsv(result: AttributionResult): string {
  const lines: string[] = [];

  // 表头
  lines.push('科室代码,科室名称,基期,报告期,基期均次费用,报告期均次费用,总变化,变化率(%),基期出院人次,报告期出院人次,验证误差');

  // 数据行
  const sign = result.totalChange >= 0 ? '+' : '';
  lines.push([
    result.deptCode,
    result.deptName,
    result.basePeriod,
    result.reportPeriod,
    result.baseAvgCost.toFixed(2),
    result.reportAvgCost.toFixed(2),
    sign + result.totalChange.toFixed(2),
    sign + result.changePercent.toFixed(2),
    result.baseDischargeCount,
    result.reportDischargeCount,
    result.validationError.toFixed(4),
  ].join(','));

  return lines.join('\n');
}

/**
 * 生成因子明细表 CSV
 */
function generateDetailCsv(result: AttributionResult): string {
  const lines: string[] = [];

  // 表头
  lines.push('因子类型,因子名称,贡献金额(元),占总变化比例(%),趋势,基期费用(元),报告期费用(元)');

  // 按贡献金额绝对值排序
  const sortedFactors = [...result.factors].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );

  for (const factor of sortedFactors) {
    const sign = factor.contribution >= 0 ? '+' : '';
    const trendStr = factor.trend === 'increase' ? '上升' : '下降';
    lines.push([
      factor.factorType,
      factor.factorName,
      sign + factor.contribution.toFixed(2),
      sign + factor.percentOfTotal.toFixed(2),
      trendStr,
      factor.basePeriodCost.toFixed(2),
      factor.reportPeriodCost.toFixed(2),
    ].join(','));
  }

  return lines.join('\n');
}

/**
 * 生成科室期间对比表 CSV
 */
function generateComparisonCsv(result: AttributionResult): string {
  const lines: string[] = [];

  // 表头
  lines.push('期间,科室代码,科室名称,均次费用,出院人次,总变化,变化率(%)');

  // 基期数据
  const baseSign = '';
  lines.push([
    result.basePeriod,
    result.deptCode,
    result.deptName,
    result.baseAvgCost.toFixed(2),
    result.baseDischargeCount,
    '-',
    '-',
  ].join(','));

  // 报告期数据
  const reportSign = '';
  lines.push([
    result.reportPeriod,
    result.deptCode,
    result.deptName,
    result.reportAvgCost.toFixed(2),
    result.reportDischargeCount,
    '-',
    '-',
  ].join(','));

  // 变化汇总
  const changeSign = result.totalChange >= 0 ? '+' : '';
  lines.push([
    '变化汇总',
    result.deptCode,
    result.deptName,
    changeSign + result.totalChange.toFixed(2),
    result.reportDischargeCount - result.baseDischargeCount,
    changeSign + result.totalChange.toFixed(2),
    changeSign + result.changePercent.toFixed(2),
  ].join(','));

  return lines.join('\n');
}

/**
 * 打印 CLI 表格到控制台
 */
function printCliTable(result: AttributionResult): void {
  // 摘要表
  console.log('\n========== 归因分析汇总 ==========\n');

  const summaryTable = new Table({
    head: ['项目', '值'],
    colWidths: [25, 30],
  });

  summaryTable.push(
    ['科室', result.deptName],
    ['基期', result.basePeriod],
    ['报告期', result.reportPeriod],
    ['基期均次费用', `${result.baseAvgCost.toFixed(2)} 元`],
    ['报告期均次费用', `${result.reportAvgCost.toFixed(2)} 元`],
    ['总变化', `${result.totalChange >= 0 ? '+' : ''}${result.totalChange.toFixed(2)} 元`],
    ['变化率', `${result.changePercent >= 0 ? '+' : ''}${result.changePercent.toFixed(2)}%`],
    ['基期出院人次', result.baseDischargeCount.toString()],
    ['报告期出院人次', result.reportDischargeCount.toString()],
    ['验证误差', `${result.validationError.toFixed(4)} 元`],
  );

  console.log(summaryTable.toString());

  // 因子明细表
  console.log('\n========== 因子贡献明细 ==========\n');

  const detailTable = new Table({
    head: ['因子', '贡献金额(元)', '占比(%)', '趋势', '基期费用', '报告期费用'],
    colWidths: [18, 15, 10, 8, 15, 15],
  });

  // 按贡献金额绝对值排序
  const sortedFactors = [...result.factors].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );

  for (const factor of sortedFactors) {
    const sign = factor.contribution >= 0 ? '+' : '';
    const trendStr = factor.trend === 'increase' ? '↑ 上升' : '↓ 下降';
    detailTable.push([
      factor.factorName,
      sign + factor.contribution.toFixed(2),
      sign + factor.percentOfTotal.toFixed(2),
      trendStr,
      factor.basePeriodCost.toFixed(2),
      factor.reportPeriodCost.toFixed(2),
    ]);
  }

  console.log(detailTable.toString());
  console.log('');
}

/**
 * 导出归因结果到 CSV 文件并打印 CLI 表格
 * @param result 归因结果
 * @param outputDir 输出目录
 */
export function exportToCsv(
  result: AttributionResult,
  outputDir: string
): void {
  const { summaryPath, detailPath, comparisonPath } = exportCsvFile(result, outputDir);

  console.log('CSV 文件已导出：');
  console.log(`  - 汇总表: ${summaryPath}`);
  console.log(`  - 因子明细: ${detailPath}`);
  console.log(`  - 科室期间对比: ${comparisonPath}`);

  printCliTable(result);
}

/**
 * 仅导出 CSV 文件（不打印 CLI 表格）
 */
export function exportCsvOnly(result: AttributionResult, outputDir: string): void {
  const { summaryPath, detailPath, comparisonPath } = exportCsvFile(result, outputDir);
  console.log('CSV 文件已导出：');
  console.log(`  - 汇总表: ${summaryPath}`);
  console.log(`  - 因子明细: ${detailPath}`);
  console.log(`  - 科室期间对比: ${comparisonPath}`);
}

/**
 * 仅打印 CLI 表格（不导出文件）
 */
export function printTableOnly(result: AttributionResult): void {
  printCliTable(result);
}

export default { exportToCsv, exportCsvOnly, printTableOnly };

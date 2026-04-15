/**
 * report 子命令
 * 生成 HTML 报告
 */

import * as path from 'path';
import * as fs from 'fs';
import { generateHtmlReport } from '../../report/reportGenerator';
import { AttributionResult } from '../../engine/types';

interface ReportOptions {
  resultFile: string;
  output?: string;
}

// 获取 styles.css 源文件路径（相对于 dist/cli/commands/report.js）
function getStylesCssPath(): string {
  // 从 dist/cli/commands/ 回退到项目根目录，再找 src/report/styles.css
  return path.join(__dirname, '../../../src/report/styles.css');
}

// 复制 styles.css 到输出目录
function copyStylesToOutputDir(outputDir: string): void {
  const stylesSrc = getStylesCssPath();
  const stylesDest = path.join(outputDir, 'styles.css');

  try {
    if (fs.existsSync(stylesSrc)) {
      fs.copyFileSync(stylesSrc, stylesDest);
      console.log(`  样式文件已复制: ${stylesDest}`);
    }
  } catch (err) {
    console.warn(`  警告: 无法复制样式文件 - ${(err as Error).message}`);
  }
}

export async function report(options: ReportOptions): Promise<void> {
  const { resultFile, output } = options;

  console.log('='.repeat(60));
  console.log('生成归因分析 HTML 报告');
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

  // 确定输出路径
  const outputPath = output || path.join(path.dirname(resultFile), 'attribution-report.html');
  const outputDir = path.dirname(outputPath);

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 复制 styles.css 到输出目录
  copyStylesToOutputDir(outputDir);

  console.log(`将生成 ${results.length} 个科室的报告`);

  // 为每个科室生成报告
  for (const result of results) {
    console.log(`正在生成科室 ${result.deptName} 的报告...`);

    const htmlContent = generateHtmlReport(
      result.deptName,
      `${result.basePeriod} → ${result.reportPeriod}`,
      result,
      {
        title: `${result.deptName} 月均次费用归因分析报告`,
        includeChart: true,
        includeDetailTable: true,
        tableSortField: 'contribution',
        tableSortDirection: 'desc',
      }
    );

    // 如果只有一个科室，直接输出到指定路径
    if (results.length === 1) {
      fs.writeFileSync(outputPath, htmlContent, 'utf-8');
      console.log('');
      console.log('='.repeat(60));
      console.log(`报告已生成: ${outputPath}`);
      console.log('请在浏览器中打开查看');
      console.log('='.repeat(60));
    } else {
      // 多个科室时，在同一报告中分章节展示
      const multiReportPath = path.join(path.dirname(resultFile), 'attribution-reports.html');
      // TODO: 实现多科室报告合并
      fs.writeFileSync(outputPath, htmlContent, 'utf-8');
      console.log(`  报告已生成: ${outputPath}`);
    }
  }
}
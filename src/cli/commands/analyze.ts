/**
 * analyze 子命令
 * 执行归因分析
 */

import * as path from 'path';
import * as fs from 'fs';
import { UnifiedDataLoader } from '../../data/unifiedLoader';
import { AttributionEngine } from '../../engine/attributionEngine';
import { loadCategoryConfig, DEFAULT_CATEGORY_CONFIG, CategoryConfig } from '../../engine/categoryMap';
import { AttributionResult } from '../../engine/types';
import { standardizeDeptName, preprocessMrRecords, preprocessBillingItems, preprocessHisSummaries } from '../../engine/dataPreprocessor';

interface AnalyzeOptions {
  basePeriod: string;
  reportPeriod: string;
  dataDir: string;
  outputDir: string;
  dept?: string;
  categoryMap?: string;
}

export async function analyze(options: AnalyzeOptions): Promise<void> {
  const { basePeriod, reportPeriod, dataDir, outputDir, dept, categoryMap } = options;

  console.log('='.repeat(60));
  console.log('科室月均次费用归因分析');
  console.log('='.repeat(60));
  console.log(`基期: ${basePeriod}`);
  console.log(`报告期: ${reportPeriod}`);
  console.log(`数据目录: ${dataDir}`);
  console.log(`输出目录: ${outputDir}`);
  console.log('');

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 加载费用分类配置
  let categoryConfig: CategoryConfig;
  if (categoryMap) {
    categoryConfig = JSON.parse(fs.readFileSync(categoryMap, 'utf-8'));
  } else {
    categoryConfig = DEFAULT_CATEGORY_CONFIG;
  }

  // 加载数据
  console.log('正在加载数据...');
  const loader = new UnifiedDataLoader(dataDir);
  const { mrRecords, billingItems, hisSummary } = await loader.load();
  console.log(`已加载病案首页记录: ${mrRecords.length} 条`);
  console.log(`已加载计费明细记录: ${billingItems.length} 条`);
  console.log(`已加载HIS汇总记录: ${hisSummary.length} 条`);
  console.log('');

  // 数据预处理 - 标准化科室名称
  console.log('正在进行数据预处理（科室名称标准化）...');
  const standardizedDeptNames = new Set<string>();

  const processedMrRecords = preprocessMrRecords(mrRecords, { standardizeDept: true });
  const processedBillingItems = preprocessBillingItems(billingItems, { standardizeDept: true });
  const processedHisSummary = preprocessHisSummaries(hisSummary, { standardizeDept: true });

  // 收集标准化后的科室名称
  processedMrRecords.data.forEach(r => standardizedDeptNames.add(r.deptName));
  processedBillingItems.data.forEach(i => standardizedDeptNames.add(i.deptName));
  processedHisSummary.forEach(h => standardizedDeptNames.add(h.deptName));

  console.log(`已标准化科室名称: ${standardizedDeptNames.size} 个`);
  console.log('');

  // 创建归因引擎
  const config = {
    basePeriod,
    reportPeriod,
    categoryConfig,
  };
  const engine = new AttributionEngine(config, processedHisSummary);

  // 获取要分析的科室列表
  const depts = dept
    ? [dept]
    : [...new Set(processedHisSummary.map(h => h.deptName))];

  console.log(`将分析 ${depts.length} 个科室`);
  console.log('');

  // 执行归因分析
  const results: AttributionResult[] = [];

  for (const deptName of depts) {
    console.log(`正在分析科室: ${deptName}...`);

    try {
      const result = engine.compute(deptName, processedMrRecords.data, processedBillingItems.data);

      // 验证结果
      if (!engine.validate(result)) {
        console.warn(`  警告: 科室 ${deptName} 归因验证误差超过容差 (${result.validationError} 元)`);
      }

      // 验证并汇总
      const validatedResult = engine.validateAndSummarize(result);
      results.push(validatedResult);

      // 输出摘要
      console.log(`  均次费用变化: ${result.baseAvgCost.toFixed(2)} → ${result.reportAvgCost.toFixed(2)}`);
      console.log(`  总变化: ${result.totalChange >= 0 ? '+' : ''}${result.totalChange.toFixed(2)} 元 (${result.changePercent >= 0 ? '+' : ''}${result.changePercent.toFixed(2)}%)`);
      console.log(`  验证误差: ${result.validationError.toFixed(4)} 元`);
      console.log('');

      // 按贡献排序输出因子
      const sortedFactors = [...result.factors].sort(
        (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
      );
      console.log('  各因子贡献:');
      for (const factor of sortedFactors) {
        const sign = factor.contribution >= 0 ? '+' : '';
        const trendIcon = factor.trend === 'increase' ? '↑' : '↓';
        console.log(`    ${factor.factorName}: ${sign}${factor.contribution.toFixed(2)} 元 (${sign}${factor.percentOfTotal.toFixed(2)}%) ${trendIcon}`);
      }
      console.log('');
    } catch (error) {
      console.error(`  错误: ${(error as Error).message}`);
      console.log('');
    }
  }

  // 保存结果到 JSON 文件
  const resultFilePath = path.join(outputDir, 'result.json');
  fs.writeFileSync(resultFilePath, JSON.stringify(results, null, 2), 'utf-8');
  console.log('='.repeat(60));
  console.log(`归因分析完成! 结果已保存到: ${resultFilePath}`);
  console.log('');
  console.log('后续步骤:');
  console.log(`  生成报告: npm start report -- --result-file ${resultFilePath}`);
  console.log(`  导出CSV: npm start export -- --result-file ${resultFilePath}`);
  console.log('='.repeat(60));
}
/**
 * 归因计算引擎核心
 * 计算科室月均次费用变化的各因子贡献
 */

import {
  AttributionConfig,
  AttributionResult,
  FactorAttribution,
  TrendDirection,
} from './types';
import {
  MrRecord,
} from '../data/mrRecord';
import {
  BillingItem,
} from '../data/billingItem';
import {
  HisSummary,
} from '../data/hisSummary';
import {
  FactorType,
  FACTOR_DISPLAY_NAMES,
  getFactorType,
  CategoryConfig,
} from './categoryMap';

/**
 * 归因计算引擎
 * 负责计算科室月均次费用变化的各因子贡献
 */
export class AttributionEngine {
  private config: AttributionConfig;
  private errorTolerance: number;
  private hisSummaryData: HisSummary[];

  constructor(config: AttributionConfig, hisSummaryData: HisSummary[] = []) {
    this.config = config;
    this.errorTolerance = config.errorTolerance ?? 0.01;
    this.hisSummaryData = hisSummaryData;
  }

  /**
   * 设置HIS汇总数据
   */
  setHisSummaryData(data: HisSummary[]): void {
    this.hisSummaryData = data;
  }

  /**
   * 执行归因计算
   * @param dept 科室名称
   * @param mrRecords 病案首页数据
   * @param billingItems 计费明细数据
   * @returns 归因结果
   */
  compute(
    dept: string,
    mrRecords: MrRecord[],
    billingItems: BillingItem[]
  ): AttributionResult {
    const { basePeriod, reportPeriod, categoryConfig } = this.config;

    // 获取基期和报告期的HIS汇总数据
    const baseHis = this.hisSummaryData.find(
      h => h.deptName === dept && h.period === basePeriod && h.type === 'end'
    );
    const reportHis = this.hisSummaryData.find(
      h => h.deptName === dept && h.period === reportPeriod && h.type === 'end'
    );

    if (!baseHis || !reportHis) {
      throw new Error(`未找到科室 ${dept} 在基期 ${basePeriod} 或报告期 ${reportPeriod} 的HIS汇总数据`);
    }

    const baseAvgCost = baseHis.avgCostPerVisit;
    const reportAvgCost = reportHis.avgCostPerVisit;
    const totalChange = reportAvgCost - baseAvgCost;
    const changePercent = baseAvgCost !== 0 ? (totalChange / baseAvgCost) * 100 : 0;

    // 过滤科室数据
    const basePeriodRecords = mrRecords.filter(r => r.deptName === dept && r.dischargeDate.startsWith(basePeriod));
    const reportPeriodRecords = mrRecords.filter(r => r.deptName === dept && r.dischargeDate.startsWith(reportPeriod));

    // 计算各因子贡献
    const factors: FactorAttribution[] = [];

    // 1. 病组贡献（业务结构变化）
    const drgContribution = this.calcDrgContribution(
      dept, basePeriod, reportPeriod,
      basePeriodRecords, reportPeriodRecords,
      billingItems, categoryConfig
    );
    factors.push(drgContribution);

    // 2. 药品贡献
    const drugContribution = this.calcDrugContribution(
      dept, basePeriod, reportPeriod,
      billingItems, categoryConfig
    );
    factors.push(drugContribution);

    // 3. 耗材贡献
    const consumableContribution = this.calcConsumableContribution(
      dept, basePeriod, reportPeriod,
      billingItems, categoryConfig
    );
    factors.push(consumableContribution);

    // 4. 操作及其他贡献
    const operationContribution = this.calcOperationContribution(
      dept, basePeriod, reportPeriod,
      billingItems, categoryConfig
    );
    factors.push(operationContribution);

    // 计算验证误差
    const sumContributions = factors.reduce((sum, f) => sum + f.contribution, 0);
    const validationError = Math.abs(totalChange - sumContributions);

    const result: AttributionResult = {
      deptCode: baseHis.deptCode,
      deptName: dept,
      basePeriod,
      reportPeriod,
      totalChange,
      changePercent,
      baseAvgCost,
      reportAvgCost,
      baseDischargeCount: baseHis.dischargeCount,
      reportDischargeCount: reportHis.dischargeCount,
      factors,
      validationError,
      computedAt: new Date().toISOString(),
    };

    // 计算百分比
    return this.calculatePercentages(result);
  }

  /**
   * 计算病组贡献因子（Case-Mix 效应）
   * 病组贡献 = Σ 基期病组人均费用 × (报告期人次 - 基期人次) / 报告期总人次
   * 只衡量由于病组间病例分布变化带来的费用变化（case-mix effect）
   * 不包含价格效应，价格效应由各类别贡献因子承担
   */
  private calcDrgContribution(
    dept: string,
    basePeriod: string,
    reportPeriod: string,
    basePeriodRecords: MrRecord[],
    reportPeriodRecords: MrRecord[],
    billingItems: BillingItem[],
    categoryConfig: CategoryConfig
  ): FactorAttribution {
    // 按病组聚合基期和报告期的费用和人次
    const drgStats = new Map<string, {
      baseTotalCost: number;
      baseCount: number;
      reportTotalCost: number;
      reportCount: number;
    }>();

    // 初始化所有病组
    const allDrgCodes = new Set([
      ...basePeriodRecords.map(r => r.drgCode),
      ...reportPeriodRecords.map(r => r.drgCode),
    ]);

    for (const drgCode of allDrgCodes) {
      drgStats.set(drgCode, {
        baseTotalCost: 0,
        baseCount: 0,
        reportTotalCost: 0,
        reportCount: 0,
      });
    }

    // 计算基期各病组费用
    for (const record of basePeriodRecords) {
      const stats = drgStats.get(record.drgCode)!;
      stats.baseTotalCost += record.totalCost;
      stats.baseCount += record.dischargeCount;
    }

    // 计算报告期各病组费用
    for (const record of reportPeriodRecords) {
      const stats = drgStats.get(record.drgCode)!;
      stats.reportTotalCost += record.totalCost;
      stats.reportCount += record.dischargeCount;
    }

    // 计算病组贡献（仅 case-mix 效应）
    // case-mix effect = Σ baseAvgCost_i × (reportCount_i - baseCount_i) / totalReportCount
    const totalBaseCount = basePeriodRecords.reduce((sum, r) => sum + r.dischargeCount, 0);
    const totalReportCount = reportPeriodRecords.reduce((sum, r) => sum + r.dischargeCount, 0);
    let caseMixContribution = 0;
    let basePeriodCost = 0;
    let reportPeriodCost = 0;

    for (const [, stats] of drgStats) {
      if (totalReportCount === 0) continue;

      const baseAvgCost = stats.baseCount > 0 ? stats.baseTotalCost / stats.baseCount : 0;
      const reportAvgCost = stats.reportCount > 0 ? stats.reportTotalCost / stats.reportCount : 0;

      // Case-mix 效应：基期价格 × 病例数变化
      const countDiff = stats.reportCount - stats.baseCount;
      caseMixContribution += baseAvgCost * countDiff / totalReportCount;

      // 用于报告的基期/报告期总成本
      basePeriodCost += baseAvgCost * stats.reportCount;
      reportPeriodCost += reportAvgCost * stats.reportCount;
    }

    const trend: TrendDirection = caseMixContribution >= 0 ? 'increase' : 'decrease';

    return {
      factorType: FactorType.OPERATION,
      factorName: '病组结构变化',
      contribution: Math.round(caseMixContribution * 100) / 100,
      percentOfTotal: 0,
      trend,
      basePeriodCost: Math.round(basePeriodCost * 100) / 100,
      reportPeriodCost: Math.round(reportPeriodCost * 100) / 100,
    };
  }

  /**
   * 计算药品贡献因子
   * 药品贡献 = (报告期科室药品总费用/报告期出院人次) - (基期科室药品总费用/基期出院人次)
   */
  private calcDrugContribution(
    dept: string,
    basePeriod: string,
    reportPeriod: string,
    billingItems: BillingItem[],
    categoryConfig: CategoryConfig
  ): FactorAttribution {
    const baseDrugCost = this.getFactorCostByDeptPeriod(dept, basePeriod, billingItems, FactorType.DRUG, categoryConfig);
    const reportDrugCost = this.getFactorCostByDeptPeriod(dept, reportPeriod, billingItems, FactorType.DRUG, categoryConfig);

    const baseHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === basePeriod);
    const reportHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === reportPeriod);

    const baseCount = baseHis?.dischargeCount ?? 1;
    const reportCount = reportHis?.dischargeCount ?? 1;

    const baseAvgDrugCost = baseDrugCost / baseCount;
    const reportAvgDrugCost = reportDrugCost / reportCount;
    const contribution = reportAvgDrugCost - baseAvgDrugCost;

    const trend: TrendDirection = contribution >= 0 ? 'increase' : 'decrease';

    return {
      factorType: FactorType.DRUG,
      factorName: FACTOR_DISPLAY_NAMES[FactorType.DRUG],
      contribution: Math.round(contribution * 100) / 100,
      percentOfTotal: 0,
      trend,
      basePeriodCost: Math.round(baseDrugCost * 100) / 100,
      reportPeriodCost: Math.round(reportDrugCost * 100) / 100,
    };
  }

  /**
   * 计算耗材贡献因子
   */
  private calcConsumableContribution(
    dept: string,
    basePeriod: string,
    reportPeriod: string,
    billingItems: BillingItem[],
    categoryConfig: CategoryConfig
  ): FactorAttribution {
    const baseCost = this.getFactorCostByDeptPeriod(dept, basePeriod, billingItems, FactorType.CONSUMABLE, categoryConfig);
    const reportCost = this.getFactorCostByDeptPeriod(dept, reportPeriod, billingItems, FactorType.CONSUMABLE, categoryConfig);

    const baseHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === basePeriod);
    const reportHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === reportPeriod);

    const baseCount = baseHis?.dischargeCount ?? 1;
    const reportCount = reportHis?.dischargeCount ?? 1;

    const baseAvgCost = baseCost / baseCount;
    const reportAvgCost = reportCost / reportCount;
    const contribution = reportAvgCost - baseAvgCost;

    const trend: TrendDirection = contribution >= 0 ? 'increase' : 'decrease';

    return {
      factorType: FactorType.CONSUMABLE,
      factorName: FACTOR_DISPLAY_NAMES[FactorType.CONSUMABLE],
      contribution: Math.round(contribution * 100) / 100,
      percentOfTotal: 0,
      trend,
      basePeriodCost: Math.round(baseCost * 100) / 100,
      reportPeriodCost: Math.round(reportCost * 100) / 100,
    };
  }

  /**
   * 计算操作及其他贡献因子
   */
  private calcOperationContribution(
    dept: string,
    basePeriod: string,
    reportPeriod: string,
    billingItems: BillingItem[],
    categoryConfig: CategoryConfig
  ): FactorAttribution {
    const baseHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === basePeriod);
    const reportHis = this.hisSummaryData.find(h => h.deptName === dept && h.period === reportPeriod);

    const baseCount = baseHis?.dischargeCount ?? 1;
    const reportCount = reportHis?.dischargeCount ?? 1;

    // 获取所有其他因子类型的费用（operation + examination + bed_nursing + other）
    const otherFactors = [FactorType.OPERATION, FactorType.EXAMINATION, FactorType.BED_NURSING, FactorType.OTHER];
    let baseCost = 0;
    let reportCost = 0;

    for (const factorType of otherFactors) {
      baseCost += this.getFactorCostByDeptPeriod(dept, basePeriod, billingItems, factorType, categoryConfig);
      reportCost += this.getFactorCostByDeptPeriod(dept, reportPeriod, billingItems, factorType, categoryConfig);
    }

    const baseAvgCost = baseCost / baseCount;
    const reportAvgCost = reportCost / reportCount;
    const contribution = reportAvgCost - baseAvgCost;

    const trend: TrendDirection = contribution >= 0 ? 'increase' : 'decrease';

    return {
      factorType: FactorType.EXAMINATION,
      factorName: '检查/床位/其他',
      contribution: Math.round(contribution * 100) / 100,
      percentOfTotal: 0,
      trend,
      basePeriodCost: Math.round(baseCost * 100) / 100,
      reportPeriodCost: Math.round(reportCost * 100) / 100,
    };
  }

  /**
   * 获取指定科室、期间、因子类型的费用总和
   */
  private getFactorCostByDeptPeriod(
    dept: string,
    period: string,
    billingItems: BillingItem[],
    factorType: FactorType,
    categoryConfig: CategoryConfig
  ): number {
    let totalCost = 0;

    for (const item of billingItems) {
      if (item.deptName !== dept) continue;
      if (!item.period.startsWith(period)) continue;

      const itemFactorType = getFactorType(item.categoryCode, item.categoryName, categoryConfig);
      if (itemFactorType === factorType) {
        totalCost += item.amount;
      }
    }

    return totalCost;
  }

  /**
   * 验证归因结果
   * 检查所有因子贡献之和与总变化的误差是否在容差范围内
   */
  validate(result: AttributionResult): boolean {
    return result.validationError <= this.errorTolerance;
  }

  /**
   * 验证并汇总归因结果
   * @param result 归因结果
   * @returns 验证通过的归因结果，若验证失败则抛出错误
   * @throws 验证误差超过容差时抛出
   */
  validateAndSummarize(result: AttributionResult): AttributionResult {
    // 验证误差
    if (result.validationError > this.errorTolerance) {
      throw new Error(
        `归因验证失败：误差 ${result.validationError} 元，超过容差 ${this.errorTolerance} 元`
      );
    }

    // 计算各因子百分比
    const resultWithPercentages = this.calculatePercentages(result);

    // 验证百分比之和约等于100%
    const totalPercent = resultWithPercentages.factors.reduce(
      (sum, f) => sum + f.percentOfTotal, 0
    );
    if (Math.abs(totalPercent - 100) > 0.1) {
      console.warn(
        `警告：因子百分比之和 ${totalPercent}% 与 100% 存在差异`
      );
    }

    return resultWithPercentages;
  }

  /**
   * 获取归因结果摘要
   * 返回格式化的摘要信息，便于控制台输出
   */
  getResultSummary(result: AttributionResult): string {
    const lines: string[] = [];
    lines.push(`科室：${result.deptName}`);
    lines.push(`基期：${result.basePeriod}，报告期：${result.reportPeriod}`);
    lines.push(`均次费用变化：${result.baseAvgCost.toFixed(2)} → ${result.reportAvgCost.toFixed(2)}`);
    lines.push(`总变化：${result.totalChange >= 0 ? '+' : ''}${result.totalChange.toFixed(2)} 元（${result.changePercent >= 0 ? '+' : ''}${result.changePercent.toFixed(2)}%）`);
    lines.push(`验证误差：${result.validationError.toFixed(4)} 元`);
    lines.push('');
    lines.push('各因子贡献：');
    lines.push('-'.repeat(50));

    // 按贡献金额绝对值排序
    const sortedFactors = [...result.factors].sort(
      (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
    );

    for (const factor of sortedFactors) {
      const sign = factor.contribution >= 0 ? '+' : '';
      const trendIcon = factor.trend === 'increase' ? '↑' : '↓';
      lines.push(
        `${factor.factorName}: ${sign}${factor.contribution.toFixed(2)} 元（${sign}${factor.percentOfTotal.toFixed(2)}%）${trendIcon}`
      );
    }

    return lines.join('\n');
  }

  /**
   * 计算各因子占总变化的百分比
   */
  calculatePercentages(result: AttributionResult): AttributionResult {
    if (Math.abs(result.totalChange) < 0.01) {
      // 总变化为0时，各因子按贡献值比例分配
      const totalAbsContribution = result.factors.reduce(
        (sum, f) => sum + Math.abs(f.contribution), 0
      );
      if (totalAbsContribution > 0) {
        for (const factor of result.factors) {
          factor.percentOfTotal = Math.round(
            (Math.abs(factor.contribution) / totalAbsContribution) * 10000
          ) / 100;
        }
      }
      return result;
    }

    for (const factor of result.factors) {
      factor.percentOfTotal = Math.round(
        (factor.contribution / result.totalChange) * 10000
      ) / 100;
    }

    return result;
  }
}

export default AttributionEngine;

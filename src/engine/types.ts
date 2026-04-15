/**
 * 归因引擎类型定义
 * 统一导出所有数据类型
 */

import { MrRecord } from '../data/mrRecord';
import { BillingItem } from '../data/billingItem';
import { HisSummary } from '../data/hisSummary';
import { FactorType, CategoryConfig } from './categoryMap';

// ============= 归因结果类型 =============

/**
 * 单个因子的归因结果
 */
export interface FactorAttribution {
  /** 因子类型 */
  factorType: FactorType;
  /** 因子显示名称 */
  factorName: string;
  /** 贡献金额（元） */
  contribution: number;
  /** 占总变化的比例（%） */
  percentOfTotal: number;
  /** 趋势：increase/decrease */
  trend: TrendDirection;
  /** 该因子的基期费用 */
  basePeriodCost: number;
  /** 该因子的报告期费用 */
  reportPeriodCost: number;
}

/**
 * 趋势方向
 */
export type TrendDirection = 'increase' | 'decrease';

/**
 * 归因计算结果
 */
export interface AttributionResult {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 基期 */
  basePeriod: string;
  /** 报告期 */
  reportPeriod: string;
  /** 总费用变化（元） */
  totalChange: number;
  /** 总变化率（%） */
  changePercent: number;
  /** 基期均次费用 */
  baseAvgCost: number;
  /** 报告期均次费用 */
  reportAvgCost: number;
  /** 基期出院人次 */
  baseDischargeCount: number;
  /** 报告期出院人次 */
  reportDischargeCount: number;
  /** 各因子归因结果 */
  factors: FactorAttribution[];
  /** 验证误差（元） */
  validationError: number;
  /** 计算时间戳 */
  computedAt: string;
}

// ============= 归因配置类型 =============

/**
 * 归因计算配置
 */
export interface AttributionConfig {
  /** 科室代码（可选，不指定则分析所有科室） */
  deptCode?: string;
  /** 基期（格式：YYYY-MM） */
  basePeriod: string;
  /** 报告期（格式：YYYY-MM） */
  reportPeriod: string;
  /** 费用分类配置 */
  categoryConfig: CategoryConfig;
  /** 误差容差（默认0.01元） */
  errorTolerance?: number;
}

// ============= 报告配置类型 =============

/**
 * 报告生成配置
 */
export interface ReportConfig {
  /** 报告标题 */
  title?: string;
  /** 包含图表 */
  includeChart?: boolean;
  /** 包含明细表格 */
  includeDetailTable?: boolean;
  /** 表格排序字段 */
  tableSortField?: keyof FactorAttribution;
  /** 表格排序方向 */
  tableSortDirection?: 'asc' | 'desc';
}

// ============= 科室期间联合主键 =============

/**
 * 科室-期间联合主键
 * 用于唯一标识一个科室在特定期间的数据
 */
export interface DeptPeriodKey {
  deptCode: string;
  period: string;
}

/**
 * 创建科室-期间联合主键字符串
 */
export function createDeptPeriodKey(deptCode: string, period: string): string {
  return `${deptCode}::${period}`;
}

/**
 * 解析科室-期间联合主键字符串
 */
export function parseDeptPeriodKey(key: string): DeptPeriodKey {
  const [deptCode, period] = key.split('::');
  return { deptCode, period };
}

// ============= 费用统计聚合类型 =============

/**
 * 科室期间费用聚合
 */
export interface DeptPeriodCostAggregation {
  deptCode: string;
  deptName: string;
  period: string;
  totalCost: number;
  dischargeCount: number;
  avgCostPerVisit: number;
  /** 按因子类型聚合的费用 */
  factorCosts: Record<FactorType, number>;
  /** 按病组聚合的费用 */
  drgCosts: Record<string, { totalCost: number; dischargeCount: number }>;
}

// ============= 因子权重类型 =============

/**
 * 病组权重信息
 */
export interface DrgWeight {
  drgCode: string;
  drgName: string;
  /** 权重值 */
  weight: number;
}

// 导出所有类型
export {
  MrRecord,
  BillingItem,
  HisSummary,
  FactorType,
  CategoryConfig,
};

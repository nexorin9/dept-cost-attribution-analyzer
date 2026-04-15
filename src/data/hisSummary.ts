/**
 * HIS费用汇总数据类型定义
 * 用于描述医院信息系统中各科室的费用汇总数据
 */

export interface HisSummary {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 期间（格式：YYYY-MM） */
  period: string;
  /** 类型：期初(beginning)/期末(end) */
  type: 'beginning' | 'end';
  /** 出院人次 */
  dischargeCount: number;
  /** 总费用 */
  totalCost: number;
  /** 均次费用 */
  avgCostPerVisit: number;
}

export interface HisSummaryRaw {
  [key: string]: string | number | undefined;
}

/**
 * Excel列名到HisSummary字段的映射
 */
export const EXCEL_COLUMN_MAP: Record<string, keyof HisSummary> = {
  '科室代码': 'deptCode',
  '科室': 'deptName',
  '科室名称': 'deptName',
  '期间': 'period',
  '类型': 'type',
  '出院人次': 'dischargeCount',
  '总费用': 'totalCost',
  '均次费用': 'avgCostPerVisit',
  '人均费用': 'avgCostPerVisit',
};

/**
 * 尝试从表头推断字段映射
 */
export function inferHisSummaryColumnMapping(headers: string[]): Record<string, keyof HisSummary> {
  const mapping: Record<string, keyof HisSummary> = {};
  const usedIndices = new Set<number>();
  const normalizedHeaders = headers.map(h => h.trim().toUpperCase());

  // 按关键字长度降序排列，确保更具体的匹配优先
  const sortedEntries = Object.entries(EXCEL_COLUMN_MAP)
    .sort(([a], [b]) => b.length - a.length);

  for (const [targetKey, targetField] of sortedEntries) {
    const upperTarget = targetKey.toUpperCase();
    const idx = normalizedHeaders.findIndex((h, i) =>
      !usedIndices.has(i) && (h === upperTarget || h.includes(upperTarget) || upperTarget.includes(h))
    );
    if (idx !== -1) {
      mapping[headers[idx]] = targetField;
      usedIndices.add(idx);
    }
  }

  return mapping;
}

/**
 * 类型枚举值
 */
export type PeriodType = 'beginning' | 'end';

/**
 * 判断类型字段的值
 */
export function parsePeriodType(value: string | number | undefined): PeriodType {
  if (!value) return 'end';

  const strValue = String(value).trim().toLowerCase();

  // 期初
  if (strValue.includes('期初') || strValue === 'beginning' || strValue === 'begin') {
    return 'beginning';
  }

  // 期末（默认）
  return 'end';
}

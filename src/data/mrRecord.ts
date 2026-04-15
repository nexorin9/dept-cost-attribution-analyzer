/**
 * 病案首页数据类型定义
 * 用于描述住院患者的病案首页核心信息
 */

export interface MrRecord {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 住院号 */
  patientId: string;
  /** 出院日期 */
  dischargeDate: string;
  /** 入院日期 */
  admissionDate: string;
  /** 病组代码（DRG/DIP） */
  drgCode: string;
  /** 病组名称 */
  drgName: string;
  /** 主诊断代码 */
  mainDiagnosisCode: string;
  /** 主诊断名称 */
  mainDiagnosisName: string;
  /** 总费用 */
  totalCost: number;
  /** 住院天数 */
  lengthOfStay: number;
  /** 出院人次（通常为1） */
  dischargeCount: number;
}

export interface MrRecordRaw {
  [key: string]: string | number | undefined;
}

/**
 * CSV文件表头到MrRecord字段的映射
 */
export const CSV_COLUMN_MAP: Record<string, keyof MrRecord> = {
  '科室代码': 'deptCode',
  '科室': 'deptName',
  '住院号': 'patientId',
  '出院日期': 'dischargeDate',
  '入院日期': 'admissionDate',
  '病组代码': 'drgCode',
  '病组': 'drgName',
  '主诊断代码': 'mainDiagnosisCode',
  '主诊断': 'mainDiagnosisName',
  '总费用': 'totalCost',
  '住院天数': 'lengthOfStay',
  '出院人次': 'dischargeCount',
};

/**
 * 尝试从表头推断字段映射
 */
export function inferColumnMapping(headers: string[]): Record<string, keyof MrRecord> {
  const mapping: Record<string, keyof MrRecord> = {};
  const usedIndices = new Set<number>();
  const normalizedHeaders = headers.map(h => h.trim().toUpperCase());

  // 按关键字长度降序排列，确保更具体的匹配优先
  const sortedEntries = Object.entries(CSV_COLUMN_MAP)
    .sort(([a], [b]) => b.length - a.length);

  for (const [targetKey, targetField] of sortedEntries) {
    const upperTarget = targetKey.toUpperCase();
    const idx = normalizedHeaders.findIndex((h, i) =>
      !usedIndices.has(i) && (h === upperTarget || h === targetKey)
    );
    if (idx !== -1) {
      mapping[headers[idx]] = targetField;
      usedIndices.add(idx);
    }
  }

  return mapping;
}

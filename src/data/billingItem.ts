/**
 * 计费明细数据类型定义
 * 用于描述住院患者的每一笔计费明细
 */

export interface BillingItem {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 住院号 */
  patientId: string;
  /** 病组代码 */
  drgCode: string;
  /** 费用大类代码 */
  categoryCode: string;
  /** 费用大类名称 */
  categoryName: string;
  /** 项目代码 */
  itemCode: string;
  /** 项目名称 */
  itemName: string;
  /** 数量 */
  quantity: number;
  /** 单价 */
  unitPrice: number;
  /** 金额 */
  amount: number;
  /** 计费日期 */
  billingDate: string;
  /** 期间（年-月） */
  period: string;
}

export interface BillingItemRaw {
  [key: string]: string | number | undefined;
}

/**
 * JSON文件字段到BillingItem的映射
 */
export const JSON_FIELD_MAP: Record<string, keyof BillingItem> = {
  '科室代码': 'deptCode',
  '科室': 'deptName',
  '住院号': 'patientId',
  '病组代码': 'drgCode',
  '费用大类代码': 'categoryCode',
  '费用大类': 'categoryName',
  '项目代码': 'itemCode',
  '项目名称': 'itemName',
  '数量': 'quantity',
  '单价': 'unitPrice',
  '金额': 'amount',
  '计费日期': 'billingDate',
  '期间': 'period',
};

/**
 * 尝试从JSON对象键推断字段映射
 */
export function inferFieldMapping(keys: string[]): Record<string, keyof BillingItem> {
  const mapping: Record<string, keyof BillingItem> = {};

  for (const key of keys) {
    const normalizedKey = key.trim().toUpperCase();
    for (const [jsonFieldName, fieldName] of Object.entries(JSON_FIELD_MAP)) {
      const upperJsonField = jsonFieldName.toUpperCase();
      // 精确匹配
      if (normalizedKey === upperJsonField) {
        mapping[key] = fieldName;
        break;
      }
    }
  }

  return mapping;
}

/**
 * 标准化字段名（兼容驼峰和下划线）
 */
export function normalizeFieldName(fieldName: string): string {
  return fieldName
    .replace(/_/g, '')
    .replace(/(\w)/, (w) => w.toLowerCase());
}

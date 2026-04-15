/**
 * 数据预处理模块
 * 提供科室名称标准化、缺失值填补、异常值检测功能
 */

import { MrRecord } from '../data/mrRecord';
import { BillingItem } from '../data/billingItem';
import { HisSummary } from '../data/hisSummary';

/**
 * 异常值标记信息
 */
export interface OutlierMark {
  /** 数据类型 */
  dataType: 'mrRecord' | 'billingItem';
  /** 记录索引 */
  recordIndex: number;
  /** 异常字段 */
  field: string;
  /** 异常值 */
  value: number;
  /** 科室均值 */
  deptMean: number;
  /** 异常阈值（倍数） */
  threshold: number;
  /** 异常类型 */
  outlierType: 'high' | 'low';
}

/**
 * 预处理结果
 */
export interface PreprocessedData<T> {
  /** 处理后的数据 */
  data: T[];
  /** 缺失值填补记录 */
  missingValueRecords: Array<{
    recordIndex: number;
    field: string;
    filledValue: number;
    fillMethod: string;
  }>;
  /** 异常值标记列表 */
  outliers: OutlierMark[];
}

/**
 * 科室名称标准化映射表
 * 常见科室名称的标准化映射
 */
const DEPT_NAME_NORMALIZATION_MAP: Record<string, string> = {
  // 心血管系统
  '心内科': '心血管内科',
  '心血管科': '心血管内科',
  '心脏内科': '心血管内科',
  '心电图室': '心血管内科',

  // 呼吸系统
  '呼吸内科': '呼吸内科',
  '呼吸科': '呼吸内科',
  '呼吸与危重症医学科': '呼吸内科',

  // 消化系统
  '消化内科': '消化内科',
  '消化科': '消化内科',
  '胃肠科': '消化内科',

  // 神经系统
  '神经内科': '神经内科',
  '神经科': '神经内科',
  '脑内科': '神经内科',

  // 内分泌系统
  '内分泌科': '内分泌科',
  '内分泌内科': '内分泌科',
  '糖尿病科': '内分泌科',

  // 肾脏系统
  '肾内科': '肾脏内科',
  '肾脏科': '肾脏内科',
  '泌尿内科': '肾脏内科',

  // 血液系统
  '血液科': '血液内科',
  '血液内科': '血液内科',

  // 普外
  '普通外科': '普通外科',
  '普外科': '普通外科',
  '外科': '普通外科',

  // 骨科
  '骨科': '骨科',
  '骨外科': '骨科',
  '脊柱外科': '骨科',

  // 泌尿外科
  '泌尿外科': '泌尿外科',
  '泌尿科': '泌尿外科',

  // 神经外科
  '神经外科': '神经外科',
  '脑外科': '神经外科',

  // 胸外科
  '胸外科': '胸外科',
  '心胸外科': '胸外科',

  // 妇产科
  '妇科': '妇科',
  '妇产科': '妇科',
  '产科': '产科',

  // 儿科
  '儿科': '儿科',
  '小儿科': '儿科',
  '儿童科': '儿科',

  // 急诊
  '急诊科': '急诊科',
  '急诊': '急诊科',
  '急救中心': '急诊科',

  // 重症医学
  '重症医学科': '重症医学科',
  'ICU': '重症医学科',
  'CCU': '重症医学科',
  'EICU': '重症医学科',

  // 麻醉
  '麻醉科': '麻醉科',
  '手术室': '麻醉科',

  // 检验
  '检验科': '检验科',
  '化验室': '检验科',

  // 放射科
  '放射科': '放射科',
  '放射线科': '放射科',
  '影像科': '放射科',

  // 超声科
  '超声科': '超声科',
  '超声医学科': '超声科',
  'B超室': '超声科',

  // 药剂科
  '药剂科': '药剂科',
  '药学部': '药剂科',
  '药房': '药剂科',
};

/**
 * 标准化科室名称
 * 使用模糊匹配将各种科室名称映射到标准名称
 * @param deptName 原始科室名称
 * @returns 标准化后的科室名称
 */
export function standardizeDeptName(deptName: string): string {
  if (!deptName) return '';

  const trimmed = deptName.trim();

  // 直接查表
  if (DEPT_NAME_NORMALIZATION_MAP[trimmed]) {
    return DEPT_NAME_NORMALIZATION_MAP[trimmed];
  }

  // 模糊匹配：检查是否包含标准名称的关键词
  for (const [variant, standard] of Object.entries(DEPT_NAME_NORMALIZATION_MAP)) {
    if (trimmed.includes(variant) || variant.includes(trimmed)) {
      // 进一步验证：确保匹配有足够的特异性
      if (trimmed.length >= variant.length * 0.6) {
        return standard;
      }
    }
  }

  // 无法标准化，返回原名称
  return trimmed;
}

/**
 * 计算科室费用均值
 * @param items 费用明细列表
 * @param deptName 科室名称（标准化后）
 * @param field 费用字段名
 * @returns 科室平均费用
 */
function calculateDeptMean(
  items: BillingItem[],
  deptName: string,
  field: 'amount' | 'unitPrice' | 'quantity' = 'amount'
): number {
  const deptItems = items.filter(item => item.deptName === deptName);
  if (deptItems.length === 0) return 0;

  // Skip NaN values when computing mean
  const validItems = deptItems.filter(item => {
    const value = item[field];
    return typeof value === 'number' && !isNaN(value);
  });

  if (validItems.length === 0) return 0;

  const total = validItems.reduce((sum, item) => sum + (item[field] as number), 0);
  return total / validItems.length;
}

/**
 * 填补缺失值
 * 使用科室均值填补数值字段的缺失值
 * @param records 记录列表
 * @param items 计费明细（用于计算科室均值）
 * @param fields 要检查的数值字段
 * @returns 填补后的数据及填补记录
 */
export function fillMissingValues<T extends MrRecord | BillingItem>(
  records: T[],
  items: BillingItem[],
  fields: Array<keyof T>
): { data: T[]; records: Array<{ recordIndex: number; field: string; filledValue: number; fillMethod: string }> } {
  const filledRecords: Array<{ recordIndex: number; field: string; filledValue: number; fillMethod: string }> = [];
  const result = records.map((record, index) => {
    const newRecord = { ...record };

    for (const field of fields) {
      const value = record[field];

      // 检查是否为缺失值（null, undefined, NaN, 或空字符串）
      const isMissing = value === null ||
        value === undefined ||
        (typeof value === 'number' && isNaN(value)) ||
        (typeof value === 'string' && value.trim() === '');

      if (isMissing && 'deptName' in record) {
        // 使用科室均值填补
        const deptName = standardizeDeptName(record.deptName);
        const deptMean = calculateDeptMean(items, deptName, 'amount');

        if (deptMean > 0) {
          const filledValue = Math.round(deptMean * 100) / 100;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (newRecord as any)[field as string] = filledValue;
          filledRecords.push({
            recordIndex: index,
            field: field as string,
            filledValue: deptMean,
            fillMethod: 'dept_mean',
          });
        }
      }
    }

    return newRecord;
  });

  return { data: result, records: filledRecords };
}

/**
 * 检测计费明细中的异常值
 * 单笔费用超过科室均值5倍则标记为异常
 * @param items 计费明细列表
 * @param threshold 异常阈值倍数（默认5倍）
 * @returns 异常值标记列表
 */
export function detectBillingOutliers(
  items: BillingItem[],
  threshold: number = 5
): OutlierMark[] {
  const outliers: OutlierMark[] = [];

  // 按科室分组计算均值
  const deptMeans = new Map<string, number>();
  const deptItemsMap = new Map<string, BillingItem[]>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const deptName = standardizeDeptName(item.deptName);

    if (!deptItemsMap.has(deptName)) {
      deptItemsMap.set(deptName, []);
    }
    deptItemsMap.get(deptName)!.push(item);
  }

  // 计算每个科室的平均费用
  for (const [deptName, deptItems] of deptItemsMap) {
    const total = deptItems.reduce((sum, item) => sum + item.amount, 0);
    deptMeans.set(deptName, total / deptItems.length);
  }

  // 检测异常值
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const deptName = standardizeDeptName(item.deptName);
    const deptMean = deptMeans.get(deptName) ?? 0;

    if (deptMean > 0) {
      // 检测金额异常
      if (Math.abs(item.amount) > deptMean * threshold) {
        outliers.push({
          dataType: 'billingItem',
          recordIndex: i,
          field: 'amount',
          value: item.amount,
          deptMean,
          threshold,
          outlierType: item.amount > deptMean * threshold ? 'high' : 'low',
        });
      }

      // 检测单价异常
      if (item.unitPrice > 0 && item.unitPrice > deptMean * threshold) {
        outliers.push({
          dataType: 'billingItem',
          recordIndex: i,
          field: 'unitPrice',
          value: item.unitPrice,
          deptMean,
          threshold,
          outlierType: 'high',
        });
      }
    }
  }

  return outliers;
}

/**
 * 检测病案首页中的异常值
 * 单次住院总费用超过科室均值5倍则标记为异常
 * @param records 病案首页记录列表
 * @param threshold 异常阈值倍数（默认5倍）
 * @returns 异常值标记列表
 */
export function detectMrRecordOutliers(
  records: MrRecord[],
  threshold: number = 5
): OutlierMark[] {
  const outliers: OutlierMark[] = [];

  // 按科室分组计算均值
  const deptMeans = new Map<string, number>();
  const deptRecordsMap = new Map<string, MrRecord[]>();

  for (const record of records) {
    const deptName = standardizeDeptName(record.deptName);

    if (!deptRecordsMap.has(deptName)) {
      deptRecordsMap.set(deptName, []);
    }
    deptRecordsMap.get(deptName)!.push(record);
  }

  // 计算每个科室的平均住院费用
  for (const [deptName, deptRecords] of deptRecordsMap) {
    const total = deptRecords.reduce((sum, r) => sum + r.totalCost, 0);
    deptMeans.set(deptName, total / deptRecords.length);
  }

  // 检测异常值
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const deptName = standardizeDeptName(record.deptName);
    const deptMean = deptMeans.get(deptName) ?? 0;

    if (deptMean > 0 && Math.abs(record.totalCost) > deptMean * threshold) {
      outliers.push({
        dataType: 'mrRecord',
        recordIndex: i,
        field: 'totalCost',
        value: record.totalCost,
        deptMean,
        threshold,
        outlierType: record.totalCost > deptMean * threshold ? 'high' : 'low',
      });
    }
  }

  return outliers;
}

/**
 * 预处理病案首页数据
 * @param records 病案首页记录列表
 * @param options 预处理选项
 * @returns 预处理后的数据和元信息
 */
export function preprocessMrRecords(
  records: MrRecord[],
  options: {
    standardizeDept?: boolean;
    fillMissing?: boolean;
    billingItems?: BillingItem[];
    detectOutliers?: boolean;
    outlierThreshold?: number;
  } = {}
): PreprocessedData<MrRecord> {
  const {
    standardizeDept = true,
    fillMissing = false,
    billingItems = [],
    detectOutliers = true,
    outlierThreshold = 5,
  } = options;

  let processedRecords = [...records];
  const missingValueRecords: PreprocessedData<MrRecord>['missingValueRecords'] = [];
  const outliers: OutlierMark[] = [];

  // 1. 科室名称标准化
  if (standardizeDept) {
    processedRecords = processedRecords.map(record => ({
      ...record,
      deptName: standardizeDeptName(record.deptName),
    }));
  }

  // 2. 缺失值填补
  if (fillMissing && billingItems.length > 0) {
    const fillResult = fillMissingValues(processedRecords, billingItems, ['totalCost', 'lengthOfStay']);
    processedRecords = fillResult.data;
    missingValueRecords.push(...fillResult.records);
  }

  // 3. 异常值检测
  if (detectOutliers) {
    outliers.push(...detectMrRecordOutliers(processedRecords, outlierThreshold));
  }

  return {
    data: processedRecords,
    missingValueRecords,
    outliers,
  };
}

/**
 * 预处理计费明细数据
 * @param items 计费明细列表
 * @param options 预处理选项
 * @returns 预处理后的数据和元信息
 */
export function preprocessBillingItems(
  items: BillingItem[],
  options: {
    standardizeDept?: boolean;
    fillMissing?: boolean;
    detectOutliers?: boolean;
    outlierThreshold?: number;
  } = {}
): PreprocessedData<BillingItem> {
  const {
    standardizeDept = true,
    fillMissing = false,
    detectOutliers = true,
    outlierThreshold = 5,
  } = options;

  let processedItems = [...items];
  const missingValueRecords: PreprocessedData<BillingItem>['missingValueRecords'] = [];
  const outliers: OutlierMark[] = [];

  // 1. 科室名称标准化
  if (standardizeDept) {
    processedItems = processedItems.map(item => ({
      ...item,
      deptName: standardizeDeptName(item.deptName),
    }));
  }

  // 2. 缺失值填补（使用科室内其他记录均值）
  if (fillMissing) {
    const fillResult = fillMissingValues(processedItems, processedItems, ['amount', 'unitPrice', 'quantity']);
    processedItems = fillResult.data;
    missingValueRecords.push(...fillResult.records);
  }

  // 3. 异常值检测
  if (detectOutliers) {
    outliers.push(...detectBillingOutliers(processedItems, outlierThreshold));
  }

  return {
    data: processedItems,
    missingValueRecords,
    outliers,
  };
}

/**
 * 预处理HIS汇总数据
 * @param summaries HIS汇总列表
 * @param options 预处理选项
 * @returns 预处理后的数据
 */
export function preprocessHisSummaries(
  summaries: HisSummary[],
  options: {
    standardizeDept?: boolean;
  } = {}
): HisSummary[] {
  const { standardizeDept = true } = options;

  if (!standardizeDept) return summaries;

  return summaries.map(summary => ({
    ...summary,
    deptName: standardizeDeptName(summary.deptName),
  }));
}

/**
 * 生成预处理报告
 * @param preprocessedData 预处理结果
 * @returns 格式化的报告字符串
 */
export function generatePreprocessReport(
  preprocessedData: PreprocessedData<MrRecord | BillingItem>
): string {
  const lines: string[] = [];

  lines.push('数据预处理报告');
  lines.push('='.repeat(50));

  if (preprocessedData.missingValueRecords.length > 0) {
    lines.push(`\n缺失值填补记录（${preprocessedData.missingValueRecords.length} 条）：`);
    lines.push('-'.repeat(50));
    for (const record of preprocessedData.missingValueRecords) {
      lines.push(`  记录 #${record.recordIndex}, 字段: ${record.field}, 填补值: ${record.filledValue.toFixed(2)}, 方法: ${record.fillMethod}`);
    }
  } else {
    lines.push('\n无缺失值需要填补');
  }

  if (preprocessedData.outliers.length > 0) {
    lines.push(`\n异常值标记（${preprocessedData.outliers.length} 条）：`);
    lines.push('-'.repeat(50));
    for (const outlier of preprocessedData.outliers) {
      lines.push(`  类型: ${outlier.dataType}, 记录 #${outlier.recordIndex}, 字段: ${outlier.field}`);
      lines.push(`  异常值: ${outlier.value.toFixed(2)}, 科室均值: ${outlier.deptMean.toFixed(2)}, 阈值: ${outlier.threshold}倍`);
    }
  } else {
    lines.push('\n无异常值检测到');
  }

  return lines.join('\n');
}

export default {
  standardizeDeptName,
  fillMissingValues,
  detectBillingOutliers,
  detectMrRecordOutliers,
  preprocessMrRecords,
  preprocessBillingItems,
  preprocessHisSummaries,
  generatePreprocessReport,
};

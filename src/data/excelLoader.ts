/**
 * Excel加载器
 * 用于加载HIS费用汇总Excel数据文件
 */

import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import {
  HisSummary,
  HisSummaryRaw,
  EXCEL_COLUMN_MAP,
  inferHisSummaryColumnMapping,
  parsePeriodType,
} from './hisSummary';

/**
 * 加载HIS费用汇总Excel数据
 * @param filePath Excel文件路径
 * @returns HIS费用汇总数组
 */
export async function loadHisSummary(filePath: string): Promise<HisSummary[]> {
  // 先检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel文件不存在: ${filePath}`);
  }

  return new Promise((resolve, reject) => {
    try {
      // 读取Excel文件
      const workbook = XLSX.readFile(filePath, { cellDates: true });

      // 获取第一个sheet
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new Error('Excel文件中没有找到工作表');
      }

      const worksheet = workbook.Sheets[sheetName];

      // 转换为JSON格式
      const rawData = XLSX.utils.sheet_to_json<HisSummaryRaw>(worksheet, {
        defval: '',
        header: 1,
      });

      if (rawData.length === 0) {
        resolve([]);
        return;
      }

      // 第一行为表头
      const headers = (rawData[0] as unknown as any[]).map((h: any) => String(h ?? '').trim());

      // 建立列映射
      let columnMapping = buildColumnMapping(headers);

      if (Object.keys(columnMapping).length === 0) {
        // 如果无法从预设映射匹配，尝试自动推断
        columnMapping = inferHisSummaryColumnMapping(headers);
      }

      const records: HisSummary[] = [];

      // 从第二行开始处理数据
      for (let rowIdx = 1; rowIdx < rawData.length; rowIdx++) {
        const row = rawData[rowIdx] as unknown as any[];
        if (!row || row.length === 0) continue;

        const rawRecord = arrayToObject(headers, row);
        const hisRecord = mapToHisSummary(rawRecord, columnMapping);

        if (isValidHisSummary(hisRecord)) {
          records.push(hisRecord);
        }
      }

      resolve(records);
    } catch (err: any) {
      reject(new Error(`Excel解析错误: ${err.message}`));
    }
  });
}

/**
 * 根据表头构建列映射
 */
function buildColumnMapping(headers: string[]): Record<string, keyof HisSummary> {
  const mapping: Record<string, keyof HisSummary> = {};

  for (const header of headers) {
    const normalizedHeader = header.trim().toUpperCase();
    for (const [excelColName, fieldName] of Object.entries(EXCEL_COLUMN_MAP)) {
      const upperExcelCol = excelColName.toUpperCase();
      // 精确匹配或包含匹配
      if (normalizedHeader === upperExcelCol || normalizedHeader.includes(upperExcelCol)) {
        mapping[header] = fieldName;
        break;
      }
    }
  }

  return mapping;
}

/**
 * 将Excel数组行转换为对象
 */
function arrayToObject(headers: string[], row: (string | number | undefined | Date)[]): HisSummaryRaw {
  const obj: HisSummaryRaw = {};
  for (let i = 0; i < headers.length && i < row.length; i++) {
    const val = row[i];
    if (val instanceof Date) {
      obj[headers[i]] = val.toISOString();
    } else {
      obj[headers[i]] = val;
    }
  }
  return obj;
}

/**
 * 将原始记录映射为HisSummary类型
 */
function mapToHisSummary(raw: HisSummaryRaw, mapping: Record<string, keyof HisSummary>): HisSummary {
  const record: HisSummary = {
    deptCode: '',
    deptName: '',
    period: '',
    type: 'end',
    dischargeCount: 0,
    totalCost: 0,
    avgCostPerVisit: 0,
  };

  for (const [rawKey, value] of Object.entries(raw)) {
    const fieldName = mapping[rawKey];
    if (fieldName) {
      const processedValue = processValue(fieldName, value);
      switch (fieldName) {
        case 'deptCode': record.deptCode = processedValue as string; break;
        case 'deptName': record.deptName = processedValue as string; break;
        case 'period': record.period = processedValue as string; break;
        case 'type': record.type = processedValue as 'beginning' | 'end'; break;
        case 'dischargeCount': record.dischargeCount = processedValue as number; break;
        case 'totalCost': record.totalCost = processedValue as number; break;
        case 'avgCostPerVisit': record.avgCostPerVisit = processedValue as number; break;
      }
    }
  }

  // 如果没有找到科室代码但有科室名称，尝试从科室名称提取代码
  if (!record.deptCode && record.deptName) {
    // 假设科室名称格式为 "代码-名称" 或直接是名称
    const match = record.deptName.match(/^([A-Z0-9]+)[-–—]?/);
    if (match) {
      record.deptCode = match[1];
    }
  }

  return record;
}

/**
 * 根据字段类型处理值
 */
function processValue(fieldName: keyof HisSummary, value: any): string | number {
  if (value === undefined || value === null || value === '') {
    switch (fieldName) {
      case 'dischargeCount':
      case 'totalCost':
      case 'avgCostPerVisit':
        return 0;
      case 'type':
        return 'end';
      default:
        return '';
    }
  }

  // 处理日期对象
  if (value instanceof Date) {
    if (fieldName === 'period') {
      // 格式化为 YYYY-MM
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, '0');
      return `${year}-${month}`;
    }
    return value.toISOString().split('T')[0];
  }

  switch (fieldName) {
    case 'dischargeCount':
    case 'totalCost':
    case 'avgCostPerVisit':
      const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''));
      return isNaN(num) ? 0 : num;
    case 'type':
      return parsePeriodType(value);
    default:
      // 处理可能的数字形式的科室代码
      if (fieldName === 'deptCode' && typeof value === 'number') {
        return String(value);
      }
      return String(value).trim();
  }
}

/**
 * 验证记录是否有效
 */
function isValidHisSummary(record: HisSummary): boolean {
  return !!(
    (record.deptCode || record.deptName) &&
    record.period
  );
}

/**
 * 批量加载多个Excel文件
 */
export async function loadHisSummaryBatch(filePaths: string[]): Promise<HisSummary[]> {
  const allRecords: HisSummary[] = [];

  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) {
      console.warn(`警告: 文件不存在 ${filePath}`);
      continue;
    }

    try {
      const records = await loadHisSummary(filePath);
      allRecords.push(...records);
    } catch (err) {
      console.warn(`警告: 加载文件失败 ${filePath}: ${(err as Error).message}`);
    }
  }

  return allRecords;
}

/**
 * 自动从目录加载Excel文件
 */
export async function loadHisSummaryFromDir(dirPath: string): Promise<HisSummary[]> {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`目录不存在: ${dirPath}`);
  }

  const files = fs.readdirSync(dirPath)
    .filter(f => f.endsWith('.xlsx') || f.endsWith('.xls'))
    .map(f => path.join(dirPath, f));

  if (files.length === 0) {
    throw new Error(`目录中没有Excel文件: ${dirPath}`);
  }

  return loadHisSummaryBatch(files);
}

/**
 * 获取Excel文件的工作表名称列表
 */
export function getSheetNames(filePath: string): string[] {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel文件不存在: ${filePath}`);
  }

  const workbook = XLSX.readFile(filePath, { cellDates: true });
  return workbook.SheetNames;
}

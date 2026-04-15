/**
 * JSON加载器
 * 用于加载计费明细JSON数据文件
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  BillingItem,
  BillingItemRaw,
  JSON_FIELD_MAP,
  inferFieldMapping,
} from './billingItem';

/**
 * 加载计费明细JSON数据
 * @param filePath JSON文件路径
 * @returns 计费明细数组
 */
export async function loadBillingData(filePath: string): Promise<BillingItem[]> {
  // 先检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`JSON文件不存在: ${filePath}`);
  }

  return new Promise((resolve, reject) => {
    try {
      const fileContent = fs.readFileSync(filePath, 'utf8');
      const rawData = JSON.parse(fileContent);

      // 支持两种格式：1) 直接为数组 2) { data: [...] } 或 { items: [...] }
      let items: any[];
      if (Array.isArray(rawData)) {
        items = rawData;
      } else if (rawData.data && Array.isArray(rawData.data)) {
        items = rawData.data;
      } else if (rawData.items && Array.isArray(rawData.items)) {
        items = rawData.items;
      } else if (rawData.records && Array.isArray(rawData.records)) {
        items = rawData.records;
      } else {
        throw new Error('JSON格式不支持：期望数组或包含 data/items/records 字段的对象');
      }

      const records: BillingItem[] = [];
      if (items.length === 0) {
        resolve(records);
        return;
      }

      // 从第一条记录推断字段映射
      const firstItem = items[0];
      const keys = Object.keys(firstItem);
      let fieldMapping = buildFieldMapping(keys);

      if (Object.keys(fieldMapping).length === 0) {
        fieldMapping = inferFieldMapping(keys);
      }

      for (const rawItem of items) {
        const billingItem = mapToBillingItem(rawItem, fieldMapping);
        if (isValidBillingItem(billingItem)) {
          records.push(billingItem);
        }
      }

      resolve(records);
    } catch (err: any) {
      if (err instanceof SyntaxError) {
        reject(new Error(`JSON解析错误: ${err.message}`));
      } else {
        reject(err);
      }
    }
  });
}

/**
 * 根据对象键构建字段映射
 */
function buildFieldMapping(keys: string[]): Record<string, keyof BillingItem> {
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
 * 将原始记录映射为BillingItem类型
 */
function mapToBillingItem(raw: any, mapping: Record<string, keyof BillingItem>): BillingItem {
  const record: BillingItem = {
    deptCode: '',
    deptName: '',
    patientId: '',
    drgCode: '',
    categoryCode: '',
    categoryName: '',
    itemCode: '',
    itemName: '',
    quantity: 0,
    unitPrice: 0,
    amount: 0,
    billingDate: '',
    period: '',
  };

  // 先用映射处理
  for (const [rawKey, value] of Object.entries(raw)) {
    const fieldName = mapping[rawKey];
    if (fieldName) {
      const processedValue = processValue(fieldName, value);
      switch (fieldName) {
        case 'deptCode': record.deptCode = processedValue as string; break;
        case 'deptName': record.deptName = processedValue as string; break;
        case 'patientId': record.patientId = processedValue as string; break;
        case 'drgCode': record.drgCode = processedValue as string; break;
        case 'categoryCode': record.categoryCode = processedValue as string; break;
        case 'categoryName': record.categoryName = processedValue as string; break;
        case 'itemCode': record.itemCode = processedValue as string; break;
        case 'itemName': record.itemName = processedValue as string; break;
        case 'quantity': record.quantity = processedValue as number; break;
        case 'unitPrice': record.unitPrice = processedValue as number; break;
        case 'amount': record.amount = processedValue as number; break;
        case 'billingDate': record.billingDate = processedValue as string; break;
        case 'period': record.period = processedValue as string; break;
      }
    }
  }

  // 处理驼峰命名和下划线命名的字段（仅在映射未命中的情况下作为补充）
  if (!record.deptCode && raw.deptCode !== undefined) record.deptCode = String(raw.deptCode || '');
  if (!record.deptName && raw.deptName !== undefined) record.deptName = String(raw.deptName || '');
  if (!record.patientId && raw.patientId !== undefined) record.patientId = String(raw.patientId || '');
  if (!record.drgCode && raw.drgCode !== undefined) record.drgCode = String(raw.drgCode || '');
  if (!record.categoryCode && raw.categoryCode !== undefined) record.categoryCode = String(raw.categoryCode || '');
  if (!record.categoryName && raw.categoryName !== undefined) record.categoryName = String(raw.categoryName || '');
  if (!record.itemCode && raw.itemCode !== undefined) record.itemCode = String(raw.itemCode || '');
  if (!record.itemName && raw.itemName !== undefined) record.itemName = String(raw.itemName || '');
  if (!record.billingDate && raw.billingDate !== undefined) record.billingDate = String(raw.billingDate || '');
  if (!record.period && raw.period !== undefined) record.period = String(raw.period || '');

  if (record.quantity === 0 && raw.quantity !== undefined) {
    record.quantity = parseNumber(raw.quantity);
  }
  if (record.unitPrice === 0 && raw.unitPrice !== undefined) {
    record.unitPrice = parseNumber(raw.unitPrice);
  }
  if (record.amount === 0 && raw.amount !== undefined) {
    record.amount = parseNumber(raw.amount);
  }

  return record;
}

/**
 * 根据字段类型处理值
 */
function processValue(fieldName: keyof BillingItem, value: any): string | number {
  if (value === undefined || value === null || value === '') {
    switch (fieldName) {
      case 'quantity':
      case 'unitPrice':
      case 'amount':
        return 0;
      default:
        return '';
    }
  }

  switch (fieldName) {
    case 'quantity':
    case 'unitPrice':
    case 'amount':
      const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''));
      return isNaN(num) ? 0 : num;
    default:
      return String(value).trim();
  }
}

/**
 * 解析数字
 */
function parseNumber(value: any): number {
  if (typeof value === 'number') return value;
  const num = parseFloat(String(value).replace(/,/g, ''));
  return isNaN(num) ? 0 : num;
}

/**
 * 验证记录是否有效
 */
function isValidBillingItem(record: BillingItem): boolean {
  return !!(
    (record.deptCode || record.deptName) &&
    record.patientId &&
    (record.categoryCode || record.categoryName || record.itemName)
  );
}

/**
 * 批量加载多个JSON文件
 */
export async function loadBillingDataBatch(filePaths: string[]): Promise<BillingItem[]> {
  const allRecords: BillingItem[] = [];

  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) {
      console.warn(`警告: 文件不存在 ${filePath}`);
      continue;
    }

    const records = await loadBillingData(filePath);
    allRecords.push(...records);
  }

  return allRecords;
}

/**
 * 自动从目录加载JSON文件
 */
export async function loadBillingDataFromDir(dirPath: string): Promise<BillingItem[]> {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`目录不存在: ${dirPath}`);
  }

  const files = fs.readdirSync(dirPath)
    .filter(f => f.endsWith('.json'))
    .map(f => path.join(dirPath, f));

  if (files.length === 0) {
    throw new Error(`目录中没有JSON文件: ${dirPath}`);
  }

  return loadBillingDataBatch(files);
}

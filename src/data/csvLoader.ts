/**
 * CSV加载器
 * 用于加载病案首页CSV数据文件
 */

import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse';
import {
  MrRecord,
  MrRecordRaw,
  CSV_COLUMN_MAP,
  inferColumnMapping,
} from './mrRecord';

/**
 * 加载病案首页CSV数据
 * @param filePath CSV文件路径
 * @returns 病案首页记录数组
 */
export async function loadMrData(filePath: string): Promise<MrRecord[]> {
  // 先检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`CSV文件不存在: ${filePath}`);
  }

  return new Promise((resolve, reject) => {
    const records: MrRecord[] = [];
    let columnMapping: Record<string, keyof MrRecord> = {};
    let headers: string[] = [];
    let isFirstRow = true;

    const parser = parse({
      columns: false,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    });

    const stream = fs.createReadStream(filePath, { encoding: 'utf8' });

    parser.on('readable', () => {
      let record;
      while ((record = parser.read()) !== null) {
        // 跳过空行或列数不匹配的行
        if (!record || record.length === 0) {
          continue;
        }

        if (isFirstRow) {
          // 第一行为表头，建立列映射
          headers = record.map((col: string) => String(col).trim());
          columnMapping = buildColumnMapping(headers);
          isFirstRow = false;

          if (Object.keys(columnMapping).length === 0) {
            // 如果无法从预设映射匹配，尝试自动推断
            columnMapping = inferColumnMapping(headers);
          }
          continue;
        }

        // 如果数据行列数与表头不一致，跳过该行
        if (record.length !== headers.length) {
          continue;
        }

        const rawRecord = arrayToObject(headers, record);
        const mrRecord = mapToMrRecord(rawRecord, columnMapping);

        if (isValidMrRecord(mrRecord)) {
          records.push(mrRecord);
        }
      }
    });

    parser.on('error', (err: Error) => {
      reject(new Error(`CSV解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(records);
    });

    stream.on('error', (err: NodeJS.ErrnoException) => {
      reject(new Error(`文件读取错误: ${err.message}`));
    });

    stream.pipe(parser);
  });
}

/**
 * 根据表头构建列映射
 */
function buildColumnMapping(headers: string[]): Record<string, keyof MrRecord> {
  const mapping: Record<string, keyof MrRecord> = {};

  for (const header of headers) {
    const normalizedHeader = header.trim().toUpperCase();
    for (const [csvColName, fieldName] of Object.entries(CSV_COLUMN_MAP)) {
      if (normalizedHeader === csvColName.toUpperCase() ||
          normalizedHeader.includes(csvColName.toUpperCase())) {
        mapping[header] = fieldName;
        break;
      }
    }
  }

  return mapping;
}

/**
 * 将CSV数组行转换为对象
 */
function arrayToObject(headers: string[], row: (string | number | undefined)[]): MrRecordRaw {
  const obj: MrRecordRaw = {};
  for (let i = 0; i < headers.length && i < row.length; i++) {
    obj[headers[i]] = row[i];
  }
  return obj;
}

/**
 * 将原始记录映射为MrRecord类型
 */
function mapToMrRecord(raw: MrRecordRaw, mapping: Record<string, keyof MrRecord>): MrRecord {
  const record: MrRecord = {
    deptCode: '',
    deptName: '',
    patientId: '',
    dischargeDate: '',
    admissionDate: '',
    drgCode: '',
    drgName: '',
    mainDiagnosisCode: '',
    mainDiagnosisName: '',
    totalCost: 0,
    lengthOfStay: 0,
    dischargeCount: 1,
  };

  for (const [rawKey, value] of Object.entries(raw)) {
    const fieldName = mapping[rawKey];
    if (fieldName) {
      const processedValue = processValue(fieldName, value);
      switch (fieldName) {
        case 'deptCode': record.deptCode = processedValue as string; break;
        case 'deptName': record.deptName = processedValue as string; break;
        case 'patientId': record.patientId = processedValue as string; break;
        case 'dischargeDate': record.dischargeDate = processedValue as string; break;
        case 'admissionDate': record.admissionDate = processedValue as string; break;
        case 'drgCode': record.drgCode = processedValue as string; break;
        case 'drgName': record.drgName = processedValue as string; break;
        case 'mainDiagnosisCode': record.mainDiagnosisCode = processedValue as string; break;
        case 'mainDiagnosisName': record.mainDiagnosisName = processedValue as string; break;
        case 'totalCost': record.totalCost = processedValue as number; break;
        case 'lengthOfStay': record.lengthOfStay = processedValue as number; break;
        case 'dischargeCount': record.dischargeCount = processedValue as number; break;
      }
    }
  }

  return record;
}

/**
 * 根据字段类型处理值
 */
function processValue(fieldName: keyof MrRecord, value: string | number | undefined): string | number {
  if (value === undefined || value === null || value === '') {
    if (fieldName === 'totalCost') return 0;
    if (fieldName === 'lengthOfStay') return 0;
    if (fieldName === 'dischargeCount') return 1;
    return '';
  }

  switch (fieldName) {
    case 'totalCost':
    case 'lengthOfStay':
    case 'dischargeCount':
      const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''));
      return isNaN(num) ? 0 : num;
    default:
      return String(value).trim();
  }
}

/**
 * 验证记录是否有效
 */
function isValidMrRecord(record: MrRecord): boolean {
  return !!(
    record.deptCode ||
    record.deptName ||
    record.patientId ||
    record.drgCode
  );
}

/**
 * 批量加载多个CSV文件
 */
export async function loadMrDataBatch(filePaths: string[]): Promise<MrRecord[]> {
  const allRecords: MrRecord[] = [];

  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) {
      console.warn(`警告: 文件不存在 ${filePath}`);
      continue;
    }

    const records = await loadMrData(filePath);
    allRecords.push(...records);
  }

  return allRecords;
}

/**
 * 自动从目录加载CSV文件
 */
export async function loadMrDataFromDir(dirPath: string): Promise<MrRecord[]> {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`目录不存在: ${dirPath}`);
  }

  const files = fs.readdirSync(dirPath)
    .filter(f => f.endsWith('.csv'))
    .map(f => path.join(dirPath, f));

  if (files.length === 0) {
    throw new Error(`目录中没有CSV文件: ${dirPath}`);
  }

  return loadMrDataBatch(files);
}

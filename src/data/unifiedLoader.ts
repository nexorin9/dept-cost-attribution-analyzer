/**
 * 多格式数据联合加载器
 * 自动识别 data/ 目录下的文件格式（CSV/JSON/XLSX）
 * 分别调用对应加载器，输出统一数据结构
 */

import * as fs from 'fs';
import * as path from 'path';
import { loadMrData, loadMrDataBatch } from './csvLoader';
import { loadBillingData, loadBillingDataBatch } from './jsonLoader';
import { loadHisSummary, loadHisSummaryBatch, loadHisSummaryFromDir } from './excelLoader';
import { MrRecord } from './mrRecord';
import { BillingItem } from './billingItem';
import { HisSummary } from './hisSummary';

/**
 * 统一数据结构
 */
export interface UnifiedData {
  /** 病案首页记录 */
  mrRecords: MrRecord[];
  /** 计费明细记录 */
  billingItems: BillingItem[];
  /** HIS费用汇总记录 */
  hisSummary: HisSummary[];
  /** 加载警告信息 */
  warnings: string[];
  /** 加载统计 */
  stats: {
    mrRecordCount: number;
    billingItemCount: number;
    hisSummaryCount: number;
    csvFiles: string[];
    jsonFiles: string[];
    excelFiles: string[];
    missingFiles: string[];
  };
}

/**
 * 验证必需字段
 */
interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * 检测文件格式
 */
export type FileFormat = 'csv' | 'json' | 'xlsx' | 'unknown';

/**
 * 获取文件格式
 */
export function getFileFormat(filePath: string): FileFormat {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return 'csv';
    case '.json':
      return 'json';
    case '.xlsx':
    case '.xls':
      return 'xlsx';
    default:
      return 'unknown';
  }
}

/**
 * 分类文件列表
 */
export function classifyFiles(filePaths: string[]): {
  csvFiles: string[];
  jsonFiles: string[];
  excelFiles: string[];
  unknownFiles: string[];
} {
  const csvFiles: string[] = [];
  const jsonFiles: string[] = [];
  const excelFiles: string[] = [];
  const unknownFiles: string[] = [];

  for (const filePath of filePaths) {
    const format = getFileFormat(filePath);
    switch (format) {
      case 'csv':
        csvFiles.push(filePath);
        break;
      case 'json':
        jsonFiles.push(filePath);
        break;
      case 'xlsx':
        excelFiles.push(filePath);
        break;
      default:
        unknownFiles.push(filePath);
    }
  }

  return { csvFiles, jsonFiles, excelFiles, unknownFiles };
}

/**
 * 验证必填字段
 */
export function validateRequiredFields(data: UnifiedData): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 检查病案首页数据
  if (data.mrRecords.length === 0) {
    warnings.push('病案首页数据为空（未找到CSV文件或加载失败）');
  } else {
    const hasDrg = data.mrRecords.some(r => r.drgCode || r.drgName);
    if (!hasDrg) {
      warnings.push('病案首页数据中缺少病组（DRG）信息');
    }
  }

  // 检查计费明细数据
  if (data.billingItems.length === 0) {
    warnings.push('计费明细数据为空（未找到JSON文件或加载失败）');
  } else {
    const hasAmount = data.billingItems.some(r => r.amount > 0);
    if (!hasAmount) {
      warnings.push('计费明细数据中所有记录的费用金额均为0');
    }
  }

  // 检查HIS汇总数据
  if (data.hisSummary.length === 0) {
    errors.push('HIS费用汇总数据为空（未找到Excel文件或加载失败）');
  } else {
    // 检查是否有期初和期末数据
    const hasBeginning = data.hisSummary.some(r => r.type === 'beginning');
    const hasEnd = data.hisSummary.some(r => r.type === 'end');
    if (!hasBeginning && !hasEnd) {
      warnings.push('HIS汇总数据中缺少期初/期末类型标识');
    }

    // 检查是否有多个科室
    const depts = new Set(data.hisSummary.map(r => r.deptCode || r.deptName));
    if (depts.size === 1) {
      warnings.push('HIS汇总数据仅包含一个科室');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings: [...warnings, ...data.warnings]
  };
}

/**
 * 统一数据加载器类
 */
export class UnifiedDataLoader {
  private inputDir: string;

  constructor(inputDir: string) {
    this.inputDir = inputDir;
  }

  /**
   * 加载数据目录中的所有数据文件
   */
  async load(): Promise<UnifiedData> {
    const warnings: string[] = [];
    const stats = {
      mrRecordCount: 0,
      billingItemCount: 0,
      hisSummaryCount: 0,
      csvFiles: [] as string[],
      jsonFiles: [] as string[],
      excelFiles: [] as string[],
      missingFiles: [] as string[]
    };

    let mrRecords: MrRecord[] = [];
    let billingItems: BillingItem[] = [];
    let hisSummary: HisSummary[] = [];

    // 检查目录是否存在
    if (!fs.existsSync(this.inputDir)) {
      throw new Error(`数据目录不存在: ${this.inputDir}`);
    }

    // 读取目录下的所有文件
    const files = fs.readdirSync(this.inputDir)
      .filter(f => !f.startsWith('.'))  // 排除隐藏文件
      .map(f => path.join(this.inputDir, f));

    // 分类文件
    const { csvFiles, jsonFiles, excelFiles, unknownFiles } = classifyFiles(files);

    stats.csvFiles = csvFiles;
    stats.jsonFiles = jsonFiles;
    stats.excelFiles = excelFiles;

    // 记录未知格式文件
    if (unknownFiles.length > 0) {
      warnings.push(`跳过未知格式文件: ${unknownFiles.join(', ')}`);
    }

    // 加载CSV文件（病案首页）
    if (csvFiles.length > 0) {
      try {
        mrRecords = await loadMrDataBatch(csvFiles);
        stats.mrRecordCount = mrRecords.length;
        console.log(`已加载 ${mrRecords.length} 条病案首页记录（来自 ${csvFiles.length} 个CSV文件）`);
      } catch (err) {
        warnings.push(`加载CSV文件失败: ${(err as Error).message}`);
      }
    } else {
      warnings.push('未找到CSV文件（病案首页数据）');
    }

    // 加载JSON文件（计费明细）
    if (jsonFiles.length > 0) {
      try {
        billingItems = await loadBillingDataBatch(jsonFiles);
        stats.billingItemCount = billingItems.length;
        console.log(`已加载 ${billingItems.length} 条计费明细记录（来自 ${jsonFiles.length} 个JSON文件）`);
      } catch (err) {
        warnings.push(`加载JSON文件失败: ${(err as Error).message}`);
      }
    } else {
      warnings.push('未找到JSON文件（计费明细数据）');
    }

    // 加载Excel文件（HIS汇总）
    if (excelFiles.length > 0) {
      try {
        hisSummary = await loadHisSummaryBatch(excelFiles);
        stats.hisSummaryCount = hisSummary.length;
        console.log(`已加载 ${hisSummary.length} 条HIS汇总记录（来自 ${excelFiles.length} 个Excel文件）`);
      } catch (err) {
        warnings.push(`加载Excel文件失败: ${(err as Error).message}`);
      }
    } else {
      warnings.push('未找到Excel文件（HIS费用汇总数据）');
    }

    const result: UnifiedData = {
      mrRecords,
      billingItems,
      hisSummary,
      warnings,
      stats
    };

    // 验证数据完整性
    const validation = validateRequiredFields(result);
    if (validation.errors.length > 0) {
      console.error('数据加载错误:');
      validation.errors.forEach(e => console.error(`  - ${e}`));
    }
    if (validation.warnings.length > 0) {
      console.warn('数据加载警告:');
      validation.warnings.forEach(w => console.warn(`  - ${w}`));
    }

    return result;
  }

  /**
   * 获取输入目录路径
   */
  getInputDir(): string {
    return this.inputDir;
  }
}

/**
 * 便捷函数：从目录加载所有数据
 */
export async function loadAllData(inputDir: string): Promise<UnifiedData> {
  const loader = new UnifiedDataLoader(inputDir);
  return loader.load();
}

/**
 * 获取目录中的可用数据文件列表
 */
export function listDataFiles(inputDir: string): {
  csv: string[];
  json: string[];
  excel: string[];
  all: string[];
} {
  if (!fs.existsSync(inputDir)) {
    return { csv: [], json: [], excel: [], all: [] };
  }

  const files = fs.readdirSync(inputDir)
    .filter(f => !f.startsWith('.'))
    .map(f => path.join(inputDir, f));

  const { csvFiles, jsonFiles, excelFiles } = classifyFiles(files);

  return {
    csv: csvFiles,
    json: jsonFiles,
    excel: excelFiles,
    all: files
  };
}

/**
 * 费用分类映射模块
 * 将计费明细的费用大类映射到归因因子
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * 归因因子类型枚举
 */
export enum FactorType {
  /** 药品类 */
  DRUG = 'drug',
  /** 耗材类 */
  CONSUMABLE = 'consumable',
  /** 操作类 */
  OPERATION = 'operation',
  /** 检查类 */
  EXAMINATION = 'examination',
  /** 床位护理类 */
  BED_NURSING = 'bed_nursing',
  /** 其他 */
  OTHER = 'other',
}

/**
 * 因子显示名称映射
 */
export const FACTOR_DISPLAY_NAMES: Record<FactorType, string> = {
  [FactorType.DRUG]: '药品类',
  [FactorType.CONSUMABLE]: '耗材类',
  [FactorType.OPERATION]: '操作类',
  [FactorType.EXAMINATION]: '检查类',
  [FactorType.BED_NURSING]: '床位护理类',
  [FactorType.OTHER]: '其他',
};

/**
 * 单个分类映射规则
 */
export interface CategoryMappingRule {
  /** 费用大类代码（支持前缀匹配） */
  categoryCodePrefix?: string;
  /** 费用大类名称（支持包含匹配） */
  categoryNameKeyword?: string;
  /** 映射到的因子类型 */
  factorType: FactorType;
}

/**
 * 分类映射配置
 */
export interface CategoryConfig {
  /** 映射规则列表 */
  rules: CategoryMappingRule[];
  /** 默认因子类型（当不匹配任何规则时） */
  defaultFactor: FactorType;
}

/**
 * 默认分类映射配置
 * 基于中国医院常见的费用分类体系
 */
export const DEFAULT_CATEGORY_CONFIG: CategoryConfig = {
  rules: [
    // 药品类 - 西药、中成药、中药饮片等
    { categoryNameKeyword: '药', factorType: FactorType.DRUG },
    { categoryCodePrefix: 'YP', factorType: FactorType.DRUG }, // 药品类常用前缀 YP
    { categoryCodePrefix: '01', factorType: FactorType.DRUG }, // 药品类代码前缀

    // 耗材类 - 一次性材料、植入物等
    { categoryNameKeyword: '材', factorType: FactorType.CONSUMABLE },
    { categoryNameKeyword: '耗材', factorType: FactorType.CONSUMABLE },
    { categoryNameKeyword: '植入', factorType: FactorType.CONSUMABLE },
    { categoryNameKeyword: '介入', factorType: FactorType.CONSUMABLE },
    { categoryCodePrefix: '02', factorType: FactorType.CONSUMABLE }, // 耗材类代码前缀
    { categoryCodePrefix: 'HC', factorType: FactorType.CONSUMABLE }, // 耗材常用前缀 HC

    // 操作类 - 手术、操作费等
    { categoryNameKeyword: '手术', factorType: FactorType.OPERATION },
    { categoryNameKeyword: '操作', factorType: FactorType.OPERATION },
    { categoryNameKeyword: '麻醉', factorType: FactorType.OPERATION },
    { categoryCodePrefix: '03', factorType: FactorType.OPERATION }, // 操作类代码前缀

    // 检查类 - 检验、检查费等
    { categoryNameKeyword: '检验', factorType: FactorType.EXAMINATION },
    { categoryNameKeyword: '检查', factorType: FactorType.EXAMINATION },
    { categoryNameKeyword: '化验', factorType: FactorType.EXAMINATION },
    { categoryNameKeyword: '放射', factorType: FactorType.EXAMINATION },
    { categoryNameKeyword: '影像', factorType: FactorType.EXAMINATION },
    { categoryNameKeyword: '超声', factorType: FactorType.EXAMINATION },
    { categoryCodePrefix: '04', factorType: FactorType.EXAMINATION }, // 检查类代码前缀

    // 床位护理类
    { categoryNameKeyword: '床位', factorType: FactorType.BED_NURSING },
    { categoryNameKeyword: '护理', factorType: FactorType.BED_NURSING },
    { categoryNameKeyword: '诊察', factorType: FactorType.BED_NURSING },
    { categoryCodePrefix: '05', factorType: FactorType.BED_NURSING }, // 床位护理类代码前缀
  ],
  defaultFactor: FactorType.OTHER,
};

/**
 * 查询费用大类映射到的因子类型
 * @param categoryCode 费用大类代码
 * @param categoryName 费用大类名称
 * @param config 分类配置（可选，默认使用 DEFAULT_CATEGORY_CONFIG）
 * @returns 因子类型
 */
export function getFactorType(
  categoryCode: string,
  categoryName: string,
  config: CategoryConfig = DEFAULT_CATEGORY_CONFIG
): FactorType {
  const normalizedCode = categoryCode.trim().toUpperCase();
  const normalizedName = categoryName.trim();

  for (const rule of config.rules) {
    // 检查代码前缀匹配
    if (rule.categoryCodePrefix) {
      const prefix = rule.categoryCodePrefix.toUpperCase();
      if (normalizedCode.startsWith(prefix)) {
        return rule.factorType;
      }
    }

    // 检查名称关键词匹配
    if (rule.categoryNameKeyword) {
      if (normalizedName.includes(rule.categoryNameKeyword)) {
        return rule.factorType;
      }
    }
  }

  return config.defaultFactor;
}

/**
 * 加载默认分类配置
 * @returns 默认分类配置
 */
export function loadCategoryConfig(): CategoryConfig {
  return DEFAULT_CATEGORY_CONFIG;
}

/**
 * 从 JSON 文件加载分类配置
 * @param filePath JSON 配置文件路径
 * @returns 分类配置
 */
export function loadCategoryConfigFromFile(filePath: string): CategoryConfig {
  const content = fs.readFileSync(filePath, 'utf-8');
  const config = JSON.parse(content) as CategoryConfig;

  // 验证配置结构
  if (!config.rules || !Array.isArray(config.rules)) {
    throw new Error('配置文件中缺少 rules 数组');
  }

  if (!config.defaultFactor) {
    throw new Error('配置文件中缺少 defaultFactor');
  }

  return config;
}

/**
 * 保存分类配置到 JSON 文件
 * @param config 分类配置
 * @param filePath 输出文件路径
 */
export function saveCategoryConfig(config: CategoryConfig, filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf-8');
}

/**
 * 获取所有因子类型的统计信息
 * @param items 计费明细列表
 * @param config 分类配置
 * @returns 各因子类型的费用汇总
 */
export function getFactorStatistics(
  items: Array<{ categoryCode: string; categoryName: string; amount: number }>,
  config: CategoryConfig = DEFAULT_CATEGORY_CONFIG
): Record<FactorType, number> {
  const stats: Record<FactorType, number> = {
    [FactorType.DRUG]: 0,
    [FactorType.CONSUMABLE]: 0,
    [FactorType.OPERATION]: 0,
    [FactorType.EXAMINATION]: 0,
    [FactorType.BED_NURSING]: 0,
    [FactorType.OTHER]: 0,
  };

  for (const item of items) {
    const factorType = getFactorType(item.categoryCode, item.categoryName, config);
    stats[factorType] += item.amount;
  }

  return stats;
}

/**
 * 导出默认配置到文件
 */
export function exportDefaultConfig(outputPath: string): void {
  saveCategoryConfig(DEFAULT_CATEGORY_CONFIG, outputPath);
  console.log(`默认分类配置已导出到: ${outputPath}`);
}

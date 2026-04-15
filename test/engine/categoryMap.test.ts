/**
 * 费用分类映射模块单元测试
 */

import { describe, it } from 'mocha';
import * as chai from 'chai';
import {
  FactorType,
  getFactorType,
  getFactorStatistics,
  DEFAULT_CATEGORY_CONFIG,
  CategoryConfig,
} from '../../src/engine/categoryMap';

const expect = chai.expect;

describe('categoryMap', () => {
  describe('getFactorType', () => {
    it('should classify drug items by category name keyword', () => {
      expect(getFactorType('YP01', '西药费')).to.equal(FactorType.DRUG);
      expect(getFactorType('001', '中成药')).to.equal(FactorType.DRUG);
      expect(getFactorType('YP02', '中药饮片')).to.equal(FactorType.DRUG);
    });

    it('should classify consumable items by category name keyword', () => {
      expect(getFactorType('HC01', '一次性材料')).to.equal(FactorType.CONSUMABLE);
      expect(getFactorType('02', '植入物')).to.equal(FactorType.CONSUMABLE);
      expect(getFactorType('JC01', '介入材料')).to.equal(FactorType.CONSUMABLE);
    });

    it('should classify operation items by category name keyword', () => {
      expect(getFactorType('S001', '手术费')).to.equal(FactorType.OPERATION);
      expect(getFactorType('03', '麻醉费')).to.equal(FactorType.OPERATION);
      expect(getFactorType('CZ01', '操作费')).to.equal(FactorType.OPERATION);
    });

    it('should classify examination items by category name keyword', () => {
      expect(getFactorType('L001', '检验费')).to.equal(FactorType.EXAMINATION);
      expect(getFactorType('JC01', '检查费')).to.equal(FactorType.EXAMINATION);
      expect(getFactorType('LH01', '化验费')).to.equal(FactorType.EXAMINATION);
      expect(getFactorType('FS01', '放射费')).to.equal(FactorType.EXAMINATION);
      expect(getFactorType('YX01', '影像费')).to.equal(FactorType.EXAMINATION);
      expect(getFactorType('CS01', '超声费')).to.equal(FactorType.EXAMINATION);
    });

    it('should classify bed and nursing items by category name keyword', () => {
      expect(getFactorType('CW01', '床位费')).to.equal(FactorType.BED_NURSING);
      expect(getFactorType('HL01', '护理费')).to.equal(FactorType.BED_NURSING);
      expect(getFactorType('ZC01', '诊察费')).to.equal(FactorType.BED_NURSING);
    });

    it('should return default factor for unclassified items', () => {
      expect(getFactorType('XX99', '其他费用')).to.equal(FactorType.OTHER);
      expect(getFactorType('UNKNOWN', '未知分类')).to.equal(FactorType.OTHER);
      expect(getFactorType('', '')).to.equal(FactorType.OTHER);
    });

    it('should handle code prefix matching', () => {
      // 药品代码前缀匹配
      expect(getFactorType('01', '其他')).to.equal(FactorType.DRUG);
      expect(getFactorType('YP', '其他')).to.equal(FactorType.DRUG);

      // 耗材代码前缀匹配
      expect(getFactorType('02', '其他')).to.equal(FactorType.CONSUMABLE);
      expect(getFactorType('HC', '其他')).to.equal(FactorType.CONSUMABLE);

      // 操作代码前缀匹配
      expect(getFactorType('03', '其他')).to.equal(FactorType.OPERATION);

      // 检查代码前缀匹配
      expect(getFactorType('04', '其他')).to.equal(FactorType.EXAMINATION);

      // 床位护理代码前缀匹配
      expect(getFactorType('05', '其他')).to.equal(FactorType.BED_NURSING);
    });

    it('should prioritize name keyword over code prefix when name matches first', () => {
      // 即使代码是耗材前缀，但如果名称包含"药"，应该分类为药品
      const config: CategoryConfig = {
        rules: [
          { categoryNameKeyword: '药', factorType: FactorType.DRUG },
          { categoryCodePrefix: '02', factorType: FactorType.CONSUMABLE },
        ],
        defaultFactor: FactorType.OTHER,
      };

      // 注意：当前实现按规则顺序匹配，这里名称匹配优先
      expect(getFactorType('02', '药品费', config)).to.equal(FactorType.DRUG);
    });

    it('should handle whitespace in category name', () => {
      expect(getFactorType('YP01', '  西药费  ')).to.equal(FactorType.DRUG);
      expect(getFactorType('HC01', ' 耗材费 ')).to.equal(FactorType.CONSUMABLE);
    });

    it('should be case insensitive for code prefix', () => {
      expect(getFactorType('yp01', '西药费')).to.equal(FactorType.DRUG);
      expect(getFactorType('YP01', '西药费')).to.equal(FactorType.DRUG);
    });
  });

  describe('getFactorStatistics', () => {
    it('should aggregate amounts by factor type', () => {
      const items = [
        { categoryCode: 'YP01', categoryName: '西药费', amount: 100 },
        { categoryCode: 'YP02', categoryName: '中成药', amount: 200 },
        { categoryCode: 'HC01', categoryName: '耗材费', amount: 300 },
        { categoryCode: 'S001', categoryName: '手术费', amount: 400 },
        { categoryCode: 'L001', categoryName: '检验费', amount: 500 },
        { categoryCode: 'CW01', categoryName: '床位费', amount: 600 },
        { categoryCode: 'XX01', categoryName: '其他费', amount: 700 },
      ];

      const stats = getFactorStatistics(items);

      expect(stats[FactorType.DRUG]).to.equal(300); // 100 + 200
      expect(stats[FactorType.CONSUMABLE]).to.equal(300);
      expect(stats[FactorType.OPERATION]).to.equal(400);
      expect(stats[FactorType.EXAMINATION]).to.equal(500);
      expect(stats[FactorType.BED_NURSING]).to.equal(600);
      expect(stats[FactorType.OTHER]).to.equal(700);
    });

    it('should return zero for empty items', () => {
      const stats = getFactorStatistics([]);

      expect(stats[FactorType.DRUG]).to.equal(0);
      expect(stats[FactorType.CONSUMABLE]).to.equal(0);
      expect(stats[FactorType.OPERATION]).to.equal(0);
      expect(stats[FactorType.EXAMINATION]).to.equal(0);
      expect(stats[FactorType.BED_NURSING]).to.equal(0);
      expect(stats[FactorType.OTHER]).to.equal(0);
    });

    it('should handle decimal amounts', () => {
      const items = [
        { categoryCode: 'YP01', categoryName: '西药费', amount: 100.5 },
        { categoryCode: 'HC01', categoryName: '耗材费', amount: 200.75 },
      ];

      const stats = getFactorStatistics(items);

      expect(stats[FactorType.DRUG]).to.equal(100.5);
      expect(stats[FactorType.CONSUMABLE]).to.equal(200.75);
    });
  });

  describe('DEFAULT_CATEGORY_CONFIG', () => {
    it('should have all required factor types in rules', () => {
      const factorTypes = new Set(DEFAULT_CATEGORY_CONFIG.rules.map(r => r.factorType));

      expect(factorTypes.has(FactorType.DRUG)).to.be.true;
      expect(factorTypes.has(FactorType.CONSUMABLE)).to.be.true;
      expect(factorTypes.has(FactorType.OPERATION)).to.be.true;
      expect(factorTypes.has(FactorType.EXAMINATION)).to.be.true;
      expect(factorTypes.has(FactorType.BED_NURSING)).to.be.true;
    });

    it('should have valid default factor', () => {
      expect(DEFAULT_CATEGORY_CONFIG.defaultFactor).to.equal(FactorType.OTHER);
    });

    it('should have rules array', () => {
      expect(DEFAULT_CATEGORY_CONFIG.rules).to.be.an('array');
      expect(DEFAULT_CATEGORY_CONFIG.rules.length).to.be.greaterThan(0);
    });
  });
});

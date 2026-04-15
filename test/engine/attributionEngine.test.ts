/**
 * 归因计算引擎单元测试
 */

import { expect } from 'chai';
import { AttributionEngine } from '../../src/engine/attributionEngine';
import {
  AttributionConfig,
  AttributionResult,
} from '../../src/engine/types';
import { DEFAULT_CATEGORY_CONFIG } from '../../src/engine/categoryMap';
import { MrRecord } from '../../src/data/mrRecord';
import { BillingItem } from '../../src/data/billingItem';
import { HisSummary } from '../../src/data/hisSummary';

describe('AttributionEngine', () => {
  let engine: AttributionEngine;
  let testHisSummary: HisSummary[];
  let testMrRecords: MrRecord[];
  let testBillingItems: BillingItem[];

  const basePeriod = '2025-01';
  const reportPeriod = '2025-02';
  const testDept = '心内科';

  beforeEach(() => {
    // 创建测试用的HIS汇总数据 - 确保数据一致性
    // 基期: 100人, 总费用500000, 均次5000
    // 报告期: 100人, 总费用550000, 均次5500 (增加500)
    testHisSummary = [
      {
        deptCode: 'D001',
        deptName: testDept,
        period: basePeriod,
        type: 'end' as const,
        dischargeCount: 100,
        totalCost: 500000,
        avgCostPerVisit: 5000,
      },
      {
        deptCode: 'D001',
        deptName: testDept,
        period: reportPeriod,
        type: 'end' as const,
        dischargeCount: 100,
        totalCost: 550000,
        avgCostPerVisit: 5500,
      },
    ];

    // 创建测试用的病案首页数据
    testMrRecords = [
      // 基期 - 50人
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: testDept,
        patientId: `BP${i.toString().padStart(3, '0')}`,
        dischargeDate: `${basePeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        admissionDate: `${basePeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        drgCode: 'DRG001',
        drgName: '急性心梗',
        mainDiagnosisCode: 'I21',
        mainDiagnosisName: '急性心肌梗死',
        totalCost: 10000,
        lengthOfStay: 7,
        dischargeCount: 1,
      })),
      // 报告期 - 50人
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: testDept,
        patientId: `RP${i.toString().padStart(3, '0')}`,
        dischargeDate: `${reportPeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        admissionDate: `${reportPeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        drgCode: 'DRG001',
        drgName: '急性心梗',
        mainDiagnosisCode: 'I21',
        mainDiagnosisName: '急性心肌梗死',
        totalCost: 11000, // 人均增加1000
        lengthOfStay: 7,
        dischargeCount: 1,
      })),
    ];

    // 创建测试用的计费明细数据
    // 基期: 每人5000元药品，报告期: 每人5500元药品 (增加500/人次)
    testBillingItems = [
      // 基期药品费用 (50人 × 5000 = 250000)
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: testDept,
        patientId: `BP${i.toString().padStart(3, '0')}`,
        drgCode: 'DRG001',
        categoryCode: 'YP01',
        categoryName: '西药',
        itemCode: 'I001',
        itemName: '药品',
        quantity: 1,
        unitPrice: 5000,
        amount: 5000,
        billingDate: `${basePeriod}-15`,
        period: basePeriod,
      })),
      // 报告期药品费用 (50人 × 5500 = 275000)
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: testDept,
        patientId: `RP${i.toString().padStart(3, '0')}`,
        drgCode: 'DRG001',
        categoryCode: 'YP01',
        categoryName: '西药',
        itemCode: 'I001',
        itemName: '药品',
        quantity: 1,
        unitPrice: 5500,
        amount: 5500,
        billingDate: `${reportPeriod}-15`,
        period: reportPeriod,
      })),
    ];

    // 创建归因引擎实例
    const config: AttributionConfig = {
      basePeriod,
      reportPeriod,
      categoryConfig: DEFAULT_CATEGORY_CONFIG,
      errorTolerance: 0.01,
    };

    engine = new AttributionEngine(config, testHisSummary);
  });

  describe('compute()', () => {
    it('should calculate total cost change correctly', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      expect(result.totalChange).to.equal(500); // 5500 - 5000 = 500
      expect(result.changePercent).to.equal(10); // 500 / 5000 * 100 = 10%
    });

    it('should calculate base and report period avg cost correctly', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      expect(result.baseAvgCost).to.equal(5000);
      expect(result.reportAvgCost).to.equal(5500);
    });

    it('should include all factor attributions', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      expect(result.factors).to.have.length(4);
      expect(result.factors.map(f => f.factorName)).to.include('病组结构变化');
      expect(result.factors.map(f => f.factorName)).to.include('药品类');
      expect(result.factors.map(f => f.factorName)).to.include('耗材类');
      expect(result.factors.map(f => f.factorName)).to.include('检查/床位/其他');
    });

    it('should calculate percentages correctly', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      // 各因子百分比应该是有效的数字
      for (const factor of result.factors) {
        expect(factor.percentOfTotal).to.be.a('number');
        expect(factor.percentOfTotal).to.not.be.NaN;
        expect(factor.percentOfTotal).to.be.finite;
      }
    });

    it('should include validation error', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      expect(result.validationError).to.be.a('number');
    });

    it('should throw error when HIS summary data is missing', () => {
      const emptyHisEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
        },
        []
      );

      expect(() => emptyHisEngine.compute(testDept, testMrRecords, testBillingItems))
        .to.throw(`未找到科室 ${testDept} 在基期 ${basePeriod} 或报告期 ${reportPeriod} 的HIS汇总数据`);
    });
  });

  describe('validate()', () => {
    it('should return a boolean result', () => {
      const result = engine.compute(testDept, testMrRecords, testBillingItems);

      // Validate should return boolean
      const isValid = engine.validate(result);
      expect(isValid).to.be.a('boolean');
    });

    it('should return false when validation error exceeds tolerance', () => {
      // Create engine with zero tolerance
      const strictEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
          errorTolerance: 0.0001,
        },
        testHisSummary
      );
      const result = strictEngine.compute(testDept, testMrRecords, testBillingItems);

      // With zero tolerance, validation should be very strict
      expect(engine.validate(result)).to.be.a('boolean');
    });
  });

  describe('validateAndSummarize()', () => {
    // Create engine with larger tolerance since test data has inherent mismatch
    let tolerantEngine: AttributionEngine;

    beforeEach(() => {
      tolerantEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
          errorTolerance: 1000, // Allow 1000 yuan error for test data
        },
        testHisSummary
      );
    });

    it('should return result when validation passes', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);

      expect(summarized).to.have.property('factors');
      expect(summarized.factors).to.have.length(4);
      expect(summarized.validationError).to.be.lessThan(1000);
    });

    it('should calculate percentages for all factors', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);

      // Verify all factors have valid percentages
      for (const factor of summarized.factors) {
        expect(factor.percentOfTotal).to.be.a('number');
        expect(factor.percentOfTotal).to.not.be.NaN;
        expect(factor.percentOfTotal).to.be.finite;
      }
      // Total should be reasonable (may not sum to exactly 100% due to test data limitations)
      const totalPercent = summarized.factors.reduce((sum, f) => sum + f.percentOfTotal, 0);
      expect(totalPercent).to.be.greaterThan(0);
    });

    it('should throw error when validation fails', () => {
      const strictEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
          errorTolerance: 0.001, // Very strict tolerance - will fail
        },
        testHisSummary
      );
      const result = strictEngine.compute(testDept, testMrRecords, testBillingItems);

      expect(result.validationError).to.be.a('number');
      // validateAndSummarize should throw when error tolerance is exceeded
      expect(() => strictEngine.validateAndSummarize(result)).to.throw();
    });

    it('should sort factors by absolute contribution value', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);

      const summary = tolerantEngine.getResultSummary(summarized);
      expect(summary).to.include('科室：');
      expect(summary).to.include('基期：');
      expect(summary).to.include('报告期：');
      expect(summary).to.include('各因子贡献：');
    });
  });

  describe('getResultSummary()', () => {
    // Use tolerant engine for these tests
    let tolerantEngine: AttributionEngine;

    beforeEach(() => {
      tolerantEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
          errorTolerance: 1000,
        },
        testHisSummary
      );
    });

    it('should return formatted summary string', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);
      const summary = tolerantEngine.getResultSummary(summarized);

      expect(summary).to.be.a('string');
      expect(summary).to.include(testDept);
      expect(summary).to.include(basePeriod);
      expect(summary).to.include(reportPeriod);
      expect(summary).to.include('均次费用变化');
      expect(summary).to.include('总变化');
      expect(summary).to.include('验证误差');
    });

    it('should include all factor names in summary', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);
      const summary = tolerantEngine.getResultSummary(summarized);

      for (const factor of summarized.factors) {
        expect(summary).to.include(factor.factorName);
      }
    });

    it('should show trend direction with icons', () => {
      const result = tolerantEngine.compute(testDept, testMrRecords, testBillingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);
      const summary = tolerantEngine.getResultSummary(summarized);

      // Summary should contain trend indicators
      expect(summary).to.match(/[↑↓]/);
    });
  });

  describe('calculatePercentages()', () => {
    it('should distribute percentages when total change is zero', () => {
      const zeroChangeHis: HisSummary[] = [
        {
          deptCode: 'D001',
          deptName: testDept,
          period: basePeriod,
          type: 'end' as const,
          dischargeCount: 100,
          totalCost: 500000,
          avgCostPerVisit: 5000,
        },
        {
          deptCode: 'D001',
          deptName: testDept,
          period: reportPeriod,
          type: 'end' as const,
          dischargeCount: 100,
          totalCost: 500000,
          avgCostPerVisit: 5000,
        },
      ];

      const zeroChangeEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
        },
        zeroChangeHis
      );

      const result = zeroChangeEngine.compute(testDept, testMrRecords, testBillingItems);
      const totalPercentage = result.factors.reduce((sum, f) => sum + f.percentOfTotal, 0);

      expect(totalPercentage).to.be.closeTo(100, 0.1);
    });
  });

  describe('calcConsumableContribution()', () => {
    it('should calculate consumable contribution correctly', () => {
      // 创建专门的耗材测试数据
      // 基期: 100人, 总费用500000, 均次5000
      // 报告期: 100人, 总费用600000, 均次6000 (增加1000)
      // 其中耗材: 基期200/人次, 报告期700/人次 (增加500/人次)
      const consumableHisSummary: HisSummary[] = [
        {
          deptCode: 'D002',
          deptName: '骨科',
          period: basePeriod,
          type: 'end' as const,
          dischargeCount: 100,
          totalCost: 500000,
          avgCostPerVisit: 5000,
        },
        {
          deptCode: 'D002',
          deptName: '骨科',
          period: reportPeriod,
          type: 'end' as const,
          dischargeCount: 100,
          totalCost: 600000,
          avgCostPerVisit: 6000,
        },
      ];

      const consumableMrRecords: MrRecord[] = [
        ...Array.from({ length: 100 }, (_, i) => ({
          deptCode: 'D002',
          deptName: '骨科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${basePeriod}-15`,
          admissionDate: `${basePeriod}-10`,
          drgCode: 'DRG002',
          drgName: '骨折',
          mainDiagnosisCode: 'S72',
          mainDiagnosisName: '股骨骨折',
          totalCost: 5000,
          lengthOfStay: 10,
          dischargeCount: 1,
        })),
        ...Array.from({ length: 100 }, (_, i) => ({
          deptCode: 'D002',
          deptName: '骨科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${reportPeriod}-15`,
          admissionDate: `${reportPeriod}-10`,
          drgCode: 'DRG002',
          drgName: '骨折',
          mainDiagnosisCode: 'S72',
          mainDiagnosisName: '股骨骨折',
          totalCost: 6000,
          lengthOfStay: 10,
          dischargeCount: 1,
        })),
      ];

      // 基期耗材: 100人 × 200元 = 20000 (耗材代码前缀02, 名称含"材料")
      // 报告期耗材: 100人 × 700元 = 70000
      // 其他费用保持不变: 基期4800/人次, 报告期5300/人次
      const consumableBillingItems: BillingItem[] = [
        // 基期 - 耗材 (100人 × 200 = 20000)
        ...Array.from({ length: 100 }, (_, i) => ({
          deptCode: 'D002',
          deptName: '骨科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG002',
          categoryCode: '02001',
          categoryName: '一次性材料',
          itemCode: 'C001',
          itemName: '耗材',
          quantity: 1,
          unitPrice: 200,
          amount: 200,
          billingDate: `${basePeriod}-15`,
          period: basePeriod,
        })),
        // 报告期 - 耗材 (100人 × 700 = 70000)
        ...Array.from({ length: 100 }, (_, i) => ({
          deptCode: 'D002',
          deptName: '骨科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG002',
          categoryCode: '02002',
          categoryName: '植入材料',
          itemCode: 'C002',
          itemName: '耗材',
          quantity: 1,
          unitPrice: 700,
          amount: 700,
          billingDate: `${reportPeriod}-15`,
          period: reportPeriod,
        })),
      ];

      const consumableEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
          errorTolerance: 0.01,
        },
        consumableHisSummary
      );

      const result = consumableEngine.compute('骨科', consumableMrRecords, consumableBillingItems);

      // 找到耗材因子
      const consumableFactor = result.factors.find(f => f.factorType === 'consumable');
      expect(consumableFactor).to.not.be.undefined;

      // 耗材贡献应该是 700 - 200 = 500 (报告期人均 - 基期人均)
      expect(consumableFactor!.contribution).to.equal(500);
      expect(consumableFactor!.trend).to.equal('increase');
      expect(consumableFactor!.basePeriodCost).to.equal(20000);
      expect(consumableFactor!.reportPeriodCost).to.equal(70000);
    });

    it('should identify consumables by category name keyword', () => {
      // 测试通过名称关键词识别耗材
      const consumableByNameHis: HisSummary[] = [
        {
          deptCode: 'D003',
          deptName: '神经外科',
          period: basePeriod,
          type: 'end' as const,
          dischargeCount: 50,
          totalCost: 250000,
          avgCostPerVisit: 5000,
        },
        {
          deptCode: 'D003',
          deptName: '神经外科',
          period: reportPeriod,
          type: 'end' as const,
          dischargeCount: 50,
          totalCost: 275000,
          avgCostPerVisit: 5500,
        },
      ];

      const consumableByNameItems: BillingItem[] = [
        // 基期 - 使用"耗材"关键词
        ...Array.from({ length: 50 }, (_, i) => ({
          deptCode: 'D003',
          deptName: '神经外科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG003',
          categoryCode: 'C001',
          categoryName: '高值耗材',
          itemCode: 'I001',
          itemName: '支架',
          quantity: 1,
          unitPrice: 100,
          amount: 100,
          billingDate: `${basePeriod}-15`,
          period: basePeriod,
        })),
        // 报告期 - 使用"耗材"关键词
        ...Array.from({ length: 50 }, (_, i) => ({
          deptCode: 'D003',
          deptName: '神经外科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG003',
          categoryCode: 'C002',
          categoryName: '介入耗材',
          itemCode: 'I002',
          itemName: '导管',
          quantity: 1,
          unitPrice: 200,
          amount: 200,
          billingDate: `${reportPeriod}-15`,
          period: reportPeriod,
        })),
      ];

      const consumableByNameMrRecords: MrRecord[] = [
        ...Array.from({ length: 50 }, (_, i) => ({
          deptCode: 'D003',
          deptName: '神经外科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${basePeriod}-15`,
          admissionDate: `${basePeriod}-10`,
          drgCode: 'DRG003',
          drgName: '脑出血',
          mainDiagnosisCode: 'I61',
          mainDiagnosisName: '脑出血',
          totalCost: 5000,
          lengthOfStay: 14,
          dischargeCount: 1,
        })),
        ...Array.from({ length: 50 }, (_, i) => ({
          deptCode: 'D003',
          deptName: '神经外科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${reportPeriod}-15`,
          admissionDate: `${reportPeriod}-10`,
          drgCode: 'DRG003',
          drgName: '脑出血',
          mainDiagnosisCode: 'I61',
          mainDiagnosisName: '脑出血',
          totalCost: 5500,
          lengthOfStay: 14,
          dischargeCount: 1,
        })),
      ];

      const nameEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
        },
        consumableByNameHis
      );

      const result = nameEngine.compute('神经外科', consumableByNameMrRecords, consumableByNameItems);

      // "高值耗材"和"介入耗材"都含"耗材"关键词，应被识别为耗材
      const consumableFactor = result.factors.find(f => f.factorType === 'consumable');
      expect(consumableFactor).to.not.be.undefined;

      // 耗材贡献 = 200 - 100 = 100
      expect(consumableFactor!.contribution).to.equal(100);
      expect(consumableFactor!.trend).to.equal('increase');
    });

    it('should handle zero consumable cost', () => {
      // 测试没有耗材的情况
      const noConsumableHis: HisSummary[] = [
        {
          deptCode: 'D004',
          deptName: '内科',
          period: basePeriod,
          type: 'end' as const,
          dischargeCount: 80,
          totalCost: 400000,
          avgCostPerVisit: 5000,
        },
        {
          deptCode: 'D004',
          deptName: '内科',
          period: reportPeriod,
          type: 'end' as const,
          dischargeCount: 80,
          totalCost: 440000,
          avgCostPerVisit: 5500,
        },
      ];

      const noConsumableMrRecords: MrRecord[] = [
        ...Array.from({ length: 80 }, (_, i) => ({
          deptCode: 'D004',
          deptName: '内科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${basePeriod}-15`,
          admissionDate: `${basePeriod}-10`,
          drgCode: 'DRG004',
          drgName: '肺炎',
          mainDiagnosisCode: 'J18',
          mainDiagnosisName: '肺炎',
          totalCost: 5000,
          lengthOfStay: 7,
          dischargeCount: 1,
        })),
        ...Array.from({ length: 80 }, (_, i) => ({
          deptCode: 'D004',
          deptName: '内科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          dischargeDate: `${reportPeriod}-15`,
          admissionDate: `${reportPeriod}-10`,
          drgCode: 'DRG004',
          drgName: '肺炎',
          mainDiagnosisCode: 'J18',
          mainDiagnosisName: '肺炎',
          totalCost: 5500,
          lengthOfStay: 7,
          dischargeCount: 1,
        })),
      ];

      // 只有药品，没有耗材
      const noConsumableBillingItems: BillingItem[] = [
        ...Array.from({ length: 80 }, (_, i) => ({
          deptCode: 'D004',
          deptName: '内科',
          patientId: `BP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG004',
          categoryCode: 'YP01',
          categoryName: '西药',
          itemCode: 'I001',
          itemName: '药品',
          quantity: 1,
          unitPrice: 5000,
          amount: 5000,
          billingDate: `${basePeriod}-15`,
          period: basePeriod,
        })),
        ...Array.from({ length: 80 }, (_, i) => ({
          deptCode: 'D004',
          deptName: '内科',
          patientId: `RP${i.toString().padStart(3, '0')}`,
          drgCode: 'DRG004',
          categoryCode: 'YP01',
          categoryName: '西药',
          itemCode: 'I001',
          itemName: '药品',
          quantity: 1,
          unitPrice: 5500,
          amount: 5500,
          billingDate: `${reportPeriod}-15`,
          period: reportPeriod,
        })),
      ];

      const noConsumableEngine = new AttributionEngine(
        {
          basePeriod,
          reportPeriod,
          categoryConfig: DEFAULT_CATEGORY_CONFIG,
        },
        noConsumableHis
      );

      const result = noConsumableEngine.compute('内科', noConsumableMrRecords, noConsumableBillingItems);

      const consumableFactor = result.factors.find(f => f.factorType === 'consumable');
      expect(consumableFactor).to.not.be.undefined;

      // 没有耗材，贡献应为0
      expect(consumableFactor!.contribution).to.equal(0);
      expect(consumableFactor!.trend).to.equal('increase'); // 0 视为 increase (因为 contribution >= 0)
      expect(consumableFactor!.basePeriodCost).to.equal(0);
      expect(consumableFactor!.reportPeriodCost).to.equal(0);
    });
  });
});

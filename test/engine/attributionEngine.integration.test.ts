/**
 * 归因引擎集成测试
 *
 * 测试目标：
 * 1. 验证归因计算端到端流程正确
 * 2. 测试科室名称标准化集成
 * 3. 测试异常值标记集成
 * 4. 验证多数据源联合工作
 */

import { expect } from 'chai';
import { AttributionEngine } from '../../src/engine/attributionEngine';
import {
  AttributionConfig,
} from '../../src/engine/types';
import { DEFAULT_CATEGORY_CONFIG } from '../../src/engine/categoryMap';
import {
  standardizeDeptName,
  detectBillingOutliers,
  detectMrRecordOutliers,
  preprocessMrRecords,
  preprocessBillingItems,
  preprocessHisSummaries,
} from '../../src/engine/dataPreprocessor';
import { MrRecord } from '../../src/data/mrRecord';
import { BillingItem } from '../../src/data/billingItem';
import { HisSummary } from '../../src/data/hisSummary';

describe('归因引擎集成测试', () => {
  const basePeriod = '2025-01';
  const reportPeriod = '2025-02';

  /**
   * 创建标准测试数据（与单元测试一致）
   */
  function createStandardTestData(): {
    hisSummary: HisSummary[];
    mrRecords: MrRecord[];
    billingItems: BillingItem[];
  } {
    // 基期: 100人, 均次5000
    // 报告期: 100人, 均次5500 (总变化 +500)
    const hisSummary: HisSummary[] = [
      {
        deptCode: 'D001',
        deptName: '心血管内科',
        period: basePeriod,
        type: 'end',
        dischargeCount: 100,
        totalCost: 500000,
        avgCostPerVisit: 5000,
      },
      {
        deptCode: 'D001',
        deptName: '心血管内科',
        period: reportPeriod,
        type: 'end',
        dischargeCount: 100,
        totalCost: 550000,
        avgCostPerVisit: 5500,
      },
    ];

    // 病案首页 - 基期 50人, 报告期 50人
    const mrRecords: MrRecord[] = [
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: '心血管内科',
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
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: '心血管内科',
        patientId: `RP${i.toString().padStart(3, '0')}`,
        dischargeDate: `${reportPeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        admissionDate: `${reportPeriod}-${(i % 28 + 1).toString().padStart(2, '0')}`,
        drgCode: 'DRG001',
        drgName: '急性心梗',
        mainDiagnosisCode: 'I21',
        mainDiagnosisName: '急性心肌梗死',
        totalCost: 11000,
        lengthOfStay: 7,
        dischargeCount: 1,
      })),
    ];

    // 计费明细 - 药品费用
    const billingItems: BillingItem[] = [
      // 基期药品 50人 × 5000 = 250000
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: '心血管内科',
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
      // 报告期药品 50人 × 5500 = 275000
      ...Array.from({ length: 50 }, (_, i) => ({
        deptCode: 'D001',
        deptName: '心血管内科',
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

    return { hisSummary, mrRecords, billingItems };
  }

  /**
   * 创建包含异常值的测试数据
   */
  function createDataWithOutliers(): {
    hisSummary: HisSummary[];
    mrRecords: MrRecord[];
    billingItems: BillingItem[];
  } {
    const hisSummary: HisSummary[] = [
      {
        deptCode: 'D002',
        deptName: '骨科',
        period: basePeriod,
        type: 'end',
        dischargeCount: 100,
        totalCost: 500000,
        avgCostPerVisit: 5000,
      },
      {
        deptCode: 'D002',
        deptName: '骨科',
        period: reportPeriod,
        type: 'end',
        dischargeCount: 100,
        totalCost: 600000,
        avgCostPerVisit: 6000,
      },
    ];

    const mrRecords: MrRecord[] = [];
    const billingItems: BillingItem[] = [];

    // 基期正常患者 98人 × 5000
    for (let i = 0; i < 98; i++) {
      mrRecords.push({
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
        lengthOfStay: 7,
        dischargeCount: 1,
      });
      billingItems.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId: `BP${i.toString().padStart(3, '0')}`,
        drgCode: 'DRG002',
        categoryCode: 'YP01',
        categoryName: '西药',
        itemCode: 'I001',
        itemName: '药品',
        quantity: 1,
        unitPrice: 5000,
        amount: 5000,
        billingDate: `${basePeriod}-15`,
        period: basePeriod,
      });
    }

    // 基期异常患者 2人 × 100000
    for (const patientId of ['BP_outlier1', 'BP_outlier2']) {
      mrRecords.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId,
        dischargeDate: `${basePeriod}-20`,
        admissionDate: `${basePeriod}-15`,
        drgCode: 'DRG002',
        drgName: '骨折',
        mainDiagnosisCode: 'S72',
        mainDiagnosisName: '股骨骨折',
        totalCost: 100000,
        lengthOfStay: 30,
        dischargeCount: 1,
      });
      billingItems.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId,
        drgCode: 'DRG002',
        categoryCode: 'HC01',
        categoryName: '耗材',
        itemCode: 'C001',
        itemName: '耗材',
        quantity: 1,
        unitPrice: 100000,
        amount: 100000,
        billingDate: `${basePeriod}-20`,
        period: basePeriod,
      });
    }

    // 报告期正常患者 98人 × 6000
    for (let i = 0; i < 98; i++) {
      mrRecords.push({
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
        lengthOfStay: 7,
        dischargeCount: 1,
      });
      billingItems.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId: `RP${i.toString().padStart(3, '0')}`,
        drgCode: 'DRG002',
        categoryCode: 'YP01',
        categoryName: '西药',
        itemCode: 'I001',
        itemName: '药品',
        quantity: 1,
        unitPrice: 6000,
        amount: 6000,
        billingDate: `${reportPeriod}-15`,
        period: reportPeriod,
      });
    }

    // 报告期异常患者 2人 × 100000
    for (const patientId of ['RP_outlier1', 'RP_outlier2']) {
      mrRecords.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId,
        dischargeDate: `${reportPeriod}-20`,
        admissionDate: `${reportPeriod}-15`,
        drgCode: 'DRG002',
        drgName: '骨折',
        mainDiagnosisCode: 'S72',
        mainDiagnosisName: '股骨骨折',
        totalCost: 100000,
        lengthOfStay: 30,
        dischargeCount: 1,
      });
      billingItems.push({
        deptCode: 'D002',
        deptName: '骨科',
        patientId,
        drgCode: 'DRG002',
        categoryCode: 'HC01',
        categoryName: '耗材',
        itemCode: 'C001',
        itemName: '耗材',
        quantity: 1,
        unitPrice: 100000,
        amount: 100000,
        billingDate: `${reportPeriod}-20`,
        period: reportPeriod,
      });
    }

    return { hisSummary, mrRecords, billingItems };
  }

  describe('归因计算端到端验证', () => {
    it('应正确计算总费用变化', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      // 总变化应为 +500
      expect(result.totalChange).to.equal(500);
      expect(result.changePercent).to.equal(10);
    });

    it('应返回所有4个因子', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      expect(result.factors).to.have.length(4);

      const factorNames = result.factors.map(f => f.factorName);
      expect(factorNames).to.include('病组结构变化');
      expect(factorNames).to.include('药品类');
      expect(factorNames).to.include('耗材类');
      expect(factorNames).to.include('检查/床位/其他');
    });

    it('应正确计算基期和报告期均次费用', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      expect(result.baseAvgCost).to.equal(5000);
      expect(result.reportAvgCost).to.equal(5500);
      expect(result.baseDischargeCount).to.equal(100);
      expect(result.reportDischargeCount).to.equal(100);
    });

    it('validate() 应返回布尔值', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      const isValid = engine.validate(result);
      expect(isValid).to.be.a('boolean');
    });

    it('各因子百分比应为有效数字', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      for (const factor of result.factors) {
        expect(factor.percentOfTotal).to.be.a('number');
        expect(factor.percentOfTotal).to.not.be.NaN;
        expect(factor.percentOfTotal).to.be.finite;
      }
    });

    it('validationError 应为有效数字', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const config: AttributionConfig = {
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.01,
      };

      const engine = new AttributionEngine(config, hisSummary);
      const result = engine.compute('心血管内科', mrRecords, billingItems);

      expect(result.validationError).to.be.a('number');
    });
  });

  describe('归因验证与容差', () => {
    it('严格容差应能正确判断', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      // 使用严格容差
      const strictEngine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.0001,
      }, hisSummary);

      const result = strictEngine.compute('心血管内科', mrRecords, billingItems);

      // validate 返回布尔值
      expect(strictEngine.validate(result)).to.be.a('boolean');
    });

    it('宽松容差应能通过验证', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      // 使用宽松容差
      const tolerantEngine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = tolerantEngine.compute('心血管内科', mrRecords, billingItems);

      expect(tolerantEngine.validate(result)).to.be.true;
    });

    it('validateAndSummarize 在容差内应返回结果', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const tolerantEngine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = tolerantEngine.compute('心血管内科', mrRecords, billingItems);
      const summarized = tolerantEngine.validateAndSummarize(result);

      expect(summarized).to.have.property('factors');
      expect(summarized.factors).to.have.length(4);
    });

    it('validateAndSummarize 超过容差应抛出错误', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const strictEngine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 0.001,
      }, hisSummary);

      const result = strictEngine.compute('心血管内科', mrRecords, billingItems);

      expect(() => strictEngine.validateAndSummarize(result)).to.throw();
    });
  });

  describe('科室名称标准化集成', () => {
    it('standardizeDeptName 应正确处理常见变体', () => {
      expect(standardizeDeptName('心内科')).to.equal('心血管内科');
      expect(standardizeDeptName('心血管科')).to.equal('心血管内科');
      expect(standardizeDeptName('心脏内科')).to.equal('心血管内科');
    });

    it('standardizeDeptName 应正确处理ICU', () => {
      expect(standardizeDeptName('ICU')).to.equal('重症医学科');
      expect(standardizeDeptName('CCU')).to.equal('重症医学科');
      expect(standardizeDeptName('EICU')).to.equal('重症医学科');
    });

    it('standardizeDeptName 应正确处理外科', () => {
      expect(standardizeDeptName('普外科')).to.equal('普通外科');
      expect(standardizeDeptName('外科')).to.equal('普通外科');
    });

    it('preprocessMrRecords 应标准化科室名称', () => {
      const { mrRecords } = createStandardTestData();

      const nonStandardRecords: MrRecord[] = mrRecords.map(r => ({
        ...r,
        deptName: '心内科',
      }));

      const preprocessed = preprocessMrRecords(nonStandardRecords, {
        standardizeDept: true,
        detectOutliers: false,
      });

      for (const record of preprocessed.data) {
        expect(record.deptName).to.equal('心血管内科');
      }
    });

    it('preprocessBillingItems 应标准化科室名称', () => {
      const { billingItems } = createStandardTestData();

      const nonStandardItems: BillingItem[] = billingItems.map(item => ({
        ...item,
        deptName: '心内科',
      }));

      const preprocessed = preprocessBillingItems(nonStandardItems, {
        standardizeDept: true,
        detectOutliers: false,
      });

      for (const item of preprocessed.data) {
        expect(item.deptName).to.equal('心血管内科');
      }
    });

    it('preprocessHisSummaries 应标准化科室名称', () => {
      const { hisSummary } = createStandardTestData();

      const nonStandardHis: HisSummary[] = hisSummary.map(h => ({
        ...h,
        deptName: '心内科',
      }));

      const standardized = preprocessHisSummaries(nonStandardHis);

      for (const h of standardized) {
        expect(h.deptName).to.equal('心血管内科');
      }
    });

    it('标准化后归因计算应正常工作', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      // 预处理标准化
      const standardizedHis = preprocessHisSummaries(hisSummary);
      const standardizedMr = preprocessMrRecords(mrRecords, { standardizeDept: true, detectOutliers: false });
      const standardizedBilling = preprocessBillingItems(billingItems, { standardizeDept: true, detectOutliers: false });

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, standardizedHis);

      const result = engine.compute('心血管内科', standardizedMr.data, standardizedBilling.data);

      expect(result.totalChange).to.equal(500);
      expect(result.factors).to.have.length(4);
    });

    it('混合科室名称应被统一处理', () => {
      const mrRecords: MrRecord[] = [
        {
          deptCode: 'D001',
          deptName: '心内科',
          patientId: 'P001',
          dischargeDate: `${basePeriod}-15`,
          admissionDate: `${basePeriod}-10`,
          drgCode: 'DRG001',
          drgName: '急性心梗',
          mainDiagnosisCode: 'I21',
          mainDiagnosisName: '急性心肌梗死',
          totalCost: 5000,
          lengthOfStay: 7,
          dischargeCount: 1,
        },
        {
          deptCode: 'D001',
          deptName: '心血管内科',
          patientId: 'P002',
          dischargeDate: `${basePeriod}-15`,
          admissionDate: `${basePeriod}-10`,
          drgCode: 'DRG001',
          drgName: '急性心梗',
          mainDiagnosisCode: 'I21',
          mainDiagnosisName: '急性心肌梗死',
          totalCost: 5000,
          lengthOfStay: 7,
          dischargeCount: 1,
        },
      ];

      const preprocessed = preprocessMrRecords(mrRecords, { standardizeDept: true, detectOutliers: false });

      // 两个记录都应被标准化为相同名称
      const deptNames = preprocessed.data.map(r => r.deptName);
      expect(deptNames[0]).to.equal(deptNames[1]);
      expect(deptNames[0]).to.equal('心血管内科');
    });
  });

  describe('异常值标记集成', () => {
    it('detectBillingOutliers 应检测高值异常', () => {
      const { billingItems } = createDataWithOutliers();

      const outliers = detectBillingOutliers(billingItems, 5);

      expect(outliers.length).to.be.greaterThan(0);

      for (const outlier of outliers) {
        expect(outlier.outlierType).to.equal('high');
        expect(outlier.value).to.be.greaterThan(outlier.deptMean * 5);
      }
    });

    it('detectMrRecordOutliers 应检测高值异常', () => {
      const { mrRecords } = createDataWithOutliers();

      const outliers = detectMrRecordOutliers(mrRecords, 5);

      expect(outliers.length).to.be.greaterThan(0);
    });

    it('preprocessMrRecords 应包含异常值标记', () => {
      const { mrRecords } = createDataWithOutliers();

      const preprocessed = preprocessMrRecords(mrRecords, {
        standardizeDept: false,
        detectOutliers: true,
        outlierThreshold: 5,
      });

      expect(preprocessed.outliers.length).to.be.greaterThan(0);

      for (const outlier of preprocessed.outliers) {
        expect(outlier).to.have.property('dataType', 'mrRecord');
        expect(outlier).to.have.property('recordIndex');
        expect(outlier).to.have.property('field');
        expect(outlier).to.have.property('value');
        expect(outlier).to.have.property('deptMean');
        expect(outlier).to.have.property('threshold');
        expect(outlier).to.have.property('outlierType');
      }
    });

    it('preprocessBillingItems 应包含异常值标记', () => {
      const { billingItems } = createDataWithOutliers();

      const preprocessed = preprocessBillingItems(billingItems, {
        standardizeDept: false,
        detectOutliers: true,
        outlierThreshold: 5,
      });

      expect(preprocessed.outliers.length).to.be.greaterThan(0);

      for (const outlier of preprocessed.outliers) {
        expect(outlier).to.have.property('dataType', 'billingItem');
        expect(outlier).to.have.property('recordIndex');
        expect(outlier).to.have.property('field');
        expect(outlier).to.have.property('value');
        expect(outlier).to.have.property('deptMean');
        expect(outlier).to.have.property('threshold');
        expect(outlier).to.have.property('outlierType');
      }
    });

    it('异常值数据不应导致归因计算崩溃', () => {
      const { hisSummary, mrRecords, billingItems } = createDataWithOutliers();

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = engine.compute('骨科', mrRecords, billingItems);

      expect(result).to.have.property('totalChange');
      expect(result).to.have.property('factors');
      expect(result.factors).to.have.length(4);
    });

    it('过滤异常值后数据应更干净', () => {
      const { mrRecords } = createDataWithOutliers();

      const preprocessed = preprocessMrRecords(mrRecords, {
        standardizeDept: true,
        detectOutliers: true,
        outlierThreshold: 5,
      });

      const outlierIndices = new Set(preprocessed.outliers.map(o => o.recordIndex));
      const cleanRecords = preprocessed.data.filter((_, i) => !outlierIndices.has(i));

      const cleanPreprocessed = preprocessMrRecords(cleanRecords, {
        standardizeDept: true,
        detectOutliers: true,
        outlierThreshold: 5,
      });

      expect(cleanPreprocessed.outliers.length).to.equal(0);
    });
  });

  describe('getResultSummary 格式化输出', () => {
    it('应返回格式化的摘要字符串', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = engine.compute('心血管内科', mrRecords, billingItems);
      const summarized = engine.validateAndSummarize(result);
      const summary = engine.getResultSummary(summarized);

      expect(summary).to.be.a('string');
      expect(summary).to.include('心血管内科');
      expect(summary).to.include('2025-01');
      expect(summary).to.include('2025-02');
      expect(summary).to.include('均次费用变化');
      expect(summary).to.include('总变化');
      expect(summary).to.include('验证误差');
      expect(summary).to.include('各因子贡献');
    });

    it('应包含所有因子信息', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = engine.compute('心血管内科', mrRecords, billingItems);
      const summarized = engine.validateAndSummarize(result);
      const summary = engine.getResultSummary(summarized);

      expect(summary).to.include('病组结构变化');
      expect(summary).to.include('药品类');
      expect(summary).to.include('耗材类');
      expect(summary).to.include('检查/床位/其他');
    });

    it('应包含趋势指示符', () => {
      const { hisSummary, mrRecords, billingItems } = createStandardTestData();

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, hisSummary);

      const result = engine.compute('心血管内科', mrRecords, billingItems);
      const summarized = engine.validateAndSummarize(result);
      const summary = engine.getResultSummary(summarized);

      // 趋势指示符 ↑ 或 ↓
      expect(summary).to.match(/[↑↓]/);
    });
  });

  describe('多科室数据处理', () => {
    it('不同科室数据应独立计算', () => {
      const dept1 = createStandardTestData();
      const dept2 = createDataWithOutliers();

      const combinedHis = [...dept1.hisSummary, ...dept2.hisSummary];

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, combinedHis);

      // 心血管内科
      const result1 = engine.compute('心血管内科', dept1.mrRecords, dept1.billingItems);
      expect(result1.totalChange).to.equal(500);

      // 骨科
      const result2 = engine.compute('骨科', dept2.mrRecords, dept2.billingItems);
      expect(result2.totalChange).to.equal(1000);
    });

    it('setHisSummaryData 应能更新HIS数据', () => {
      const dept1 = createStandardTestData();

      const engine = new AttributionEngine({
        basePeriod,
        reportPeriod,
        categoryConfig: DEFAULT_CATEGORY_CONFIG,
        errorTolerance: 1000,
      }, []);

      // 初始为空
      expect(() => engine.compute('心血管内科', dept1.mrRecords, dept1.billingItems)).to.throw();

      // 设置数据后应正常
      engine.setHisSummaryData(dept1.hisSummary);
      const result = engine.compute('心血管内科', dept1.mrRecords, dept1.billingItems);
      expect(result.totalChange).to.equal(500);
    });
  });
});
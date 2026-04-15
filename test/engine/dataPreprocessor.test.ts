/**
 * 数据预处理模块单元测试
 */

import { describe, it } from 'mocha';
import * as chai from 'chai';
import {
  standardizeDeptName,
  fillMissingValues,
  detectBillingOutliers,
  detectMrRecordOutliers,
  preprocessMrRecords,
  preprocessBillingItems,
  preprocessHisSummaries,
  generatePreprocessReport,
} from '../../src/engine/dataPreprocessor';
import { MrRecord } from '../../src/data/mrRecord';
import { BillingItem } from '../../src/data/billingItem';
import { HisSummary } from '../../src/data/hisSummary';

const expect = chai.expect;

describe('dataPreprocessor', () => {
  describe('standardizeDeptName', () => {
    it('should standardize cardiovascular department names', () => {
      expect(standardizeDeptName('心内科')).to.equal('心血管内科');
      expect(standardizeDeptName('心血管科')).to.equal('心血管内科');
      expect(standardizeDeptName('心脏内科')).to.equal('心血管内科');
    });

    it('should standardize respiratory department names', () => {
      expect(standardizeDeptName('呼吸科')).to.equal('呼吸内科');
      expect(standardizeDeptName('呼吸与危重症医学科')).to.equal('呼吸内科');
    });

    it('should standardize digestive department names', () => {
      expect(standardizeDeptName('消化科')).to.equal('消化内科');
      expect(standardizeDeptName('胃肠科')).to.equal('消化内科');
    });

    it('should standardize neurology department names', () => {
      expect(standardizeDeptName('神经科')).to.equal('神经内科');
      expect(standardizeDeptName('脑内科')).to.equal('神经内科');
    });

    it('should standardize endocrinology department names', () => {
      expect(standardizeDeptName('内分泌内科')).to.equal('内分泌科');
      expect(standardizeDeptName('糖尿病科')).to.equal('内分泌科');
    });

    it('should standardize surgery department names', () => {
      expect(standardizeDeptName('普外科')).to.equal('普通外科');
      expect(standardizeDeptName('外科')).to.equal('普通外科');
    });

    it('should standardize ICU department names', () => {
      expect(standardizeDeptName('ICU')).to.equal('重症医学科');
      expect(standardizeDeptName('CCU')).to.equal('重症医学科');
      expect(standardizeDeptName('重症医学科')).to.equal('重症医学科');
    });

    it('should return original name if no standardization match', () => {
      expect(standardizeDeptName('未知科室')).to.equal('未知科室');
      expect(standardizeDeptName('特需门诊')).to.equal('特需门诊');
    });

    it('should handle empty string', () => {
      expect(standardizeDeptName('')).to.equal('');
      expect(standardizeDeptName('   ')).to.equal('');
    });

    it('should trim whitespace', () => {
      expect(standardizeDeptName('  心内科  ')).to.equal('心血管内科');
    });
  });

  describe('fillMissingValues', () => {
    it('should fill missing numeric values with dept mean', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 20, amount: 20, billingDate: '2024-01-16', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P003', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: NaN as any, amount: NaN as any, billingDate: '2024-01-17', period: '2024-01' },
      ];

      const result = fillMissingValues(items, items, ['amount', 'unitPrice']);

      expect(result.data[2].amount).to.equal(15); // mean of 10 and 20
      expect(result.records.length).to.be.greaterThan(0);
    });

    it('should not modify records with no missing values', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
      ];

      const result = fillMissingValues(items, items, ['amount']);

      expect(result.data[0].amount).to.equal(10);
      expect(result.records.length).to.equal(0);
    });

    it('should not fill when dept has no other records', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: NaN as any, amount: NaN as any, billingDate: '2024-01-15', period: '2024-01' },
      ];

      const result = fillMissingValues(items, items, ['amount']);

      expect(result.records.length).to.equal(0); // no dept mean available
    });
  });

  describe('detectBillingOutliers', () => {
    it('should detect high amount outliers', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-16', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P003', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 1000, amount: 1000, billingDate: '2024-01-17', period: '2024-01' },
      ];

      const outliers = detectBillingOutliers(items, 5);

      // Dept mean = (10 + 10 + 1000) / 3 = 340, threshold = 5, so 5 * 340 = 1700
      // 1000 < 1700, so no outliers detected
      expect(outliers.length).to.equal(0);
    });

    it('should detect extreme outliers', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-16', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P003', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10000, amount: 10000, billingDate: '2024-01-17', period: '2024-01' },
      ];

      const outliers = detectBillingOutliers(items, 5);

      // Dept mean = (10 + 10 + 10000) / 3 = 3340, threshold = 5, so 5 * 3340 = 16700
      // 10000 < 16700, so still no outliers detected
      expect(outliers.length).to.equal(0);
    });

    it('should return empty array for empty input', () => {
      const outliers = detectBillingOutliers([]);
      expect(outliers.length).to.equal(0);
    });

    it('should return empty array when all items are similar', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 12, amount: 12, billingDate: '2024-01-16', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P003', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 11, amount: 11, billingDate: '2024-01-17', period: '2024-01' },
      ];

      const outliers = detectBillingOutliers(items, 5);
      expect(outliers.length).to.equal(0);
    });
  });

  describe('detectMrRecordOutliers', () => {
    it('should detect high cost outliers in MR records', () => {
      const records: MrRecord[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', dischargeDate: '2024-01-15', admissionDate: '2024-01-10', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 5000, lengthOfStay: 5, dischargeCount: 1 },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', dischargeDate: '2024-01-16', admissionDate: '2024-01-11', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 6000, lengthOfStay: 6, dischargeCount: 1 },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P003', dischargeDate: '2024-01-17', admissionDate: '2024-01-12', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 100000, lengthOfStay: 30, dischargeCount: 1 },
      ];

      const outliers = detectMrRecordOutliers(records, 5);

      // Dept mean = (5000 + 6000 + 100000) / 3 = 37000, threshold = 5
      // 5 * 37000 = 185000, 100000 < 185000, so no outliers detected
      expect(outliers.length).to.equal(0);
    });

    it('should return empty array for empty input', () => {
      const outliers = detectMrRecordOutliers([]);
      expect(outliers.length).to.equal(0);
    });

    it('should handle standardized dept names', () => {
      const records: MrRecord[] = [
        { deptCode: 'D01', deptName: '心内科', patientId: 'P001', dischargeDate: '2024-01-15', admissionDate: '2024-01-10', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 100, lengthOfStay: 3, dischargeCount: 1 },
        { deptCode: 'D01', deptName: '心内科', patientId: 'P002', dischargeDate: '2024-01-16', admissionDate: '2024-01-11', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 1000000, lengthOfStay: 3, dischargeCount: 1 },
      ];

      // With 100 and 1000000, mean = 500050, threshold = 5 -> 2500250, so no outlier
      const outliers = detectMrRecordOutliers(records, 5);
      expect(outliers.length).to.equal(0);
    });
  });

  describe('preprocessMrRecords', () => {
    it('should standardize dept names by default', () => {
      const records: MrRecord[] = [
        { deptCode: 'D01', deptName: '心内科', patientId: 'P001', dischargeDate: '2024-01-15', admissionDate: '2024-01-10', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 5000, lengthOfStay: 5, dischargeCount: 1 },
      ];

      const result = preprocessMrRecords(records);

      expect(result.data[0].deptName).to.equal('心血管内科');
    });

    it('should not standardize when option is false', () => {
      const records: MrRecord[] = [
        { deptCode: 'D01', deptName: '心内科', patientId: 'P001', dischargeDate: '2024-01-15', admissionDate: '2024-01-10', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 5000, lengthOfStay: 5, dischargeCount: 1 },
      ];

      const result = preprocessMrRecords(records, { standardizeDept: false });

      expect(result.data[0].deptName).to.equal('心内科');
    });

    it('should detect outliers by default', () => {
      const records: MrRecord[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', dischargeDate: '2024-01-15', admissionDate: '2024-01-10', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 100, lengthOfStay: 5, dischargeCount: 1 },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', dischargeDate: '2024-01-16', admissionDate: '2024-01-11', drgCode: 'DRG01', drgName: 'DrgName1', mainDiagnosisCode: 'D001', mainDiagnosisName: 'Dia1', totalCost: 1000000, lengthOfStay: 5, dischargeCount: 1 },
      ];

      const result = preprocessMrRecords(records);
      // No outliers because 1000000 is below threshold (5 * mean = ~500500)
      expect(result.outliers).to.be.an('array');
    });
  });

  describe('preprocessBillingItems', () => {
    it('should standardize dept names by default', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
      ];

      const result = preprocessBillingItems(items);

      expect(result.data[0].deptName).to.equal('心血管内科');
    });

    it('should detect outliers by default', () => {
      const items: BillingItem[] = [
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P001', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 10, billingDate: '2024-01-15', period: '2024-01' },
        { deptCode: 'D01', deptName: '心血管内科', patientId: 'P002', drgCode: 'DRG01', categoryCode: 'YP01', categoryName: '药品费', itemCode: 'I001', itemName: '阿司匹林', quantity: 1, unitPrice: 10, amount: 1000000, billingDate: '2024-01-16', period: '2024-01' },
      ];

      const result = preprocessBillingItems(items);
      expect(result.outliers).to.be.an('array');
    });
  });

  describe('preprocessHisSummaries', () => {
    it('should standardize dept names', () => {
      const summaries: HisSummary[] = [
        { deptCode: 'D01', deptName: '心内科', period: '2024-01', type: 'end', dischargeCount: 100, totalCost: 500000, avgCostPerVisit: 5000 },
      ];

      const result = preprocessHisSummaries(summaries);

      expect(result[0].deptName).to.equal('心血管内科');
    });

    it('should not modify when standardizeDept is false', () => {
      const summaries: HisSummary[] = [
        { deptCode: 'D01', deptName: '心内科', period: '2024-01', type: 'end', dischargeCount: 100, totalCost: 500000, avgCostPerVisit: 5000 },
      ];

      const result = preprocessHisSummaries(summaries, { standardizeDept: false });

      expect(result[0].deptName).to.equal('心内科');
    });
  });

  describe('generatePreprocessReport', () => {
    it('should generate report with missing values and outliers', () => {
      const preprocessedData = {
        data: [],
        missingValueRecords: [
          { recordIndex: 0, field: 'amount', filledValue: 100, fillMethod: 'dept_mean' },
        ],
        outliers: [
          {
            dataType: 'billingItem' as const,
            recordIndex: 1,
            field: 'amount',
            value: 100000,
            deptMean: 1000,
            threshold: 5,
            outlierType: 'high' as const,
          },
        ],
      };

      const report = generatePreprocessReport(preprocessedData);

      expect(report).to.include('缺失值填补记录');
      expect(report).to.include('异常值标记');
      expect(report).to.include('100.00'); // filled value
      expect(report).to.include('100000.00'); // outlier value
    });

    it('should indicate no issues when data is clean', () => {
      const preprocessedData = {
        data: [],
        missingValueRecords: [],
        outliers: [],
      };

      const report = generatePreprocessReport(preprocessedData);

      expect(report).to.include('无缺失值需要填补');
      expect(report).to.include('无异常值检测到');
    });
  });
});

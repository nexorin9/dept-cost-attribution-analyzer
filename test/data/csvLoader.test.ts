/**
 * CSV加载器单元测试
 */

import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import { loadMrData, loadMrDataBatch, loadMrDataFromDir } from '../../src/data/csvLoader';
import { inferColumnMapping } from '../../src/data/mrRecord';

describe('CSV加载器', () => {
  const testDataDir = path.join(__dirname, 'fixtures');

  before(() => {
    // 创建测试用的fixture目录和文件
    if (!fs.existsSync(testDataDir)) {
      fs.mkdirSync(testDataDir, { recursive: true });
    }
  });

  after(() => {
    // 清理测试文件
    if (fs.existsSync(testDataDir)) {
      fs.rmSync(testDataDir, { recursive: true });
    }
  });

  describe('inferColumnMapping', () => {
    it('应该能正确推断标准表头', () => {
      const headers = ['科室代码', '科室', '住院号', '出院日期', '总费用'];
      const mapping = inferColumnMapping(headers);

      expect(mapping['科室代码']).to.equal('deptCode');
      expect(mapping['科室']).to.equal('deptName');
      expect(mapping['住院号']).to.equal('patientId');
    });

    it('应该能处理带空格的表头', () => {
      const headers = ['  科室代码  ', '科室', '住院号'];
      const mapping = inferColumnMapping(headers);

      expect(mapping['  科室代码  ']).to.equal('deptCode');
    });
  });

  describe('loadMrData', () => {
    it('应该能正确加载标准CSV文件', async () => {
      const csvContent = `科室代码,科室,住院号,出院日期,入院日期,病组代码,病组,主诊断代码,主诊断,总费用,住院天数,出院人次
D001,心内科,P001,2024-01-15,2024-01-10,DRG001,急性心梗,ICD001,急性心肌梗死,15000,5,1
D001,心内科,P002,2024-01-20,2024-01-12,DRG001,急性心梗,ICD001,急性心肌梗死,18000,8,1
D002,消化内科,P003,2024-01-18,2024-01-14,DRG002,胃炎,ICD002,急性胃炎,8000,4,1`;

      const csvPath = path.join(testDataDir, 'mr_test.csv');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const records = await loadMrData(csvPath);

      expect(records).to.have.lengthOf(3);
      expect(records[0].deptCode).to.equal('D001');
      expect(records[0].deptName).to.equal('心内科');
      expect(records[0].totalCost).to.equal(15000);
      expect(records[1].totalCost).to.equal(18000);
    });

    it('应该能处理带BOM的CSV文件', async () => {
      const csvContent = `\uFEFF科室代码,科室,住院号,总费用
D001,心内科,P001,15000`;

      const csvPath = path.join(testDataDir, 'mr_bom.csv');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const records = await loadMrData(csvPath);

      expect(records).to.have.lengthOf(1);
      expect(records[0].deptCode).to.equal('D001');
    });

    it('应该能处理费用中的千分位逗号', async () => {
      const csvContent = `科室代码,科室,住院号,总费用
D001,心内科,P001,"15,000"
D002,消化内科,P002,8000`;

      const csvPath = path.join(testDataDir, 'mr_comma.csv');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const records = await loadMrData(csvPath);

      expect(records).to.have.lengthOf(2);
      expect(records[0].totalCost).to.equal(15000);
      expect(records[1].totalCost).to.equal(8000);
    });

    it('应该跳过无效记录', async () => {
      const csvContent = `科室代码,科室,住院号,总费用
D001,心内科,P001,15000
,,,,
D002,消化内科,P002,8000`;

      const csvPath = path.join(testDataDir, 'mr_invalid.csv');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const records = await loadMrData(csvPath);

      // 空行应该被跳过
      expect(records).to.have.lengthOf(2);
    });

    it('文件不存在时应该抛出错误', async () => {
      try {
        await loadMrData('/nonexistent/file.csv');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('文件不存在');
      }
    });
  });

  describe('loadMrDataBatch', () => {
    it('应该能批量加载多个CSV文件', async () => {
      const csv1 = `科室代码,科室,住院号,总费用
D001,心内科,P001,15000`;

      const csv2 = `科室代码,科室,住院号,总费用
D002,消化内科,P002,8000`;

      const csvPath1 = path.join(testDataDir, 'mr_batch1.csv');
      const csvPath2 = path.join(testDataDir, 'mr_batch2.csv');
      fs.writeFileSync(csvPath1, csv1, 'utf8');
      fs.writeFileSync(csvPath2, csv2, 'utf8');

      const records = await loadMrDataBatch([csvPath1, csvPath2]);

      expect(records).to.have.lengthOf(2);
    });

    it('应该跳过不存在的文件并给出警告', async () => {
      const records = await loadMrDataBatch([
        path.join(testDataDir, 'mr_batch1.csv'),
        '/nonexistent/file.csv',
      ]);

      // 只有一个有效文件
      expect(records).to.have.lengthOf(1);
    });
  });

  describe('loadMrDataFromDir', () => {
    it('应该能从目录自动加载CSV文件', async () => {
      const csvContent = `科室代码,科室,住院号,总费用
D001,心内科,P001,15000
D002,消化内科,P002,8000`;

      const csvPath = path.join(testDataDir, 'auto_load.csv');
      fs.writeFileSync(csvPath, csvContent, 'utf8');

      const records = await loadMrDataFromDir(testDataDir);

      expect(records.length).to.be.greaterThan(0);
    });

    it('目录不存在时应该抛出错误', async () => {
      try {
        await loadMrDataFromDir('/nonexistent/dir');
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('目录不存在');
      }
    });
  });
});

/**
 * 统一数据加载器单元测试
 */

import { expect } from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {
  UnifiedDataLoader,
  loadAllData,
  getFileFormat,
  classifyFiles,
  validateRequiredFields,
  listDataFiles,
  FileFormat
} from '../../src/data/unifiedLoader';

describe('统一数据加载器', () => {
  const testDataDir = path.join(__dirname, 'fixtures');
  const unifiedTestDir = path.join(testDataDir, 'unified');

  before(() => {
    // 创建测试用的fixture目录
    if (!fs.existsSync(testDataDir)) {
      fs.mkdirSync(testDataDir, { recursive: true });
    }
    if (!fs.existsSync(unifiedTestDir)) {
      fs.mkdirSync(unifiedTestDir, { recursive: true });
    }
  });

  // 每个测试前清理目录，确保测试隔离
  beforeEach(() => {
    if (fs.existsSync(unifiedTestDir)) {
      const files = fs.readdirSync(unifiedTestDir);
      for (const file of files) {
        fs.unlinkSync(path.join(unifiedTestDir, file));
      }
    }
  });

  after(() => {
    // 清理测试文件
    if (fs.existsSync(testDataDir)) {
      fs.rmSync(testDataDir, { recursive: true });
    }
  });

  describe('getFileFormat', () => {
    it('应该正确识别CSV文件', () => {
      expect(getFileFormat('data/test.csv')).to.equal('csv');
      expect(getFileFormat('data/test.CSV')).to.equal('csv');
    });

    it('应该正确识别JSON文件', () => {
      expect(getFileFormat('data/test.json')).to.equal('json');
      expect(getFileFormat('data/test.JSON')).to.equal('json');
    });

    it('应该正确识别Excel文件', () => {
      expect(getFileFormat('data/test.xlsx')).to.equal('xlsx');
      expect(getFileFormat('data/test.xls')).to.equal('xlsx');
      expect(getFileFormat('data/test.XLSX')).to.equal('xlsx');
    });

    it('应该对未知格式返回unknown', () => {
      expect(getFileFormat('data/test.txt')).to.equal('unknown');
      expect(getFileFormat('data/test.xml')).to.equal('unknown');
    });
  });

  describe('classifyFiles', () => {
    it('应该正确分类混合文件列表', () => {
      const files = [
        'data/test.csv',
        'data/test.json',
        'data/test.xlsx',
        'data/readme.txt'
      ];

      const result = classifyFiles(files);

      expect(result.csvFiles).to.include('data/test.csv');
      expect(result.jsonFiles).to.include('data/test.json');
      expect(result.excelFiles).to.include('data/test.xlsx');
      expect(result.unknownFiles).to.include('data/readme.txt');
    });

    it('应该处理空列表', () => {
      const result = classifyFiles([]);

      expect(result.csvFiles).to.be.empty;
      expect(result.jsonFiles).to.be.empty;
      expect(result.excelFiles).to.be.empty;
      expect(result.unknownFiles).to.be.empty;
    });
  });

  describe('listDataFiles', () => {
    it('应该列出目录中的所有数据文件', () => {
      // 创建测试文件
      fs.writeFileSync(path.join(unifiedTestDir, 'test.csv'), '科室代码\nD001', 'utf8');
      fs.writeFileSync(path.join(unifiedTestDir, 'test.json'), '{"data":[]}', 'utf8');
      fs.writeFileSync(path.join(unifiedTestDir, 'readme.txt'), '说明文件', 'utf8');

      const result = listDataFiles(unifiedTestDir);

      expect(result.csv).to.have.length(1);
      expect(result.json).to.have.length(1);
      expect(result.excel).to.be.empty;
      expect(result.all).to.have.length(3);
    });

    it('目录不存在时应该返回空列表', () => {
      const result = listDataFiles('/nonexistent/directory');

      expect(result.csv).to.be.empty;
      expect(result.json).to.be.empty;
      expect(result.excel).to.be.empty;
      expect(result.all).to.be.empty;
    });
  });

  describe('UnifiedDataLoader', () => {
    it('应该能加载CSV格式的病案数据', async () => {
      const csvContent = `科室代码,科室,住院号,出院日期,总费用,病组代码,病组
D001,心内科,P001,2024-01-15,15000,DRG001,急性心梗
D001,心内科,P002,2024-01-20,18000,DRG001,急性心梗`;

      fs.writeFileSync(path.join(unifiedTestDir, 'mr_data.csv'), csvContent, 'utf8');

      const loader = new UnifiedDataLoader(unifiedTestDir);
      const data = await loader.load();

      expect(data.mrRecords).to.have.length(2);
      expect(data.stats.csvFiles).to.include(path.join(unifiedTestDir, 'mr_data.csv'));
    });

    it('应该能加载JSON格式的计费数据', async () => {
      const jsonContent = JSON.stringify([
        {
          deptCode: 'D001',
          deptName: '心内科',
          patientId: 'P001',
          categoryCode: 'A',
          categoryName: '药品类',
          itemName: '阿司匹林',
          amount: 150
        },
        {
          deptCode: 'D001',
          deptName: '心内科',
          patientId: 'P002',
          categoryCode: 'B',
          categoryName: '耗材类',
          itemName: '支架',
          amount: 5000
        }
      ]);

      fs.writeFileSync(path.join(unifiedTestDir, 'billing_data.json'), jsonContent, 'utf8');

      const loader = new UnifiedDataLoader(unifiedTestDir);
      const data = await loader.load();

      expect(data.billingItems).to.have.length(2);
      expect(data.stats.jsonFiles).to.include(path.join(unifiedTestDir, 'billing_data.json'));
    });

    it('应该能加载混合格式数据', async () => {
      // CSV病案数据
      const csvContent = `科室代码,科室,住院号,总费用
D001,心内科,P001,15000`;
      fs.writeFileSync(path.join(unifiedTestDir, 'mr.csv'), csvContent, 'utf8');

      // JSON计费数据（包含必需字段：categoryCode/categoryName/itemName之一）
      const jsonContent = JSON.stringify([
        { deptCode: 'D001', deptName: '心内科', patientId: 'P001', amount: 150, categoryCode: 'A', categoryName: '药品类' }
      ]);
      fs.writeFileSync(path.join(unifiedTestDir, 'billing.json'), jsonContent, 'utf8');

      const loader = new UnifiedDataLoader(unifiedTestDir);
      const data = await loader.load();

      expect(data.mrRecords).to.have.length(1);
      expect(data.billingItems).to.have.length(1);
    });

    it('目录不存在时应该抛出错误', async () => {
      const loader = new UnifiedDataLoader('/nonexistent/directory');

      try {
        await loader.load();
        expect.fail('应该抛出错误');
      } catch (err: any) {
        expect(err.message).to.include('目录不存在');
      }
    });

    it('应该收集并返回加载警告', async () => {
      // 只创建无效文件
      fs.writeFileSync(path.join(unifiedTestDir, 'readme.txt'), '说明文件', 'utf8');

      const loader = new UnifiedDataLoader(unifiedTestDir);
      const data = await loader.load();

      // 应该有关于缺少数据的警告
      expect(data.warnings.length).to.be.greaterThan(0);
    });
  });

  describe('validateRequiredFields', () => {
    it('应该验证完整数据', () => {
      const data = {
        mrRecords: [{ deptCode: 'D001', drgCode: 'DRG001' } as any],
        billingItems: [{ deptCode: 'D001', patientId: 'P001', amount: 100 } as any],
        hisSummary: [{ deptCode: 'D001', period: '2024-01', type: 'end' as const } as any],
        warnings: [],
        stats: { mrRecordCount: 1, billingItemCount: 1, hisSummaryCount: 1, csvFiles: [], jsonFiles: [], excelFiles: [], missingFiles: [] }
      };

      const result = validateRequiredFields(data);

      expect(result.isValid).to.be.true;
      expect(result.errors).to.be.empty;
    });

    it('应该在HIS数据为空时报告错误', () => {
      const data = {
        mrRecords: [{ deptCode: 'D001' } as any],
        billingItems: [{ deptCode: 'D001', patientId: 'P001' } as any],
        hisSummary: [],
        warnings: [],
        stats: { mrRecordCount: 1, billingItemCount: 1, hisSummaryCount: 0, csvFiles: [], jsonFiles: [], excelFiles: [], missingFiles: [] }
      };

      const result = validateRequiredFields(data);

      expect(result.isValid).to.be.false;
      expect(result.errors).to.include('HIS费用汇总数据为空（未找到Excel文件或加载失败）');
    });

    it('应该在病案数据缺少DRG时报告警告', () => {
      const data = {
        mrRecords: [{ deptCode: 'D001' }, { deptCode: 'D001' }] as any,
        billingItems: [{ deptCode: 'D001', patientId: 'P001', amount: 100 } as any],
        hisSummary: [{ deptCode: 'D001', period: '2024-01', type: 'end' as const } as any],
        warnings: [],
        stats: { mrRecordCount: 2, billingItemCount: 1, hisSummaryCount: 1, csvFiles: [], jsonFiles: [], excelFiles: [], missingFiles: [] }
      };

      const result = validateRequiredFields(data);

      expect(result.warnings).to.include('病案首页数据中缺少病组（DRG）信息');
    });
  });

  describe('loadAllData便捷函数', () => {
    it('应该能直接加载数据目录', async () => {
      const csvContent = `科室代码,科室,住院号,总费用
D001,心内科,P001,15000`;
      fs.writeFileSync(path.join(unifiedTestDir, 'simple.csv'), csvContent, 'utf8');

      const data = await loadAllData(unifiedTestDir);

      expect(data.mrRecords).to.have.length(1);
      expect(data.mrRecords[0].deptCode).to.equal('D001');
    });
  });
});

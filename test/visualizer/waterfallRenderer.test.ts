/**
 * 瀑布图渲染器单元测试
 */

import { WaterfallRenderer, renderWaterfallChart, generateChartData, WaterfallChartData } from '../../src/visualizer/waterfallRenderer';
import { AttributionResult } from '../../src/engine/types';
import { expect } from 'chai';

describe('WaterfallRenderer', () => {
  // 模拟归因结果数据
  const mockAttributionResult: AttributionResult = {
    deptCode: 'D001',
    deptName: '心内科',
    basePeriod: '2025-01',
    reportPeriod: '2025-02',
    totalChange: 1500,
    changePercent: 12.5,
    baseAvgCost: 12000,
    reportAvgCost: 13500,
    baseDischargeCount: 100,
    reportDischargeCount: 110,
    factors: [
      {
        factorType: 'DRG',
        factorName: '病组结构',
        contribution: 800,
        percentOfTotal: 53.3,
        trend: 'increase',
        basePeriodCost: 6000,
        reportPeriodCost: 7000
      },
      {
        factorType: 'DRUG',
        factorName: '药品费用',
        contribution: 500,
        percentOfTotal: 33.3,
        trend: 'increase',
        basePeriodCost: 3000,
        reportPeriodCost: 3600
      },
      {
        factorType: 'CONSUMABLE',
        factorName: '耗材费用',
        contribution: 300,
        percentOfTotal: 20.0,
        trend: 'increase',
        basePeriodCost: 2000,
        reportPeriodCost: 2400
      },
      {
        factorType: 'OPERATION',
        factorName: '操作费用',
        contribution: -100,
        percentOfTotal: -6.7,
        trend: 'decrease',
        basePeriodCost: 1000,
        reportPeriodCost: 900
      }
    ],
    validationError: 0.0,
    computedAt: '2025-02-15T10:00:00.000Z'
  };

  describe('convertToChartData', () => {
    it('应正确将 AttributionResult 转换为瀑布图数据格式', () => {
      const renderer = new WaterfallRenderer();
      const chartData = renderer.convertToChartData(mockAttributionResult);

      expect(chartData.baseAvgCost).to.equal(12000);
      expect(chartData.reportAvgCost).to.equal(13500);
      expect(chartData.totalChange).to.equal(1500);
      expect(chartData.changePercent).to.equal(12.5);
      expect(chartData.factors).to.have.length(4);
    });

    it('应正确保留因子信息', () => {
      const renderer = new WaterfallRenderer();
      const chartData = renderer.convertToChartData(mockAttributionResult);

      const drgFactor = chartData.factors.find(f => f.factorName === '病组结构');
      expect(drgFactor).to.exist;
      expect(drgFactor?.contribution).to.equal(800);
      expect(drgFactor?.trend).to.equal('increase');
      expect(drgFactor?.percentOfTotal).to.equal(53.3);
    });
  });

  describe('renderWaterfallChart', () => {
    it('应能正确渲染包含数据的 HTML', () => {
      const renderer = new WaterfallRenderer();
      const html = renderer.renderWaterfallChart(mockAttributionResult);

      expect(html).to.be.a('string');
      expect(html).to.not.include('{{DATA_JSON}}'); // 占位符应被替换
      expect(html).to.include('echarts');
      expect(html).to.include('waterfallChart');
    });

    it('应包含正确的 JSON 数据', () => {
      const renderer = new WaterfallRenderer();
      const html = renderer.renderWaterfallChart(mockAttributionResult);

      expect(html).to.include('"baseAvgCost":12000');
      expect(html).to.include('"reportAvgCost":13500');
      expect(html).to.include('"totalChange":1500');
    });

    it('应包含因子数据', () => {
      const renderer = new WaterfallRenderer();
      const html = renderer.renderWaterfallChart(mockAttributionResult);

      expect(html).to.include('病组结构');
      expect(html).to.include('药品费用');
      expect(html).to.include('耗材费用');
      expect(html).to.include('操作费用');
    });
  });

  describe('generateChartOption', () => {
    it('应生成有效的 ECharts 配置', () => {
      const renderer = new WaterfallRenderer();
      const option = renderer.generateChartOption(mockAttributionResult);

      expect(option).to.be.an('object');
      expect(option).to.have.property('tooltip');
      expect(option).to.have.property('grid');
      expect(option).to.have.property('xAxis');
      expect(option).to.have.property('yAxis');
      expect(option).to.have.property('series');
    });

    it('xAxis 应包含正确的分类', () => {
      const renderer = new WaterfallRenderer();
      const option: any = renderer.generateChartOption(mockAttributionResult);

      const xAxisData = option.xAxis.data;
      expect(xAxisData).to.include('基期');
      expect(xAxisData).to.include('病组结构');
      expect(xAxisData).to.include('药品费用');
      expect(xAxisData).to.include('报告期');
    });

    it('series[1].data 应包含正确的值', () => {
      const renderer = new WaterfallRenderer();
      const option: any = renderer.generateChartOption(mockAttributionResult);

      const seriesData = option.series[1].data;
      expect(seriesData).to.include(12000); // 基期
      expect(seriesData).to.include(800);  // 病组结构贡献
      expect(seriesData).to.include(13500); // 报告期
    });
  });

  describe('便捷函数', () => {
    it('renderWaterfallChart 应返回 HTML 字符串', () => {
      const html = renderWaterfallChart(mockAttributionResult);
      expect(html).to.be.a('string');
      expect(html.length).to.be.greaterThan(100);
    });

    it('generateChartData 应返回 WaterfallChartData', () => {
      const data = generateChartData(mockAttributionResult);
      expect(data).to.have.property('baseAvgCost');
      expect(data).to.have.property('reportAvgCost');
      expect(data).to.have.property('factors');
    });
  });

  describe('错误处理', () => {
    it('模板文件不存在时应抛出错误', () => {
      const renderer = new WaterfallRenderer('/nonexistent/path/template.html');
      expect(() => renderer.renderWaterfallChart(mockAttributionResult)).to.throw('无法读取瀑布图模板文件');
    });
  });
});

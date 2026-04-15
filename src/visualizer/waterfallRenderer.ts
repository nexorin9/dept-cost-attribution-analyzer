/**
 * 瀑布图数据注入器
 * 将 AttributionResult 转换为 ECharts 瀑布图数据格式并注入 HTML 模板
 */

import * as fs from 'fs';
import * as path from 'path';
import { AttributionResult } from '../engine/types';

/**
 * 瀑布图数据结构（用于 ECharts）
 */
export interface WaterfallChartData {
  /** 基期均次费用 */
  baseAvgCost: number;
  /** 报告期均次费用 */
  reportAvgCost: number;
  /** 总变化金额 */
  totalChange: number;
  /** 变化率 */
  changePercent: number;
  /** 因子列表 */
  factors: Array<{
    factorName: string;
    contribution: number;
    percentOfTotal: number;
    trend: 'increase' | 'decrease';
  }>;
}

/**
 * 瀑布图渲染器
 */
export class WaterfallRenderer {
  private templatePath: string;

  constructor(templatePath: string = path.join(__dirname, '../../templates/waterfall_template.html')) {
    this.templatePath = templatePath;
  }

  /**
   * 将 AttributionResult 转换为瀑布图数据格式
   */
  convertToChartData(result: AttributionResult): WaterfallChartData {
    return {
      baseAvgCost: result.baseAvgCost,
      reportAvgCost: result.reportAvgCost,
      totalChange: result.totalChange,
      changePercent: result.changePercent,
      factors: result.factors.map(f => ({
        factorName: f.factorName,
        contribution: f.contribution,
        percentOfTotal: f.percentOfTotal,
        trend: f.trend
      }))
    };
  }

  /**
   * 将瀑布图数据注入 HTML 模板
   */
  renderWaterfallChart(result: AttributionResult): string {
    // 读取模板
    let template: string;
    try {
      template = fs.readFileSync(this.templatePath, 'utf-8');
    } catch (error) {
      throw new Error(`无法读取瀑布图模板文件: ${this.templatePath}`);
    }

    // 转换数据
    const chartData = this.convertToChartData(result);

    // 注入数据
    const dataJson = JSON.stringify(chartData);
    const rendered = template.replace('{{DATA_JSON}}', dataJson);

    return rendered;
  }

  /**
   * 渲染瀑布图（嵌入模式 - 仅返回图表容器和脚本，不含完整HTML文档结构）
   * 用于嵌入到其他HTML文档中
   */
  renderWaterfallChartEmbedded(result: AttributionResult): string {
    const chartData = this.convertToChartData(result);
    const dataJson = JSON.stringify(chartData);

    return `<div class="chart-title">费用归因分解瀑布图</div>
    <div id="waterfallChart"></div>
    <div class="legend-container">
      <div class="legend-item">
        <div class="legend-color legend-positive"></div>
        <span>正贡献（费用增加）</span>
      </div>
      <div class="legend-item">
        <div class="legend-color legend-negative"></div>
        <span>负贡献（费用降低）</span>
      </div>
      <div class="legend-item">
        <div class="legend-color legend-total"></div>
        <span>总变化</span>
      </div>
    </div>

  <script>
    // 瀑布图数据注入点
    const chartData = ${dataJson};

    // 初始化图表
    const chart = echarts.init(document.getElementById('waterfallChart'));

    // 处理瀑布图数据
    function processWaterfallData(data) {
      const categories = [];
      const values = [];
      const colors = [];

      // 添加基期数据点
      categories.push('基期');
      values.push(data.baseAvgCost);
      colors.push('#1890ff');

      // 添加各因子变化
      data.factors.forEach(factor => {
        categories.push(factor.factorName);
        values.push(factor.contribution);
        colors.push(factor.trend === 'increase' ? '#52c41a' : '#ff4d4f');
      });

      // 添加报告期数据点
      categories.push('报告期');
      values.push(data.reportAvgCost);
      colors.push('#1890ff');

      return { categories, values, colors };
    }

    // 渲染图表
    function renderChart() {
      const processedData = processWaterfallData(chartData);

      const option = {
        tooltip: {
          trigger: 'axis',
          axisPointer: {
            type: 'shadow'
          },
          formatter: function(params) {
            const param = params[0];
            let valueStr = '';
            if (param.name === '基期' || param.name === '报告期') {
              valueStr = \`均次费用：<strong>\${chartData.baseAvgCost.toFixed(2)}</strong> 元\`;
              if (param.name === '报告期') {
                valueStr = \`均次费用：<strong>\${chartData.reportAvgCost.toFixed(2)}</strong> 元\`;
              }
            } else {
              const factor = chartData.factors.find(f => f.factorName === param.name);
              if (factor) {
                valueStr = \`\${param.name}<br/>\`;
                valueStr += \`贡献金额：<strong>\${Math.abs(factor.contribution).toFixed(2)}</strong> 元<br/>\`;
                valueStr += \`占总变化：<strong>\${Math.abs(factor.percentOfTotal).toFixed(1)}</strong>%<br/>\`;
                valueStr += \`趋势：\${factor.trend === 'increase' ? '↑ 上升' : '↓ 下降'}\`;
              }
            }
            return valueStr;
          }
        },
        grid: {
          left: '3%',
          right: '4%',
          bottom: '3%',
          top: '10%',
          containLabel: true
        },
        xAxis: {
          type: 'category',
          data: processedData.categories,
          axisLabel: {
            interval: 0,
            rotate: 0,
            fontSize: 12,
            color: '#666'
          },
          axisLine: {
            lineStyle: {
              color: '#e8e8e8'
            }
          },
          splitLine: {
            show: false
          }
        },
        yAxis: {
          type: 'value',
          name: '金额（元）',
          nameTextStyle: {
            color: '#666',
            fontSize: 12
          },
          axisLabel: {
            color: '#666',
            fontSize: 11,
            formatter: function(value) {
              if (value >= 10000) {
                return (value / 10000).toFixed(1) + '万';
              }
              return value.toFixed(0);
            }
          },
          axisLine: {
            show: false
          },
          splitLine: {
            lineStyle: {
              color: '#f0f0f0',
              type: 'dashed'
            }
          }
        },
        series: [
          {
            name: '辅助',
            type: 'bar',
            stack: 'total',
            itemStyle: {
              color: 'rgba(0,0,0,0)'
            },
            emphasis: {
              itemStyle: {
                color: 'rgba(0,0,0,0)'
              }
            },
            data: []
          },
          {
            name: '变化值',
            type: 'bar',
            stack: 'total',
            barWidth: 40,
            itemStyle: {
              color: function(params) {
                return processedData.colors[params.dataIndex];
              },
              borderRadius: [4, 4, 4, 4]
            },
            emphasis: {
              itemStyle: {
                shadowBlur: 10,
                shadowColor: 'rgba(0, 0, 0, 0.2)'
              }
            },
            label: {
              show: true,
              position: 'top',
              fontSize: 11,
              color: '#666',
              formatter: function(params) {
                const value = params.value;
                if (value === chartData.baseAvgCost || value === chartData.reportAvgCost) {
                  return value.toFixed(0) + '元';
                }
                return (value >= 0 ? '+' : '') + value.toFixed(1) + '元';
              }
            },
            data: processedData.values
          }
        ]
      };

      chart.setOption(option);
    }

    // 响应窗口大小变化
    window.addEventListener('resize', function() {
      chart.resize();
    });

    // 渲染图表
    renderChart();
  </script>`;
  }

  /**
   * 生成瀑布图数据（不依赖模板，用于测试）
   */
  generateChartOption(result: AttributionResult): object {
    const chartData = this.convertToChartData(result);
    return this.buildEChartsOption(chartData);
  }

  /**
   * 构建 ECharts 配置项
   */
  private buildEChartsOption(data: WaterfallChartData): object {
    const categories: string[] = [];
    const values: number[] = [];
    const colors: string[] = [];

    // 添加基期数据点
    categories.push('基期');
    values.push(data.baseAvgCost);
    colors.push('#1890ff');

    // 添加各因子变化
    data.factors.forEach(factor => {
      categories.push(factor.factorName);
      values.push(factor.contribution);
      colors.push(factor.trend === 'increase' ? '#52c41a' : '#ff4d4f');
    });

    // 添加报告期数据点
    categories.push('报告期');
    values.push(data.reportAvgCost);
    colors.push('#1890ff');

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'shadow'
        },
        formatter: function(params: any) {
          const param = params[0];
          let valueStr = '';
          if (param.name === '基期' || param.name === '报告期') {
            if (param.name === '基期') {
              valueStr = `均次费用：<strong>${data.baseAvgCost.toFixed(2)}</strong> 元`;
            } else {
              valueStr = `均次费用：<strong>${data.reportAvgCost.toFixed(2)}</strong> 元`;
            }
          } else {
            const factor = data.factors.find(f => f.factorName === param.name);
            if (factor) {
              valueStr = `${param.name}<br/>`;
              valueStr += `贡献金额：<strong>${Math.abs(factor.contribution).toFixed(2)}</strong> 元<br/>`;
              valueStr += `占总变化：<strong>${Math.abs(factor.percentOfTotal).toFixed(1)}</strong>%<br/>`;
              valueStr += `趋势：${factor.trend === 'increase' ? '↑ 上升' : '↓ 下降'}`;
            }
          }
          return valueStr;
        }
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        top: '10%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLabel: {
          interval: 0,
          rotate: 0,
          fontSize: 12,
          color: '#666'
        },
        axisLine: {
          lineStyle: {
            color: '#e8e8e8'
          }
        },
        splitLine: {
          show: false
        }
      },
      yAxis: {
        type: 'value',
        name: '金额（元）',
        nameTextStyle: {
          color: '#666',
          fontSize: 12
        },
        axisLabel: {
          color: '#666',
          fontSize: 11,
          formatter: function(value: number) {
            if (value >= 10000) {
              return (value / 10000).toFixed(1) + '万';
            }
            return value.toFixed(0);
          }
        },
        axisLine: {
          show: false
        },
        splitLine: {
          lineStyle: {
            color: '#f0f0f0',
            type: 'dashed'
          }
        }
      },
      series: [
        {
          name: '辅助',
          type: 'bar',
          stack: 'total',
          itemStyle: {
            color: 'rgba(0,0,0,0)'
          },
          emphasis: {
            itemStyle: {
              color: 'rgba(0,0,0,0)'
            }
          },
          data: []
        },
        {
          name: '变化值',
          type: 'bar',
          stack: 'total',
          barWidth: 40,
          itemStyle: {
            color: function(params: any) {
              return colors[params.dataIndex];
            },
            borderRadius: [4, 4, 4, 4]
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.2)'
            }
          },
          label: {
            show: true,
            position: 'top',
            fontSize: 11,
            color: '#666',
            formatter: function(params: any) {
              const value = params.value;
              if (value === data.baseAvgCost || value === data.reportAvgCost) {
                return value.toFixed(0) + '元';
              }
              return (value >= 0 ? '+' : '') + value.toFixed(1) + '元';
            }
          },
          data: values
        }
      ]
    };
  }
}

/**
 * 渲染瀑布图（便捷函数）
 */
export function renderWaterfallChart(result: AttributionResult, templatePath?: string): string {
  const renderer = new WaterfallRenderer(templatePath);
  return renderer.renderWaterfallChart(result);
}

/**
 * 生成瀑布图数据（便捷函数）
 */
export function generateChartData(result: AttributionResult): WaterfallChartData {
  const renderer = new WaterfallRenderer();
  return renderer.convertToChartData(result);
}

/**
 * 渲染瀑布图（嵌入模式 - 仅返回图表容器和脚本，不含完整HTML文档结构）
 * 用于嵌入到其他HTML文档中
 */
export function renderWaterfallChartEmbedded(result: AttributionResult, templatePath?: string): string {
  const renderer = new WaterfallRenderer(templatePath);
  return renderer.renderWaterfallChartEmbedded(result);
}

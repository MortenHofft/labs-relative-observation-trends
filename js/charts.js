// ECharts wrappers for the two charts shown after a regression query.
// `echarts` is loaded as a UMD global from the page <script> tag.

const COLORS = {
    point: '#4a4a4a',
    line:  '#3bb2d0',
    area:  '#9bc7a8'
};

export function regressionChart(el, { speciesCounts, groupCounts, slope, intercept, yearStart, yearEnd }) {
    const years = [];
    const points = [];
    const line = [];
    for (let y = yearStart; y <= yearEnd; y++) {
        years.push(y);
        const g = groupCounts[y];
        const s = speciesCounts[y] || 0;
        points.push(g ? [y, s / g] : [y, null]);
        line.push([y, slope * y + intercept]);
    }

    const chart = echarts.init(el, null, { renderer: 'svg' });
    chart.setOption({
        animation: false,
        grid: { left: 50, right: 16, top: 16, bottom: 28 },
        tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'cross', label: { backgroundColor: '#444' } },
            formatter: (params) => {
                const year = params[0].value[0];
                const ratio = params.find(p => p.seriesName === 'ratio');
                const trend = params.find(p => p.seriesName === 'trend');
                let html = `<b>${year}</b>`;
                if (ratio && ratio.value[1] != null) {
                    html += `<br>ratio: ${ratio.value[1].toFixed(5)}`;
                }
                if (trend) {
                    html += `<br>trend: ${trend.value[1].toFixed(5)}`;
                }
                return html;
            }
        },
        xAxis: {
            type: 'value',
            min: yearStart, max: yearEnd,
            axisLabel: { formatter: v => v.toFixed(0) },
            splitLine: { show: false }
        },
        yAxis: {
            type: 'value',
            min: 0,
            axisLabel: { formatter: v => +v.toFixed(5) },
            splitLine: { lineStyle: { type: 'dashed', color: '#eee' } }
        },
        series: [
            {
                name: 'ratio',
                type: 'scatter',
                data: points.filter(p => p[1] != null),
                symbolSize: 6,
                itemStyle: { color: COLORS.point, opacity: 0.8 }
            },
            {
                name: 'trend',
                type: 'line',
                data: line,
                showSymbol: false,
                smooth: false,
                lineStyle: { color: COLORS.line, width: 2 }
            }
        ]
    });
    return chart;
}

export function countChart(el, { groupCounts, yearStart, yearEnd }) {
    const data = [];
    for (let y = yearStart; y <= yearEnd; y++) {
        data.push([y, groupCounts[y] || 0]);
    }
    const chart = echarts.init(el, null, { renderer: 'svg' });
    chart.setOption({
        animation: false,
        grid: { left: 50, right: 16, top: 8, bottom: 28 },
        tooltip: {
            trigger: 'axis',
            formatter: (params) => `<b>${params[0].value[0]}</b><br>${params[0].value[1].toLocaleString()}`
        },
        xAxis: {
            type: 'value',
            min: yearStart, max: yearEnd,
            axisLabel: { formatter: v => v.toFixed(0) },
            splitLine: { show: false }
        },
        yAxis: {
            type: 'value',
            min: 0,
            axisLabel: { formatter: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v },
            splitLine: { lineStyle: { type: 'dashed', color: '#eee' } }
        },
        series: [{
            type: 'line',
            data: data,
            showSymbol: false,
            areaStyle: { color: COLORS.area, opacity: 0.6 },
            lineStyle: { color: COLORS.area, width: 1 }
        }]
    });
    return chart;
}
